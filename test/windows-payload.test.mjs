import { deepEqual, doesNotMatch as notMatch, equal, match, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, createPublicKey } from "node:crypto";
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { publishIndex } from "../scripts/publish-index.mjs";
import { verifyIndex } from "../scripts/index-signature.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";
import { buildZipBuffer, readZipEntries, withCorruptedCrc32 } from "./support/zip-codec.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const scriptPath = join(repoRoot, "scripts", "package-windows.ps1");
const realProducts = join(repoRoot, "catalog", "products.json");
const realApprovals = join(repoRoot, "catalog", "approved-repositories.json");
const prepDir = process.env.PACS_PAYLOAD_PREP;
if (!prepDir) throw new Error("preparation failure: PACS_PAYLOAD_PREP must point to scripts/prepare-payload-tools.mjs output");
const packagerExe = process.env.PACS_PACKAGER ?? join(prepDir, "build-packager", "pacs-packager.exe");
const indexerExe = process.env.PACS_INDEXER ?? join(prepDir, "build-indexer", "pacs-indexer.exe");
const coreBin = process.env.PACS_CORE_BIN ?? "D:/autostack/auto-man/target/debug/deps/auto.exe";
for (const [label, p] of [["packager", packagerExe], ["indexer", indexerExe], ["AutoMan Core", coreBin],
  ["sample AuroraNote", join(prepDir, "samples", "AuroraNote.exe")],
  ["sample QuartzPad", join(prepDir, "samples", "QuartzPad.exe")]]) {
  if (!existsSync(p)) throw new Error(`preparation failure: missing ${label} executable: ${p}`);
}

const scratchRoot = resolve(process.env.PACS_TEST_ROOT ?? tmpdir());
mkdirSync(scratchRoot, { recursive: true });
const KEY_ID = "fixture-v1";
const MANIFEST_REL = "resources/release-manifest.json";
const MANIFEST_ZIP = "payload/resources/release-manifest.json";

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const saveJson = (path, value) => { writeFileSync(path, JSON.stringify(value, null, 2), "utf8"); return path; };

function freshDir(prefix) {
  return mkdtempSync(join(scratchRoot, prefix));
}

function cleanupDirs(t, ...dirs) {
  t.after(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });
}

function testCase(name, fn) {
  test(name, { timeout: 20_000 }, async (t) => {
    const started = performance.now();
    await fn(t);
    const elapsedMs = performance.now() - started;
    if (process.env.PACS_TIMINGS_FILE) {
      appendFileSync(process.env.PACS_TIMINGS_FILE, JSON.stringify({ name, elapsed_ms: Number(elapsedMs.toFixed(3)) }) + "\n");
    }
    ok(elapsedMs <= 10_000, `${name} exceeded the 10-second case limit: ${elapsedMs.toFixed(3)} ms`);
  });
}

function runPwsh(args, env = {}) {
  const res = spawnSync("pwsh", ["-NoProfile", "-File", scriptPath, ...args], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 25_000,
    env: { ...process.env, PACS_PACKAGER: packagerExe, ...env },
  });
  return { code: res.status, stdout: res.stdout ?? "", stderr: res.stderr ?? "", all: `${res.stdout ?? ""}\n${res.stderr ?? ""}` };
}

function runPackage(inputDir, metadataPath, outputDir, extraArgs = [], env = {}) {
  const args = ["-InputDir", inputDir, "-Metadata", metadataPath, "-OutputDir", outputDir, ...extraArgs];
  const res = runPwsh(args, env);
  equal(res.code, 0, `package failed: ${res.all}`);
  return JSON.parse(res.stdout.trim().split(/\r?\n/u).pop());
}

function runVerify(metadataPath, outputDir, extraArgs = []) {
  return runPwsh(["-VerifyOnly", "-Metadata", metadataPath, "-OutputDir", outputDir, ...extraArgs]);
}

function verifyOk(metadataPath, outputDir, extraArgs = []) {
  const res = runVerify(metadataPath, outputDir, extraArgs);
  equal(res.code, 0, `VerifyOnly failed: ${res.all}`);
  return JSON.parse(res.stdout.trim().split(/\r?\n/u).pop());
}

function treeShaMap(rootDir) {
  const out = {};
  const walk = (dir) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, item.name);
      if (item.isDirectory()) walk(full);
      else out[item.relativeName ?? full.slice(rootDir.length + 1).replace(/\\/gu, "/")] = sha256(readFileSync(full));
    }
  };
  walk(rootDir);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function fileBytesMap(dir) {
  return treeShaMap(dir);
}

function expectedZipName(meta) {
  return `${meta.id}-${meta.version}-windows-x86_64-${meta.source_commit.slice(0, 12)}.zip`;
}

function assertCandidateMatchesInput(meta, inputDir, outDir, productsRegistry) {
  const zipName = expectedZipName(meta);
  deepEqual(readdirSync(outDir).sort(), [zipName, `${zipName}.sha256`, "artifact.json"].sort());
  const zipBytes = readFileSync(join(outDir, zipName));
  const zipHash = sha256(zipBytes);
  equal(readFileSync(join(outDir, `${zipName}.sha256`), "utf8").trim(), zipHash);

  const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  deepEqual(Object.keys(artifact), [
    "id", "title", "summary", "version", "os", "arch", "repository_url", "release_url", "url",
    "source_commit", "bytes", "sha256", "archive", "manifest_path", "entrypoint", "runtime_requirements",
  ]);
  equal(artifact.id, meta.id);
  equal(artifact.version, meta.version);
  equal(artifact.os, "windows");
  equal(artifact.arch, "x86_64");
  equal(artifact.archive, "zip");
  equal(artifact.source_commit, meta.source_commit);
  equal(artifact.manifest_path, MANIFEST_ZIP);
  equal(artifact.entrypoint, `payload/${meta.entrypoint}`);
  equal(artifact.bytes, zipBytes.byteLength);
  equal(artifact.sha256, zipHash);
  equal(artifact.url, `${meta.repository_url}/releases/download/${meta.tag}/${zipName}`);
  equal(artifact.release_url, `${meta.repository_url}/releases/tag/${meta.tag}`);
  if (productsRegistry) {
    const reg = productsRegistry.find((p) => p.id === meta.id);
    equal(artifact.title, reg.title);
  }
  deepEqual(artifact.runtime_requirements, meta.runtime_requirements);

  const entries = readZipEntries(zipBytes).filter((e) => !e.isDir);
  equal(entries.length <= 10_000, true);
  const manifestEntry = entries.find((e) => e.name === MANIFEST_ZIP);
  ok(manifestEntry, "manifest entry exists in ZIP");
  const manifest = JSON.parse(manifestEntry.data.toString("utf8"));
  equal(manifest.app, meta.id);
  equal(manifest.version, meta.version);
  equal(manifest.source_revision, meta.source_commit);
  const paths = manifest.files.map((f) => f.path);
  deepEqual(paths, [...paths].sort(), "manifest files sorted stably by relative path");

  const payloadEntries = entries.filter((e) => e.name !== MANIFEST_ZIP);
  equal(payloadEntries.length, manifest.files.length, "archive non-manifest files equal manifest list");
  const byName = new Map(payloadEntries.map((e) => [e.name, e.data]));
  for (const file of manifest.files) {
    ok(!paths.includes(MANIFEST_REL), "manifest does not self-reference");
    const entryBytes = byName.get(`payload/${file.path}`);
    ok(entryBytes, `archive contains payload/${file.path}`);
    equal(entryBytes.byteLength, file.bytes, `bytes match for ${file.path}`);
    equal(sha256(entryBytes), file.sha256, `sha256 match for ${file.path}`);
  }
  for (const entry of payloadEntries) {
    const rel = entry.name.slice("payload/".length);
    ok(readFileSync(join(inputDir, ...rel.split("/"))).equals(entry.data), `ZIP content matches InputDir for ${rel}`);
  }
  ok(byName.has(`payload/${meta.entrypoint}`), "entrypoint present in archive payload");
  return { artifact, zipBytes };
}

function writeBasicSample(root, overrides = {}) {
  const inputDir = join(root, "input");
  mkdirSync(join(inputDir, "res"), { recursive: true });
  writeFileSync(join(inputDir, "app.exe"), Buffer.from("MZ sample executable bytes for packaging"));
  writeFileSync(join(inputDir, "res", "data.txt"), Buffer.from("resource-data-123"));
  const meta = {
    id: "alpha-app",
    title: "Alpha App",
    summary: "Alpha sample",
    version: "0.2.0",
    source_commit: "0123456789abcdef0123456789abcdef01234567",
    repository_url: "https://github.com/auto-stack/alpha-app",
    tag: "v0.2.0",
    entrypoint: "app.exe",
    runtime_requirements: [],
    ...overrides,
  };
  const metaPath = join(dirname(inputDir), "meta.json");
  saveJson(metaPath, meta);
  const products = [
    { id: "alpha-app", title: "Alpha App", delivery: "user-zip" },
  ];
  const productsPath = join(dirname(inputDir), "products.json");
  saveJson(productsPath, { schema: "auto-pacs-products/1", products });
  const approvalsPath = join(dirname(inputDir), "approvals.json");
  saveJson(approvalsPath, {});
  return { inputDir, meta, metaPath, products, productsPath, approvalsPath };
}

function formalCatalogSnapshot() {
  return ["products.json", "approved-repositories.json", "stable-candidate.json", "stable-trust.json"]
    .map((name) => sha256(readFileSync(join(repoRoot, "catalog", name)))).join(",");
}

// V-01 / AC-01
testCase("V-01 two products package with hidden/unicode resources and VerifyOnly is read-only", (t) => {
  const root = freshDir("pacs-v01-");
  cleanupDirs(t, root);
  const specs = [
    {
      id: "auto-edit", title: "AutoEdit", version: "1.2.3-alpha.1", commit: "a".repeat(40),
      repo: "https://github.com/auto-stack/auto-edit", tag: "v1.2.3-alpha.1", entry: "bin 目录/编辑器 主程序.exe", runtimes: [],
    },
    {
      id: "auto-explorer", title: "AutoExplorer", version: "0.9.0+build.7", commit: "b".repeat(40),
      repo: "https://github.com/auto-stack/auto-explorer", tag: "v0.9.0", entry: "tools/Explorer View.EXE",
      runtimes: [
        { id: "windows-webview2", name: "Microsoft Edge WebView2 Runtime (Evergreen)" },
        { id: "windows-vc-runtime-x64", name: "Microsoft Visual C++ 2015-2022 Redistributable (x64)" },
      ],
    },
  ];
  const registry = JSON.parse(readFileSync(realProducts, "utf8")).products;
  for (const spec of specs) {
    const dir = join(root, spec.id);
    const inputDir = join(dir, "input");
    mkdirSync(join(inputDir, ...spec.entry.split("/").slice(0, -1)), { recursive: true });
    mkdirSync(join(inputDir, "资源 目录"), { recursive: true });
    mkdirSync(join(inputDir, ".hidden-dir"), { recursive: true });
    writeFileSync(join(inputDir, ...spec.entry.split("/")), Buffer.from(`MZ-${spec.id}-exe`));
    writeFileSync(join(inputDir, "资源 目录", "说明 文件.txt"), Buffer.from("中文资源内容\n", "utf8"));
    writeFileSync(join(inputDir, ".env.hidden"), Buffer.from("secret-hidden-dotfile"));
    writeFileSync(join(inputDir, ".hidden-dir", ".nested"), Buffer.from("nested-hidden"));
    writeFileSync(join(inputDir, "root file.dat"), Buffer.from("root-data"));
    const meta = {
      id: spec.id, title: spec.title, summary: `${spec.title} 打包样本`, version: spec.version,
      source_commit: spec.commit, repository_url: spec.repo, tag: spec.tag,
      entrypoint: spec.entry, runtime_requirements: spec.runtimes,
    };
    const metaPath = saveJson(join(dir, "metadata.json"), meta);
    const outDir = join(dir, "candidate-out");
    runPackage(inputDir, metaPath, outDir);
    assertCandidateMatchesInput(meta, inputDir, outDir, registry);

    const beforeOut = treeShaMap(outDir);
    const beforeInput = treeShaMap(inputDir);
    const beforeMeta = sha256(readFileSync(metaPath));
    const verified = verifyOk(metaPath, outDir);
    equal(verified.verified, true);
    equal(verified.id, meta.id);
    deepEqual(treeShaMap(outDir), beforeOut, "VerifyOnly did not modify output files");
    deepEqual(treeShaMap(inputDir), beforeInput, "VerifyOnly did not modify input files");
    equal(sha256(readFileSync(metaPath)), beforeMeta, "VerifyOnly did not modify metadata");
  }
});

// V-02 / AC-02
testCase("V-02 registry IDs, duplicate IDs, delivery and system-installer rejections name fields", (t) => {
  const root = freshDir("pacs-v02-reg-");
  cleanupDirs(t, root);
  const beforeFormal = formalCatalogSnapshot();
  const sample = writeBasicSample(join(root, "base"));

  const runCase = (name, metaOverrides, productsDoc, expectedPattern, useRealProducts = false) => {
    const dir = join(root, name);
    mkdirSync(dir, { recursive: true });
    const inputDir = join(dir, "input");
    cpSync(sample.inputDir, inputDir, { recursive: true });
    const meta = { ...sample.meta, ...metaOverrides };
    const metaPath = saveJson(join(dir, "meta.json"), meta);
    const productsPath = productsDoc ? saveJson(join(dir, "products.json"), productsDoc) : realProducts;
    const outDir = join(dir, "out");
    const res = runPwsh(["-InputDir", inputDir, "-Metadata", metaPath, "-OutputDir", outDir,
      ...(useRealProducts ? [] : ["-ProductsFile", productsPath])]);
    equal(res.code, 1, `${name} must exit 1: ${res.all}`);
    match(res.all, expectedPattern, `${name} names the failing field`);
    ok(!existsSync(outDir), `${name} created no output directory`);
  };

  runCase("unregistered-id", { id: "alpha-app", title: "Wrong" }, {
    schema: "auto-pacs-products/1", products: [{ id: "other-app", title: "Other", delivery: "user-zip" }],
  }, /id|products/iu);
  runCase("duplicate-id", {}, {
    schema: "auto-pacs-products/1", products: [...sample.products, { ...sample.products[0] }],
  }, /duplicate product id/iu);
  runCase("unknown-delivery", {}, {
    schema: "auto-pacs-products/1", products: [{ id: "alpha-app", title: "Alpha App", delivery: "tarball" }],
  }, /delivery/iu);
  runCase("schema-wrong", {}, {
    schema: "auto-pacs-products/2", products: sample.products,
  }, /products\.schema/iu);

  // Real catalog products: system-installer AutoInput and remote-less Store missing URL/tag.
  runCase("system-installer-real", {
    id: "auto-input", title: "AutoInput", repository_url: "https://github.com/auto-stack/auto-input",
  }, null, /delivery.*user-zip|system-installer/iu, true);
  const storeMetaPath = saveJson(join(root, "store-meta.json"), {
    ...sample.meta, id: "auto-store", title: "Auto Store", repository_url: undefined, tag: undefined,
  });
  const storeOut = join(root, "store-out");
  const storeRes = runPwsh(["-InputDir", sample.inputDir, "-Metadata", storeMetaPath, "-OutputDir", storeOut]);
  equal(storeRes.code, 1);
  match(storeRes.all, /repository_url/iu);
  const tagless = {
    ...sample.meta, id: "auto-store", title: "Auto Store",
    repository_url: "https://github.com/auto-stack/auto-store",
  };
  delete tagless.tag;
  const taglessPath = saveJson(join(root, "tagless-meta.json"), tagless);
  const taglessRes = runPwsh(["-InputDir", sample.inputDir, "-Metadata", taglessPath, "-OutputDir", join(root, "tagless-out")]);
  equal(taglessRes.code, 1);
  match(taglessRes.all, /tag/iu);
  equal(formalCatalogSnapshot(), beforeFormal, "formal catalog files unchanged");
});

testCase("V-02 metadata version, commit, summary and title mutations are named", (t) => {
  const root = freshDir("pacs-v02-meta-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const mutations = [
    ["version-short", { version: "1.2" }, /version/iu],
    ["version-leading-zero", { version: "01.2.3" }, /version/iu],
    ["version-pre-leading-zero", { version: "1.2.3-01" }, /version/iu],
    ["commit-uppercase", { source_commit: "A".repeat(40) }, /source_commit/iu],
    ["summary-empty", { summary: "  " }, /summary/iu],
    ["title-mismatch", { title: "Other Title" }, /title/iu],
    ["version-u64-overflow", { version: "18446744073709551616.0.0" }, /version/iu],
    ["prerelease-u64-overflow", { version: "1.0.0-18446744073709551616" }, /version/iu],
  ];
  for (const [label, override, pattern] of mutations) {
    const metaPath = saveJson(join(root, `${label}.json`), { ...sample.meta, ...override });
    const outDir = join(root, `out-${label}`);
    const res = runPwsh(["-InputDir", sample.inputDir, "-Metadata", metaPath, "-OutputDir", outDir, "-ProductsFile", sample.productsPath]);
    equal(res.code, 1, `${label} rejected`);
    match(res.all, pattern, label);
    ok(!existsSync(outDir), `${label} left no output`);
  }
});

function runFieldMutationBatch(t, prefix, cases) {
  const root = freshDir(prefix);
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  writeFileSync(join(sample.inputDir, "notes.txt"), "not exe");
  writeFileSync(join(sample.inputDir, "dir.exe"), "x");
  for (const [label, override, pattern] of cases) {
    const metaPath = saveJson(join(root, `${label}.json`), { ...sample.meta, ...override });
    const outDir = join(root, `out-${label}`);
    const res = runPwsh(["-InputDir", sample.inputDir, "-Metadata", metaPath, "-OutputDir", outDir, "-ProductsFile", sample.productsPath]);
    equal(res.code, 1, `${label} rejected`);
    match(res.all, pattern, label);
    ok(!existsSync(outDir), `${label} left no output`);
  }
}

testCase("V-02 entrypoint and runtime mutations are rejected with named fields", (t) => {
  runFieldMutationBatch(t, "pacs-v02-fields-a-", [
    ["ep-backslash", { entrypoint: "dir\\app.exe" }, /entrypoint/iu],
    ["ep-payload-prefix", { entrypoint: "payload/app.exe" }, /entrypoint/iu],
    ["ep-missing", { entrypoint: "missing.exe" }, /entrypoint/iu],
    ["ep-not-exe", { entrypoint: "notes.txt" }, /entrypoint/iu],
    ["runtime-unknown", { runtime_requirements: [{ id: "macos-notary", name: "Bad" }] }, /runtime_requirements/iu],
    ["runtime-dup", { runtime_requirements: [{ id: "windows-webview2", name: "A" }, { id: "windows-webview2", name: "B" }] }, /duplicate runtime_requirements/iu],
  ]);
});

testCase("V-02 URL and tag mutations and non-GitHub URLs are rejected with named fields", (t) => {
  runFieldMutationBatch(t, "pacs-v02-fields-b-", [
    ["url-http", { repository_url: "http://github.com/a/b" }, /repository_url/iu],
    ["url-non-github", { repository_url: "https://example.com/a/b" }, /repository_url/iu],
    ["tag-dotdot", { tag: ".." }, /tag/iu],
    ["tag-space", { tag: "bad tag" }, /tag/iu],
    ["url-dotdot-owner", { repository_url: "https://github.com/../alpha-app" }, /repository_url/iu],
    ["url-dotdot-repo", { repository_url: "https://github.com/alpha/../b" }, /repository_url/iu],
  ]);
});

testCase("V-02 approved repository conflict uses default approvals and is rejected before staging", (t) => {
  const root = freshDir("pacs-v02-appr-");
  cleanupDirs(t, root);
  const inputDir = join(root, "input");
  mkdirSync(inputDir, { recursive: true });
  writeFileSync(join(inputDir, "scape.exe"), "MZ");
  const meta = {
    id: "auto-scape", title: "AutoScape", summary: "conflict test", version: "0.1.0",
    source_commit: "0169b30b94449973f45ba6716faa3d22dee91273",
    repository_url: "https://github.com/auto-stack/not-scape", tag: "v0.1.0", entrypoint: "scape.exe", runtime_requirements: [],
  };
  const metaPath = saveJson(join(root, "meta.json"), meta);
  const outDir = join(root, "out");
  const res = runPwsh(["-InputDir", inputDir, "-Metadata", metaPath, "-OutputDir", outDir]);
  equal(res.code, 1, res.all);
  match(res.all, /repository_url.*approved|approved.*repository/iu);
  ok(!existsSync(outDir));
});

testCase("V-02 unapproved local candidate passes indexer gate only after test whitelist, before any download", async (t) => {
  const root = freshDir("pacs-v02-indexer-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  const zipBytes = readFileSync(join(outDir, expectedZipName(sample.meta)));

  const candidate = {
    schema: "auto-pacs-index/1", channel: "stable", sequence: 1,
    expires_at: "2030-01-01T00:00:00Z", artifacts: [artifact],
  };
  const candidatePath = saveJson(join(root, "candidate.json"), candidate);
  const emptyApprovals = saveJson(join(root, "empty-approvals.json"), {});
  const payloadOut = join(root, "indexer-payload.json");
  const direct = spawnSync(indexerExe, [candidatePath, emptyApprovals, payloadOut], { encoding: "utf8" });
  equal(direct.status, 0);
  match(direct.stdout, /unapproved package: alpha-app/u);
  ok(direct.stdout.trim().endsWith("value:1"), `indexer A2R status marker: ${direct.stdout}`);
  ok(!existsSync(payloadOut), "rejected candidate produced no index payload");

  let downloads = 0;
  const fetchAsset = async () => { downloads += 1; return new Response(zipBytes); };
  await rejectsWith(() => publishIndex({
    indexer: indexerExe, candidate: candidatePath, approvals: emptyApprovals,
    output: join(root, "signed.json"), keyId: KEY_ID, privateKey: testKey, publicKey: testPublicKey, fetchAsset,
  }), /unapproved package: alpha-app/u);
  equal(downloads, 0, "unapproved candidate rejected before download");

  const whitelistPath = saveJson(join(root, "whitelist.json"), { "alpha-app": sample.meta.repository_url });
  const output = join(root, "signed.json");
  await publishIndex({
    indexer: indexerExe, candidate: candidatePath, approvals: whitelistPath,
    output, keyId: KEY_ID, privateKey: testKey, publicKey: testPublicKey, fetchAsset,
  });
  equal(downloads, 1);
  const envelope = JSON.parse(readFileSync(output, "utf8"));
  verifyIndex(envelope, new Map([[KEY_ID, testPublicKey]]));
});

async function rejectsWith(fn, pattern) {
  let caught = null;
  try { await fn(); } catch (err) { caught = err; }
  ok(caught, `expected rejection matching ${pattern}`);
  match(String(caught.message ?? caught), pattern);
}

// V-03 / AC-01, AC-03
function replaceBundleZip(outDir, meta, entries) {
  const zipName = expectedZipName(meta);
  const zipPath = join(outDir, zipName);
  const zipBytes = buildZipBuffer(entries);
  writeFileSync(zipPath, zipBytes);
  const digest = sha256(zipBytes);
  writeFileSync(join(outDir, `${zipName}.sha256`), `${digest}\n`, "utf8");
  const artPath = join(outDir, "artifact.json");
  const artifact = JSON.parse(readFileSync(artPath, "utf8"));
  artifact.bytes = zipBytes.byteLength;
  artifact.sha256 = digest;
  saveJson(artPath, artifact);
  return zipBytes;
}

function buildOuterBaseline(t, prefix) {
  const root = freshDir(prefix);
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  verifyOk(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);

  const zipPath = join(outDir, expectedZipName(sample.meta));
  const shaPath = `${zipPath}.sha256`;
  const artPath = join(outDir, "artifact.json");
  const originals = [zipPath, shaPath, artPath].map((p) => readFileSync(p));
  const mutations = [
    () => { const b = Buffer.from(originals[0]); b[b.length - 5] ^= 0x5a; writeFileSync(zipPath, b); },
    () => { const a = JSON.parse(originals[2].toString("utf8")); a.version = "9.9.9"; saveJson(artPath, a); },
    () => { const a = JSON.parse(originals[2].toString("utf8")); a.bytes += 1; saveJson(artPath, a); },
    () => { writeFileSync(shaPath, `${"0".repeat(64)}\n`, "utf8"); },
  ];
  const restoreAll = () => { for (const [idx, p] of [zipPath, shaPath, artPath].entries()) writeFileSync(p, originals[idx]); };
  return { mutations, originals, paths: [zipPath, shaPath, artPath], outDir, metaPath: sample.metaPath, productsPath: sample.productsPath, restoreAll };
}

function outerTamperCases(t, title, pick) {
  const s = buildOuterBaseline(t, title);
  for (const [i, index] of pick.entries()) {
    s.mutations[index]();
    ok(sha256(readFileSync(s.paths[0])) !== sha256(s.originals[0]) || readFileSync(s.paths[2], "utf8") !== s.originals[2].toString("utf8")
      || readFileSync(s.paths[1], "utf8") !== s.originals[1].toString("utf8"), `outer counterexample ${i} was written`);
    const res = runVerify(s.metaPath, s.outDir, ["-ProductsFile", s.productsPath]);
    equal(res.code, 1, `outer case ${i} rejected`);
    match(res.all, /outer-verify/iu, `outer case ${i} tagged outer-verify`);
    notMatch(res.all, /inner-verify/iu, `outer case ${i} not masked by inner error`);
    s.restoreAll();
    verifyOk(s.metaPath, s.outDir, ["-ProductsFile", s.productsPath]);
  }
}

testCase("V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly", (t) => {
  outerTamperCases(t, "pacs-v03-outer-a-", [0, 1]);
});

testCase("V-03 outer tampering of artifact bytes and .zip.sha256 is outer-verify and restores cleanly", (t) => {
  outerTamperCases(t, "pacs-v03-outer-b-", [2, 3]);
});

testCase("V-03 inner missing, extra, wrong hash and wrong manifest identity fail inner-verify with synced outer", (t) => {
  const root = freshDir("pacs-v03-inner-a-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  const zipPath = join(outDir, expectedZipName(sample.meta));
  const originalZip = readFileSync(zipPath);
  const baseZipEntries = readZipEntries(originalZip).map((e) => ({ name: e.name, data: e.data }));
  const baseManifest = JSON.parse(baseZipEntries.find((e) => e.name === MANIFEST_ZIP).data.toString("utf8"));
  const nonManifest = baseZipEntries.filter((e) => e.name !== MANIFEST_ZIP);

  const buildVariant = (entries, manifestObj) => {
    const all = [...entries.filter((e) => e.name !== MANIFEST_ZIP), { name: MANIFEST_ZIP, data: Buffer.from(JSON.stringify(manifestObj), "utf8") }];
    replaceBundleZip(outDir, sample.meta, all);
  };
  const assertInnerRejected = (label, checkExtra) => {
    checkExtra?.();
    const actualZip = readFileSync(zipPath);
    const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
    equal(artifact.sha256, sha256(actualZip), `${label}: outer artifact sha256 synced`);
    equal(artifact.bytes, actualZip.byteLength);
    equal(readFileSync(join(outDir, `${expectedZipName(sample.meta)}.sha256`), "utf8").trim(), sha256(actualZip));
    const res = runVerify(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
    equal(res.code, 1, `${label} rejected: ${res.all}`);
    match(res.all, /inner-verify/iu, `${label} tagged inner-verify`);
    notMatch(res.all, /outer-verify/iu, `${label} outer stage genuinely clean`);
  };

  // Missing internal file: manifest lists a file absent from the ZIP.
  buildVariant(nonManifest.filter((e) => e.name !== "payload/res/data.txt"), baseManifest);
  assertInnerRejected("missing file");

  // Extra file in archive not declared in manifest.
  buildVariant([...nonManifest, { name: "payload/extra-added.txt", data: Buffer.from("extra") }], baseManifest);
  assertInnerRejected("extra file");

  // Wrong manifest file checksum.
  const wrongHash = structuredClone(baseManifest);
  wrongHash.files[0].sha256 = "0".repeat(64);
  buildVariant(nonManifest, wrongHash);
  assertInnerRejected("wrong manifest sha256");

  // Wrong manifest identity (version).
  const wrongVersion = { ...baseManifest, version: "0.0.99" };
  buildVariant(nonManifest, wrongVersion);
  assertInnerRejected("wrong manifest version");

  // Restore original ZIP and outer files (artifact bytes/sha256 resynced to baseline ZIP) and verify recovery.
  writeFileSync(zipPath, originalZip);
  const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  artifact.bytes = originalZip.byteLength;
  artifact.sha256 = sha256(originalZip);
  saveJson(join(outDir, "artifact.json"), artifact);
  writeFileSync(join(outDir, `${expectedZipName(sample.meta)}.sha256`), `${sha256(originalZip)}
`, "utf8");
  verifyOk(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
});

testCase("V-03 inner entrypoint omission, case collision, reserved names and self-reference fail inner-verify", (t) => {
  const root = freshDir("pacs-v03-inner-b-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  const baseZipEntries = readZipEntries(readFileSync(join(outDir, expectedZipName(sample.meta)))).map((e) => ({ name: e.name, data: e.data }));
  const baseManifest = JSON.parse(baseZipEntries.find((e) => e.name === MANIFEST_ZIP).data.toString("utf8"));
  const nonManifest = baseZipEntries.filter((e) => e.name !== MANIFEST_ZIP);

  const runVariant = (label, entries, manifestObj, pattern) => {
    const all = [...entries, { name: MANIFEST_ZIP, data: Buffer.from(JSON.stringify(manifestObj), "utf8") }];
    replaceBundleZip(outDir, sample.meta, all);
    const res = runVerify(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
    equal(res.code, 1, `${label} rejected`);
    match(res.all, /inner-verify/iu, `${label} inner-verify`);
    match(res.all, pattern, `${label} specific cause`);
  };

  const noEntryManifest = { ...baseManifest, files: baseManifest.files.filter((f) => f.path !== "app.exe") };
  runVariant("entrypoint omitted from archive and manifest",
    nonManifest.filter((e) => e.name !== "payload/app.exe"), noEntryManifest, /entrypoint/iu);

  runVariant("case-conflicting paths in archive",
    [...nonManifest, { name: "payload/APP.exe", data: Buffer.from("MZ sample executable bytes for packaging") }], baseManifest, /case-conflicting|duplicate/iu);

  runVariant("reserved .auto-install.json occupied",
    [...nonManifest, { name: "payload/.auto-install.json", data: Buffer.from("{}") }], baseManifest, /reserved/iu);

  runVariant("reserved .auto-launch-target occupied",
    [...nonManifest, { name: "payload/.auto-launch-target", data: Buffer.from("x") }], baseManifest, /reserved/iu);

  const selfRef = structuredClone(baseManifest);
  selfRef.files.push({ path: MANIFEST_REL, bytes: 10, sha256: "0".repeat(64) });
  runVariant("manifest self-reference", nonManifest, selfRef, /self-reference|manifest/iu);
});

testCase("V-03 inner directory entries terminate with named rules and do not trap budget", (t) => {
  const root = freshDir("pacs-v03-dirs-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  const zipPath = join(outDir, expectedZipName(sample.meta));
  const originalZip = readFileSync(zipPath);
  const baseZipEntries = readZipEntries(originalZip).map((e) => ({ name: e.name, data: e.data }));
  const manifestEntry = baseZipEntries.find((e) => e.name === MANIFEST_ZIP);
  const nonManifest = baseZipEntries.filter((e) => e.name !== MANIFEST_ZIP);
  const extraArgs = ["-ProductsFile", sample.productsPath];

  const withDirs = (dirs) => replaceBundleZip(outDir, sample.meta, [...dirs, ...nonManifest, manifestEntry]);
  withDirs([{ name: "payload/", data: Buffer.alloc(0) }, { name: "payload/res/", data: Buffer.alloc(0) },
    { name: "payload/中文 目录/", data: Buffer.alloc(0) }]);
  verifyOk(sample.metaPath, outDir, extraArgs);

  for (const [label, badDir] of [["outside-root dir", "outside-dir/"], ["traversal dir", "payload/../escape/"]]) {
    withDirs([{ name: badDir, data: Buffer.alloc(0) }]);
    const res = runVerify(sample.metaPath, outDir, extraArgs);
    equal(res.code, 1, `${label} rejected`);
    match(res.all, /inner-verify/iu);
    match(res.all, /invalid directory path/iu, `${label} names directory rule, got: ${res.all}`);
    notMatch(res.all, /Budget|outer-verify/iu, `${label} has no budget trap or outer error`);
  }

  writeFileSync(zipPath, originalZip);
  const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  artifact.bytes = originalZip.byteLength;
  artifact.sha256 = sha256(originalZip);
  saveJson(join(outDir, "artifact.json"), artifact);
  writeFileSync(join(outDir, `${expectedZipName(sample.meta)}.sha256`), `${sha256(originalZip)}\n`, "utf8");
  verifyOk(sample.metaPath, outDir, extraArgs);
});

testCase("V-03 inner CRC32 header mismatch with unchanged data and synced outer fails inner-verify", (t) => {
  const root = freshDir("pacs-v03-crc-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  verifyOk(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);

  const zipPath = join(outDir, expectedZipName(sample.meta));
  const shaPath = `${zipPath}.sha256`;
  const artPath = join(outDir, "artifact.json");
  const originals = [zipPath, shaPath, artPath].map((p) => readFileSync(p));

  const damaged = withCorruptedCrc32(originals[0]);
  ok(!damaged.equals(originals[0]), "corrupted ZIP differs from original");
  const origEntries = readZipEntries(originals[0]).filter((e) => !e.isDir);
  const badEntries = readZipEntries(damaged).filter((e) => !e.isDir);
  for (let i = 0; i < origEntries.length; i++) {
    ok(origEntries[i].data.equals(badEntries[i].data), "decompressed data bytes unchanged in CRC counterexample");
  }

  writeFileSync(zipPath, damaged);
  const digest = sha256(damaged);
  writeFileSync(shaPath, `${digest}\n`, "utf8");
  const art = JSON.parse(originals[2].toString("utf8"));
  art.bytes = damaged.byteLength;
  art.sha256 = digest;
  saveJson(artPath, art);
  equal(readFileSync(shaPath, "utf8").trim(), sha256(readFileSync(zipPath)));
  equal(JSON.parse(readFileSync(artPath, "utf8")).sha256, sha256(readFileSync(zipPath)));

  const res = runVerify(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  equal(res.code, 1, `CRC32 mismatch rejected: ${res.all}`);
  match(res.all, /inner-verify/iu);
  match(res.all, /CRC32/iu);
  notMatch(res.all, /outer-verify/iu);

  for (const [idx, p] of [zipPath, shaPath, artPath].entries()) writeFileSync(p, originals[idx]);
  verifyOk(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
});

testCase("V-03 inner non-ASCII and dir-vs-file case collisions fail inner-verify with synced outer", (t) => {
  const root = freshDir("pacs-v03-unicase-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  const zipPath = join(outDir, expectedZipName(sample.meta));
  const originalZip = readFileSync(zipPath);
  const baseZipEntries = readZipEntries(originalZip).map((e) => ({ name: e.name, data: e.data }));
  const baseManifest = JSON.parse(baseZipEntries.find((e) => e.name === MANIFEST_ZIP).data.toString("utf8"));
  const nonManifest = baseZipEntries.filter((e) => e.name !== MANIFEST_ZIP);
  const extraArgs = ["-ProductsFile", sample.productsPath];

  const upper = Buffer.from("umlaut-upper");
  const lower = Buffer.from("umlaut-lower");
  const m = structuredClone(baseManifest);
  m.files.push({ path: "Ä.txt", bytes: upper.byteLength, sha256: sha256(upper) });
  m.files.push({ path: "ä.txt", bytes: lower.byteLength, sha256: sha256(lower) });
  replaceBundleZip(outDir, sample.meta, [...nonManifest, { name: "payload/Ä.txt", data: upper }, { name: "payload/ä.txt", data: lower }, { name: MANIFEST_ZIP, data: Buffer.from(JSON.stringify(m), "utf8") }]);
  let res = runVerify(sample.metaPath, outDir, extraArgs);
  equal(res.code, 1, `Unicode case collision rejected: ${res.all}`);
  match(res.all, /inner-verify/iu);
  match(res.all, /case-conflicting|duplicate/iu);
  notMatch(res.all, /outer-verify/iu);

  replaceBundleZip(outDir, sample.meta, [...nonManifest, { name: "payload/APP.EXE/", data: Buffer.alloc(0) }, baseZipEntries.find((e) => e.name === MANIFEST_ZIP)]);
  res = runVerify(sample.metaPath, outDir, extraArgs);
  equal(res.code, 1, `dir-vs-file case collision rejected: ${res.all}`);
  match(res.all, /inner-verify/iu);
  match(res.all, /case-conflicting|duplicate/iu);

  // Full Unicode lowercase expands U+0130 to i + U+0307 in the client.
  const dottedUpper = Buffer.from("dotted-upper");
  const dottedLower = Buffer.from("dotted-lower");
  const dottedManifest = structuredClone(baseManifest);
  dottedManifest.files.push({ path: "İ.txt", bytes: dottedUpper.byteLength, sha256: sha256(dottedUpper) });
  dottedManifest.files.push({ path: "i\u0307.txt", bytes: dottedLower.byteLength, sha256: sha256(dottedLower) });
  replaceBundleZip(outDir, sample.meta, [...nonManifest,
    { name: "payload/İ.txt", data: dottedUpper }, { name: "payload/i\u0307.txt", data: dottedLower },
    { name: MANIFEST_ZIP, data: Buffer.from(JSON.stringify(dottedManifest), "utf8") }]);
  res = runVerify(sample.metaPath, outDir, extraArgs);
  equal(res.code, 1, `U+0130 expansion case collision rejected: ${res.all}`);
  match(res.all, /inner-verify/iu);
  match(res.all, /case-conflicting|duplicate/iu);
  match(res.all, /i\u0307/iu);
  notMatch(res.all, /outer-verify/iu);

  replaceBundleZip(outDir, sample.meta, [...nonManifest,
    { name: "payload/İdir/", data: Buffer.alloc(0) }, { name: "payload/i\u0307dir/", data: Buffer.alloc(0) },
    baseZipEntries.find((e) => e.name === MANIFEST_ZIP)]);
  res = runVerify(sample.metaPath, outDir, extraArgs);
  equal(res.code, 1, `U+0130 directory case collision rejected: ${res.all}`);
  match(res.all, /inner-verify/iu);
  match(res.all, /case-conflicting|duplicate/iu);
  match(res.all, /i\u0307/iu);

  writeFileSync(zipPath, originalZip);
  const art = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  art.bytes = originalZip.byteLength;
  art.sha256 = sha256(originalZip);
  saveJson(join(outDir, "artifact.json"), art);
  writeFileSync(join(outDir, `${expectedZipName(sample.meta)}.sha256`), `${sha256(originalZip)}\n`, "utf8");
  verifyOk(sample.metaPath, outDir, extraArgs);
});

testCase("V-03 Unicode full lowercase input collision is rejected before staging", (t) => {
  const root = freshDir("pacs-v03-input-unicase-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  writeFileSync(join(sample.inputDir, "İ.txt"), "dotted-upper");
  writeFileSync(join(sample.inputDir, "i\u0307.txt"), "dotted-lower");
  const outDir = join(root, "out");
  const res = runPwsh(["-InputDir", sample.inputDir, "-Metadata", sample.metaPath,
    "-OutputDir", outDir, "-ProductsFile", sample.productsPath]);
  equal(res.code, 1, `input Unicode case collision rejected: ${res.all}`);
  match(res.all, /input paths conflict by case or duplicate/iu);
  match(res.all, /i\u0307/iu);
  ok(!existsSync(outDir), "conflicting input produces no output directory");
});

// V-04 / AC-03
testCase("V-04 repeat output and overlapping InputDir/metadata are rejected without touching existing data", (t) => {
  const root = freshDir("pacs-v04-overwrite-");
  cleanupDirs(t, root);
  const sample = writeBasicSample(root);
  const outDir = join(root, "out");
  runPackage(sample.inputDir, sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);
  const outBefore = fileBytesMap(outDir);
  const inputBefore = fileBytesMap(sample.inputDir);

  const repeat = runPwsh(["-InputDir", sample.inputDir, "-Metadata", sample.metaPath, "-OutputDir", outDir, "-ProductsFile", sample.productsPath]);
  equal(repeat.code, 1, repeat.all);
  match(repeat.all, /output|already exists/iu);
  deepEqual(fileBytesMap(outDir), outBefore, "old output unchanged byte for byte");
  deepEqual(fileBytesMap(sample.inputDir), inputBefore, "input directory not written");
  verifyOk(sample.metaPath, outDir, ["-ProductsFile", sample.productsPath]);

  const nestedOut = join(sample.inputDir, "inside-output");
  const overlap = runPwsh(["-InputDir", sample.inputDir, "-Metadata", sample.metaPath, "-OutputDir", nestedOut, "-ProductsFile", sample.productsPath]);
  equal(overlap.code, 1);
  match(overlap.all, /output-dir/iu);
  ok(!existsSync(nestedOut));

  const metaInside = join(sample.inputDir, "meta-copy.json");
  writeFileSync(metaInside, readFileSync(sample.metaPath));
  const metaInRes = runPwsh(["-InputDir", sample.inputDir, "-Metadata", metaInside, "-OutputDir", join(root, "out2"), "-ProductsFile", sample.productsPath]);
  equal(metaInRes.code, 1);
  match(metaInRes.all, /metadata/iu);
  ok(!existsSync(join(root, "out2")));

  const emptyMeta = runPwsh(["-VerifyOnly", "-Metadata", "", "-OutputDir", outDir]);
  equal(emptyMeta.code, 1, emptyMeta.all);
  match(emptyMeta.all, /metadata/iu);
  deepEqual(fileBytesMap(outDir), outBefore, "empty metadata rejection leaves output unchanged");
});

testCase("V-04 injected compress, cleanup and commit-occupancy failures leave no partial candidate", (t) => {
  const root = freshDir("pacs-v04-faults-");
  cleanupDirs(t, root);
  const inputDir = join(root, "input");
  mkdirSync(inputDir, { recursive: true });
  writeFileSync(join(inputDir, "app.exe"), "MZ sample executable bytes");
  const meta = {
    id: "alpha-app", title: "Alpha App", summary: "faults", version: "1.0.0",
    source_commit: "c".repeat(40), repository_url: "https://github.com/auto-stack/alpha-app",
    tag: "v1.0.0", entrypoint: "app.exe", runtime_requirements: [],
  };
  const metaPath = saveJson(join(root, "meta.json"), meta);
  const productsPath = saveJson(join(root, "products.json"), {
    schema: "auto-pacs-products/1", products: [{ id: "alpha-app", title: "Alpha App", delivery: "user-zip" }],
  });
  const extra = ["-ProductsFile", productsPath];
  const parent = join(root, "publish-parent");
  mkdirSync(parent, { recursive: true });
  const stageDirs = () => readdirSync(parent).filter((n) => n.startsWith(".pacs-stage-"));
  const inputBefore = fileBytesMap(inputDir);

  const compressOut = join(parent, "compress-out");
  const cRes = runPwsh(["-InputDir", inputDir, "-Metadata", metaPath, "-OutputDir", compressOut, ...extra], { PACS_PACKAGE_FAULT: "compress" });
  equal(cRes.code, 1, cRes.all);
  match(cRes.all, /compress/iu);
  ok(!existsSync(compressOut), "compress failure left no output directory");
  deepEqual(stageDirs(), [], "compress failure left no staging dirs");
  deepEqual(fileBytesMap(inputDir), inputBefore);

  const cleanOut = join(parent, "cleanup-out");
  const kRes = runPwsh(["-InputDir", inputDir, "-Metadata", metaPath, "-OutputDir", cleanOut, ...extra], { PACS_PACKAGE_FAULT: "cleanup" });
  equal(kRes.code, 1, kRes.all);
  match(kRes.all, /cleanup/iu);
  const leftoverMatch = kRes.all.match(/leftover temporary data at: ([^\r\n)]+)/iu);
  ok(leftoverMatch, `cleanup failure reports leftover location: ${kRes.all}`);
  const leftoverPath = leftoverMatch[1].trim();
  ok(dirname(leftoverPath) === parent && basename(leftoverPath).startsWith(".pacs-stage-"), "leftover staging is inside scratch parent");
  ok(existsSync(leftoverPath), "reported leftover path is locatable on disk");
  ok(!existsSync(cleanOut), "cleanup failure did not commit output directory");
  rmSync(leftoverPath, { recursive: true, force: true });
  ok(!existsSync(leftoverPath));

  const commitOut = join(parent, "commit-out");
  const mRes = runPwsh(["-InputDir", inputDir, "-Metadata", metaPath, "-OutputDir", commitOut, ...extra], { PACS_PACKAGE_FAULT: "commit" });
  equal(mRes.code, 1, mRes.all);
  match(mRes.all, /commit/iu);
  deepEqual(readdirSync(commitOut), ["occupied.txt"], "occupied target was not merged with partial packager files");
  equal(readFileSync(join(commitOut, "occupied.txt"), "utf8"), "external occupant");
  deepEqual(stageDirs(), [], "commit failure cleaned staging");

  rmSync(commitOut, { recursive: true, force: true });
  const retryOut = join(parent, "retry-out");
  runPackage(inputDir, metaPath, retryOut, extra);
  verifyOk(metaPath, retryOut, extra);
  deepEqual(fileBytesMap(inputDir), inputBefore);
});

// V-05 / AC-04
function makeSandbox(root, name, indexPath, publicKeyB64) {
  const dir = join(root, name);
  const state = join(dir, "state");
  const localappdata = join(dir, "localappdata");
  const archives = join(dir, "archives");
  const outsideCwd = join(dir, "outside-cwd");
  for (const d of [state, localappdata, archives, outsideCwd]) mkdirSync(d, { recursive: true });
  const arp = join(dir, "arp.json");
  saveJson(arp, { user: {}, machine: {} });
  saveJson(join(state, "pacs-trust.json"), {
    key_id: KEY_ID, public_key_b64: publicKeyB64, fixture_index: indexPath, fixture_archives: archives,
  });
  return { dir, state, localappdata, archives, outsideCwd, arp };
}

function runCore(sandbox, args, cwd = sandbox.outsideCwd) {
  const env = { ...process.env };
  for (const key of ["AUTO_PACS_PREVIEW", "AUTO_INSTALL_CATALOG", "AUTO_INSTALL_PROVIDER", "CARGO_MANIFEST_DIR", "AUTO_UI_TOOL_BIN", "AUTO_UI_ROOT"]) {
    delete env[key];
  }
  Object.assign(env, {
    AUTO_INSTALL_STATE_DIR: sandbox.state,
    LOCALAPPDATA: sandbox.localappdata,
    AUTO_INSTALL_WINGET_ARP_FILE: sandbox.arp,
  });
  return spawnSync(coreBin, args, { cwd, env, encoding: "utf8", timeout: 20_000 });
}

testCase("V-05 real A2R indexer, signed snapshot and AutoMan Core install, launch, receipt and corrupt-zip isolation", async (t) => {
  const root = freshDir("pacs-v05-");
  cleanupDirs(t, root);
  const products = [
    { id: "alpha-app", title: "Alpha App", delivery: "user-zip" },
    { id: "beta-reader", title: "Beta Reader", delivery: "user-zip" },
  ];
  const repos = {
    "alpha-app": "https://github.com/auto-stack/alpha-app",
    "beta-reader": "https://github.com/auto-stack/beta-reader",
  };
  const productsPath = saveJson(join(root, "products.json"), { schema: "auto-pacs-products/1", products });
  const approvalsPath = saveJson(join(root, "approvals.json"), repos);
  const artifacts = [];
  const zipByUrl = new Map();
  const sampleSources = [
    { id: "alpha-app", title: "Alpha App", exe: "AuroraNote.exe", resRel: "resources/aurora-marker.txt", marker: "AURORA_RUN_MARKER|aurora-alpha-resource-001", commit: "d".repeat(40) },
    { id: "beta-reader", title: "Beta Reader", exe: "QuartzPad.exe", resRel: "data/quartz-note.txt", marker: "QUARTZ_RUN_MARKER|quartz-beta-resource-002", commit: "e".repeat(40) },
  ];
  for (const s of sampleSources) {
    const dir = join(root, s.id);
    const inputDir = join(dir, "input");
    mkdirSync(join(inputDir, dirname(s.resRel)), { recursive: true });
    cpSync(join(prepDir, "samples", s.exe), join(inputDir, s.exe));
    writeFileSync(join(inputDir, ...s.resRel.split("/")), `${s.marker.split("|")[1]}\n`, "utf8");
    const meta = {
      id: s.id, title: s.title, summary: `${s.title} native sample`, version: "1.0.0",
      source_commit: s.commit, repository_url: repos[s.id], tag: "v1.0.0",
      entrypoint: s.exe, runtime_requirements: [],
    };
    const metaPath = saveJson(join(dir, "meta.json"), meta);
    const outDir = join(dir, "out");
    runPackage(inputDir, metaPath, outDir, ["-ProductsFile", productsPath, "-ApprovalsFile", approvalsPath]);
    verifyOk(metaPath, outDir, ["-ProductsFile", productsPath, "-ApprovalsFile", approvalsPath]);
    const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
    artifacts.push(artifact);
    zipByUrl.set(artifact.url, { zipPath: join(outDir, expectedZipName(meta)), data: readFileSync(join(outDir, expectedZipName(meta))) });
  }

  const candidatePath = saveJson(join(root, "candidate.json"), {
    schema: "auto-pacs-index/1", channel: "stable", sequence: 11,
    expires_at: "2030-01-01T00:00:00Z", artifacts,
  });
  const indexEnvelopePath = join(root, "signed-index.json");
  const servedUrls = [];
  const receipt = await publishIndex({
    indexer: indexerExe, candidate: candidatePath, approvals: approvalsPath, output: indexEnvelopePath,
    keyId: KEY_ID, privateKey: testKey, publicKey: testPublicKey,
    fetchAsset: async (url) => {
      servedUrls.push(url.href);
      const item = zipByUrl.get(url.href);
      ok(item, `publisher requested expected real URL: ${url.href}`);
      return new Response(item.data);
    },
  });
  equal(servedUrls.length, 2);
  equal(receipt.assets.length, 2);

  const spki = createPublicKey(testPublicKey).export({ format: "der", type: "spki" });
  const rawKey = spki.subarray(spki.length - 32);
  equal(rawKey.byteLength, 32);
  const publicKeyB64 = rawKey.toString("base64");

  const appsRoot = (sb) => join(sb.localappdata, "auto", "apps");
  const binRoot = (sb) => join(sb.localappdata, "auto", "bin");
  const inventoryVersions = (sb) => {
    const res = runCore(sb, ["install", "inventory"]);
    equal(res.status, 0, `inventory failed: ${res.stderr}`);
    return JSON.parse(res.stdout).entries.map((e) => [e.package_id, e.version]).sort();
  };

  // First isolated sandbox: full install and launch of both products.
  const s1 = makeSandbox(root, "sandbox-one", indexEnvelopePath, publicKeyB64);
  for (const [url, item] of zipByUrl) {
    cpSync(item.zipPath, join(s1.archives, basename(new URL(url).pathname)));
  }
  const cat = runCore(s1, ["install", "catalog"]);
  equal(cat.status, 0, cat.stderr);
  deepEqual(JSON.parse(cat.stdout).entries.map((e) => e.id).sort(), ["alpha-app", "beta-reader"]);

  for (const id of ["alpha-app", "beta-reader"]) {
    const install = runCore(s1, ["install", id, "--yes"]);
    equal(install.status, 0, `install ${id} failed: ${install.stdout} ${install.stderr}`);
    equal(JSON.parse(install.stdout).state, "succeeded");
  }
  deepEqual(inventoryVersions(s1), [["alpha-app", "1.0.0"], ["beta-reader", "1.0.0"]]);

  for (let i = 0; i < sampleSources.length; i++) {
    const s = sampleSources[i];
    const appDir = join(appsRoot(s1), s.id);
    const receiptJson = JSON.parse(readFileSync(join(appDir, ".auto-install.json"), "utf8"));
    equal(receiptJson.id, s.id);
    equal(receiptJson.version, "1.0.0");
    equal(receiptJson.archive_sha256, artifacts[i].sha256);
    equal(receiptJson.entrypoint, s.exe);
    equal(readFileSync(join(appDir, s.resRel), "utf8").trim(), s.marker.split("|")[1]);
    const launch = spawnSync(join(binRoot(s1), `${s.id}.exe`), [], { cwd: s1.outsideCwd, encoding: "utf8", timeout: 10_000 });
    equal(launch.status, 0, `launcher ${s.id} failed from outside cwd: ${launch.stderr}`);
    ok(launch.stdout.includes(s.marker), `launcher ${s.id} emitted expected marker: ${launch.stdout}`);
  }
  // Re-open CLI in new processes still reports both versions.
  deepEqual(inventoryVersions(s1), [["alpha-app", "1.0.0"], ["beta-reader", "1.0.0"]]);

  // Fresh isolated sandbox with a corrupted second ZIP: B rejected, first app remains fully usable.
  const s2 = makeSandbox(root, "sandbox-two", indexEnvelopePath, publicKeyB64);
  for (const [url, item] of zipByUrl) {
    const dest = join(s2.archives, basename(new URL(url).pathname));
    if (url === artifacts[1].url) {
      const damaged = Buffer.from(item.data);
      damaged[Math.floor(damaged.length / 2)] ^= 0x7f;
      equal(sha256(damaged) !== sha256(item.data), true);
      writeFileSync(dest, damaged);
    } else {
      cpSync(item.zipPath, dest);
    }
  }
  const installA2 = runCore(s2, ["install", "alpha-app", "--yes"]);
  equal(installA2.status, 0, `sandbox2 alpha install failed: ${installA2.stdout} ${installA2.stderr}`);
  const appA2Dir = join(appsRoot(s2), "alpha-app");
  const a2TreeBefore = treeShaMap(appA2Dir);
  const a2ReceiptBefore = readFileSync(join(appA2Dir, ".auto-install.json"), "utf8");

  const failB = runCore(s2, ["install", "beta-reader", "--yes"]);
  equal(failB.status, 1, `corrupt beta ZIP must be rejected: ${failB.stdout}`);
  ok((failB.stderr || failB.stdout).length > 0, "rejection carries error detail");

  deepEqual(inventoryVersions(s2), [["alpha-app", "1.0.0"]], "only alpha installed after beta rejection");
  deepEqual(treeShaMap(appA2Dir), a2TreeBefore, "alpha install directory untouched by failed beta install");
  equal(readFileSync(join(appA2Dir, ".auto-install.json"), "utf8"), a2ReceiptBefore, "alpha receipt untouched");
  const relaunch = spawnSync(join(binRoot(s2), "alpha-app.exe"), [], { cwd: s2.outsideCwd, encoding: "utf8", timeout: 10_000 });
  equal(relaunch.status, 0, relaunch.stderr);
  ok(relaunch.stdout.includes("AURORA_RUN_MARKER|aurora-alpha-resource-001"), relaunch.stdout);
});
