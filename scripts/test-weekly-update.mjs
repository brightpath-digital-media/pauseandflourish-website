#!/usr/bin/env node
/**
 * Tests for scripts/weekly-update.mjs (node only, no dependencies).
 *
 * The pre-written weekly queue must not hard-code Amazon prices, star ratings
 * or review counts, and generated product entries must emit the empty/zero
 * placeholders that the Product type and rendering code expect.
 */
import { spawnSync } from "child_process";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { findGeneratedContentClaims } from "./content-claims.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(__dirname, "weekly-update.mjs");
const source = readFileSync(SCRIPT, "utf8");
const GENERATOR_SOURCE = readFileSync(join(__dirname, "generate-weekly-content.mjs"), "utf8");

let failures = 0;
function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${message}`);
  }
}

const queueStart = source.indexOf("const weeklyProducts = [");
const queueEnd = source.indexOf("// PRE-WRITTEN COMPARISON QUEUE");
const queue = source.slice(queueStart, queueEnd);
const generator = source.slice(queueEnd);

console.log("Weekly product queue:");
assert(queueStart !== -1 && queueEnd > queueStart, "queue section found");
assert((queue.match(/\bprice\s*:/g) || []).length === 0, "no hard-coded price fields");
assert((queue.match(/\bpriceDisplay\s*:/g) || []).length === 0, "no hard-coded priceDisplay fields");
assert((queue.match(/\brating\s*:/g) || []).length === 0, "no hard-coded rating fields");
assert((queue.match(/\breviewCount\s*:/g) || []).length === 0, "no hard-coded reviewCount fields");
assert(!/\$\d/.test(queue), "no dollar amounts in queue copy");
assert(!/\b[1-5](?:\.\d)?[-\s]?stars?\b/i.test(queue), "no star-rating claims in queue copy");
assert(!/\b\d[\d,]*\+?\s+(?:Amazon\s+|customer\s+)?(?:reviews?|ratings?)\b/i.test(queue), "no review-count claims in queue copy");
assert((queue.match(/\basin:\s*"B[0-9A-Z]{9}"/g) || []).length === 26, "all 26 queue ASINs are unchanged");

console.log("Generated product entry template:");
assert(generator.includes('price: ""'), "emits empty string price");
assert(generator.includes('priceDisplay: ""'), "emits empty string priceDisplay");
assert(generator.includes("rating: 0"), "emits zero rating");
assert(generator.includes("reviewCount: 0"), "emits zero reviewCount");
assert(!/\$\{product\.(?:price|priceDisplay|rating|reviewCount)\}/.test(generator), "template no longer interpolates price/rating fields");

console.log("Dry runs:");
for (let week = 1; week <= 26; week += 1) {
  const result = spawnSync(process.execPath, [SCRIPT], {
    encoding: "utf8",
    env: { ...process.env, DRY_RUN: "true", WEEK_NUMBER: String(week) },
  });
  if (result.status !== 0) {
    console.error(result.stderr);
    assert(false, `week ${week} dry run exits 0 (got ${result.status})`);
    break;
  }
  if (!/Dry run complete/.test(result.stdout)) {
    assert(false, `week ${week} dry run completes`);
    break;
  }
  if (week === 26) assert(true, "all 26 weeks dry-run cleanly");
}

console.log("AI-generated content claim check:");
assert(
  findGeneratedContentClaims("comparison", { winnerId: "clinically proven option" }).length > 0,
  "scans winnerId",
);
assert(
  findGeneratedContentClaims("product", { pros: ["hands-on tested formula"], cons: [] }).length > 0,
  "scans nested values",
);
assert(
  findGeneratedContentClaims("product", { fullReview: "This formula is clinically\nproven for relief." }).length > 0,
  "catches phrases split across lines",
);
assert(
  findGeneratedContentClaims("product", { fullReview: "Research-based review.", pros: ["Studied ingredient"] }).length === 0,
  "allows clean generated content",
);
const generatorClaimCheck = GENERATOR_SOURCE.indexOf("assertGeneratedContentClean(`product");
assert(
  generatorClaimCheck !== -1 &&
    generatorClaimCheck < GENERATOR_SOURCE.indexOf("log.generatedProducts.push") &&
    generatorClaimCheck < GENERATOR_SOURCE.indexOf("assertGeneratedContentClean(`comparison") &&
    GENERATOR_SOURCE.indexOf("assertGeneratedContentClean(`comparison") <
      GENERATOR_SOURCE.indexOf("log.generatedComparisons.push"),
  "generator rejects claims before logging products or comparisons",
);
assert(
  GENERATOR_SOURCE.includes("!rejectedProduct"),
  "rejected AI product suppresses comparison generation logging",
);
assert(
  source.includes("findGeneratedContentClaims"),
  "weekly-update scans AI output for claims",
);

if (failures > 0) {
  console.error(`\n${failures} weekly-update test assertion(s) failed.`);
  process.exit(1);
}
console.log("\nAll weekly-update tests passed.");
