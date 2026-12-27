#!/usr/bin/env node
/**
 * Validate that built HTML has no editorial drafting notes in its visible text,
 * meta descriptions, alt text or JSON-LD strings.
 *
 * Scans HTML files under a build directory (default: dist/public), strips
 * script, style, noscript, iframe and xmp contents and tags, and fails if any
 * remaining visible text
 * contains a bracketed note that starts with an editorial verb or marker
 * (e.g. "[Confirm ...]", "[TODO ...]"), an unbracketed "TODO:", or a note in a
 * meta description, alt attribute or JSON-LD string. Ordinary bracketed
 * citations such as "[1]" and ordinary UI copy such as "[Add to list]" or
 * "[Replace every 3 months]" pass.
 *
 * Usage: node scripts/validate-drafting-notes.mjs [dir]
 *
 * Enforced: wired into the npm build script after the rendered-Amazon-anchors
 * validator, scanning the default dist/public output (netlify.toml runs `pnpm build`).
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "fs";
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
  /^\[\s*your\s+privacy\s+choices\s*\]$/i,
];

// Elements whose contents are not rendered as visible page text: raw-text
// elements whose body is fallback/script data rather than markup.
const HIDDEN_RAW_TEXT_ELEMENTS = new Set(["noscript", "iframe", "xmp"]);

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

function findTagEnd(html, start) {
  let quote = null;
  for (let i = start + 1; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

// Find the closing tag for a raw-text/RCDATA element the way a browser does:
// the element ends at the first `</script`, `</style`, `</textarea` or
// `</title` followed by whitespace, `/` or `>`, regardless of whether that
// sequence appears inside JS/CSS strings, template literals or comments. The
// closing tag then runs through its terminating `>`.
function findRawTextClose(html, start, tagName) {
  const closeOpen = new RegExp(`</${tagName}(?=[\\t\\n\\f\\r />])`, "gi");
  closeOpen.lastIndex = start;
  const match = closeOpen.exec(html);
  if (!match) return null;
  const tagEnd = findTagEnd(html, match.index);
  if (tagEnd === -1) return null;
  return { start: match.index, end: tagEnd + 1 };
}

// Walk HTML in document order so comments, tags, and raw-text elements are
// handled in the order the browser sees them. HTML comments are only removed
// outside script/style blocks; script and style contents are skipped except
// for JSON-LD bodies, which are returned separately for scanning.
function scanHtml(html) {
  const textParts = [];
  const tags = [];
  const jsonLdBodies = [];
  let i = 0;
  let svgDepth = 0;
  let mathDepth = 0;
  while (i < html.length) {
    const lt = html.indexOf("<", i);
    if (lt === -1) {
      textParts.push(html.slice(i));
      break;
    }
    if (lt > i) textParts.push(html.slice(i, lt));

    if (html.startsWith("<!--", lt)) {
      if (html[lt + 4] === ">") {
        i = lt + 5;
      } else if (html.startsWith("<!--->", lt)) {
        i = lt + 6;
      } else {
        const end = html.indexOf("-->", lt + 4);
        const bangEnd = html.indexOf("--!>", lt + 4);
        if (end === -1 && bangEnd === -1) {
          i = html.length;
        } else if (bangEnd !== -1 && (end === -1 || bangEnd < end)) {
          i = bangEnd + 4;
        } else {
          i = end + 3;
        }
      }
      continue;
    }

    const next = html[lt + 1] || "";
    if (!(next === "/" || next === "!" || next === "?" || /[a-zA-Z]/.test(next))) {
      textParts.push("<");
      i = lt + 1;
      continue;
    }

    const end = findTagEnd(html, lt);
    if (end === -1) {
      textParts.push(html.slice(lt));
      break;
    }
    const tag = html.slice(lt, end + 1);
    const closeName = /^<\/([a-zA-Z][a-zA-Z0-9:-]*)/.exec(tag)?.[1]?.toLowerCase();
    if (closeName) {
      if (closeName === "svg" && svgDepth > 0) svgDepth -= 1;
      if (closeName === "math" && mathDepth > 0) mathDepth -= 1;
      i = end + 1;
      continue;
    }
    const name = /^<([a-zA-Z][a-zA-Z0-9:-]*)/.exec(tag)?.[1]?.toLowerCase();
    const selfClosing = /\/>$/.test(tag);
    const inForeignContent = svgDepth > 0 || mathDepth > 0;

    // Inside SVG or MathML (foreign content), a self-closed element such as
    // <script .../>, <style .../>, <iframe .../>, <noscript .../> or
    // <xmp .../> ends immediately and does not swallow the markup that
    // follows it.
    if (
      inForeignContent &&
      selfClosing &&
      (name === "script" || name === "style" || HIDDEN_RAW_TEXT_ELEMENTS.has(name))
    ) {
      i = end + 1;
      continue;
    }

    if (HIDDEN_RAW_TEXT_ELEMENTS.has(name)) {
      // These elements hold fallback/raw data, not visible text. Their body
      // runs to the matching end tag; an unclosed one hides the rest of the
      // document, as it does in a browser.
      const close = findRawTextClose(html, end + 1, name);
      i = close ? close.end : html.length;
      continue;
    }

    if (name === "svg" && !selfClosing) svgDepth += 1;
    if (name === "math" && !selfClosing) mathDepth += 1;

    if (name === "script" || name === "style") {
      const bodyStart = end + 1;
      const close = findRawTextClose(html, bodyStart, name);
      if (close) {
        if (name === "script" && isJsonLd(tag)) {
          const body = html.slice(bodyStart, close.start);
          for (const value of jsonLdStrings(body)) {
            jsonLdBodies.push(decodeEntities(value));
          }
        }
        i = close.end;
      } else {
        // No closing tag at all: match the old tag-stripping behavior and
        // treat the opening tag as markup while still scanning the body.
        i = bodyStart;
      }
      continue;
    }

    if (name === "textarea" || name === "title") {
      // RCDATA elements: `<!--` inside them is text, not an HTML comment, and
      // the element ends at its matching end tag (with the same trailing
      // whitespace, `/` or `>` rule as raw-text elements).
      const bodyStart = end + 1;
      const close = findRawTextClose(html, bodyStart, name);
      if (close) {
        textParts.push(html.slice(bodyStart, close.start));
        i = close.end;
      } else {
        i = bodyStart;
      }
      continue;
    }

    if (name) tags.push(tag);
    i = end + 1;
  }
  return { text: textParts.join(" "), tags, jsonLdBodies };
}

export function visibleText(html) {
  return decodeEntities(scanHtml(html).text).replace(/\s+/g, " ").trim();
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
  const { text, tags, jsonLdBodies } = scanHtml(html);
  const sources = [...jsonLdBodies];
  sources.push(decodeEntities(text).replace(/\s+/g, " ").trim());

  for (const tag of tags) {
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

function isMainModule() {
  if (!process.argv[1]) return false;
  const selfPath = fileURLToPath(import.meta.url);
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(selfPath);
  } catch {
    return resolve(process.argv[1]) === selfPath;
  }
}

if (isMainModule()) {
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
