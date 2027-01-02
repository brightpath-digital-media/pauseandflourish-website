#!/usr/bin/env node
/**
 * Tests for scripts/validate-content-claims.mjs (node only, no dependencies).
 */
import { spawnSync } from "child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATOR = join(__dirname, "validate-content-claims.mjs");

let failures = 0;
function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${message}`);
  }
}

function runValidator(dir, extraArgs = []) {
  const args = [VALIDATOR, ...extraArgs];
  if (dir) args.push(dir);
  return spawnSync(process.execPath, args, { encoding: "utf8" });
}

const root = mkdtempSync(join(tmpdir(), "content-claims-test-"));
function fixture(name, files) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  for (const [relative, content] of Object.entries(files)) {
    const path = join(dir, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

try {
  // Passing fixture: research-based wording, plus legitimate "tested"
  // compounds and excluded product/citation/generated files that must not
  // trip the gate.
  const passDir = fixture("pass", {
    "client/src/pages/Trust.tsx":
      `export default () => <p>Research-based reviews. Evidence-based guidance. Third-party tested extracts. Our editorial team scores each product.</p>;`,
    "client/src/lib/products.ts":
      `export const x = "Expert Tested and hands-on tested product copy";`,
    "client/src/lib/researchArticles.ts":
      `export const citation = "Expert review of clinical pharmacology. 2025.";`,
    "client/index.html":
      `<meta name="description" content="Research-based menopause product reviews" />`,
    "scripts/static-bodies.json": `{"a":"Expert review of clinical pharmacology","b":"not separately hands-on tested"}`,
    "client/public/sitemap.xml":
      `<?xml version="1.0" encoding="UTF-8"?><urlset><url><loc>https://pauseandflourish.com/research/clinically-proven-hot-flash-2026</loc></url><url><loc>https://pauseandflourish.com/research/top-rated-picks</loc></url><url><loc>https://pauseandflourish.com/research/verified-purchase-review</loc></url></urlset>`,
    "client/public/robots.txt": "User-agent: *\nAllow: /",
    "email-templates/welcome-emails.md": "New research-based reviews every Monday.",
    "scripts/prerender.mjs": "const d = `Research-based review of ${name}.`;",
    "client/src/pages/Instructions.tsx":
      `export default () => <p>Join 2 sections to get the newsletter. Guidance for people in early menopause.</p>;`,
    "email-templates/promo.md": "Join our community. Read our guide for readers in early peri.",
    "client/src/pages/Scrape.tsx":
      `const pattern = /([0-9.]+ out of 5 stars)/;`,
    "scripts/queue-template.mjs":
      `const placeholder = { price: "", priceDisplay: "", rating: 0, reviewCount: 0 };\nconst tiers = ["Under $15", "$15–$30", "$100+"];\nconst note = "See price on Amazon";`,
    "client/src/lib/priceHistory.ts":
      `export const priceHistoryData = {\n  B001ET76AI: {\n    asin: "B001ET76AI",\n    currentPrice: 38.0,\n    history: [\n      { date: "2025-01-15", price: 38.0 },\n      { date: "2025-02-01", price: 29.99 },\n    ],\n  },\n};\n// Seeded price history records for display charts.`,
  });
  const pass = runValidator(passDir);
  console.log("Passing fixture:");
  assert(pass.status === 0, `exits 0 (got ${pass.status})`);
  assert(/0 prohibited/.test(pass.stdout), "reports zero prohibited claims");
  assert(/14 files checked/.test(pass.stdout), "reports files checked");
  if (pass.status !== 0) console.error(pass.stderr);

  // Generated sitemap slugs are excluded by path, not by phrase: the same
  // prohibited slug in a scanned XML file must still fail.
  const sitemapOnlyDir = fixture("sitemap-not-excluded", {
    "client/public/other.xml":
      `<urlset><url><loc>https://pauseandflourish.com/research/clinically-proven-hot-flash-2026</loc></url></urlset>`,
  });
  const sitemapOnly = runValidator(sitemapOnlyDir);
  console.log("Sitemap exclusion is path-specific:");
  assert(sitemapOnly.status === 1, `exits 1 (got ${sitemapOnly.status})`);
  assert(sitemapOnly.stderr.includes("client/public/other.xml"), "flags the non-excluded XML file");
  assert(sitemapOnly.stderr.includes("clinically-proven"), "catches clinically-proven in a slug");
  if (sitemapOnly.status !== 1) console.error(sitemapOnly.stderr);

  // Failing fixture: each prohibited phrase family is caught with file path.
  const failDir = fixture("fail", {
    "client/src/pages/AllReviews.tsx": `export default () => <p>Expert Tested</p>;`,
    "client/src/pages/ProductReview.tsx": "const d = `Expert review of ${name}`;",
    "client/src/pages/StagePage.tsx": "const d = `Expert-reviewed products and guidance`;",
    "client/src/pages/Picks.tsx": `const t = "Expert picks for midlife";`,
    "client/src/pages/Tested.tsx": `const t = "We tested every product";`,
    "client/src/pages/Home.tsx": `const t = "Hands-on tested";`,
    "client/src/pages/Methodology.tsx": `const t = "Clinically proven and verified purchase reviews";`,
    "client/src/pages/Rankings.tsx": `const t = "Our #1 rated and top rated supplement";`,
    "client/src/pages/Reviews.tsx": `const t = "based on verified purchasers";`,
    "client/index.html": `<meta content="We've tested every supplement" />`,
    "client/public/404.html": `<p>Tested & recommended by our team</p>`,
    "email-templates/welcome-emails.md": "reviews — tested, researched, and honestly rated",
    "scripts/prerender.mjs": `const t = "Tested by our team";`,
    "client/src/pages/Join.tsx": `const t = "Join thousands of women today";`,
    "client/src/pages/Trust.tsx": `const t = "Trusted by millions of readers";`,
    "client/src/pages/Count.tsx": `const t = "Join 10,000 people";`,
    "client/src/pages/Vague.tsx": `const t = "Trusted by a number of people";`,
    "email-templates/digest.md": "The #1 supplement we recommend for sleep disruption.",
    "scripts/weekly-update.mjs":
      `const product = {\n  price: 24.97, priceDisplay: "$24.97",\n  rating: 4.3, reviewCount: 14200,\n};\nconst copy = "With 14,200+ Amazon reviews averaging 4.3 stars. At $24.97 it is a staple.";`,
    "client/src/pages/Quoted.tsx":
      `const product = { "price": 29.99, "priceDisplay": "$29.99", "rating": 4.3, "reviewCount": 5200 };`,
    "scripts/fallback-defaults.mjs":
      `const price = aiContent.price || "$29.99";\nconst product = { price: item.price || 29.99, rating: item.rating || 4.2, reviewCount: item.reviewCount || 1000 };`,
    "scripts/nullish-defaults.mjs":
      `const price = aiContent.price ?? "$29.99";\nconst product = { price: item.price ?? 29.99, priceDisplay: item.priceDisplay ?? "$29.99", rating: item.rating ?? 4.2, reviewCount: item.reviewCount ?? 1000 };`,
  });
  const fail = runValidator(failDir);
  console.log("Failing fixture:");
  assert(fail.status === 1, `exits 1 (got ${fail.status})`);
  assert(/Content claim gate failed/.test(fail.stderr), "prints the gate failure header");
  assert(fail.stderr.includes("client/src/pages/AllReviews.tsx:1") && fail.stderr.includes("Expert Tested"), "catches Expert Tested");
  assert(fail.stderr.includes("ProductReview.tsx") && fail.stderr.includes("Expert review"), "catches Expert review of");
  assert(fail.stderr.includes("StagePage.tsx") && fail.stderr.includes("Expert-reviewed"), "catches Expert-reviewed");
  assert(fail.stderr.includes("Picks.tsx") && fail.stderr.includes("Expert picks"), "catches Expert picks");
  assert(fail.stderr.includes("Tested.tsx") && fail.stderr.includes("We tested"), "catches We tested");
  assert(fail.stderr.includes("Home.tsx") && fail.stderr.includes("Hands-on tested"), "catches Hands-on tested");
  assert(fail.stderr.includes("Methodology.tsx") && fail.stderr.includes("Clinically proven"), "catches Clinically proven");
  assert(fail.stderr.includes("Methodology.tsx") && fail.stderr.includes("verified purchase"), "catches verified purchase");
  assert(fail.stderr.includes("Rankings.tsx") && fail.stderr.includes("#1 rated"), "catches #1 rated");
  assert(fail.stderr.includes("Rankings.tsx") && fail.stderr.includes("top rated"), "catches top rated");
  assert(fail.stderr.includes("Reviews.tsx") && fail.stderr.includes("verified purchasers"), "catches verified purchasers");
  assert(fail.stderr.includes("client/index.html") && fail.stderr.includes("We've tested"), "catches We've tested");
  assert(fail.stderr.includes("client/public/404.html"), "catches Tested & recommended in static HTML");
  assert(fail.stderr.includes("welcome-emails.md") && fail.stderr.includes("tested, researched"), "catches tested, researched");
  assert(fail.stderr.includes("scripts/prerender.mjs") && fail.stderr.includes("Tested by our team"), "catches Tested by our team");
  assert(fail.stderr.includes("Join.tsx:1") && fail.stderr.includes("Join thousands of women"), "catches Join thousands of women");
  assert(fail.stderr.includes("Trust.tsx:1") && fail.stderr.includes("Trusted by millions of readers"), "catches Trusted by millions of readers");
  assert(fail.stderr.includes("Count.tsx:1") && fail.stderr.includes("Join 10,000 people"), "catches Join 10,000 people");
  assert(fail.stderr.includes("Vague.tsx:1") && fail.stderr.includes("Trusted by a number of people"), "catches Trusted by a number of people");
  assert(fail.stderr.includes("digest.md") && fail.stderr.includes("#1 supplement we recommend"), "catches #1 ... recommend");
  assert(fail.stderr.includes("weekly-update.mjs:2") && fail.stderr.includes("price: 24.97"), "catches hard-coded price field");
  assert(fail.stderr.includes("priceDisplay: \"$24.97\"") && fail.stderr.includes("hard-coded price display field"), "catches hard-coded priceDisplay field");
  assert(fail.stderr.includes("rating: 4.3") && fail.stderr.includes("hard-coded star-rating field"), "catches hard-coded rating field");
  assert(fail.stderr.includes("reviewCount: 14200") && fail.stderr.includes("hard-coded review-count field"), "catches hard-coded reviewCount field");
  assert(fail.stderr.includes("14,200+ Amazon reviews") && fail.stderr.includes("hard-coded review-count claim"), "catches hard-coded review-count claim");
  assert(fail.stderr.includes("4.3 stars") && fail.stderr.includes("hard-coded star-rating claim"), "catches hard-coded star-rating claim");
  assert(fail.stderr.includes("At $24.97") && fail.stderr.includes("hard-coded price claim"), "catches hard-coded price claim");
  assert(fail.stderr.includes('"price": 29.99') && fail.stderr.includes("hard-coded price field"), "catches quoted price key");
  assert(fail.stderr.includes('"priceDisplay": "$29.99"') && fail.stderr.includes("hard-coded price display field"), "catches quoted priceDisplay key");
  assert(fail.stderr.includes('"rating": 4.3') && fail.stderr.includes("hard-coded star-rating field"), "catches quoted rating key");
  assert(fail.stderr.includes('"reviewCount": 5200') && fail.stderr.includes("hard-coded review-count field"), "catches quoted reviewCount key");
  assert(fail.stderr.includes('|| "$29.99"') && fail.stderr.includes("hard-coded price default"), "catches string fallback price default");
  assert(fail.stderr.includes("price: item.price || 29.99") && fail.stderr.includes("hard-coded price field"), "catches numeric fallback price default");
  assert(fail.stderr.includes("rating: item.rating || 4.2") && fail.stderr.includes("hard-coded star-rating field"), "catches numeric fallback rating default");
  assert(fail.stderr.includes("reviewCount: item.reviewCount || 1000") && fail.stderr.includes("hard-coded review-count field"), "catches numeric fallback review-count default");
  assert(fail.stderr.includes('?? "$29.99"') && fail.stderr.includes("hard-coded price default"), "catches nullish string fallback price default");
  assert(fail.stderr.includes("price: item.price ?? 29.99") && fail.stderr.includes("hard-coded price field"), "catches numeric nullish fallback price default");
  assert(fail.stderr.includes('priceDisplay: item.priceDisplay ?? "$29.99"') && fail.stderr.includes("hard-coded price display field"), "catches nullish fallback priceDisplay default");
  assert(fail.stderr.includes("rating: item.rating ?? 4.2") && fail.stderr.includes("hard-coded star-rating field"), "catches numeric nullish fallback rating default");
  assert(fail.stderr.includes("reviewCount: item.reviewCount ?? 1000") && fail.stderr.includes("hard-coded review-count field"), "catches numeric nullish fallback review-count default");
  if (fail.status !== 1) console.error(fail.stderr);

  // priceHistory.ts skips only the price rules; copy-claim rules still apply.
  const priceHistoryCopyDir = fixture("price-history-copy", {
    "client/src/lib/priceHistory.ts":
      `// Clinically proven savings and expert-tested picks.\nexport const priceHistoryData = { B001ET76AI: { price: 38.0 } };`,
  });
  const priceHistoryCopy = runValidator(priceHistoryCopyDir);
  console.log("priceHistory.ts copy rules:");
  assert(priceHistoryCopy.status === 1, `exits 1 (got ${priceHistoryCopy.status})`);
  assert(priceHistoryCopy.stderr.includes("Clinically proven"), "catches copy claim in priceHistory.ts");
  assert(priceHistoryCopy.stderr.includes("expert-tested"), "catches expert-tested claim in priceHistory.ts");
  assert(!priceHistoryCopy.stderr.includes("hard-coded price field"), "still skips price rules for priceHistory.ts");
  if (priceHistoryCopy.status !== 1) console.error(priceHistoryCopy.stderr);

  // Built output (dist/public) is scanned for clinical efficacy claims.
  console.log("Built output:");
  const builtPassDir = fixture("built-pass", {
    "dist/public/index.html":
      `<!doctype html><html><body><h1>Research-based menopause reviews</h1></body></html>`,
  });
  const builtPass = runValidator(builtPassDir);
  assert(builtPass.status === 0, `clean built output exits 0 (got ${builtPass.status})`);
  assert(/1 built files checked/.test(builtPass.stdout), "reports built files checked");
  if (builtPass.status !== 0) console.error(builtPass.stderr);

  const builtOldDir = fixture("built-old", {
    "dist/public/index.html":
      `<!doctype html><html><body><p>This is clinically\nproven relief.</p></body></html>`,
  });
  const builtOld = runValidator(builtOldDir);
  assert(builtOld.status === 1, `old built wording exits 1 (got ${builtOld.status})`);
  assert(builtOld.stderr.includes("dist/public/index.html"), "flags the built file");
  assert(/clinically\s+proven/.test(builtOld.stderr), "catches phrasing split across lines");
  if (builtOld.status !== 1) console.error(builtOld.stderr);

  const builtCitationDir = fixture("built-citation", {
    "dist/public/research/study.html":
      `<!doctype html><html><head><title>Clinically proven hot flash relief | Journal</title></head><body><nav>Clinically proven</nav><h1>Clinically proven hot flash relief</h1><p>Citation</p><p>Smith J. Clinically proven hot flash relief. J Menopause. 2025. doi:10.1000/abc</p><p>Summary of the study.</p></body></html>`,
  });
  const builtCitation = runValidator(builtCitationDir);
  assert(builtCitation.status === 0, `citation title in built output is ignored (got ${builtCitation.status})`);
  assert(/1 built files checked/.test(builtCitation.stdout), "still checks the citation page file");
  if (builtCitation.status !== 0) console.error(builtCitation.stderr);

  // Research takeaways are site copy and must be scanned; only journal
  // citation titles (headline / citation) are exempt.
  const builtTakeawayDir = fixture("built-takeaway", {
    "client/src/lib/researchArticles.ts":
      `export const researchArticles = [{ headline: "Clinically proven hot flash relief", citation: "Smith J. Clinically proven hot flash relief. J Menopause. 2025.", takeaway: "This is clinically proven relief for hot flashes." }];`,
    "dist/public/research/study.html":
      `<!doctype html><html><head><title>Clinically proven hot flash relief</title></head><body><h1>Clinically proven hot flash relief</h1><p>This is clinically proven relief for hot flashes.</p><p>Citation</p><p>Smith J. Clinically proven hot flash relief. J Menopause. 2025.</p></body></html>`,
  });
  const builtTakeaway = runValidator(builtTakeawayDir);
  console.log("Research takeaways are scanned:");
  assert(builtTakeaway.status === 1, `takeaway clinical claim exits 1 (got ${builtTakeaway.status})`);
  assert(builtTakeaway.stderr.includes("dist/public/research/study.html"), "flags the built research page");
  assert(builtTakeaway.stderr.includes("clinically proven"), "catches clinically-proven in takeaway text");
  if (builtTakeaway.status !== 1) console.error(builtTakeaway.stderr);

  const builtCitationExemptDir = fixture("built-citation-exempt", {
    "client/src/lib/researchArticles.ts":
      `export const researchArticles = [{ headline: "Clinically proven hot flash relief", citation: "Smith J. Clinically proven hot flash relief. J Menopause. 2025.", takeaway: "This study looked at hot flashes." }];`,
    "dist/public/research/study.html":
      `<!doctype html><html><head><title>Clinically proven hot flash relief</title></head><body><h1>Clinically proven hot flash relief</h1><p>This study looked at hot flashes.</p><p>Citation</p><p>Smith J. Clinically proven hot flash relief. J Menopause. 2025.</p></body></html>`,
  });
  const builtCitationExempt = runValidator(builtCitationExemptDir);
  console.log("Journal citation titles remain exempt:");
  assert(builtCitationExempt.status === 0, `citation title exits 0 (got ${builtCitationExempt.status})`);
  if (builtCitationExempt.status !== 0) console.error(builtCitationExempt.stderr);

  // --require-built fails closed when the built directory is missing or empty.
  console.log("Required built output:");
  const noBuiltDir = fixture("no-built", {
    "client/src/pages/Trust.tsx": `export default () => <p>Research-based reviews</p>;`,
  });
  const noBuilt = runValidator(noBuiltDir, ["--require-built"]);
  assert(noBuilt.status === 1, `missing dist/public exits 1 (got ${noBuilt.status})`);
  assert(/built output directory not found/.test(noBuilt.stderr), "names the missing built directory");
  if (noBuilt.status !== 1) console.error(noBuilt.stderr);

  const emptyBuiltDir = fixture("empty-built", {
    "dist/public/.keep": "",
  });
  const emptyBuilt = runValidator(emptyBuiltDir, ["--require-built"]);
  assert(emptyBuilt.status === 1, `empty dist/public exits 1 (got ${emptyBuilt.status})`);
  assert(/no built files found/.test(emptyBuilt.stderr), "reports no built files");
  if (emptyBuilt.status !== 1) console.error(emptyBuilt.stderr);

  // Missing scanned folder.
  console.log("Missing folder:");
  const missingPath = join(root, "does-not-exist");
  const missing = runValidator(missingPath);
  assert(missing.status === 1, `exits 1 (got ${missing.status})`);
  assert(/not found/i.test(missing.stderr), "prints a clear not-found message");
  assert(missing.stderr.includes(missingPath), "names the missing folder");

  // Repository itself must pass.
  console.log("Repository scan:");
  const repo = runValidator();
  assert(repo.status === 0, `repo exits 0 (got ${repo.status})`);
  if (repo.status !== 0) console.error(repo.stderr);
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`\n${failures} content-claims validator test assertion(s) failed.`);
  process.exit(1);
}
console.log("\nAll content-claims validator tests passed.");
