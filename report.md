# Report: Remove hard-coded price, rating and review count from weekly-update.mjs

## What changed (file by file)

### `scripts/weekly-update.mjs`
- Removed the hard-coded `price`, `priceDisplay`, `rating` and `reviewCount` fields from all 26 pre-written product queue entries (including the RoC Retinol Correxion Eye Cream, week 20).
- Removed every hard-coded price amount, star rating, review count, and related price/value claim from the queue's `fullReview`, `pros`, `cons`, `bestFor` and comparison copy. Product copy now points readers to the current Amazon listing for price and availability instead of quoting a stale number.
- Updated the generated product-entry template to emit empty/zero placeholders that match the `Product` type and the existing catalog convention for unverified data: `price: ""`, `priceDisplay: ""`, `rating: 0`, `reviewCount: 0`. No interpolation of price/rating/review-count values remains.
- No ASINs or affiliate URLs were changed.

### `scripts/validate-content-claims.mjs`
- Added high-precision rules for hard-coded Amazon price, star-rating and review-count data:
  - fields: `rating`/`ratingValue` with a 1–5 value, `reviewCount`/`reviewTotal`/`ratingsCount` with a non-zero value, `price` and `priceDisplay` with a literal amount;
  - copy claims: `4.3 stars`, `14,200+ Amazon reviews`, and price amounts in claim context (e.g. `At $24.97`, `$149 investment`).
- Empty/zero placeholders (`price: ""`, `rating: 0`, `reviewCount: 0`), UI price-filter tiers (`Under $15`), quoted prompt keys (`"rating": 4.3`), and scraper regex patterns (`out of 5 stars`) do not trip the new rules.
- Excluded `client/src/lib/priceHistory.ts` (seeded historical price data, like the catalog data already excluded) and added a `CATALOG_DATA_SCRIPTS` set for one-off scripts that only patch `products.ts`, so those legacy catalog-data payloads remain subject to the copy rules but skip the new hard-coded-value rules. `scripts/weekly-update.mjs` is not in either skip set.

### `scripts/test-validate-content-claims.mjs`
- Added passing fixtures for empty placeholders, price-filter labels, and the `out of 5 stars` regex form.
- Added a failing `scripts/weekly-update.mjs` fixture covering each new field and copy rule.

### `scripts/test-weekly-update.mjs` (new)
- Node-only test that:
  - confirms the weekly product queue has no price/rating/review-count fields, dollar amounts, star-rating claims, or review-count claims, and that all 26 ASINs are intact;
  - confirms the generated entry template emits the empty/zero placeholders;
  - dry-runs all 26 weeks with `DRY_RUN=true` and checks each exits cleanly.

## What was verified and how
- `node scripts/validate-content-claims.mjs` — repository scan passes (170 files checked, 0 prohibited claims).
- `node scripts/test-validate-content-claims.mjs` — all passing and failing fixture assertions pass, including all new rule assertions and the repository scan.
- `node scripts/test-weekly-update.mjs` — queue checks, template checks, and all 26 weekly dry runs pass.
- `node --check scripts/weekly-update.mjs` — syntax OK.
- Existing tests also run and pass: `test-validate-drafting-notes.mjs`, `test-weekly-newsletter-preview-text.mjs`, `test-weekly-newsletter-selection.mjs`.
- Reviewed consumers of the fields (`Product` interface in `client/src/lib/products.ts`, `ProductCard.tsx`, `ProductCommerce.tsx`, `ProductReview.tsx`, `seo.ts`, sorting in list pages): empty `price`/`priceDisplay` and zero `rating`/`reviewCount` are the existing convention for unverified catalog entries, so rendering falls back to "See price on Amazon" and no rating/structured-data rating is emitted.

## What was not verified
- Could not run `tsc --noEmit` because `node_modules` is not installed in this worktree and network/package installs were out of scope. Type compatibility was checked by inspection against `Product` and its consumers.
- Did not run the full Vite/Netlify build (dependencies unavailable), so prerendered HTML output was not regenerated.
- Did not execute a real (non-dry-run) weekly update against `products.ts`.

## Commit status
- Local commit could not be created: the permission check denied `git add scripts/weekly-update.mjs scripts/validate-content-claims.mjs scripts/test-validate-content-claims.mjs scripts/test-weekly-update.mjs report.md` and `git commit ...` with the text `This command requires approval`. Changes are left in the working tree.

## Risks / notes
- The generator template still lacks several fields required by the current `Product` interface (e.g. `isDietarySupplement`, `heroImage`, `summary`, `verdict`, `score`, `tags`, `authorId`); this was pre-existing and left untouched to keep the change scoped. Running a real weekly update would still need that template brought up to date.
- Legacy catalog patch scripts (`scripts/apply_june29_*.py`, `scripts/fix_product_fields.py`, `scripts/apply_weekly_catalog_update.py`) and `scripts/generate-weekly-content.mjs` still contain hard-coded price/rating/review-count strings; they were intentionally not modified (out of scope) and the catalog patch scripts are skipped by the new rules for the same reason `products.ts` is excluded. `generate-weekly-content.mjs`'s quoted prompt example and fallback values are also not caught by the new rules.
- The validator's price-claim rule intentionally matches only price amounts in claim context to avoid false positives on UI filter labels.
