#!/usr/bin/env node
/**
 * Tests for the fail-closed claims check in scripts/generate-weekly-content.mjs
 * (node only, no network, no API key).
 */
import { assertGeneratedContentClean } from "./generate-weekly-content.mjs";

let failures = 0;
function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${message}`);
  }
}

function expectThrows(label, content) {
  try {
    assertGeneratedContentClean(label, content);
    return null;
  } catch (err) {
    return err;
  }
}

console.log("Clean generated content:");
const cleanProduct = {
  shortDescription: "A black cohosh supplement for hot flashes and mood support.",
  fullReview: "Research on black cohosh and menopausal symptoms is mixed. Consult a clinician before use.",
  pros: ["Standardized extract", "Non-hormonal"],
  cons: ["Evidence is mixed", "Takes time to evaluate"],
  bestFor: "Women seeking a non-hormonal option to discuss with their clinician",
};
const cleanError = expectThrows('product "Clean"', cleanProduct);
assert(cleanError === null, "passes clean product fields");

const cleanComparison = {
  title: "Product A vs. Product B",
  subtitle: "Two approaches compared",
  winnerReason: "Product A has a standardized extract.",
  verdict: "Choose based on your priorities and discuss options with a clinician.",
};
assert(expectThrows("comparison", cleanComparison) === null, "passes clean comparison fields");

console.log("Prohibited claims in generated content:");
const expertErr = expectThrows('product "Bad"', {
  ...cleanProduct,
  fullReview: "This supplement is clinically proven to help.",
});
assert(expertErr instanceof Error, "throws on clinically proven copy");
assert(expertErr.message.includes('product "Bad"'), "error names the item");
assert(expertErr.message.includes("skipped"), "error states the item is skipped");
assert(expertErr.message.includes("clinically proven"), "error includes the offending phrase");
assert(expertErr.message.includes("clinically-proven claim"), "error includes the rule label");

const priceErr = expectThrows('product "Priced"', {
  ...cleanProduct,
  shortDescription: "At $24.97 it is a staple.",
});
assert(priceErr instanceof Error && priceErr.message.includes("hard-coded price claim"), "throws on hard-coded price copy");

const ratingErr = expectThrows('product "Rated"', {
  ...cleanProduct,
  pros: ["Rated 4.3 stars by shoppers"],
});
assert(ratingErr instanceof Error && ratingErr.message.includes("hard-coded star-rating claim"), "throws on hard-coded star-rating copy");

const listErr = expectThrows("comparison", {
  ...cleanComparison,
  verdict: "It is the #1 rated pick and a verified purchase favorite.",
});
assert(listErr instanceof Error, "throws on prohibited comparison copy");
assert(listErr.message.includes("#1 rated"), "error includes the offending comparison phrase");

if (failures > 0) {
  console.error(`\n${failures} generator claims-check test assertion(s) failed.`);
  process.exit(1);
}
console.log("\nAll generator claims-check tests passed.");
