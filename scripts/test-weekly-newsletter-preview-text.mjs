#!/usr/bin/env node
/**
 * Covers previewText truncation for the weekly newsletter (Q-20261218-newsletter-previewtext).
 * The old `article.excerpt.slice(0, 160)` cut mid-word and could split a model name
 * such as "S1.25". These tests pin the word-boundary behaviour and prove that
 * importing the script does not run its main flow.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import os from "node:os";
import path from "node:path";
import { truncatePreviewText } from "./prepare-weekly-newsletter.mjs";

const scriptUrl = pathToFileURL(fileURLToPath(new URL("./prepare-weekly-newsletter.mjs", import.meta.url))).href;

test("short excerpt is left unchanged and gets no ellipsis", () => {
  const short = "A short excerpt that fits well under the limit.";
  const result = truncatePreviewText(short, 160);
  assert.equal(result, short);
  assert.equal(result.endsWith("…"), false);
});

test("excerpt of exactly the limit is left unchanged", () => {
  const exact = "a".repeat(160);
  assert.equal(truncatePreviewText(exact, 160), exact);
});

test("long excerpt is cut on a word boundary within 160 chars with an ellipsis", () => {
  const long = `${"evidence ".repeat(30)}tail`;
  assert.ok(long.length > 160);
  const result = truncatePreviewText(long, 160);
  assert.ok(result.length <= 160, `length ${result.length} exceeds 160`);
  assert.ok(result.endsWith("…"), "shortened text must end with an ellipsis");
  const base = result.slice(0, -1);
  assert.ok(long.startsWith(base), "kept text must be a prefix of the excerpt");
  assert.equal(long[base.length], " ", "cut must fall on a whitespace boundary");
  assert.equal(base, base.trimEnd(), "no trailing whitespace before the ellipsis");
});

test("model name S1.25 is kept whole when it fits", () => {
  const long = `${"word ".repeat(30)}S1.25 ${"tail ".repeat(20)}`;
  const result = truncatePreviewText(long, 160);
  assert.ok(result.length <= 160);
  assert.ok(result.endsWith("S1.25…"), `expected whole model name before ellipsis, got: ${result}`);
});

test("model name S1.25 is dropped whole rather than split", () => {
  // 155 + 3 = 158 chars, so a naive slice(0, 160) would leave "S1" behind.
  const long = `${"word ".repeat(31)}ab S1.25 ${"tail ".repeat(10)}`;
  assert.equal(long.slice(0, 160).endsWith("S1"), true, "fixture must straddle the naive cut");
  const result = truncatePreviewText(long, 160);
  assert.ok(result.length <= 160);
  assert.ok(result.endsWith("ab…"), `expected cut before the model name, got: ${result}`);
  assert.equal(result.includes("S1"), false, "model name must not be partially present");
});

test("a single token longer than the budget is hard-cut to fit the limit", () => {
  const long = "S1.25".repeat(40);
  const result = truncatePreviewText(long, 160);
  assert.equal(result.length, 160, "hard cut must use the full limit");
  assert.ok(result.endsWith("…"), "hard cut must end with an ellipsis");
  const base = result.slice(0, -1);
  assert.equal(base.length, 159);
  assert.ok(long.startsWith(base), "kept text must be a prefix of the excerpt");
  assert.notEqual(result, "");
  assert.notEqual(result, "…");
});

test("a very long token with no spaces never yields an empty preview or bare ellipsis", () => {
  const long = "x".repeat(5000);
  for (const limit of [160, 80, 2]) {
    const result = truncatePreviewText(long, limit);
    assert.ok(result.length > 1, `limit ${limit}: expected more than an ellipsis, got ${JSON.stringify(result)}`);
    assert.ok(result.length <= limit, `limit ${limit}: length ${result.length} exceeds limit`);
    assert.ok(result.endsWith("…"), `limit ${limit}: expected an ellipsis`);
    assert.equal(result.slice(0, -1), long.slice(0, limit - 1), `limit ${limit}: expected a hard cut prefix`);
  }
});

test("no-space text is hard-cut at a shorter explicit limit", () => {
  const long = "abcdefghijklmnopqrstuvwxyz".repeat(10);
  const result = truncatePreviewText(long, 20);
  assert.equal(result, `${long.slice(0, 19)}…`);
});

test("hard cut does not split a UTF-16 surrogate pair", () => {
  const long = `${"a".repeat(158)}\u{1F600}${"b".repeat(20)}`;
  for (const limit of [160, 159, 158, 157, 40]) {
    const result = truncatePreviewText(long, limit);
    assert.ok(result.isWellFormed(), `limit ${limit}: result is not well-formed: ${JSON.stringify(result)}`);
    assert.ok(result.length <= limit, `limit ${limit}: length ${result.length} exceeds limit`);
  }
  const result = truncatePreviewText(long, 160);
  assert.equal(result, `${"a".repeat(158)}…`);
});

test("tiny limits never return a bare ellipsis", () => {
  for (const limit of [1, 0, -5]) {
    const result = truncatePreviewText("abcdef", limit);
    assert.equal(result, "", `limit ${limit}: expected empty string, got ${JSON.stringify(result)}`);
  }
  // Budget is 1 but the only code unit in it is a high surrogate.
  const emoji = `\u{1F600}${"b".repeat(20)}`;
  const result = truncatePreviewText(emoji, 2);
  assert.equal(result, "");
  assert.ok(truncatePreviewText("abc", 2).isWellFormed());
  assert.ok(truncatePreviewText("abc", 2).length <= 2);
});

test("importing the script does not run its main flow", () => {
  const result = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      "const m = await import(process.env.IMPORT_URL); if (typeof m.truncatePreviewText !== 'function') process.exit(2);",
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        IMPORT_URL: scriptUrl,
        NEWSLETTER_SOURCE_FILE: path.join(os.tmpdir(), "does-not-exist-products.ts"),
        NEWSLETTER_OUTPUT_DIR: path.join(os.tmpdir(), "does-not-exist-newsletters"),
        NEWSLETTER_COMMIT: "false",
      },
    },
  );
  assert.equal(result.status, 0, `import ran main flow or failed: ${result.stderr}`);
  assert.doesNotMatch(result.stderr, /NEWSLETTER_PREP_FAILED/);
  assert.doesNotMatch(result.stdout, /NEWSLETTER_PREPARED|NO_NEW_ARTICLE|ALREADY_STAGED/);
});
