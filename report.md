# Unsupported-claims cleanup report

Date: 2026-12-31

## What changed

### `scripts/weekly-update.mjs`
- Removed superlatives, percentages, year counts and trial/clinical figures from product and comparison copy and replaced them with neutral factual wording (58 text replacements, 46 lines changed). No ASIN, slug, id, affiliate URL or `bestFor` field name was changed.
- Specifically cleaned:
  - Remifemin: dropped "over 60 years of use in Europe" (short description, review, pros, comparison winner reason) and trial-count wording.
  - Equelle: dropped "about 30% of Western women", "70%", "58.8% versus 34.3%" and "clinical trials" wording (review, pros, comparison).
  - Kindra: dropped "clinical trials"/"clinical research" wording (review, pros, comparison).
  - Jarrow Bone-Up: dropped "one of the most comprehensive", "most supplements", "complete", "clinical literature".
  - KSM-66: dropped "most common", "over 24 randomized controlled trials", "the dose used in studies", and clinical-trial wording in pros.
  - Natural Vitality Calm: dropped "magnesium deficiency affects an estimated 48% of Americans".
  - Theragun Mini: dropped "most portable", "professional-grade", "up to 70% of menopausal women" (review, pros, bestFor); comparison with Elvie: dropped "most underserved", "up to 50%".
  - Other grep hits in product/comparison copy: Thorne (most critical, 1-3%/5-7 year figures), Good Clean Love ("one of the few"), Olay (30% / first 5 years), Lion's Mane (2009 trial sentence), Nordic Naturals ("one of the highest potency"), Elvie (most common, up to 50%, clinical settings wording), CoQ10 (most clinical studies), L-theanine (randomized controlled trials), Gaiam yoga mat (most yoga styles, clinical trials), Bacopa (randomized controlled trials), RoC (30% / first 5 years), Gaia (30-year / 30+ years / 2.5% potency figure), Solgar (21% figure, 75+ years, clinical evidence), MegaFood (most critical), ALCAR (most pronounced), Reserveage (30% / first 5 years, 2014 trial sentence), plus comparison verdicts using "most"/"clinical trials".
- Post-edit grep for `most`, `best`, `[0-9]%`, `years of`, `clinical`, `trial(s)`: 0 prose matches. The only `%` left in the file is the JavaScript modulo operator in the week-index calculation.

### `scripts/content-claims.mjs` (new)
- Extracted the shared `PROHIBITED_PATTERNS` and `findClaims()` (with the existing catalog/price-history file exemptions) so the build validator and the AI generator run the identical check.
- Extended the hard-coded star-rating, review-count, price, priceDisplay field patterns and the price-default pattern to match defaults after `??` as well as `||`.

### `scripts/validate-content-claims.mjs`
- Now imports `findClaims` from `content-claims.mjs`; removed duplicated pattern/set definitions.
- Added `scripts/content-claims.mjs` and `scripts/test-generate-weekly-content.mjs` to the documented path exclusions, and documented `?? "$29.99"` default coverage in the header comment.

### `scripts/generate-weekly-content.mjs`
- Added exported `assertGeneratedContentClean(label, content)` which runs `findClaims` over generated string fields (product: shortDescription, fullReview, pros, cons, bestFor; comparison: title, subtitle, winnerReason, verdict) and throws a clear error naming the item, offending phrase and rule label.
- Called immediately after AI JSON parsing in both `generateProductReview` and `generateComparisonContent`, before the item is pushed or logged. The existing per-item try/catch logs the error and skips the item (fail closed).

### `scripts/test-validate-content-claims.mjs`
- Added a `??` fallback fixture and 5 assertions covering nullish string price default, numeric price, priceDisplay, rating and reviewCount defaults.

### `scripts/test-generate-weekly-content.mjs` (new)
- 11 assertions covering clean product/comparison copy passing, and prohibited copy throwing with item name, "skipped", offending phrase and rule label (clinically proven, hard-coded price, star rating, comparison ranking/verified-purchase).

## Verification

- `node scripts/validate-content-claims.mjs`: passed — 173 files checked, 0 prohibited claims.
- `node scripts/test-validate-content-claims.mjs`: passed — 56 assertions (incl. 5 new `??` cases).
- `node scripts/test-generate-weekly-content.mjs`: passed — 11 assertions.
- `node scripts/test-weekly-update.mjs`: passed — 15 assertions, all 26 ASINs unchanged, all 26 weeks dry-run cleanly.
- `node scripts/test-weekly-newsletter-preview-text.mjs`: passed — 11 tests.
- `node scripts/test-weekly-newsletter-selection.mjs`: passed — 5 checks.
- `node scripts/test-validate-drafting-notes.mjs`: passed — all assertions.
- `node scripts/validate-commerce-template.mjs`: passed.
- `node --check` on the new/modified scripts: passed.

## Not verified

- `node scripts/validate-drafting-notes.mjs` against generated pages: failed only because `dist/public` does not exist (no build was run; `node_modules` is not installed, and build/install would need network).
- `npm run build` / `tsc --noEmit`: not run (no `node_modules`).
- Live OpenAI generation path: not exercised (no API key/network). Fail-closed behavior was verified by unit tests on `assertGeneratedContentClean` plus code inspection of the call sites and existing skip-on-throw handling.

## Risk

- Weekly-update rewording extends beyond the explicitly named entries to every grep hit for the listed terms; wording changes are neutral but editorial review is worthwhile.
- The new `scripts/content-claims.mjs` exclusion relies on the validator's path-based exclusion; if the file is ever moved, its comment mentioning "clinically-proven" would trip the scanner.
- `??` detection is pattern-based and covers the same field/default forms as `||`; unusual expressions (e.g. ternaries) are not covered, matching the pre-existing scope.
