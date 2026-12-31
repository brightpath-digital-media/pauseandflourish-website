# Claims follow-up report

## What changed

- `client/src/components/NewsletterSignup.tsx` — Replaced "Join thousands of women who receive our latest product reviews…" with "Receive our latest product reviews…". Removes the audience-size claim without adding a new one.
- `email-templates/welcome-emails.md` — Reworded the Nature Made Magnesium Glycinate line from "The #1 supplement we recommend" to "We recommend this supplement". Removes the ranking claim; no new claim added.
- `scripts/weekly-update.mjs` — Removed the efficacy claims from the RoC Retinol Eye Cream entry:
  - shortDescription: dropped "clinically proven to reduce".
  - fullReview: removed the sentence citing a RoC study claiming up to 50% reduction in fine lines and crow's feet in 12 weeks.
  - pros: replaced "Retinol is the most clinically proven anti-aging ingredient" with "Retinol is a widely studied anti-aging ingredient" and removed the "Clinical evidence for 50% reduction…" pro item.
- `scripts/validate-content-claims.mjs` — Added two new prohibited patterns:
  - audience-size claim: `join`/`joined`/`trusted by` + (optional the/over/more than) + thousands / millions / a number / numeric quantity + women / readers / people.
  - number-one recommendation claim: `#1` + up to 80 non-sentence-ending characters + `recommend*`.
  - Updated the header comment and failure message to mention audience-size claims.
- `scripts/test-validate-content-claims.mjs` — Added allowed fixture cases ("Join 2 sections…", "Join our community…", "Guidance for people…", "for readers…") and prohibited fixture cases/assertions for "Join thousands of women", "Trusted by millions of readers", "Join 10,000 people", "Trusted by a number of people", and "The #1 supplement we recommend".
- `scripts/fix_product_fields.py` — Also removed the sentence "It is the #1 dermatologist-recommended moisturizer in the US." from the CeraVe catalog copy, because the new "#1 … recommend" gate rule reported it in this scanned script and the repository scan must pass. No other edits to that script.
- `report.md` — This report.

## What was verified

- `node scripts/validate-content-claims.mjs` — passes: 170 files checked, 0 prohibited claims.
- `node scripts/test-validate-content-claims.mjs` — all assertions pass, including the new allowed and prohibited cases and the repository scan.
- `node --check` on `scripts/weekly-update.mjs`, `scripts/validate-content-claims.mjs`, and `scripts/test-validate-content-claims.mjs` — no syntax errors.

## What was not verified

- No TypeScript typecheck (`npm run check`) or production build/Vite render was run; the TSX change is copy text only inside an existing paragraph element.
- Did not regenerate email output or catalog data from `weekly-update.mjs` / `fix_product_fields.py`; edits are to the source copy in those scripts.

## Risk

- Low. Copy changes remove claims rather than add them. The added gate patterns are somewhat broad on `#1 … recommend*` (up to 80 characters within a sentence), which may flag future legitimate copy that uses "#1" and "recommend" in the same clause; the gate failure message names the offending file and phrase. The extra CeraVe sentence removal was required to keep the repo-wide scan green and is a ranking-claim removal consistent with the task.
