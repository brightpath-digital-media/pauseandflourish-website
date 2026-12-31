# Follow-up to PR 41 review: claims cleanup and validator hardening

## What changed

### `scripts/weekly-update.mjs`
- Replaced banned and unsupported product-copy claims in the pre-written weekly queue with neutral, factual wording:
  - Removed `best-selling` / `best-selling ... in the US` claims (Olay Regenerist, Natural Vitality Calm).
  - Removed `most trusted` / `trusted` brand claims (Thorne, Host Defense, NOW Foods, Himalaya, Solgar).
  - Removed `clinically validated` / `clinically shown` / `clinically studied` / `clinically-backed` / `clinically relevant` / `clinically studied dose` phrasing and replaced it with "studied in", "evaluated in", or "used in studies" wording (Remifemin, Equelle, Kindra, Jarrow Bone-Up, KSM-66 ashwagandha, Solgar, comparisons).
  - Removed `dermatologist-recommended` / `Dermatologist-developed` (CeraVe) and `gynecologist-recommended` / `gynecologist-approved` (Sliquid H2O).
  - Softened unsupported efficacy and superlative statements (e.g. "most effective", "gold standard", "strong clinical evidence", "demonstrated efficacy", "significantly improved", "superior absorption", "3x better absorption", "addresses the root cause", "one of the most bioavailable forms") to neutral descriptions of ingredients and cited research.
  - Kept all ASINs, image URLs, product IDs, slugs and affiliate URL generation unchanged.
- The only remaining match for the review grep is "Not recommended during pregnancy" (a pregnancy safety caution, not a merchandising or efficacy claim).

### `scripts/generate-weekly-content.mjs`
- Removed `price`, `priceDisplay`, `rating` and `reviewCount` from the product-review prompt schema, and removed the "Include price context" instruction.
- Added explicit prompt instructions (product review and comparison prompts) forbidding prices, dollar amounts, star ratings, review counts, popularity/best-seller/ranking claims, brand-trust claims, claims of clinical proof or validation, and unsupported efficacy statements.
- Replaced hard-coded defaults (`price || 29.99`, `priceDisplay || "$29.99"`, `rating || 4.2`, `reviewCount || 1000`) with empty/zero placeholders matching `weekly-update.mjs`: `price: ""`, `priceDisplay: ""`, `rating: 0`, `reviewCount: 0`.
- Changed the self-description in the prompt from "a trusted resource" to "an independent resource".

### `scripts/validate-content-claims.mjs`
- Hard-coded field patterns (`rating`/`ratingValue`, `reviewCount`/`reviewTotal`/`ratingsCount`, `price`, `priceDisplay`) now accept quoted keys (e.g. `"price": 29.99`) and fallback expressions before a hard-coded default (e.g. `price: item.price || 29.99`, `rating: item.rating || 4.2`, `reviewCount: item.reviewCount || 1000`).
- Added a `hard-coded price default` rule that catches string fallbacks such as `|| "$29.99"`.
- Removed `client/src/lib/priceHistory.ts` from the full `EXCLUDED` list and added `PRICE_DATA_FILES`; that file now skips only `hard-coded price*` rules while still being checked for copy-claim rules (expert/tested, clinically-proven, etc.).
- Removed `scripts/weekly-update.mjs` from `CATALOG_SCRIPTS` so the clinically-proven rule now applies to its copy.

### `scripts/test-validate-content-claims.mjs`
- Added a passing `priceHistory.ts` fixture (price records allowed).
- Added failing fixtures and assertions for quoted `"price"`, `"priceDisplay"`, `"rating"` and `"reviewCount"` keys, string fallback `|| "$29.99"`, and numeric fallback defaults for price/rating/review count.
- Added a `priceHistory.ts` copy-claim fixture proving `Clinically proven` and `expert-tested` are still caught while price rules are skipped.

### `report.md`
- This report.

## Verification
- `node scripts/validate-content-claims.mjs` -> passed (171 files checked, 0 prohibited claims).
- `node scripts/test-validate-content-claims.mjs` -> all assertions passed.
- `node scripts/test-weekly-update.mjs` -> all assertions passed, including all 26 dry runs and unchanged ASIN count (26).
- `node scripts/test-validate-drafting-notes.mjs` -> all assertions passed.
- Confirmed no `asin:`, `affiliateUrl` or image URL lines changed in `weekly-update.mjs`.
- Confirmed no price/rating/review-count prompt fields or hard-coded defaults remain in `generate-weekly-content.mjs`.

## Not verified
- Did not run the OpenAI generator against the live API (no network/API calls).
- Did not run the Vite build, `tsc`, or other unrelated test scripts.
- Did not execute a real (non-dry-run) weekly update against `products.ts`.

## Risks
- Product copy was rewritten conservatively to remove claims; wording changes are editorial and should be spot-checked for tone/accuracy, though no new facts were added.
- The validator's fallback-default matching is line-based and intentionally narrow; unusual multi-line fallback expressions may not be caught.
- Removing `weekly-update.mjs` from `CATALOG_SCRIPTS` tightens the gate; if future queue edits reintroduce "clinically proven" they will now block the build.
