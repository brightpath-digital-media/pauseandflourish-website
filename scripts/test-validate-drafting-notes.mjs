#!/usr/bin/env node
/**
 * Tests for scripts/validate-drafting-notes.mjs (node only, no dependencies).
 */
import { spawnSync } from "child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "fs";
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
} finally {
  rmSync(root, { recursive: true, force: true });
}

if (failures) {
  console.error(`\n${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log("\nAll drafting-note validator tests passed.");
