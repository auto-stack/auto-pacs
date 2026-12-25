import { equal, ok, rejects, throws } from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";
import { packagePayload, verifyPayload } from "../scripts/package-payload.mjs";
import { publishIndex } from "../scripts/publish-index.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";
import { fixtureExpiresAt, fixtureNow } from "./support/website-catalog-fixture.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const productsAtPath = join(repoRoot, "catalog", "products.at");
const approvalsPath = join(repoRoot, "catalog", "approved-repositories.json");
const hostArch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : process.arch;

function requireTools() {
  const prepDir = process.env.PACS_PAYLOAD_PREP;
  const packagerExe = process.env.PACS_PACKAGER ?? (prepDir ? join(prepDir, "build-packager", "pacs-packager") : undefined);
  const indexerExe = process.env.PACS_INDEXER ?? (prepDir ? join(prepDir, "build-indexer", "pacs-indexer") : undefined);
  if (!packagerExe || !indexerExe || !existsSync(packagerExe) || !existsSync(indexerExe)) {
    throw new Error("preparation failure: PACS_PACKAGER and PACS_INDEXER are required");
  }
  return { packagerExe, indexerExe };
}

test("emitFilemap writes auto-pacs-filemap/1, verifies slices, and passes pacs-indexer", async (t) => {
  const { packagerExe, indexerExe } = requireTools();
  const pacPath = resolve(repoRoot, "..", "auto-explorer", "pac.at");
  const root = mkdtempSync(join(tmpdir(), "pacs-filemap-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const inputDir = join(root, "input");
  mkdirSync(join(inputDir, "assets"), { recursive: true });
  writeFileSync(join(inputDir, "auto-explorer"), "#!/bin/sh\necho explorer-v2\n");
  const assetData = Buffer.alloc(64 * 1024);
  for (let i = 0; i < assetData.length; i += 1) assetData[i] = (i * 31 + 17) & 0xff;
  writeFileSync(join(inputDir, "assets", "data.bin"), assetData);

  const outDir = join(root, "out");
  const pkg = packagePayload({
    inputDir,
    pac: pacPath,
    outputDir: outDir,
    emitFilemap: true,
    os: "linux",
    arch: hostArch,
    commit: "d".repeat(40),
    tag: "v0.2.0",
    entrypoint: "auto-explorer",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });

  const files = readdirSync(outDir).sort();
  equal(files.length, 4);
  ok(files.includes(`${pkg.zip}.filemap.json`));

  const art = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  equal(art.filemap_url, `${art.url}.filemap.json`);
  ok(/^[0-9a-f]{64}$/u.test(art.filemap_sha256));

  const fmBytes = readFileSync(join(outDir, `${pkg.zip}.filemap.json`));
  const fm = JSON.parse(fmBytes.toString("utf8"));
  equal(fm.schema, "auto-pacs-filemap/1");
  equal(fm.zip_name, pkg.zip);
  equal(fm.zip_bytes, pkg.bytes);
  equal(fm.zip_sha256, pkg.sha256);
  equal(fm.entries.length, 3);

  const zipBuf = readFileSync(join(outDir, pkg.zip));
  const assetEntry = fm.entries.find((e) => e.path === "payload/assets/data.bin");
  ok(assetEntry);
  const inflated = inflateRawSync(zipBuf.subarray(assetEntry.data_offset, assetEntry.data_offset + assetEntry.compressed_size));
  equal(createHash("sha256").update(inflated).digest("hex"), createHash("sha256").update(assetData).digest("hex"));

  const verified = verifyPayload({
    pac: pacPath,
    outputDir: outDir,
    os: "linux",
    arch: hostArch,
    commit: "d".repeat(40),
    tag: "v0.2.0",
    entrypoint: "auto-explorer",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });
  equal(verified.verified, true);

  // Tampering filemap JSON must fail verifyPayload.
  writeFileSync(join(outDir, `${pkg.zip}.filemap.json`), `${fmBytes.toString("utf8")} `);
  throws(
    () =>
      verifyPayload({
        pac: pacPath,
        outputDir: outDir,
        os: "linux",
        arch: hostArch,
        commit: "d".repeat(40),
        tag: "v0.2.0",
        entrypoint: "auto-explorer",
        products: productsAtPath,
        approvals: approvalsPath,
        packager: packagerExe,
      }),
    /filemap.*SHA-256/u,
  );
  // Restore clean filemap before indexer check.
  writeFileSync(join(outDir, `${pkg.zip}.filemap.json`), fmBytes);

  // Indexer accepts artifact with paired filemap_url & filemap_sha256.
  const candPath = join(root, "candidate.json");
  const outIdx = join(root, "index.json");
  writeFileSync(
    candPath,
    JSON.stringify({
      schema: "auto-pacs-index/1",
      channel: "stable",
      sequence: 1,
      expires_at: fixtureExpiresAt,
      artifacts: [art],
    }),
  );
  await publishIndex({
    indexer: indexerExe,
    candidate: candPath,
    approvals: approvalsPath,
    output: outIdx,
    keyId: "fm-test",
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async () => new Response(zipBuf),
    now: fixtureNow,
  });
  ok(existsSync(outIdx));

  // Indexer rejects unpaired filemap_url without filemap_sha256.
  const badCandPath = join(root, "bad-candidate.json");
  const badArt = { ...art };
  delete badArt.filemap_sha256;
  writeFileSync(
    badCandPath,
    JSON.stringify({
      schema: "auto-pacs-index/1",
      channel: "stable",
      sequence: 1,
      expires_at: fixtureExpiresAt,
      artifacts: [badArt],
    }),
  );
  await rejects(
    publishIndex({
      indexer: indexerExe,
      candidate: badCandPath,
      approvals: approvalsPath,
      output: join(root, "bad-index.json"),
      keyId: "fm-test",
      privateKey: testKey,
      publicKey: testPublicKey,
      fetchAsset: async () => new Response(zipBuf),
      now: fixtureNow,
    }),
    /empty release field: filemap_sha256|filemap_sha256|missing object key/u,
  );
});
