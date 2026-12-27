import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  checkReleaseReadiness,
  formatReleaseTrackerAtom,
  listReleaseTrackers,
  loadReleaseTracker,
  markPlatformReady,
  markReleaseDone,
  normalizePlatformKey,
  parseAtomDocument,
  parseReleaseTrackerAtom,
  platformKeyToHyphen,
} from "../scripts/release-tracker.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const productsAtPath = join(repoRoot, "catalog", "products.at");
const cliPath = join(repoRoot, "scripts", "release-tracker.mjs");

test("parseAtomDocument supports newline-separated no-comma Atom, comma-separated, comments, and nested maps", () => {
  const noComma = `
// Leading comment
version: "2.1.2"
platforms: {
    linux_aarch64: { ready: true, commit: "3819d8f02fae" }
    # hash comment
    windows_x86_64: {
        ready: true
        commit: "3819d8f02fae"
    }
}
done: false
`;
  deepEqual(parseAtomDocument(noComma), {
    version: "2.1.2",
    platforms: {
      linux_aarch64: { ready: true, commit: "3819d8f02fae" },
      windows_x86_64: { ready: true, commit: "3819d8f02fae" },
    },
    done: false,
  });

  const withCommas = `
version: "2.1.2",
platforms:  {
    linux_aarch64: { ready: true, commit: "3819d8f02fae", },
},
done: false,
`;
  deepEqual(parseAtomDocument(withCommas), {
    version: "2.1.2",
    platforms: {
      linux_aarch64: { ready: true, commit: "3819d8f02fae" },
    },
    done: false,
  });

  throws(() => parseAtomDocument(`version: "1.0.0" done: false`), /expected ',' or newline/u);
  throws(() => parseAtomDocument(`platforms: { linux_aarch64: { ready: true }`), /unclosed/u);
});

test("parseReleaseTrackerAtom normalizes aliases, boolean shorthands, leading v, and canonical format omits false", () => {
  const parsed = parseReleaseTrackerAtom(`
version: "v0.3.0"
platforms: {
    win_x64: true
    linux_arm64: { ready: true, commit: "ABCDEF123456" }
    linux_x64: false
}
done: false
`);
  equal(parsed.version, "0.3.0");
  equal(parsed.tag, "v0.3.0");
  equal(parsed.done, false);
  deepEqual(parsed.platforms, {
    linux_aarch64: { ready: true, commit: "abcdef123456" },
    windows_x86_64: { ready: true },
    linux_x86_64: { ready: false },
  });

  const formatted = formatReleaseTrackerAtom(parsed);
  equal(
    formatted,
    [
      'version: "0.3.0"',
      "platforms: {",
      '    linux_aarch64: { ready: true, commit: "abcdef123456" }',
      "    windows_x86_64: { ready: true }",
      "}",
      "done: false",
      "",
    ].join("\n"),
  );
  // Round-trip stability
  equal(formatReleaseTrackerAtom(parseReleaseTrackerAtom(formatted)), formatted);
  equal(normalizePlatformKey("linux/arm64"), "linux_aarch64");
  equal(platformKeyToHyphen("win_x64"), "windows-x86_64");
});

test("lifecycle: Spark ready -> Windows ready -> check (with drift guard) -> mark-done -> next version reset", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pacs-tracker-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const c1 = "1111111111112222222222223333333333334444";
  const c2 = "aaaaaaaabbbbccccddddeeeeffff000011112222";

  // 1. Spark marks linux_aarch64 ready
  markPlatformReady({
    product: "auto-todo",
    version: "2.1.2",
    platform: "linux_arm64",
    commit: c1,
    releasesDir: dir,
    productsAtPath,
  });
  const afterSpark = readFileSync(join(dir, "auto-todo.at"), "utf8");
  equal(
    afterSpark,
    'version: "2.1.2"\nplatforms: {\n    linux_aarch64: { ready: true, commit: "111111111111" }\n}\ndone: false\n',
  );

  // Dual-platform check fails because windows_x86_64 is not ready yet
  throws(
    () => checkReleaseReadiness({
      product: "auto-todo",
      version: "v2.1.2",
      platforms: ["linux-aarch64", "windows-x86_64"],
      releasesDir: dir,
      productsAtPath,
    }),
    /missing ready status for: windows_x86_64/u,
  );

  // 2. Windows marks windows_x86_64 ready on a different commit (drift)
  markPlatformReady({
    product: "auto-todo",
    version: "v2.1.2",
    platform: "win_x64",
    commit: c2,
    releasesDir: dir,
    productsAtPath,
  });
  throws(
    () => checkReleaseReadiness({
      product: "auto-todo",
      version: "2.1.2",
      platforms: ["linux-aarch64", "windows-x86_64"],
      commit: c2,
      releasesDir: dir,
      productsAtPath,
    }),
    /commit drift/u,
  );

  const driftAllowed = checkReleaseReadiness({
    product: "auto-todo",
    version: "2.1.2",
    platforms: ["linux-aarch64", "windows-x86_64"],
    commit: c2,
    allowCommitDrift: true,
    releasesDir: dir,
    productsAtPath,
  });
  equal(driftAllowed.ok, true);
  equal(driftAllowed.commitDrift.length, 1);

  // 3. Re-marking linux_aarch64 on c2 aligns commit, then check passes strictly
  markPlatformReady({
    product: "auto-todo",
    version: "2.1.2",
    platform: "linux-aarch64",
    commit: c2,
    releasesDir: dir,
    productsAtPath,
  });
  const strictOk = checkReleaseReadiness({
    product: "auto-todo",
    version: "2.1.2",
    platforms: ["linux_aarch64", "windows_x86_64"],
    commit: c2,
    releasesDir: dir,
    productsAtPath,
  });
  equal(strictOk.ok, true);
  equal(strictOk.commitDrift.length, 0);

  // 4. Mark done after deploy
  markReleaseDone({
    product: "auto-todo",
    version: "v2.1.2",
    platforms: ["linux-aarch64", "windows-x86_64"],
    commit: c2,
    releasesDir: dir,
    productsAtPath,
  });
  const doneState = loadReleaseTracker({ product: "auto-todo", releasesDir: dir, productsAtPath });
  equal(doneState.done, true);
  equal(doneState.platforms.linux_aarch64.commit, "aaaaaaaabbbb");

  // Mutating a done version without force is rejected
  throws(
    () => markPlatformReady({
      product: "auto-todo",
      version: "2.1.2",
      platform: "linux_aarch64",
      commit: c1,
      releasesDir: dir,
      productsAtPath,
    }),
    /already marked done/u,
  );
  // Check without allowDone fails
  throws(
    () => checkReleaseReadiness({ product: "auto-todo", version: "2.1.2", releasesDir: dir, productsAtPath }),
    /already marked done/u,
  );

  // 5. Starting next version resets platforms and done: false
  const next = markPlatformReady({
    product: "auto-todo",
    version: "2.1.3",
    platform: "linux_aarch64",
    commit: c1,
    releasesDir: dir,
    productsAtPath,
  });
  equal(next.version, "2.1.3");
  equal(next.done, false);
  deepEqual(Object.keys(next.platforms), ["linux_aarch64"]);
});

test("validation rejects unknown product, bad semver, bad commit, unknown keys, duplicate aliases, and empty done", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pacs-tracker-err-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  throws(
    () => markPlatformReady({ product: "no-such-app", version: "1.0.0", platform: "linux_aarch64", releasesDir: dir, productsAtPath }),
    /unknown product/u,
  );
  throws(() => parseReleaseTrackerAtom('version: "1.0"\ndone: false'), /invalid semver/u);
  throws(() => parseReleaseTrackerAtom('version: "1.0.0"\nplatforms: { linux_aarch64: { ready: true, commit: "xyz" } }'), /invalid platform/u);
  throws(() => parseReleaseTrackerAtom('version: "1.0.0"\nextra: true'), /unknown top-level key/u);
  throws(
    () => parseReleaseTrackerAtom('version: "1.0.0"\nplatforms: { linux_aarch64: { ready: true, foo: 1 } }'),
    /unknown key 'foo'/u,
  );
  throws(
    () => parseReleaseTrackerAtom('version: "1.0.0"\nplatforms: {\n  linux_aarch64: true\n  linux_arm64: true\n}'),
    /duplicate platform entry/u,
  );
  throws(() => parseReleaseTrackerAtom('version: "1.0.0"\nplatforms: {}\ndone: true'), /cannot set done: true/u);
  throws(() => parseReleaseTrackerAtom('version: "1.0.0"\ndone: "no"'), /must be boolean/u);
});

test("CLI end-to-end: mark-ready, check, mark-done, show --json, status --json", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pacs-tracker-cli-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));

  const run = (args) =>
    spawnSync(process.execPath, [cliPath, ...args, "--releases-dir", dir, "--products-at", productsAtPath], {
      encoding: "utf8",
    });

  let r = run(["mark-ready", "--product", "auto-todo", "--version", "2.2.0", "--platform", "linux_arm64", "--commit", "0123456789abcdef"]);
  equal(r.status, 0, r.stderr);
  r = run(["mark-ready", "--product", "auto-todo", "--version", "2.2.0", "--platform", "win_x64", "--commit", "0123456789abcdef"]);
  equal(r.status, 0, r.stderr);
  r = run(["check", "--product", "auto-todo", "--version", "v2.2.0", "--platforms", "linux-aarch64,windows-x86_64", "--commit", "0123456789abcdef"]);
  equal(r.status, 0, r.stderr);
  equal(JSON.parse(r.stdout).ok, true);
  r = run(["mark-done", "--product", "auto-todo", "--version", "2.2.0", "--platforms", "linux-aarch64,windows-x86_64", "--commit", "0123456789abcdef"]);
  equal(r.status, 0, r.stderr);
  r = run(["show", "--product", "auto-todo", "--json"]);
  equal(r.status, 0, r.stderr);
  const shown = JSON.parse(r.stdout);
  equal(shown.done, true);
  equal(shown.tag, "v2.2.0");
  r = run(["status", "--json"]);
  equal(r.status, 0, r.stderr);
  equal(JSON.parse(r.stdout).length, 1);
  // Write malformed file directly to verify status fails closed
  writeFileSync(join(dir, "auto-edit.at"), "version: 123\n", "utf8");
  r = run(["status"]);
  equal(r.status !== 0, true);
});

test("all real catalog/releases/*.at files are valid and match catalog/products.at", () => {
  const items = listReleaseTrackers({
    releasesDir: join(repoRoot, "catalog", "releases"),
    productsAtPath,
  });
  ok(items.length >= 1, "expected at least catalog/releases/auto-todo.at");
  const todo = items.find((i) => i.product === "auto-todo");
  ok(todo, "auto-todo.at must exist");
  equal(todo.version, "2.1.1");
  equal(todo.done, true);
  equal(todo.platforms.linux_aarch64?.ready, true);
  equal(todo.platforms.windows_x86_64?.ready, true);
  equal(todo.platforms.linux_aarch64?.commit, "3819d8f02fae");
});
