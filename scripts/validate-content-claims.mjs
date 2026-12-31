#!/usr/bin/env node
/**
 * Blocks builds if public copy makes claims the repository cannot support.
 *
 * PauseAndFlourish does not do hands-on or expert testing of products, and it
 * does not publish efficacy, ranking, or verified-purchase claims. Reviews are
 * research-based. This validator scans the source copy, static HTML/meta,
 * email templates and build scripts for phrases such as "Expert Tested",
 * "we tested", "hands-on tested", "Tested & recommended", "Expert reviews" or
 * "Expert picks", "clinically proven", "#1 rated", "top-rated",
 * "verified purchase" / "verified purchasers", audience-size claims such as
 * "Join thousands of women" or "Trusted by millions of readers", "#1 ...
 * recommend" ranking claims, and hard-coded Amazon price, star-rating or
 * review-count values/claims (e.g. `rating: 4.3`, `reviewCount: 14200`,
 * `"price": 29.99`, `priceDisplay: "$24.97"`, `|| "$29.99"`,
 * "4.3 stars", "14,200+ Amazon reviews", "At $24.97"). Empty/zero catalog
 * placeholders (`price: ""`, `rating: 0`, `reviewCount: 0`) and UI
 * price-filter labels are allowed.
 *
 * Product catalog data (client/src/lib/products.ts, scripts/site-data.json) and
 * research citation records
 * (client/src/lib/researchArticles.ts, which contain journal names such as
 * "Expert review of clinical pharmacology") are out of scope and skipped, as
 * are generated build artifacts whose slugs come from catalog/research data.
 * Seeded price history records (client/src/lib/priceHistory.ts) skip only the
 * price rules; the copy-claim rules still apply to that file.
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
  { label: "clinically-proven claim", pattern: /\bclinically[-\s]+proven\b/gi },
  { label: "number-one-rated claim", pattern: /#\s*1[-\s]?rated\b/gi },
  { label: "top-rated claim", pattern: /\btop[-\s]?rated\b/gi },
  { label: "verified-purchase claim", pattern: /\bverified[\s-]+(?:amazon[\s-]+)?purchas(?:e|es|er|ers)\b/gi },
  {
    label: "audience-size claim",
    pattern:
      /\b(?:join(?:ed)?|trusted\s+by)(?:\s+(?:the|over|more\s+than))?\s+(?:thousands|millions|a\s+number|\d[\d,.]*\+?)(?:\s+of)?\s+(?:women|readers|people)\b/gi,
  },
  { label: "number-one recommendation claim", pattern: /#\s*1\b[^.!?\n]{0,80}?\brecommend\w*/gi },
  { label: "hard-coded star-rating field", pattern: /["']?\b(?:rating|ratingValue)["']?\s*:\s*(?:[^,;\n{}]*?\|\|\s*)?["']?\s*[1-5](?:\.\d+)?\b/g },
  { label: "hard-coded review-count field", pattern: /["']?\b(?:reviewCount|reviewTotal|ratingsCount)["']?\s*:\s*(?:[^,;\n{}]*?\|\|\s*)?["']?\s*[1-9][\d,]*\b/g },
  { label: "hard-coded price field", pattern: /["']?\bprice["']?\s*:\s*(?:[^,;\n{}]*?\|\|\s*)?(?:["']\s*\$)?\s*[1-9]\d*(?:\.\d+)?\b/g },
  { label: "hard-coded price display field", pattern: /["']?\bpriceDisplay["']?\s*:\s*(?:[^,;\n{}]*?\|\|\s*)?["']\s*\$?\s*[1-9]\d*(?:\.\d+)?/g },
  { label: "hard-coded price default", pattern: /\|\|\s*["']\s*\$\s*[1-9]\d*(?:\.\d{1,2})?/g },
  { label: "hard-coded star-rating claim", pattern: /(?<!of\s)\b[1-5](?:\.\d)?[-\s]?stars?\b/gi },
  { label: "hard-coded review-count claim", pattern: /\b\d[\d,]*\+?\s+(?:Amazon\s+|customer\s+)?(?:reviews?|ratings?)\b/gi },
  {
    label: "hard-coded price claim",
    pattern:
      /(?:\bat|\bpriced?\s+at|\bcosts?\b|\bfor|\binvestment(?:\s+of)?)\s+\$[1-9]\d*(?:\.\d{2})?\b|\$[1-9]\d*(?:\.\d{2})?\s+(?:investment|price|per\b|each\b)/gi,
  },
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
  "client/public/sitemap.xml", // generated by scripts/generate-sitemap.mjs from research article titles and product slugs
  "scripts/site-data.json", // exported product catalog mirror
  "scripts/static-bodies.json", // generated by the Netlify build from client/src and product data; holds journal titles and "not hands-on tested" notes
  "scripts/validate-content-claims.mjs", // this validator
  "scripts/test-validate-content-claims.mjs", // fixture strings for this validator
  "scripts/test-weekly-update.mjs", // fixture strings for the weekly update test
]);

// Seeded historical price records (catalog price data, not editorial copy).
// Only the hard-coded price rules are skipped for this file; copy-claim rules
// (testing, expert, clinically-proven, etc.) still apply.
const PRICE_DATA_FILES = new Set([
  "client/src/lib/priceHistory.ts",
]);

// Catalog generator scripts embed existing product copy, like products.ts. They
// stay subject to the testing/expert rules and skip only the catalog-copy rule.
const CATALOG_SCRIPTS = new Set([
  "scripts/apply_june29_update.py",
  "scripts/fix_product_fields.py",
]);

// One-off patch scripts that only inject catalog records into products.ts.
// They stay subject to the copy rules, but skip the hard-coded price/rating/
// review-count rules for the same reason products.ts itself is excluded.
const CATALOG_DATA_SCRIPTS = new Set([
  "scripts/apply_june29_final.py",
  "scripts/apply_june29_update.py",
  "scripts/apply_june29_update_pt2.py",
  "scripts/apply_weekly_catalog_update.py",
  "scripts/fix_product_fields.py",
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
      if (label === "clinically-proven claim" && CATALOG_SCRIPTS.has(relativePath)) continue;
      if (label.startsWith("hard-coded price") && PRICE_DATA_FILES.has(relativePath)) continue;
      if (label.startsWith("hard-coded ") && CATALOG_DATA_SCRIPTS.has(relativePath)) continue;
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
    `Content claim gate failed: ${findings.length} prohibited claim(s) in ${offendingFiles.size} file(s).`,
  );
  for (const finding of findings) {
    console.error(
      `- ${finding.file}:${finding.line}:${finding.column} "${finding.phrase}" (${finding.label})`,
    );
  }
  console.error(
    "Reviews are research-based. Do not use testing, expert, clinically-proven, ranking, audience-size, verified-purchase, or hard-coded price/rating/review-count claims.",
  );
  process.exit(1);
}

console.log(
  `Content claims check passed: ${uniqueFiles.length} files checked, 0 prohibited claims.`,
);
