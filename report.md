# Report — bp-pf-claims-built-order-1415

## What changed (file by file)

### `scripts/validate-content-claims.mjs`
- Added a `--require-built` CLI flag (root path argument still supported; flags are parsed out of `process.argv`).
- With `--require-built`, the validator now fails (exit 1) when `dist/public` is missing, and also fails when `dist/public` exists but contains no scannable built files (`.html`, `.htm`, `.txt`, `.xml`, `.json`).
- Removed `takeaway` from `loadKnownResearchCitations` for both `client/src/lib/researchArticles.ts` and `scripts/site-data.json`. Only journal citation titles/citation strings (`headline`, `citation`) are now exempt from the built-output clinical-claim scan; research takeaways are scanned like site copy.
- Updated the header/JSDoc comments (including usage line) to document `--require-built` and the takeaway scan behavior.

### `package.json`
- `scripts.build` now runs `node scripts/validate-content-claims.mjs --require-built` immediately after `vite build`, so the validator fails the build if the Vite output directory is missing and checks the built output before the server bundle step.

### `netlify.toml`
- Appended `&& node scripts/validate-content-claims.mjs --require-built` right after `node scripts/prerender.mjs` in the `[build].command` chain, so the claim validator runs again on the complete prerendered `dist/public` output and fails the deploy on a hit or if `dist/public` is missing.

### `scripts/fix_product_fields.py`
- Line 144 (`olay-regenerist-collagen-peptide24` editorNote): removed the sentence "The 28-day clinical data is impressive." No new facts were added; the note now reads: "The collagen peptide + niacinamide combination in this moisturizer is genuinely effective for menopausal skin."

### `scripts/test-validate-content-claims.mjs`
- Extended `runValidator` to pass extra CLI flags.
- Added tests that:
  - a research `takeaway` containing "clinically proven" is caught in `dist/public/research/study.html`,
  - journal citation titles (`headline`/`citation`) remain exempt,
  - `--require-built` exits 1 when `dist/public` is missing and when it is empty.

## Verified
- `node scripts/test-validate-content-claims.mjs` — all assertions passed, including the new takeaway and `--require-built` cases.
- `node scripts/validate-content-claims.mjs` — repo scan passed: 172 files checked, 0 prohibited claims.
- `node scripts/test-weekly-update.mjs` — all passed.
- `node scripts/test-validate-drafting-notes.mjs` — all passed.
- `node scripts/test-weekly-newsletter-preview-text.mjs` — 11/11 passed.
- `node scripts/test-weekly-newsletter-selection.mjs` — all passed.
- Python syntax check of `scripts/fix_product_fields.py` passed (temporary `__pycache__` removed afterward; working tree contains only the intended modifications plus this untracked `report.md`).

## Not verified
- Did not run the full Netlify build (`pnpm install`, Vite build, `prerender.mjs`, image-coverage/drafting-notes checks) because it requires dependencies/network and would generate build artifacts; the post-prerender ordering was verified by inspection of `netlify.toml` and by testing `--require-built` in isolation.
- Did not run the full repository end-to-end deploy or any workflow.

## Risk
- The `netlify.toml` build command is a long single-line shell chain; the new step fails closed if `dist/public` is absent or empty at the post-prerender point, as required. If a future change moves the Vite `outDir` away from `dist/public` or stops emitting the listed built extensions, the build will fail closed rather than silently skip the scan.
- `scripts/fix_product_fields.py` is a one-off patch script; the edited string only affects future runs of that script. `client/src/lib/products.ts` was already free of the "28-day clinical data" claim.
