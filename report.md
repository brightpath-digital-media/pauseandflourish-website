# Drafting-note validator hardening report

## What changed

### `scripts/validate-drafting-notes.mjs`

- Still a standalone, non-enforced script; `package.json`, `netlify.toml` and CI were not touched.
- Missing scanned folder, non-directory scan path, and folders containing no `.html`/`.htm` files now exit 1 with clear `Drafting Note Gate: ...` messages naming the path.
- Added editorial markers: `[FIXME]`, `[TODOs]` / `[TODOS]`, `[Editor: ...]`, `[NEEDS SOURCE]`, `[citation needed]`, `[Company Name]`, plus unbracketed `TODO:` in any scanned text.
- Added `&lsqb;` / `&rsqb;` (and `&lbrack;` / `&rbrack;`) entity decoding.
- Made numeric entity decoding safe: out-of-range, non-finite, and surrogate code points are left as-is instead of throwing from `String.fromCodePoint`.
- Now scans, in addition to visible text:
  - meta description `content` (`name="description"`, `property="og:description"`, `name="twitter:description"`), independent of attribute order/quoting;
  - `alt` attributes on any element;
  - strings inside `<script type="application/ld+json">` blocks (recursively through parsed JSON, with a raw fallback for malformed JSON-LD).
- Added a narrow ordinary-copy allowlist so product/UI labels such as `[Add to list]`, `[Add to cart]`, `[Replace every 3 months]`, and `[Replace filter every 6 months]` are not flagged, while editorial `[Add ...]` / `[Replace ...]` notes still are.

### `scripts/test-validate-drafting-notes.mjs`

Added CLI fixture tests for:

- missing folder and empty / non-HTML-only folders (nonzero exit and clear messages);
- each new marker, unbracketed `TODO:`, and `&lsqb;`/`&rsqb;` entity forms;
- invalid numeric entities (`&#99999999;`, `&#x110000;`, `&#xD800;`) not throwing, both alone and next to a real note;
- meta description content, alt text, and nested JSON-LD strings;
- ordinary copy passing across visible text, meta description, alt text and JSON-LD, while editorial `[Add ...]`/`[Replace ...]` notes still fail.

## Verified

- `node scripts/test-validate-drafting-notes.mjs` — all assertions passed (exit 0).
- `node --check scripts/validate-drafting-notes.mjs` and `node --check scripts/test-validate-drafting-notes.mjs` — syntax OK.
- `git diff --check` — no whitespace errors.

## Not verified

- No real `dist/public` build was scanned (no build directory in this worktree); only temp fixtures were used.
- No browser-level HTML parsing was done; extraction uses regexes tailored to the requested surfaces.

## Risks

- The validator is intentionally non-enforced, so it only catches notes when run manually.
- Ordinary-copy exemptions are heuristic allowlists; unusual UI labels starting with `Add`/`Replace` outside those patterns could still be flagged.
- Meta/alt/JSON-LD extraction is regex-based and may miss pathological malformed markup.

## Commit status

The requested local commit could not be created because the permission check required approval and denied the write commands:

- `git add scripts/validate-drafting-notes.mjs scripts/test-validate-drafting-notes.mjs` → `This command requires approval`
- `git commit -am "Harden drafting-note validator" ...` → `This command requires approval`

Changes are present in the working tree, uncommitted. Nothing was pushed, merged, or deployed.
