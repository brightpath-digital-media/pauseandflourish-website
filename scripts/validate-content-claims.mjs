#!/usr/bin/env node
/**
 * Blocks builds if public copy claims that PauseAndFlourish performs hands-on
 * or expert product testing.
 *
 * PauseAndFlourish does not do hands-on or expert testing of products; reviews
 * are research-based. This validator scans the source copy, static HTML/meta,
 * email templates and build scripts for phrases such as "Expert Tested",
 * "we tested", "hands-on tested", "Tested & recommended", and "Expert reviews"
 * or "Expert picks".
 *
 * Product catalog data (client/src/lib/products.ts, scripts/site-data.json) and
 * research citation records (client/src/lib/researchArticles.ts, which contain
 * journal names such as "Expert review of clinical pharmacology") are out of
 * scope and skipped.
 *
 * Usage: node scripts/validate-content-claims.mjs [root]
 *
 * Wired into the build through package.json "build" (which runs inside the
 * netlify.toml build command), alongside validate-rendered-amazon-anchors.mjs.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "fs";
import { dirname, extname, join, relative, resolve, sep } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(process.argv[2] || join(__dirname, ".."));

const PROHIBITED_PATTERNS = [
  { label: "expert-tested claim", pattern: /\bexpert[-\s]?tested\b/gi },
  { label: "we-tested claim", pattern: /\bwe(?:['’]ve|\s+have)?(?:\s+personally)?\s+tested\b/gi },
  { label: "hands-on testing claim", pattern: /\bhands[-\s]?on[-\s]?(?:test(?:ed|ing)?|review(?:ed)?|evaluation)\b/gi },
  { label: "tested-and-recommended claim", pattern: /\btested\s*(?:&|and|,)\s*(?:recommended|researched)\b/gi },
  { label: "expert review/pick claim", pattern: /\bexpert[-\s]?(?:reviewed|reviews?|picks?|recommendations?|picked|approved|curated|vetted)\b/gi },
  { label: "expert menopause/evidence claim", pattern: /\bexpert\s+(?:head-to-head\s+)?(?:menopause|perimenopause|product|evidence-based)\b/gi },
  { label: "expert, evidence-based claim", pattern: /\bexpert,\s*evidence-based\b/gi },
  { label: "tested-by-our-team claim", pattern: /\btested\s+by\s+(?:our|the)\s+(?:team|editors?|experts?|staff|testers?)\b/gi },
  { label: "our-testers claim", pattern: /\b(?:our|the)\s+(?:testers?|testing\s+team)\b/gi },
  { label: "in-house testing claim", pattern: /\bin[-\s]?house\s+(?:test(?:ed|ing)?|review(?:ed)?)\b/gi },
];

const TARGETS = [
  { path: "client/src", extensions: [".ts", ".tsx", ".js", ".jsx", ".html", ".css", ".json"] },
  { path: "client/index.html", extensions: [".html"] },
  { path: "client/public", extensions: [".html", ".txt", ".xml", ".json", ".md", ".js"] },
  { path: "email-templates", extensions: [".md", ".html", ".txt", ".json"] },
  { path: "scripts", extensions: [".mjs", ".js", ".ts", ".tsx", ".md", ".json", ".py"] },
];

// Paths are relative to ROOT. Keep this list small and explain every entry.
const EXCLUDED = new Set([
  "client/src/lib/products.ts", // product catalog data (Do not edit via this gate)
  "client/src/lib/researchArticles.ts", // journal citations, e.g. "Expert review of clinical pharmacology"
  "scripts/site-data.json", // exported product catalog mirror
  "scripts/validate-content-claims.mjs", // this validator
  "scripts/test-validate-content-claims.mjs", // fixture strings for this validator
]);

const toPosix = (value) => value.split(sep).join("/");

function collectFiles(absPath, extensions, out) {
  if (!existsSync(absPath)) return;
  const stats = statSync(absPath);
  if (stats.isFile()) {
    if (extensions.includes(extname(absPath).toLowerCase())) out.push(absPath);
    return;
  }
  if (!stats.isDirectory()) return;
  for (const entry of readdirSync(absPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".git") continue;
    collectFiles(join(absPath, entry.name), extensions, out);
  }
}

function findClaims(relativePath, source) {
  const findings = [];
  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    for (const { label, pattern } of PROHIBITED_PATTERNS) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(line)) !== null) {
        findings.push({
          file: relativePath,
          line: index + 1,
          column: match.index + 1,
          phrase: match[0],
          label,
        });
        if (match[0].length === 0) pattern.lastIndex += 1;
      }
    }
  }
  return findings;
}

if (!existsSync(ROOT) || !statSync(ROOT).isDirectory()) {
  console.error(`Content claims check failed: directory not found: ${ROOT}`);
  process.exit(1);
}

const files = [];
for (const target of TARGETS) {
  collectFiles(join(ROOT, target.path), target.extensions, files);
}

const uniqueFiles = [...new Set(files)].sort();
const findings = [];
for (const file of uniqueFiles) {
  const relativePath = toPosix(relative(ROOT, file));
  if (EXCLUDED.has(relativePath)) continue;
  const source = readFileSync(file, "utf8");
  findings.push(...findClaims(relativePath, source));
}

if (findings.length > 0) {
  const offendingFiles = new Set(findings.map((finding) => finding.file));
  console.error(
    `Content claim gate failed: ${findings.length} prohibited testing/expert claim(s) in ${offendingFiles.size} file(s).`,
  );
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line}:${finding.column} "${finding.phrase}" (${finding.label})`,
    );
  }
  console.error(
    "PauseAndFlourish does not do hands-on or expert product testing. Use research-based wording.",
  );
  process.exit(1);
}

console.log(
  `Content claims check passed: ${uniqueFiles.length} files checked, 0 prohibited testing/expert claims.`,
);
