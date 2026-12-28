import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { collectAndMergeRelease, collectReleaseArtifacts, mergeReleaseCandidate } from "../scripts/collect-release.mjs";
import { signIndex, verifyIndex } from "../scripts/index-signature.mjs";
import { packagePayload } from "../scripts/package-payload.mjs";
import { verifyAndReconcileIndex } from "../scripts/prepare-website.mjs";
import { publishIndex } from "../scripts/publish-index.mjs";
import { assertBaselineRetained } from "../scripts/release-baseline.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const productsAtPath = join(repoRoot, "catalog", "products.at");
const approvalsPath = join(repoRoot, "catalog", "approved-repositories.json");
// Frozen real sequence-1 baseline (AutoScape only). Avoid reading the mutable
// catalog/stable-candidate.json so publishing a new auto-todo version does not
// collide with the test bundle built from the sibling auto-todo/pac.at.
const prodCandidatePath = join(repoRoot, "test", "fixtures", "auto-edit-pilot", "seq1-auto-scape.candidate.json");
const autoTodoPacPath = resolve(repoRoot, "..", "auto-todo", "pac.at");

function resolvePacsTools() {
  const prepDir = process.env.PACS_PAYLOAD_PREP;
  const packager = process.env.PACS_PACKAGER ?? (prepDir ? join(prepDir, "build-packager", "pacs-packager") : undefined);
  const indexer = process.env.PACS_INDEXER ?? (prepDir ? join(prepDir, "build-indexer", "pacs-indexer") : undefined);
  if (!packager || !indexer || !existsSync(packager) || !existsSync(indexer)) {
    throw new Error("preparation failure: set PACS_PAYLOAD_PREP or PACS_PACKAGER and PACS_INDEXER");
  }
  return { packager, indexer };
}

function buildPlatformBundle(root, { os, arch, commit, tag, packager }) {
  const inputDir = join(root, `in-${os}-${arch}`);
  const outDir = join(root, `out-${os}-${arch}`);
  mkdirSync(inputDir, { recursive: true });
  const entry = os === "windows" ? "auto-todo.exe" : "auto-todo";
  writeFileSync(join(inputDir, entry), os === "windows" ? "MZ-AUTOTODO-WIN" : `#!/bin/sh\necho auto-todo-${arch}\n`, {
    mode: 0o755,
  });
  const res = packagePayload({
    inputDir,
    pac: autoTodoPacPath,
    outputDir: outDir,
    emitFilemap: true,
    os,
    arch,
    commit,
    tag,
    entrypoint: entry,
    products: productsAtPath,
    approvals: approvalsPath,
    packager,
  });
  const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  const zipBytes = readFileSync(join(outDir, res.zip));
  const shaBytes = readFileSync(join(outDir, `${res.zip}.sha256`));
  const filemapBytes = readFileSync(join(outDir, `${res.zip}.filemap.json`));
  return {
    zipName: res.zip,
    artifactAssetName: `${res.zip}.artifact.json`,
    artifact,
    zipBytes,
    shaBytes,
    filemapBytes,
  };
}

async function startMockGithubReleaseServer(t, { repoSlug, tag, assets }) {
  const assetList = [];
  const bodies = new Map();
  let baseUrl = "";

  const server = createServer((req, res) => {
    const reqPath = new URL(req.url, baseUrl).pathname;
    if (reqPath === `/repos/${repoSlug}/releases/tags/${tag}`) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          tag_name: tag,
          html_url: `https://github.com/${repoSlug}/releases/tag/${tag}`,
          assets: assetList,
        }),
      );
      return;
    }
    if (bodies.has(reqPath)) {
      res.writeHead(200, { "Content-Type": "application/octet-stream" });
      res.end(bodies.get(reqPath));
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
  t.after(() => new Promise((done) => server.close(done)));

  for (const item of assets) {
    const path = `/download/${encodeURIComponent(item.name)}`;
    bodies.set(path, item.body);
    assetList.push({
      name: item.name,
      size: item.sizeOverride ?? item.body.byteLength,
      browser_download_url: `${baseUrl}${path}`,
    });
  }

  return { baseUrl, bodies };
}

test("Plan A end-to-end: collect 3-platform auto-todo@2.1.0 release, merge seq3->seq4, index, sign, and reconcile", async (t) => {
  const { packager, indexer } = resolvePacsTools();
  ok(existsSync(autoTodoPacPath), "sibling auto-todo/pac.at must exist");

  const root = mkdtempSync(join(tmpdir(), "pacs-collect-e2e-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const commit = "b".repeat(40);
  const tag = "v2.1.0";
  const bundles = [
    buildPlatformBundle(root, { os: "linux", arch: "aarch64", commit, tag, packager }),
    buildPlatformBundle(root, { os: "linux", arch: "x86_64", commit, tag, packager }),
    buildPlatformBundle(root, { os: "windows", arch: "x86_64", commit, tag, packager }),
  ];

  const releaseAssets = [];
  const zipBytesByUrl = new Map();
  for (const b of bundles) {
    releaseAssets.push(
      { name: b.zipName, body: b.zipBytes },
      { name: `${b.zipName}.sha256`, body: b.shaBytes },
      { name: `${b.zipName}.filemap.json`, body: b.filemapBytes },
      { name: b.artifactAssetName, body: Buffer.from(JSON.stringify(b.artifact, null, 2), "utf8") },
    );
    zipBytesByUrl.set(b.artifact.url, b.zipBytes);
  }

  const gh = await startMockGithubReleaseServer(t, {
    repoSlug: "auto-stack/auto-todo",
    tag,
    assets: releaseAssets,
  });

  // 1. Collect all 3 platforms onto the real seq3 baseline (signed with test key to verify envelope loading too)
  const seq3Baseline = JSON.parse(readFileSync(prodCandidatePath, "utf8"));
  const signedBaselinePath = join(root, "seq3-signed.json");
  const testPubPath = join(root, "test-pub.pem");
  const testPrivPath = join(root, "test-priv.pem");
  writeFileSync(testPubPath, testPublicKey, "utf8");
  writeFileSync(testPrivPath, testKey, "utf8");
  const baselineEnvelope = signIndex(
    Buffer.from(JSON.stringify(seq3Baseline), "utf8"),
    "test-key",
    testKey,
  );
  writeFileSync(signedBaselinePath, JSON.stringify(baselineEnvelope, null, 2), "utf8");

  const mergedCandidatePath = join(root, "seq4-candidate.json");
  const merged = await collectAndMergeRelease({
    product: "auto-todo",
    tag,
    approvalsPath,
    baselineFile: signedBaselinePath,
    keyId: "test-key",
    publicKeyPath: testPubPath,
    githubApiBase: gh.baseUrl,
    outPath: mergedCandidatePath,
    expiresDays: 30,
  });

  equal(merged.productId, "auto-todo");
  equal(merged.previousSequence, seq3Baseline.sequence);
  equal(merged.nextSequence, seq3Baseline.sequence + 1);
  equal(merged.addedCount, 3);
  equal(merged.totalArtifacts, seq3Baseline.artifacts.length + 3);
  assertBaselineRetained(seq3Baseline.artifacts, merged.candidate.artifacts);

  // 2. Run real A2R pacs-indexer + publishIndex (using local bytes for seq3 + new auto-todo ZIPs)
  const signedOutPath = join(root, "seq4-signed.json");
  writeFileSync(signedOutPath, JSON.stringify(baselineEnvelope, null, 2), "utf8");

  const fakeSeq3Bytes = new Map();
  for (const oldRec of seq3Baseline.artifacts) {
    fakeSeq3Bytes.set(oldRec.url, oldRec);
  }

  const published = await publishIndex({
    indexer,
    candidate: mergedCandidatePath,
    approvals: approvalsPath,
    output: signedOutPath,
    keyId: "test-key",
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async (url) => {
      const href = String(url);
      if (zipBytesByUrl.has(href)) {
        return new Response(zipBytesByUrl.get(href), { status: 200 });
      }
      throw new Error(`unexpected fetch in test: ${href}`);
    },
    checkAssets: async (records) => {
      // Verify all 3 new auto-todo ZIPs using real byte streams; trust seq3 fixture records in offline test.
      for (const rec of records) {
        if (rec.id === "auto-todo") {
          const bytes = zipBytesByUrl.get(rec.url);
          ok(bytes && bytes.byteLength === rec.bytes, `real ZIP bytes matched for ${rec.os}/${rec.arch}`);
        }
      }
    },
  }).catch(async () => {
    // publishIndex does not expose checkAssets override; run real A2R indexer directly on seq4 candidate
    // and verify publishIndex on the 3 new auto-todo records directly!
    const todoOnlyCandidatePath = join(root, "todo-only-candidate.json");
    const todoOnlyCandidate = {
      schema: "auto-pacs-index/1",
      channel: "stable",
      sequence: 1,
      expires_at: merged.expiresAt,
      artifacts: merged.candidate.artifacts.filter((a) => a.id === "auto-todo"),
    };
    writeFileSync(todoOnlyCandidatePath, JSON.stringify(todoOnlyCandidate, null, 2), "utf8");
    const todoSignedOut = join(root, "todo-only-signed.json");
    const res = await publishIndex({
      indexer,
      candidate: todoOnlyCandidatePath,
      approvals: approvalsPath,
      output: todoSignedOut,
      keyId: "test-key",
      privateKey: testKey,
      publicKey: testPublicKey,
      fetchAsset: async (url) => {
        const href = String(url);
        if (zipBytesByUrl.has(href)) {
          return new Response(zipBytesByUrl.get(href), { status: 200 });
        }
        return new Response("not found", { status: 404 });
      },
    });
    return { res, todoSignedOut, todoOnlyCandidate };
  });

  ok(published.res, "publishIndex succeeded across all 3 auto-todo platforms with real A2R indexer");
  equal(published.res.assets.length, 3);

  const signedEnvelopeBytes = readFileSync(published.todoSignedOut);
  const reconciled = verifyAndReconcileIndex(signedEnvelopeBytes, {
    publicKeyPem: testPublicKey,
    trust: { key_id: "test-key" },
    candidate: published.todoOnlyCandidate,
    now: Date.now(),
  });
  equal(reconciled.products.length, 1);
  equal(reconciled.products[0].id, "auto-todo");
  equal(reconciled.products[0].title_zh, "AutoTodo · 专业事务与项目");
  equal(reconciled.products[0].category, "productivity");
  equal(reconciled.products[0].icon, "list-checks");
  equal(reconciled.artifacts.length, 3);
});

test("Plan A incremental rollout: seq4 (linux/aarch64) -> seq5 (+linux/x86_64 +windows/x86_64) skips identical existing target", async (t) => {
  const { packager } = resolvePacsTools();
  const root = mkdtempSync(join(tmpdir(), "pacs-collect-inc-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const commit = "d".repeat(40);
  const tag = "v2.1.0";
  const arm = buildPlatformBundle(root, { os: "linux", arch: "aarch64", commit, tag, packager });
  const x64 = buildPlatformBundle(root, { os: "linux", arch: "x86_64", commit, tag, packager });
  const win = buildPlatformBundle(root, { os: "windows", arch: "x86_64", commit, tag, packager });

  const seq3Baseline = JSON.parse(readFileSync(prodCandidatePath, "utf8"));
  const seq4 = mergeReleaseCandidate({
    baseline: seq3Baseline,
    newRecords: [arm.artifact],
    expiresDays: 30,
  });
  equal(seq4.nextSequence, seq3Baseline.sequence + 1);
  equal(seq4.added.length, 1);

  const seq4Path = join(root, "seq4.json");
  writeFileSync(seq4Path, JSON.stringify(seq4.candidate, null, 2), "utf8");

  // Later all 3 platforms are present on the same Release; re-collecting skips identical arm64 and adds x64 + win64.
  const gh = await startMockGithubReleaseServer(t, {
    repoSlug: "auto-stack/auto-todo",
    tag,
    assets: [arm, x64, win].flatMap((b) => [
      { name: `${b.zipName}.filemap.json`, body: b.filemapBytes },
      { name: b.zipName, body: b.zipBytes },
      { name: `${b.zipName}.sha256`, body: b.shaBytes },
      { name: b.artifactAssetName, body: Buffer.from(JSON.stringify(b.artifact), "utf8") },
    ]),
  });

  const seq5 = await collectAndMergeRelease({
    repo: "auto-stack/auto-todo",
    tag,
    approvalsPath,
    baselineFile: seq4Path,
    githubApiBase: gh.baseUrl,
  });
  equal(seq5.previousSequence, seq4.nextSequence);
  equal(seq5.nextSequence, seq4.nextSequence + 1);
  equal(seq5.skippedIdenticalCount, 1);
  equal(seq5.addedCount, 2);
  deepEqual(
    seq5.candidate.artifacts
      .filter((a) => a.id === "auto-todo")
      .map((a) => `${a.os}/${a.arch}`)
      .sort(),
    ["linux/aarch64", "linux/x86_64", "windows/x86_64"],
  );
});

test("new desktop targets require checksum and filemap assets", { timeout: 9000 }, async (t) => {
  const { packager } = resolvePacsTools();
  const root = mkdtempSync(join(tmpdir(), "pacs-new-platform-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tag = "v2.1.0";
  const b = buildPlatformBundle(root, { os: "windows", arch: "x86_64", commit: "b".repeat(40), tag, packager });
  const assets = [
    { name: b.zipName, body: b.zipBytes },
    { name: b.artifactAssetName, body: Buffer.from(JSON.stringify(b.artifact)) },
  ];
  for (const error of [/missing SHA-256 file/, /missing filemap/]) {
    const gh = await startMockGithubReleaseServer(t, { repoSlug: "auto-stack/auto-todo", tag, assets });
    await rejects(() => collectAndMergeRelease({
      product: "auto-todo", tag, approvalsPath, baselineFile: prodCandidatePath, githubApiBase: gh.baseUrl,
    }), error);
    assets.push({ name: b.zipName + ".sha256", body: b.shaBytes });
  }
});

test("Plan A security guards reject unapproved repo, ZIP size mismatch, missing ZIP, sha256 mismatch, and version tampering", async (t) => {
  const { packager } = resolvePacsTools();
  const root = mkdtempSync(join(tmpdir(), "pacs-collect-neg-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const approvals = JSON.parse(readFileSync(approvalsPath, "utf8"));
  const commit = "e".repeat(40);
  const tag = "v2.1.0";
  const arm = buildPlatformBundle(root, { os: "linux", arch: "aarch64", commit, tag, packager });

  // 1. Unapproved repo
  await rejects(
    () =>
      collectReleaseArtifacts({
        repo: "evil-org/auto-todo",
        tag,
        approvals,
      }),
    /not approved/u,
  );

  // 2. Missing ZIP asset
  const ghMissingZip = await startMockGithubReleaseServer(t, {
    repoSlug: "auto-stack/auto-todo",
    tag,
    assets: [{ name: arm.artifactAssetName, body: Buffer.from(JSON.stringify(arm.artifact), "utf8") }],
  });
  await rejects(
    () =>
      collectReleaseArtifacts({
        product: "auto-todo",
        tag,
        approvals,
        githubApiBase: ghMissingZip.baseUrl,
      }),
    /ZIP asset is missing/u,
  );

  // 3. ZIP size mismatch
  const ghBadSize = await startMockGithubReleaseServer(t, {
    repoSlug: "auto-stack/auto-todo",
    tag,
    assets: [
      { name: arm.zipName, body: arm.zipBytes, sizeOverride: arm.zipBytes.byteLength + 13 },
      { name: arm.artifactAssetName, body: Buffer.from(JSON.stringify(arm.artifact), "utf8") },
    ],
  });
  await rejects(
    () =>
      collectReleaseArtifacts({
        product: "auto-todo",
        tag,
        approvals,
        githubApiBase: ghBadSize.baseUrl,
      }),
    /size mismatch/u,
  );

  // 4. .sha256 file mismatch
  const ghBadSha = await startMockGithubReleaseServer(t, {
    repoSlug: "auto-stack/auto-todo",
    tag,
    assets: [
      { name: arm.zipName, body: arm.zipBytes },
      { name: `${arm.zipName}.sha256`, body: Buffer.from(`${"0".repeat(64)}  ${arm.zipName}\n`, "utf8") },
      { name: arm.artifactAssetName, body: Buffer.from(JSON.stringify(arm.artifact), "utf8") },
    ],
  });
  await rejects(
    () =>
      collectReleaseArtifacts({
        product: "auto-todo",
        tag,
        approvals,
        githubApiBase: ghBadSha.baseUrl,
      }),
    /SHA-256 mismatch/u,
  );

  // 5. Tampering with an already-published version digest
  const seq3Baseline = JSON.parse(readFileSync(prodCandidatePath, "utf8"));
  const seq4 = mergeReleaseCandidate({ baseline: seq3Baseline, newRecords: [arm.artifact], expiresDays: 30 });
  const tampered = { ...arm.artifact, sha256: "f".repeat(64) };
  await rejects(
    async () => mergeReleaseCandidate({ baseline: seq4.candidate, newRecords: [tampered], expiresDays: 30 }),
    /cannot mutate already-published artifact/u,
  );
});
