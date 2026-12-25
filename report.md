# Drafting-note validator report

## Files changed

- `scripts/validate-drafting-notes.mjs` (new) — scans HTML files under a build directory (argument; default `dist/public`), strips `<script>` and `<style>` contents, HTML comments, tags and attributes (and decodes common HTML entities), then fails if the remaining visible text contains a bracketed note starting with an editorial marker: `Confirm`, `Insert`, `TBD`, `TODO`, `Add`, `Verify`, `Replace`, `Placeholder`, `Draft`, `Your`. Ordinary bracketed citations such as `[1]` pass. Prints the scanned directory, HTML file count, finding count and each finding's file and note; exits 1 when any note is found or the directory is missing. Not wired into `package.json`, `netlify.toml` or CI.
- `scripts/test-validate-drafting-notes.mjs` (new) — node-only test with no new dependencies. Creates temporary fixtures under the OS temp directory and runs the validator as a child process.
  - Passing fixture: visible citations `[1]`, `[2]`, `[3]`, ordinary bracketed prose, plus drafting notes hidden in `<script>`, `<style>`, HTML comments and tag attributes (including a nested HTML file).
  - Failing fixture: visible `[Confirm cross-border transfer mechanism and lead supervisory authority, if applicable.]` and `[TODO: replace with final text]` in a nested HTML file, alongside a clean `index.html`.
- `report.md` (new) — this report.

No legal text and no `PrivacyPolicy.tsx` changes were made.

## Commands run and results

1. `node scripts/test-validate-drafting-notes.mjs`
   - Result: exit 0; all assertions passed.
   - Passing fixture: exits 0, "Drafting notes found: 0".
   - Failing fixture: exits 1, "Drafting notes found: 2", reports `nested/privacy.html` and both notes.

2. `pnpm build`
   - Result: not run — the command was blocked by the permission layer with the exact message: `This command requires approval`.
   - `pnpm run build` and `npm run build` produced the same message.
   - `node_modules` is not present in this worktree (no dependencies installed), so a build would also have required a dependency install/network access, which is outside the rules for this task.

3. `node scripts/validate-drafting-notes.mjs`
   - Result: exit 1; `Drafting Note Gate: build directory not found: <worktree>/dist/public` (expected, because `pnpm build` did not run).

4. Local commit (staging the three new files)
   - Result: not completed — `git add scripts/validate-drafting-notes.mjs scripts/test-validate-drafting-notes.mjs report.md` and the combined `git add && git commit` command were blocked by the permission layer with the exact message: `This command requires approval`. The files remain uncommitted in the worktree.

## What was not verified

- The validator was not run against real `pnpm build` output, because the build could not be executed.
- Consequently, the real built HTML was not inspected; the only known source occurrence is the bracketed `[Confirm ...]` note at `client/src/pages/PrivacyPolicy.tsx:73`, which the test's failing fixture mirrors.
- Note that `pnpm build` alone (`vite build`) emits the SPA shell; prerendered route HTML (including `/privacy`) is produced by `node scripts/prerender.mjs`, which runs separately in Netlify. Depending on which HTML is present in `dist/public`, a build-only run may or may not contain the rendered privacy text.

## Risks

- The detector is a heuristic regex: it matches `[` + optional whitespace + marker + word boundary, then any characters up to the next `]`. Editorial notes phrased without one of the listed markers, or notes whose opening bracket and marker are separated across raw tags in a way that breaks after stripping, could be missed.
- It only scans `.html`/`.htm` files; drafting notes inside JS bundles are out of scope by design ("visible text of built HTML").
- Marker matching is case-insensitive, so a legitimate visible bracketed phrase beginning with one of those words (e.g. `[Your ...]` or `[Draft ...]` used as ordinary prose) would be flagged as a false positive.
- Left intentionally unenforced, per the task; it will not block builds until wired in by the owner.
