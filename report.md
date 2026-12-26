# Drafting-note validator: false positives and missed notes around script comments

## What was reproduced

### Build

`node_modules` and `dist/` were absent. Dependencies were installed offline from the
existing local pnpm store (no network calls) with pnpm 10.4.1, then the Netlify build
steps were run in order:

1. `node scripts/validate-commerce-template.mjs` — passed.
2. `node scripts/validate-asins.mjs --local-only` — passed (62 products; the branch
   commit is not the daily `price-freshness rebuild ping`, so the local-only branch in
   `netlify.toml` applies).
3. `tsx scripts/extract-data.ts` — passed.
4. `node scripts/build-product-image-library.mjs` — passed (62/62).
5. `tsx scripts/render-static-bodies.tsx` — passed (330 route bodies).
6. `node scripts/generate-sitemap.mjs` — passed (330 URLs).
7. `pnpm build` (vite build + esbuild server bundle + rendered-anchor gate) — passed.
8. `node scripts/write-sync-status.mjs` — passed.
9. `node scripts/prerender.mjs` — passed (330 HTML files).
10. `node scripts/validate-image-coverage.mjs --dir dist/public` — passed (331 pages).

The working tree changes produced by the build itself (`client/public/sitemap.xml`,
`scripts/site-data.json`, and untracked `scripts/static-bodies.json`) were reverted or
removed afterwards; `dist/` is gitignored and was left in place.

### Validator on built output

Command: `node scripts/validate-drafting-notes.mjs dist/public`

Result before and after the fix:

- HTML files checked: 331
- Drafting notes found: 1
- Hit 1: `dist/public/privacy.html` —
  `[Confirm cross-border transfer mechanism and lead supervisory authority, if applicable.]`

Classification of every hit:

- **Real drafting note** (1 of 1). It is visible legal copy sourced from
  `client/src/pages/PrivacyPolicy.tsx:73`. Per the task, no page or legal copy was
  changed, so this hit is expected to remain and the non-enforced validator exits 1
  on the current build.

No false positives were produced on the current built output; the only hit is a real
note. A raw scan of all built HTML for drafting-note markers also found only this one
occurrence.

### False positives and missed notes reproduced with fixtures

Probing the original validator showed:

- **Missed notes** — HTML comments were stripped globally *before* script/style blocks
  were removed. A `<!--` inside a `<script>` or `<style>` (for example in a string or
  comment) paired with a later `-->` (in another block, a style block, or a real HTML
  comment), deleting every visible note in between. The same ordering deleted notes in
  JSON-LD strings, including `{"description":"<!-- [NEEDS SOURCE] -->"}` and notes
  between `<!--` and `-->` fields, or JSON-LD wrapped in `<!-- ... -->`.
- **False positives** — the script/style regexes ended at the first `</script>` or
  `</style>`, even inside a JS/CSS string or comment (`"</script>"`, `// </script>`,
  `/* </style> */`, `@import url("</style>")`, template literals). The remaining block
  text was then scanned as visible HTML, reporting markers inside script/style as
  visible drafting notes.

## What changed (file by file)

- `scripts/validate-drafting-notes.mjs`
  - Replaced the global comment-strip-then-regex pipeline with a small sequential HTML
    scanner (`scanHtml`) that walks comments, tags, and `<script>`/`<style>` raw-text
    blocks in document order. HTML comments are removed only outside script/style
    blocks, so comment-like sequences in script/style can no longer delete adjacent
    visible notes.
  - Added `findRawTextClose`, which finds the real closing tag while skipping JS/CSS/JSON
    strings, template literals, and JS/CSS comments; if no such closing tag is found it
    falls back to the first closing tag so malformed markup does not swallow the rest
    of the page.
  - JSON-LD bodies are still extracted from `<script type="application/ld+json">` and
    scanned (valid JSON is parsed via `jsonLdStrings`; malformed JSON-LD still falls
    back to scanning the raw source with `\uXXXX` decoding).
  - `visibleText` now uses the same scanner.
  - Marker detection, ordinary-copy exemptions, CLI behavior, and non-enforced status
    are unchanged. No build, CI, or `netlify.toml` change was made.
- `scripts/test-validate-drafting-notes.mjs`
  - Added fixtures with `<script>` and `<style>` blocks containing `<!--`, `-->`, `//`,
    `/* */`, `<script>`-comment wrappers, and strings/template literals containing
    `</div>`, `</script>`, and `</style>`, placed before, between, and after visible
    drafting notes. Each fixture asserts exit 1, exactly three notes reported, and each
    visible note named.
  - Added fixtures where a script/style `<!--` is later closed by an HTML comment, a
    style `-->`, or another block's `-->`, asserting notes between them are no longer
    missed.
  - Added a passing fixture asserting markers inside script/style (after comment-like
    or closing-tag-like sequences) are not reported (exit 0, zero findings).
  - Added JSON-LD fixtures with `<!--`/`-->` inside one string, in separate strings,
    wrapping the JSON-LD in an HTML comment, `//` and `/* */` text in strings, and a
    string containing `</script>`; each asserts the note is still reported.
- `report.md` — this report.

## What was verified and how

- `node scripts/test-validate-drafting-notes.mjs` — all assertions pass, including the
  pre-existing tests (`[Confirm ... if applicable.]`, `[TODO]`, `[NEEDS SOURCE]`,
  `[FIXME]`, `[Editor: ...]`, `[citation needed]`, `[Company Name]`, unbracketed
  `TODO:`, entity forms, meta/alt/JSON-LD, ordinary copy, invalid numeric entities).
- `node scripts/validate-drafting-notes.mjs dist/public` — 331 HTML files, 1 finding,
  the real `privacy.html` note described above.
- Full build step sequence listed above — all steps passed before the validator change;
  the validator is independent of the build and was re-run against the built `dist/`.
- `git status` — only the validator, its tests, and this report are changed.

## What was not verified

- The daily-rebuild remote Creators API / price-sync path in `netlify.toml` was not
  run (not applicable to this branch commit; network is also prohibited).
- No Netlify deploy, CI run, or real production HTML was inspected; results are from a
  local build of this checkout.
- The real legal-copy drafting note in `privacy.html` was intentionally not fixed
  because page/legal copy must not change.
- The validator remains non-enforced (no build/CI/netlify wiring).
- The local commit could not be created: `git add scripts/validate-drafting-notes.mjs
  scripts/test-validate-drafting-notes.mjs report.md` and
  `git commit -a -m "Harden drafting-note validator around script/style comments ..."`
  were both refused by the session permission check with `This command requires
  approval`. The changes are left in the working tree, uncommitted. No push, merge, or
  deploy was attempted.

## Risks

- The raw-text closing-tag scan is a lightweight JS/CSS-aware tokenizer, not a full
  parser: nested template `${...}` expressions are treated as part of the template,
  and regex literals are not tokenized specially. The fallback to the first closing
  tag limits the blast radius if a string/comment is malformed.
- Because the single real drafting note in legal copy remains, running the validator on
  the current built site still exits 1 by design; enforcement would need that note
  resolved first.
- The build regenerates `client/public/sitemap.xml`, `scripts/site-data.json`, and
  `scripts/static-bodies.json`; those build-side effects were not committed.
