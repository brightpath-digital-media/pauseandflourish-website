#!/usr/bin/env node
/**
 * Tests for scripts/validate-drafting-notes.mjs (node only, no dependencies).
 */
import { spawnSync } from "child_process";
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const VALIDATOR = join(__dirname, "validate-drafting-notes.mjs");

let failures = 0;
function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
  } else {
    failures += 1;
    console.error(`  ✗ ${message}`);
  }
}

function runValidator(dir) {
  return spawnSync(process.execPath, [VALIDATOR, dir], { encoding: "utf8" });
}

const root = mkdtempSync(join(tmpdir(), "drafting-notes-test-"));
function fixture(name, files) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  for (const [relative, content] of Object.entries(files)) {
    const path = join(dir, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

function htmlPage(body, head = "") {
  return `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
}

try {
  // Passing fixture: visible citations and notes only in script/style/attributes/comments.
  const passDir = join(root, "pass");
  mkdirSync(join(passDir, "nested"), { recursive: true });
  writeFileSync(
    join(passDir, "index.html"),
    `<!doctype html><html><head><title>Policy</title>
      <style>.x::after { content: "[TODO not visible]"; }</style>
      <script>const note = "[Confirm not visible in script]";</script>
    </head><body>
      <!-- [Insert hidden comment] -->
      <p title="[Draft not visible in attribute]">See references [1] and [2].</p>
      <div data-note="[Verify not visible in attribute]"><a href="/terms">Terms [3]</a></div>
    </body></html>`,
  );
  writeFileSync(join(passDir, "nested", "other.html"), `<!doctype html><html><body><p>Ordinary [bracketed] prose.</p></body></html>`);
  const pass = runValidator(passDir);
  console.log("Passing fixture:");
  assert(pass.status === 0, `exits 0 (got ${pass.status})`);
  assert(/Drafting notes found: 0/.test(pass.stdout), "reports zero drafting notes");
  if (pass.status !== 0) console.error(pass.stderr);

  // Failing fixture: drafting note in visible text of a nested HTML file.
  const failDir = join(root, "fail");
  mkdirSync(join(failDir, "nested"), { recursive: true });
  writeFileSync(
    join(failDir, "index.html"),
    `<!doctype html><html><body><p>See references [1].</p></body></html>`,
  );
  writeFileSync(
    join(failDir, "nested", "privacy.html"),
    `<!doctype html><html><body><p>We use appropriate safeguards. <strong>[Confirm cross-border transfer mechanism and lead supervisory authority, if applicable.]</strong></p>
      <p>[TODO: replace with final text]</p></body></html>`,
  );
  const fail = runValidator(failDir);
  console.log("Failing fixture:");
  assert(fail.status === 1, `exits 1 (got ${fail.status})`);
  assert(/Drafting notes found: 2/.test(fail.stdout), "reports two drafting notes");
  assert(fail.stderr.includes("[Confirm cross-border transfer mechanism and lead supervisory authority, if applicable.]"), "reports the [Confirm ...] note");
  assert(fail.stderr.includes("[TODO: replace with final text]"), "reports the [TODO ...] note");
  assert(/nested\/privacy\.html/.test(fail.stderr), "reports the offending file path");

  // Missing scanned folder.
  console.log("Missing folder:");
  const missingPath = join(root, "does-not-exist");
  const missing = runValidator(missingPath);
  assert(missing.status === 1, `exits 1 (got ${missing.status})`);
  assert(/not found/i.test(missing.stderr), "prints a clear not-found message");
  assert(missing.stderr.includes(missingPath), "names the missing folder");
  if (missing.status !== 1) console.error(missing.stderr);

  // Running through a symlink must still detect and run the main module.
  console.log("Symlinked script path:");
  const symlinkPath = join(root, "validate-drafting-notes-link.mjs");
  symlinkSync(VALIDATOR, symlinkPath);
  const symlinkMissing = spawnSync(process.execPath, [symlinkPath, missingPath], { encoding: "utf8" });
  assert(
    symlinkMissing.status === 1,
    `missing folder via symlink exits 1 (got ${symlinkMissing.status})`,
  );
  assert(
    /not found/i.test(symlinkMissing.stderr),
    "missing folder via symlink prints a clear not-found message",
  );
  assert(symlinkMissing.stderr.includes(missingPath), "missing folder via symlink names the folder");
  const symlinkPass = spawnSync(process.execPath, [symlinkPath, passDir], { encoding: "utf8" });
  assert(
    symlinkPass.status === 0,
    `passing folder via symlink exits 0 (got ${symlinkPass.status})`,
  );
  assert(
    /HTML files checked: 2/.test(symlinkPass.stdout),
    "passing folder via symlink prints the report",
  );
  if (symlinkMissing.status !== 1) console.error(symlinkMissing.stderr);
  if (symlinkPass.status !== 0) console.error(symlinkPass.stderr);

  // Folder with no HTML files.
  console.log("Folder with no HTML files:");
  const emptyDir = fixture("empty", {});
  const empty = runValidator(emptyDir);
  assert(empty.status === 1, `exits 1 for an empty folder (got ${empty.status})`);
  assert(/no HTML files/i.test(empty.stderr), "prints a clear no-HTML-files message");
  const textOnlyDir = fixture("text-only", { "notes.txt": "[TODO: not an HTML file]" });
  const textOnly = runValidator(textOnlyDir);
  assert(textOnly.status === 1, `exits 1 when only non-HTML files exist (got ${textOnly.status})`);
  assert(/no HTML files/i.test(textOnly.stderr), "prints a clear no-HTML-files message for non-HTML files");

  // New drafting-note markers, unbracketed TODO:, and bracketed entity forms.
  console.log("New markers:");
  const newMarkerCases = [
    { label: "[FIXME]", html: htmlPage("<p>[FIXME]</p>"), expected: ["[FIXME]"] },
    { label: "[TODOs]", html: htmlPage("<p>[TODOs]</p>"), expected: ["[TODOs]"] },
    {
      label: "[Editor: ...]",
      html: htmlPage("<p>[Editor: verify the dosage claim]</p>"),
      expected: ["[Editor: verify the dosage claim]"],
    },
    { label: "[NEEDS SOURCE]", html: htmlPage("<p>[NEEDS SOURCE]</p>"), expected: ["[NEEDS SOURCE]"] },
    {
      label: "[citation needed]",
      html: htmlPage("<p>Vitamin D supports immunity [citation needed].</p>"),
      expected: ["[citation needed]"],
    },
    { label: "[Company Name]", html: htmlPage("<p>&copy; 2026 [Company Name]</p>"), expected: ["[Company Name]"] },
    {
      label: "unbracketed TODO:",
      html: htmlPage("<p>Our team reviews each product. TODO: add the founder bio.</p>"),
      expected: ["TODO:"],
    },
    {
      label: "&lsqb; &rsqb; entity forms",
      html: htmlPage(
        "<p>&lsqb;FIXME&rsqb; &lsqb;citation needed&rsqb; &lsqb;TODOs: finish&rsqb; &lsqb;Company Name&rsqb; &lsqb;Editor: check&rsqb; &lsqb;NEEDS SOURCE&rsqb;</p>",
      ),
      expected: [
        "[FIXME]",
        "[citation needed]",
        "[TODOs: finish]",
        "[Company Name]",
        "[Editor: check]",
        "[NEEDS SOURCE]",
      ],
    },
  ];
  for (const { label, html, expected } of newMarkerCases) {
    const dir = fixture(`marker-${label.replace(/[^a-z0-9]+/gi, "-")}`, { "index.html": html });
    const result = runValidator(dir);
    assert(result.status === 1, `${label}: exits 1 (got ${result.status})`);
    for (const note of expected) {
      assert(result.stderr.includes(note), `${label}: reports ${note}`);
    }
  }

  // Invalid numeric character references must not throw.
  console.log("Invalid numeric entities:");
  const invalidEntityPassDir = fixture("invalid-entity-pass", {
    "index.html": htmlPage("<p>Ranges &#99999999; and &#x110000; and &#xD800;.</p>"),
  });
  const invalidEntityPass = runValidator(invalidEntityPassDir);
  assert(invalidEntityPass.status === 0, `exits 0 with invalid numeric entities (got ${invalidEntityPass.status})`);
  assert(
    !/RangeError|Invalid code point/i.test(invalidEntityPass.stderr),
    "does not throw on invalid numeric entities",
  );
  const invalidEntityFailDir = fixture("invalid-entity-fail", {
    "index.html": htmlPage("<p>&#99999999; [FIXME]</p>"),
  });
  const invalidEntityFail = runValidator(invalidEntityFailDir);
  assert(invalidEntityFail.status === 1, `still flags notes alongside invalid entities (got ${invalidEntityFail.status})`);
  assert(invalidEntityFail.stderr.includes("[FIXME]"), "reports the note next to an invalid entity");
  assert(
    !/RangeError|Invalid code point/i.test(invalidEntityFail.stderr),
    "does not throw when an invalid entity precedes a note",
  );

  // Meta description, alt text and JSON-LD strings.
  console.log("Meta description, alt text and JSON-LD:");
  const metaDir = fixture("meta-description", {
    "index.html": htmlPage("<p>Ordinary body copy.</p>", '<meta content="[TODO: meta description copy]" name="description">'),
  });
  const metaResult = runValidator(metaDir);
  assert(metaResult.status === 1, `meta description: exits 1 (got ${metaResult.status})`);
  assert(metaResult.stderr.includes("[TODO: meta description copy]"), "meta description: reports the note");

  const altDir = fixture("alt-text", {
    "index.html": htmlPage('<img src="/x.jpg" alt="[FIXME in alt]"><img src="/y.jpg" alt="&lsqb;Company Name&rsqb;">'),
  });
  const altResult = runValidator(altDir);
  assert(altResult.status === 1, `alt text: exits 1 (got ${altResult.status})`);
  assert(altResult.stderr.includes("[FIXME in alt]"), "alt text: reports a plain note");
  assert(altResult.stderr.includes("[Company Name]"), "alt text: reports a note in entity form");

  const jsonLdDir = fixture("json-ld", {
    "index.html": htmlPage(
      "<p>Ordinary body copy.</p>",
      `<script type="application/ld+json">${JSON.stringify({
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            name: "Pause and Flourish",
            description: "[NEEDS SOURCE]",
            publisher: { "@type": "Organization", name: "[Company Name]" },
          },
        ],
      })}</script>`,
    ),
  });
  const jsonLdResult = runValidator(jsonLdDir);
  assert(jsonLdResult.status === 1, `JSON-LD: exits 1 (got ${jsonLdResult.status})`);
  assert(jsonLdResult.stderr.includes("[NEEDS SOURCE]"), "JSON-LD: reports a top-level string");
  assert(jsonLdResult.stderr.includes("[Company Name]"), "JSON-LD: reports a nested string");

  // Comment-like sequences inside <script>/<style> blocks must neither hide
  // visible drafting notes nor expose hidden block contents as visible text.
  console.log("Script/style comment-like sequences:");
  const scriptStyleContentCases = [
    {
      label: "<!-- sequence",
      block: `<script>const opener = "<!--";</script><style>/* <!-- */</style>`,
    },
    {
      label: "--> sequence",
      block: `<script>const closer = "-->";</script><style>.x::after { content: "-->"; }</style>`,
    },
    {
      label: "// sequence",
      block: `<script>// [TODO not visible] //</script><style>/* // */</style>`,
    },
    {
      label: "/* */ sequence",
      block: `<script>/* [TODO not visible] */</script><style>/* [TODO not visible] */</style>`,
    },
    {
      label: "strings containing </div>",
      block: `<script>const markup = "</div>";</script><style>.x::after { content: "</div>"; }</style>`,
    },
    {
      label: "HTML comment wrapper inside blocks",
      block: `<script><!--\nconst a = 1;\n--></script><style><!--\n.x {}\n--></style>`,
    },
  ];
  for (const { label, block } of scriptStyleContentCases) {
    const dir = fixture(`script-style-${label.replace(/[^a-z0-9]+/gi, "-")}`, {
      "index.html": htmlPage(
        `<p>[TODO: visible before]</p>${block}<p>[TODO: visible middle]</p>${block}<p>[TODO: visible after]</p>`,
      ),
    });
    const result = runValidator(dir);
    assert(result.status === 1, `${label}: exits 1 (got ${result.status})`);
    assert(/Drafting notes found: 3/.test(result.stdout), `${label}: reports exactly the three visible notes`);
    for (const note of [
      "[TODO: visible before]",
      "[TODO: visible middle]",
      "[TODO: visible after]",
    ]) {
      assert(result.stderr.includes(note), `${label}: reports ${note}`);
    }
  }

  // A script/style "<!--" must not pair with a later "-->" (in another block
  // or an HTML comment) to delete visible notes in between.
  const commentLeakCases = [
    {
      label: "script <!-- closed by an HTML comment",
      html: htmlPage(
        `<p>[TODO: leak before]</p><script>const open = "<!--";</script><p>[TODO: leak middle]</p><!-- closes the earlier opener --><p>[TODO: leak after]</p>`,
      ),
    },
    {
      label: "style <!-- closed by a script -->",
      html: htmlPage(
        `<p>[TODO: leak before]</p><style>/* <!-- */</style><p>[TODO: leak middle]</p><script>const close = "-->";</script><p>[TODO: leak after]</p>`,
      ),
    },
    {
      label: "script // <!-- closed by a style -->",
      html: htmlPage(
        `<p>[TODO: leak before]</p><script>// <!--</script><p>[TODO: leak middle]</p><style>/* --> */</style><p>[TODO: leak after]</p>`,
      ),
    },
  ];
  for (const { label, html } of commentLeakCases) {
    const dir = fixture(`comment-leak-${label.replace(/[^a-z0-9]+/gi, "-")}`, { "index.html": html });
    const result = runValidator(dir);
    assert(result.status === 1, `${label}: exits 1 (got ${result.status})`);
    assert(/Drafting notes found: 3/.test(result.stdout), `${label}: reports exactly three notes`);
    for (const note of ["[TODO: leak before]", "[TODO: leak middle]", "[TODO: leak after]"]) {
      assert(result.stderr.includes(note), `${label}: reports ${note}`);
    }
  }

  // Markers inside script/style blocks (including after a comment-like or
  // closing-tag-like sequence) must not be reported as visible copy.
  const hiddenMarkerDir = fixture("script-style-hidden-markers", {
    "index.html": htmlPage(
      [
        `<script>const a = "<\\/script>"; const b = "[TODO: not visible in script string]";</script>`,
        `<script>// [TODO: not visible in line comment]</script>`,
        `<script>/* [TODO: not visible inside block comment] */</script>`,
        `<script>const template = \`[TODO: not visible inside template]\`;</script>`,
        `<style>.x::after { content: "<\\/style>"; } .y { content: "[TODO: not visible in style string]"; }</style>`,
        `<style>/* [TODO: not visible inside css comment] */</style>`,
        `<script>/* <!-- --> [Confirm not visible] */</script>`,
        `<style>.z::before { content: "<!-- [Verify not visible] -->"; }</style>`,
        `<p>Visible ordinary copy.</p>`,
      ].join("\n"),
    ),
  });
  const hiddenMarker = runValidator(hiddenMarkerDir);
  assert(
    hiddenMarker.status === 0,
    `exits 0 when markers appear only inside script/style blocks (got ${hiddenMarker.status})`,
  );
  assert(/Drafting notes found: 0/.test(hiddenMarker.stdout), "reports zero drafting notes for hidden markers");
  if (hiddenMarker.status !== 0) console.error(hiddenMarker.stderr);

  // JSON-LD strings must still be scanned when comments or comment-like
  // sequences appear in or around the JSON-LD script.
  console.log("JSON-LD with comment-like sequences:");
  const jsonLdCommentCases = [
    {
      label: "comment delimiters around a note in one string",
      html: htmlPage(
        "<p>Ordinary body copy.</p>",
        `<script type="application/ld+json">${JSON.stringify({
          description: "<!-- [NEEDS SOURCE] -->",
        })}</script>`,
      ),
      expected: ["[NEEDS SOURCE]"],
    },
    {
      label: "comment delimiters in separate JSON-LD strings",
      html: htmlPage(
        "<p>Ordinary body copy.</p>",
        `<script type="application/ld+json">${JSON.stringify({
          a: "<!--",
          b: "[TODO: jsonld between]",
          c: "-->",
        })}</script><!-- closes the earlier opener -->`,
      ),
      expected: ["[TODO: jsonld between]"],
    },
    {
      label: "JSON-LD wrapped in an HTML comment",
      html: htmlPage(
        "<p>Ordinary body copy.</p>",
        `<script type="application/ld+json"><!-- {"description":"[NEEDS SOURCE]"} --></script>`,
      ),
      expected: ["[NEEDS SOURCE]"],
    },
    {
      label: "JSON-LD strings containing // and /* */",
      html: htmlPage(
        "<p>Ordinary body copy.</p>",
        `<script type="application/ld+json">${JSON.stringify({
          description: "// [FIXME] /* [TODO: jsonld comment-like] */",
        })}</script>`,
      ),
      expected: ["[FIXME]", "[TODO: jsonld comment-like]"],
    },
    {
      // Browsers close the script at the first </script>, even inside a JSON
      // string, so the block is no longer valid JSON-LD: [FIXME] is reported
      // from the truncated raw JSON-LD body and [NEEDS SOURCE] as visible
      // text (rather than both as JSON-LD strings).
      label: "JSON-LD string containing </script> closes the script (browser parsing)",
      html: htmlPage(
        "<p>Ordinary body copy.</p>",
        `<script type="application/ld+json">${JSON.stringify({
          description: "[FIXME] </script> [NEEDS SOURCE]",
        })}</script>`,
      ),
      expected: ["[FIXME]", "[NEEDS SOURCE]"],
      expectedCount: 2,
    },
  ];
  for (const { label, html, expected, expectedCount } of jsonLdCommentCases) {
    const dir = fixture(`jsonld-comments-${label.replace(/[^a-z0-9]+/gi, "-")}`, { "index.html": html });
    const result = runValidator(dir);
    assert(result.status === 1, `${label}: exits 1 (got ${result.status})`);
    for (const note of expected) {
      assert(result.stderr.includes(note), `${label}: reports ${note}`);
    }
    if (expectedCount !== undefined) {
      assert(
        new RegExp(`Drafting notes found: ${expectedCount}\\b`).test(result.stdout),
        `${label}: reports exactly ${expectedCount} notes`,
      );
    }
  }

  // Browser raw-text parsing: a closing tag ends script/style even when it
  // appears inside a JS/CSS string, template literal, comment or regex, so a
  // later visible note must be reported.
  console.log("Browser raw-text closing tags:");
  const rawTextCloseCases = [
    {
      label: "script block comment",
      body: `<script>/* x </script><p>[Confirm X]</p><script>/* y */</script>`,
    },
    {
      label: "script backtick template",
      body: `<script>const t = \`x </script><p>[Confirm X]</p><script>/* y */</script>`,
    },
    {
      label: "style comment",
      body: `<style>/* x </style><p>[Confirm X]</p><style>/* y */</style>`,
    },
    {
      label: "script regex literal followed by comment in another script",
      body: `<script>const r=/\\/*/;</script><p>[Confirm X]</p><script>/* */</script>`,
    },
    {
      label: "script string containing </script>",
      body: `<script>const end = "</script>";</script><p>[Confirm X]</p>`,
    },
    {
      label: "style string containing </style>",
      body: `<style>.x::after { content: "</style>"; }</style><p>[Confirm X]</p>`,
    },
    {
      label: "script line comment containing </script>",
      body: `<script>// </script><p>[Confirm X]</p><script>/* y */</script>`,
    },
    {
      label: "</script foo> closes the element",
      body: `<script>/* x </script foo><p>[Confirm X]</p><script>/* y */</script>`,
    },
    {
      label: "</script/> closes the element",
      body: `<script>/* x </script/><p>[Confirm X]</p><script>/* y */</script>`,
    },
  ];
  for (const { label, body } of rawTextCloseCases) {
    const dir = fixture(`raw-text-close-${label.replace(/[^a-z0-9]+/gi, "-")}`, {
      "index.html": htmlPage(body),
    });
    const result = runValidator(dir);
    assert(result.status === 1, `${label}: exits 1 (got ${result.status})`);
    assert(result.stderr.includes("[Confirm X]"), `${label}: reports [Confirm X]`);
  }

  // RCDATA elements: `<!--` inside textarea/title is text, not an HTML
  // comment, and must not hide a later visible note.
  console.log("RCDATA elements:");
  for (const tag of ["textarea", "title"]) {
    const dir = fixture(`rcdata-${tag}`, {
      "index.html": htmlPage(`<${tag}><!--</${tag}><p>[Confirm X]</p>`),
    });
    const result = runValidator(dir);
    assert(result.status === 1, `${tag}: exits 1 (got ${result.status})`);
    assert(result.stderr.includes("[Confirm X]"), `${tag}: reports the later [Confirm X] note`);
  }

  // Contents of noscript, iframe and xmp are not visible page text.
  console.log("Non-visible elements:");
  for (const tag of ["noscript", "iframe", "xmp"]) {
    const hiddenOnlyDir = fixture(`hidden-${tag}`, {
      "index.html": htmlPage(
        `<${tag}><p>[Confirm hidden in ${tag}]</p></${tag}><p>Visible copy.</p>`,
      ),
    });
    const hiddenOnly = runValidator(hiddenOnlyDir);
    assert(
      hiddenOnly.status === 0,
      `${tag}: exits 0 when notes appear only inside <${tag}> (got ${hiddenOnly.status})`,
    );
    assert(
      /Drafting notes found: 0/.test(hiddenOnly.stdout),
      `${tag}: does not report notes inside <${tag}>`,
    );
    if (hiddenOnly.status !== 0) console.error(hiddenOnly.stderr);

    const afterDir = fixture(`hidden-${tag}-visible-after`, {
      "index.html": htmlPage(
        `<${tag}><!-- [Confirm hidden in ${tag}] --></${tag}><p>[Confirm visible after ${tag}]</p>`,
      ),
    });
    const after = runValidator(afterDir);
    assert(after.status === 1, `${tag}: still reports a note after <${tag}> (got ${after.status})`);
    assert(
      after.stderr.includes(`[Confirm visible after ${tag}]`),
      `${tag}: reports [Confirm visible after ${tag}]`,
    );
    assert(
      !after.stderr.includes(`[Confirm hidden in ${tag}]`),
      `${tag}: does not report the hidden note`,
    );
  }

  // A self-closed <script/> inside SVG ends immediately and must not swallow
  // the visible text that follows it.
  console.log("Self-closed script in SVG:");
  const svgSelfClosedCases = [
    {
      label: "self-closed script followed by a later script",
      body: `<svg><script xlink:href="/a.js"/></svg><p>[Confirm after svg script]</p><script>const later = 1;</script>`,
      expected: ["[Confirm after svg script]"],
      expectedCount: 1,
    },
    {
      label: "self-closed script with whitespace before slash close",
      body: `<svg><g><script href="/b.js" /></g></svg><p>[Confirm before]</p><p>[Confirm after]</p><script>const later = 2;</script>`,
      expected: ["[Confirm before]", "[Confirm after]"],
      expectedCount: 2,
    },
  ];
  for (const { label, body, expected, expectedCount } of svgSelfClosedCases) {
    const dir = fixture(`svg-self-closed-script-${label.replace(/[^a-z0-9]+/gi, "-")}`, {
      "index.html": htmlPage(body),
    });
    const result = runValidator(dir);
    assert(result.status === 1, `${label}: exits 1 (got ${result.status})`);
    assert(
      new RegExp(`Drafting notes found: ${expectedCount}\\b`).test(result.stdout),
      `${label}: reports exactly ${expectedCount} notes`,
    );
    for (const note of expected) {
      assert(result.stderr.includes(note), `${label}: reports ${note}`);
    }
  }

  // Self-closed iframe, noscript and xmp inside SVG or MathML (foreign content)
  // are empty elements and must not swallow the visible text after them.
  console.log("Self-closed hidden raw-text elements in foreign content:");
  for (const foreign of ["svg", "math"]) {
    for (const tag of ["iframe", "noscript", "xmp"]) {
      const body =
        `<${foreign}><g><${tag} src="/x"/></g></${foreign}>` +
        `<p>[Confirm after ${foreign} ${tag}]</p>`;
      const dir = fixture(`foreign-self-closed-${foreign}-${tag}`, {
        "index.html": htmlPage(body),
      });
      const result = runValidator(dir);
      assert(result.status === 1, `${foreign} ${tag}: exits 1 (got ${result.status})`);
      assert(
        /Drafting notes found: 1\b/.test(result.stdout),
        `${foreign} ${tag}: reports exactly one note`,
      );
      assert(
        result.stderr.includes(`[Confirm after ${foreign} ${tag}]`),
        `${foreign} ${tag}: reports the later note`,
      );
    }
  }

  // A self-closed <style/> inside SVG or MathML (foreign content) is an empty
  // element and must not swallow markup up to a later `<style></style>`.
  console.log("Self-closed style in foreign content:");
  for (const foreign of ["svg", "math"]) {
    const note = `[TODO after ${foreign} style]`;
    const body = `<${foreign}><style/></${foreign}><p>${note}</p><style></style>`;
    const dir = fixture(`foreign-self-closed-${foreign}-style`, {
      "index.html": htmlPage(body),
    });
    const result = runValidator(dir);
    assert(result.status === 1, `${foreign} style: exits 1 (got ${result.status})`);
    assert(
      /Drafting notes found: 1\b/.test(result.stdout),
      `${foreign} style: reports the note exactly once`,
    );
    assert(result.stderr.includes(note), `${foreign} style: reports ${note}`);
  }

  // Ordinary bracketed copy must not be flagged.
  console.log("Ordinary copy:");
  const ordinaryDir = fixture("ordinary-copy", {
    "index.html": htmlPage(
      '<p>[Add to list]</p><p>[Replace every 3 months]</p><p>[Add to cart]</p>' +
        '<p>[Your Privacy Choices]</p><p>[your privacy choices]</p>' +
        '<img src="/x.jpg" alt="[Add to bag]"><img src="/y.jpg" alt="[Replace filter every 6 months]">' +
        '<img src="/z.jpg" alt="[Your Privacy Choices]">',
      '<meta name="description" content="[Add to list] and [Replace every 3 months], [Your Privacy Choices]">' +
        '<script type="application/ld+json">{"description":"[Add to wishlist] [Replace every 30 days] [Your Privacy Choices]"}</script>',
    ),
  });
  const ordinary = runValidator(ordinaryDir);
  console.log("Passing ordinary copy fixture:");
  assert(ordinary.status === 0, `exits 0 (got ${ordinary.status})`);
  assert(/Drafting notes found: 0/.test(ordinary.stdout), "reports zero drafting notes for ordinary copy");
  if (ordinary.status !== 0) console.error(ordinary.stderr);

  const editorialAddReplaceDir = fixture("editorial-add-replace", {
    "index.html": htmlPage(
      "<p>[Add a testimonial from a customer]</p><p>[Replace this placeholder with final copy]</p>",
    ),
  });
  const editorialAddReplace = runValidator(editorialAddReplaceDir);
  assert(
    editorialAddReplace.status === 1,
    `editorial [Add ...] / [Replace ...] notes still fail (got ${editorialAddReplace.status})`,
  );
  assert(
    editorialAddReplace.stderr.includes("[Add a testimonial from a customer]"),
    "reports the editorial [Add ...] note",
  );
  assert(
    editorialAddReplace.stderr.includes("[Replace this placeholder with final copy]"),
    "reports the editorial [Replace ...] note",
  );

  const yourDraftDir = fixture("editorial-your", {
    "index.html": htmlPage("<p>[Your company name]</p>"),
  });
  const yourDraft = runValidator(yourDraftDir);
  assert(
    yourDraft.status === 1,
    `other [Your ...] drafting notes still fail (got ${yourDraft.status})`,
  );
  assert(
    yourDraft.stderr.includes("[Your company name]"),
    "reports the [Your ...] drafting note",
  );
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures) {
  console.error(`\n${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log("\nAll drafting-note validator tests passed.");
