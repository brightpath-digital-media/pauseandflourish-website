/**
 * Shared prohibited-claims patterns and scanner used by
 * scripts/validate-content-claims.mjs (build-time gate) and
 * scripts/generate-weekly-content.mjs (fail-closed check on AI-generated copy).
 *
 * Hard-coded price/rating/review-count defaults are caught whether they follow
 * `||` or `??` (e.g. `price: item.price ?? 29.99`, `|| "$29.99"`).
 */

export const PROHIBITED_PATTERNS = [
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
  { label: "hard-coded star-rating field", pattern: /["']?\b(?:rating|ratingValue)["']?\s*:\s*(?:[^,;\n{}]*?(?:\|\||\?\?)\s*)?["']?\s*[1-5](?:\.\d+)?\b/g },
  { label: "hard-coded review-count field", pattern: /["']?\b(?:reviewCount|reviewTotal|ratingsCount)["']?\s*:\s*(?:[^,;\n{}]*?(?:\|\||\?\?)\s*)?["']?\s*[1-9][\d,]*\b/g },
  { label: "hard-coded price field", pattern: /["']?\bprice["']?\s*:\s*(?:[^,;\n{}]*?(?:\|\||\?\?)\s*)?(?:["']\s*\$)?\s*[1-9]\d*(?:\.\d+)?\b/g },
  { label: "hard-coded price display field", pattern: /["']?\bpriceDisplay["']?\s*:\s*(?:[^,;\n{}]*?(?:\|\||\?\?)\s*)?["']\s*\$?\s*[1-9]\d*(?:\.\d+)?/g },
  { label: "hard-coded price default", pattern: /(?:\|\||\?\?)\s*["']\s*\$\s*[1-9]\d*(?:\.\d{1,2})?/g },
  { label: "hard-coded star-rating claim", pattern: /(?<!of\s)\b[1-5](?:\.\d)?[-\s]?stars?\b/gi },
  { label: "hard-coded review-count claim", pattern: /\b\d[\d,]*\+?\s+(?:Amazon\s+|customer\s+)?(?:reviews?|ratings?)\b/gi },
  {
    label: "hard-coded price claim",
    pattern:
      /(?:\bat|\bpriced?\s+at|\bcosts?\b|\bfor|\binvestment(?:\s+of)?)\s+\$[1-9]\d*(?:\.\d{2})?\b|\$[1-9]\d*(?:\.\d{2})?\s+(?:investment|price|per\b|each\b)/gi,
  },
];

// Seeded historical price records (catalog price data, not editorial copy).
// Only the hard-coded price rules are skipped for this file; copy-claim rules
// (testing, expert, clinically-proven, etc.) still apply.
export const PRICE_DATA_FILES = new Set([
  "client/src/lib/priceHistory.ts",
]);

// Catalog generator scripts embed existing product copy, like products.ts. They
// stay subject to the testing/expert rules and skip only the catalog-copy rule.
export const CATALOG_SCRIPTS = new Set([
  "scripts/apply_june29_update.py",
  "scripts/fix_product_fields.py",
]);

// One-off patch scripts that only inject catalog records into products.ts.
// They stay subject to the copy rules, but skip the hard-coded price/rating/
// review-count rules for the same reason products.ts itself is excluded.
export const CATALOG_DATA_SCRIPTS = new Set([
  "scripts/apply_june29_final.py",
  "scripts/apply_june29_update.py",
  "scripts/apply_june29_update_pt2.py",
  "scripts/apply_weekly_catalog_update.py",
  "scripts/fix_product_fields.py",
]);

export function findClaims(relativePath, source) {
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
