# Efficacy claims finish — report

## What changed (file by file)

### Existing branch diff vs origin/main (reviewed, kept)
- `client/src/lib/products.ts`
  - Comparison `new-chapter-vs-estroven-complete` (~line 3383): removed "Clinically proven" from `winnerReason` and `summary`, removed "clinically proven ability to provide faster relief (often within 28 days)" from `verdict`, rewrote around the existing single-ingredient fact. No new product facts added.
  - Comparison `neuriva-plus-vs-alpha-gpc-brain-fog` (~line 3625): removed "Clinically tested" from `subtitle`.
  - Extra hunk at ~line 1380 (beyond the two lines named in the task): removed "With over 9,700 reviews and a 4.6-star rating, this clinically-proven formula is highly validated by consumers." This was already in the branch commit; kept because "clinically-proven" would otherwise remain in shipped product copy and fail the built-output scan. Flag if the PM wants only the two named lines touched.
  - `grep -iE 'clinical(ly)?[- ]+(proven|tested)'` now returns no matches in `client/src/lib/products.ts` or `scripts/site-data.json`.
- `scripts/content-claims.mjs`, `scripts/validate-content-claims.mjs`, `scripts/site-data.json`, `scripts/apply_june29_update.py`, `scripts/fix_product_fields.py` — prior branch commit; reviewed, no changes made.

### New in this pass
- `scripts/generate-weekly-content.mjs`
  - Imports `assertGeneratedContentClean` from `./content-claims.mjs`.
  - Validates AI-generated product JSON before building/pushing/logging it.
  - Validates AI-generated comparison JSON (including `winnerId`, nested fields, and phrases split across lines — the shared scanner works on whole strings) before pushing/logging.
  - If an AI product is rejected by the claim check (`rejectedProduct`), comparison generation is skipped so a rejected product cannot leave a comparison logged as generated.
- `scripts/weekly-update.mjs`
  - Imports `findGeneratedContentClaims`; after `generateWeeklyContent()` returns, scans every AI product and comparison (nested values and `winnerId` included) before logging "AI generated …" or writing to `products.ts`. Any finding throws into the existing catch, which logs failure and falls back to the pre-written queue.
- `scripts/test-validate-content-claims.mjs`
  - Added built-output fixture tests: clean `dist/public` passes and reports built files checked; old wording (including "clinically\nproven" split across lines) fails and names the built file; a journal citation title on a research page is ignored.
- `scripts/test-weekly-update.mjs`
  - Added assertions that the AI-output scanner catches `winnerId`, nested array values, and phrases split across lines; allows clean content; generator rejects before logging products/comparisons; rejected product suppresses comparison generation; weekly-update scans AI output.

## Verified
- `node scripts/validate-content-claims.mjs` → passed: 172 source files checked, 0 prohibited claims.
- `node scripts/test-validate-content-claims.mjs` → all assertions passed (including new built-output tests).
- `node scripts/test-weekly-update.mjs` → all assertions passed (including 26-week dry-run and new AI-output claim-check tests).
- `node scripts/test-validate-drafting-notes.mjs` → all passed.
- `node scripts/test-weekly-newsletter-preview-text.mjs` → 11/11 passed.
- `node scripts/test-weekly-newsletter-selection.mjs` → all passed.
- Direct /tmp fixtures for `dist/public` confirmed:
  - old wording "clinically proven" → exit 1, flags `dist/public/index.html`;
  - split-line "clinically\ntested" → exit 1;
  - clean output → exit 0, "1 built files checked";
  - journal citation title in `<title>`/`<nav>`/`<h1>`/Citation paragraph under `research/` → ignored, exit 0.

## Not verified / still open
- **Actual build (`npm run build` / Vite) was not run.** `node_modules` is absent in this worktree, and both `npm ci --offline` and `npm run build` require approval in this environment; installing dependencies would also need network access, which is prohibited. Therefore the real `dist/public` has not been generated, and the claims check has not been run against the real built site output — only against /tmp fixtures and the test suite. Run `npm run build` in an environment with dependencies installed.
- Minor cosmetic issue: `findBuiltClaims` can report a split-line phrase twice (once from raw HTML and once from extracted text); it still fails correctly. Left as-is to keep the change small.
- No PR opened/updated and nothing committed; working tree contains the four edited scripts plus this report.
