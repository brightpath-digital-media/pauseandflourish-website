#!/usr/bin/env node
/**
 * Validate that built HTML has no editorial drafting notes in its visible text,
 * meta descriptions, alt text or JSON-LD strings.
 *
 * Scans HTML files under a build directory (default: dist/public), strips
 * script and style contents and tags, and fails if any remaining visible text
 * contains a bracketed note that starts with an editorial verb or marker
 * (e.g. "[Confirm ...]", "[TODO ...]"), an unbracketed "TODO:", or a note in a
 * meta description, alt attribute or JSON-LD string. Ordinary bracketed
 * citations such as "[1]" and ordinary UI copy such as "[Add to list]" or
 * "[Replace every 3 months]" pass.
 *
 * Usage: node scripts/validate-drafting-notes.mjs [dir]
 *
 * Non-enforced: not wired into the build or netlify.toml.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, "..");
const BUILD_ROOT = resolve(process.argv[2] || join(REPO_ROOT, "dist", "public"));

const MARKERS = [
  "Confirm",
  "Insert",
  "TBD",
  "TODOs?",
  "Add",
  "Verify",
  "Replace",
  "Placeholder",
  "Draft",
  "Your",
  "FIXME",
  "Editor(?=\\s*:)",
  "NEEDS\\s+SOURCE",
  "citation\\s+needed",
  "Company\\s+Name",
];
const BRACKETED_NOTE = `\\[\\s*(?:${MARKERS.join("|")})\\b[^\\]]*\\]`;
const UNBRACKETED_TODO = "\\bTODO\\s*:";
const DRAFTING_NOTE = new RegExp(`${BRACKETED_NOTE}|${UNBRACKETED_TODO}`, "gi");

// Product/UI copy that happens to start with an editorial verb but is not a
// drafting note.
const ORDINARY_COPY = [
  /^\[\s*add\s+to\s+(?:(?:my|your|the|shopping)\s+)?(?:list|cart|bag|basket|wishlist|wish\s+list|registry|favorites?|favourites?|compare|order)\s*\]$/i,
  /^\[\s*replace\s+(?:the\s+|your\s+)?(?:[a-z][a-z-]*\s+){0,2}every\s+(?:\d+(?:\s*(?:-|–|to)\s*\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:hours?|days?|weeks?|months?|years?)\s*[.!]?\s*\]$/i,
];

const SCRIPT_TAG = /<script\b((?:[^>"']|"[^"]*"|'[^']*')*)>([\s\S]*?)<\/script\s*>/gi;
const STYLE_TAG = /<style\b(?:[^>"']|"[^"]*"|'[^']*')*>[\s\S]*?<\/style\s*>/gi;
const TAG_PATTERN = /<[a-zA-Z](?:[^>"']|"[^"]*"|'[^']*')*>/g;

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = statSync(path);
    if (stat.isDirectory()) files.push(...walk(path));
    else if (/\.html?$/i.test(entry)) files.push(path);
  }
  return files;
}

function fromCodePointOrOriginal(codepoint, original) {
  if (
    !Number.isFinite(codepoint) ||
    codepoint < 0 ||
    codepoint > 0x10ffff ||
    (codepoint >= 0xd800 && codepoint <= 0xdfff)
  ) {
    return original;
  }
  try {
    return String.fromCodePoint(codepoint);
  } catch {
    return original;
  }
}

export function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) =>
      fromCodePointOrOriginal(parseInt(hex, 16), match),
    )
    .replace(/&#(\d+);/g, (match, dec) =>
      fromCodePointOrOriginal(parseInt(dec, 10), match),
    )
    .replace(/&lsqb;|&lbrack;/gi, "[")
    .replace(/&rsqb;|&rbrack;/gi, "]")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

export function visibleText(html) {
  return decodeEntities(
    html
      .replace(SCRIPT_TAG, " ")
      .replace(STYLE_TAG, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function getAttr(tag, attr) {
  const re = new RegExp(
    `(?:^|[\\s/])${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`,
    "i",
  );
  const match = re.exec(tag);
  if (!match) return null;
  return match[1] ?? match[2] ?? match[3] ?? "";
}

function isJsonLd(attrs) {
  const type = getAttr(attrs, "type");
  return type !== null && type.split(";")[0].trim().toLowerCase() === "application/ld+json";
}

function isDescriptionMeta(name, property) {
  for (const value of [name, property]) {
    if (value === null) continue;
    const normalized = decodeEntities(value).trim().toLowerCase();
    if (normalized === "description" || normalized.endsWith(":description")) return true;
  }
  return false;
}

function collectStrings(value, out) {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      collectStrings(key, out);
      collectStrings(item, out);
    }
  }
}

function jsonLdStrings(source) {
  try {
    const strings = [];
    collectStrings(JSON.parse(source), strings);
    return strings;
  } catch {
    // Malformed JSON-LD: still scan the raw source, decoding \uXXXX escapes
    // so a note split by escapes is not missed.
    return [
      source.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) =>
        String.fromCharCode(parseInt(hex, 16)),
      ),
    ];
  }
}

function isOrdinaryCopy(note) {
  return ORDINARY_COPY.some((pattern) => pattern.test(note));
}

function findNotesInText(text) {
  const notes = [];
  for (const match of text.matchAll(DRAFTING_NOTE)) {
    const note = match[0].replace(/\s+/g, " ").trim();
    if (!isOrdinaryCopy(note)) notes.push(note);
  }
  return notes;
}

export function findDraftingNotes(html) {
  const sources = [];
  const withoutComments = html.replace(/<!--[\s\S]*?-->/g, " ");

  const withoutScripts = withoutComments.replace(SCRIPT_TAG, (_, attrs, body) => {
    if (isJsonLd(attrs)) {
      for (const value of jsonLdStrings(body)) sources.push(decodeEntities(value));
    }
    return " ";
  });
  const markup = withoutScripts.replace(STYLE_TAG, " ");

  sources.push(
    decodeEntities(markup.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim(),
  );

  for (const match of markup.matchAll(TAG_PATTERN)) {
    const tag = match[0];
    const name = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(tag)?.[1]?.toLowerCase();
    if (name === "meta") {
      const content = getAttr(tag, "content");
      if (
        content !== null &&
        isDescriptionMeta(getAttr(tag, "name"), getAttr(tag, "property"))
      ) {
        sources.push(decodeEntities(content));
      }
    }
    const alt = getAttr(tag, "alt");
    if (alt !== null) sources.push(decodeEntities(alt));
  }

  return sources.flatMap(findNotesInText);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!existsSync(BUILD_ROOT)) {
    console.error(`Drafting Note Gate: scanned folder not found: ${BUILD_ROOT}`);
    process.exit(1);
  }
  if (!statSync(BUILD_ROOT).isDirectory()) {
    console.error(`Drafting Note Gate: scanned path is not a folder: ${BUILD_ROOT}`);
    process.exit(1);
  }

  const files = walk(BUILD_ROOT);
  if (files.length === 0) {
    console.error(`Drafting Note Gate: no HTML files found in scanned folder: ${BUILD_ROOT}`);
    process.exit(1);
  }

  const findings = [];
  for (const file of files) {
    for (const note of findDraftingNotes(readFileSync(file, "utf8"))) {
      findings.push({ file, note });
    }
  }

  console.log("Drafting Note Gate");
  console.log(`Directory scanned: ${BUILD_ROOT}`);
  console.log(`HTML files checked: ${files.length}`);
  console.log(`Drafting notes found: ${findings.length}`);
  for (const { file, note } of findings) {
    console.error(`  - ${file}: ${note}`);
  }
  process.exit(findings.length ? 1 : 0);
}
