/**
 * Shared prohibited-claims patterns and scanner used by
 * scripts/validate-content-claims.mjs (build-time gate) and
 * scripts/generate-weekly-content.mjs / scripts/weekly-update.mjs (fail-closed
 * check on AI-generated copy).
 *
 * Patterns are matched against the whole source text (not line by line) so a
 * phrase split across lines, such as "clinically\nproven", is still caught.
 * Line and column numbers are derived from the match offset.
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
  { label: "clinically-tested claim", pattern: /\bclinically[-\s]+tested\b/gi },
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

// Additional rules applied to AI-generated copy and built output. These are
// kept separate from the source-copy patterns because scraper/validator
// scripts legitimately quote Amazon page-state strings such as "back in stock".
export const MERCHANDISING_PATTERNS = [
  { label: "amazon-choice claim", pattern: /\bamazon['’]?s?\s+choice\b/gi },
  { label: "best-seller claim", pattern: /\b(?:#\s*\d+\s+)?best[-\s]?sellers?\b/gi },
  { label: "best-selling claim", pattern: /\bbest[-\s]selling\b/gi },
  {
    label: "stock/availability claim",
    pattern:
      /\b(?:back[-\s]+in[-\s]+stock|in[-\s]?stock|out[-\s]+of[-\s]+stock|low[-\s]?stock|stock\s+(?:status|level|levels|availability)|currently\s+unavailable)\b/gi,
  },
];

export const GENERATED_CONTENT_PATTERNS = [...PROHIBITED_PATTERNS, ...MERCHANDISING_PATTERNS];

// The phrases checked in built HTML output (dist/public). Journal citation
// titles are stripped before these are applied.
export const CLINICAL_CLAIM_PATTERNS = PROHIBITED_PATTERNS.filter(({ label }) =>
  label === "clinically-proven claim" || label === "clinically-tested claim",
);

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

function lineStartsFor(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source.charCodeAt(index) === 10) starts.push(index + 1);
  }
  return starts;
}

function offsetToLineColumn(starts, offset) {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid] <= offset) low = mid;
    else high = mid - 1;
  }
  return { line: low + 1, column: offset - starts[low] + 1 };
}

export function findClaims(relativePath, source, options = {}) {
  const patterns = options.patterns || GENERATED_CONTENT_PATTERNS;
  const includeMerchandising = options.includeMerchandising === true;
  const activePatterns = options.patterns
    ? patterns
    : includeMerchandising
      ? GENERATED_CONTENT_PATTERNS
      : PROHIBITED_PATTERNS;
  const findings = [];
  const starts = lineStartsFor(source);
  for (const { label, pattern } of activePatterns) {
    if (label === "clinically-proven claim" && CATALOG_SCRIPTS.has(relativePath)) continue;
    if (label.startsWith("hard-coded price") && PRICE_DATA_FILES.has(relativePath)) continue;
    if (label.startsWith("hard-coded ") && CATALOG_DATA_SCRIPTS.has(relativePath)) continue;
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const { line, column } = offsetToLineColumn(starts, match.index);
      findings.push({
        file: relativePath,
        line,
        column,
        phrase: match[0],
        label,
      });
      if (match[0].length === 0) pattern.lastIndex += 1;
    }
  }
  return findings;
}

export function collectStringValues(value, out = [], seen = new Set()) {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    if (seen.has(value)) return out;
    seen.add(value);
    for (const item of value) collectStringValues(item, out, seen);
  } else if (value && typeof value === "object") {
    if (seen.has(value)) return out;
    seen.add(value);
    for (const [key, item] of Object.entries(value)) {
      collectStringValues(key, out, seen);
      collectStringValues(item, out, seen);
    }
  }
  return out;
}

/**
 * Scan every string in an AI-generated content object (including nested
 * arrays/objects and fields such as winnerId) for prohibited claims.
 */
export function findGeneratedContentClaims(label, content) {
  const findings = [];
  const seen = new Set();
  for (const text of collectStringValues(content)) {
    for (const finding of findClaims(label, text, { includeMerchandising: true })) {
      const key = `${finding.label}|${finding.phrase.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push(finding);
    }
  }
  return findings;
}

export function assertGeneratedContentClean(label, content) {
  const findings = findGeneratedContentClaims(label, content);
  if (findings.length > 0) {
    const details = findings.map((finding) => `"${finding.phrase}" (${finding.label})`).join("; ");
    throw new Error(
      `AI-generated content for ${label} failed the content claims check and was skipped: ${details}`,
    );
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (match, hex) =>
      Number.isFinite(parseInt(hex, 16)) ? String.fromCodePoint(parseInt(hex, 16)) : match,
    )
    .replace(/&#(\d+);/g, (match, dec) =>
      Number.isFinite(parseInt(dec, 10)) ? String.fromCodePoint(parseInt(dec, 10)) : match,
    )
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function looksLikeCitationPage(relativePath, source) {
  const normalized = relativePath.split("\\").join("/");
  return (
    /(?:^|\/)research\//i.test(normalized) ||
    />\s*Citation\s*</i.test(source) ||
    /"citation"\s*:/i.test(source)
  );
}

/**
 * Remove journal citation titles from built HTML before scanning. Research
 * article pages use the publication title as <title>/<h1>/breadcrumb and put
 * the citation in a labelled paragraph and JSON-LD; those are citations, not
 * site claims.
 */
export function stripJournalCitationTitles(relativePath, source, knownCitations = []) {
  let out = source;
  out = out.replace(/<!--[\s\S]*?-->/g, " ");
  if (looksLikeCitationPage(relativePath, source)) {
    out = out.replace(/<script[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, " ");
    out = out.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, " ");
    out = out.replace(/<meta[^>]+(?:property|name)=["'](?:og:title|twitter:title)["'][^>]*>/gi, " ");
    out = out.replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi, " ");
    out = out.replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, " ");
    out = out.replace(/<p[^>]*>\s*Citation\s*<\/p>\s*<p[^>]*>[\s\S]*?<\/p>/gi, " ");
  }
  out = out.replace(/<cite\b[^>]*>[\s\S]*?<\/cite>/gi, " ");
  out = out.replace(
    /<([a-z0-9]+)\b[^>]*(?:class|id|data-[a-z-]*)=["'][^"']*citation[^"']*["'][^>]*>[\s\S]*?<\/\1>/gi,
    " ",
  );
  // Remove citation-style lines containing a DOI/PMID, e.g. article lists.
  out = out.replace(/^.*(?:\bdoi\s*:|\[?PMID\b).*$/gim, " ");
  for (const citation of knownCitations) {
    if (!citation || citation.length < 8) continue;
    const pattern = new RegExp(escapeRegExp(citation).replace(/\s+/g, "\\s+"), "gi");
    out = out.replace(pattern, " ");
  }
  return out;
}

function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Check built HTML/text output for clinical efficacy claims while ignoring
 * journal citation titles.
 */
export function findBuiltClaims(relativePath, source, knownCitations = []) {
  const cleaned = stripJournalCitationTitles(relativePath, source, knownCitations);
  const findings = findClaims(relativePath, cleaned, { patterns: CLINICAL_CLAIM_PATTERNS });
  const seen = new Set(findings.map((f) => `${f.label}|${f.phrase.toLowerCase()}`));
  const text = htmlToText(cleaned);
  for (const finding of findClaims(relativePath, text, { patterns: CLINICAL_CLAIM_PATTERNS })) {
    const key = `${finding.label}|${finding.phrase.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push(finding);
  }
  return findings;
}
