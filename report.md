# Privacy Policy drafting-note cleanup

## What changed (file by file)

- `client/src/pages/PrivacyPolicy.tsx` (line 73): removed the leftover drafting note ` <strong>[Confirm cross-border transfer mechanism and lead supervisory authority, if applicable.]</strong>` from the GDPR transfer paragraph. The paragraph now ends with the existing sentence: "We will use appropriate safeguards when required by law." No legal wording was added or altered; only the bracketed note and its `<strong>` wrapper were deleted.

- `report.md`: this report.

## Search for other bracketed drafting notes

Searched `client/` and `scripts/` (`.tsx`, `.ts`, `.jsx`, `.js`, `.mjs`, `.html`, `.py`, `.json`, `.md`, `.csv`, `.txt`, `.xml`) for square-bracketed prose, drafting keywords (confirm, TODO, TBD, TBC, insert, placeholder, draft, note, verify, legal, review, counsel, etc.), and JSX text nodes containing brackets.

Findings:

- `client/src/lib/researchArticles.ts` lines 51-52: `[Recommendations for the management of menopausal vasomotor symptoms in clinical practice]` appears in the `citation` and `headline` fields of article `article-002` (rendered on the research/news pages). This is a bracketed article title (standard PubMed-style bracketing for a translated title), not a drafting note, so it was left unchanged.
- `client/public/__manus__/debug-collector.js` lines 66, 523, 565, 638: bracketed strings such as `[Streaming response - not captured]` are diagnostic log labels in a dev debugging script, not visible page text.
- No other bracketed drafting notes were found in visible page text under `client/` or `scripts/`. Remaining bracket matches were code syntax, CSS/Tailwind selectors, regex/array literals, citation brackets, or non-text data (e.g. an image URL placeholder in `scripts/generate-weekly-content.mjs`).

No replacement facts were invented for any bracketed content.

## Verification

- Inspected `git diff` for `client/src/pages/PrivacyPolicy.tsx`: one line changed, markup remains balanced.
- Ran the bracket scans described above and reviewed every prose-like match.
- Typecheck: **not run**. The worktree has no `node_modules` (`node_modules/.bin/tsc` is absent), so `npm run check` cannot run without installing dependencies, which was out of scope.

## Not verified

- No browser/render check of the Privacy Policy page.
- No TypeScript compile or test suite run (see above).

## Risk

- Low. Only a draft note was removed from a single JSX paragraph; the surrounding legal sentence is unchanged. The underlying question in the note (confirming the cross-border transfer mechanism and lead supervisory authority) remains open for legal review, but nothing was asserted in its place.
