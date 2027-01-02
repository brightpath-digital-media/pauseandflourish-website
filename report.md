# Port report — origin/main claims changes (54275a5) into current branch

## What changed
- `scripts/weekly-update.mjs`: took origin/main's 54275a5 queue copy (removed remaining superlatives/figures) and re-applied the branch's own fail-closed AI-output claims check (`findGeneratedContentClaims` import and `addWeeklyContent` validation).
- `scripts/test-validate-content-claims.mjs`: added origin/main's `nullish-defaults.mjs` fixture and the five `??` fallback assertions.
- `scripts/test-generate-weekly-content.mjs`: added origin/main's new test file for the generator claims check.
- `scripts/generate-weekly-content.mjs`: re-exported `assertGeneratedContentClean` from the shared `content-claims.mjs` module so the generator claims test can import it.
- `report.md`: this report (not committed).

`scripts/content-claims.mjs` and `scripts/validate-content-claims.mjs` already contained origin/main's 54275a5 changes plus the branch's extra rules (clinically-tested, merchandising patterns, whole-source matching, `--require-built` built-output check, scanned research takeaways, exempt citation titles), so no edits were needed there. NO product facts were added; the weekly-update copy is origin/main's existing edited copy.

## Verified
- `node scripts/test-validate-content-claims.mjs` — all assertions passed.
- `node scripts/test-weekly-update.mjs` — all assertions passed.
- `node scripts/validate-content-claims.mjs` — passed: 173 files checked, 0 prohibited claims.
- `node scripts/test-generate-weekly-content.mjs` — all assertions passed (bonus test added from main).

## Not verified
- The `--require-built` path against a real built `dist/public` (covered by fixture tests only; no build was run).
- No network/API-backed generation path was exercised (tests are offline).
- `origin/main`'s later `4a4f267` ping commit (`.daily-rebuild-ping`) was not ported; the task named 3993d5f and 54275a5.

## Risk
- Low. The branch already had the claims-check architecture and extra rules; the port mainly updates queue copy and adds tests. `weekly-update.mjs` was replaced with main's version plus the branch check, so the only divergence from main remains the intended branch claims check.
- No git commit/merge/push was run.
