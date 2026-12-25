#!/usr/bin/env node
/**
 * Validate that built HTML has no editorial drafting notes in its visible text.
 *
 * Scans HTML files under a build directory (default: dist/public), strips
 * script and style contents, tags and attributes, and fails if any remaining
 * visible text contains a bracketed note that starts with an editorial verb or
 * marker (e.g. "[Confirm ...]", "[TODO ...]"). Ordinary bracketed citations
 * such as "[1]" pass.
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

const MARKERS = ["Confirm", "Insert", "TBD", "TODO", "Add", "Verify", "Replace", "Placeholder", "Draft", "Your"];
const BRACKETED_NOTE = new RegExp(`\\[\\s*(?:${MARKERS.join("|")})\\b[^\\]]*\\]`, "gi");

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

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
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
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]*>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function findDraftingNotes(html) {
  const text = visibleText(html);
  return [...text.matchAll(BRACKETED_NOTE)].map((match) => match[0].replace(/\s+/g, " "));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!existsSync(BUILD_ROOT) || !statSync(BUILD_ROOT).isDirectory()) {
    console.error(`Drafting Note Gate: build directory not found: ${BUILD_ROOT}`);
    process.exit(1);
  }

  const files = walk(BUILD_ROOT);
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
