import { equal, ok, rejects, throws } from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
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

function makePseudoRandom(len, seed = 0x517cc1b7) {
  let x = seed >>> 0;
  const buf = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 1) {
    x ^= (x << 13) >>> 0;
    x ^= x >>> 17;
    x ^= (x << 5) >>> 0;
    buf[i] = x & 0xff;
  }
  return buf;
}

test("patchFromDir emits zstd --patch-from binary patch, verifies round-trip, rejects tamper, and passes pacs-indexer", async (t) => {
  const { packagerExe, indexerExe } = requireTools();
  const pacPath = resolve(repoRoot, "..", "auto-explorer", "pac.at");
  const root = mkdtempSync(join(tmpdir(), "pacs-zstpatch-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const v1Bin = makePseudoRandom(256 * 1024);
  const v2Bin = Buffer.from(v1Bin);
  // Mutate ~2 KiB inside the 256 KiB incompressible binary.
  for (let i = 0; i < 2048; i += 1) {
    v2Bin[100_000 + i] = (v2Bin[100_000 + i] ^ 0xa5) & 0xff;
  }

  const in1 = join(root, "in1");
  const in2 = join(root, "in2");
  mkdirSync(in1, { recursive: true });
  mkdirSync(in2, { recursive: true });
  writeFileSync(join(in1, "auto-explorer"), v1Bin);
  writeFileSync(join(in2, "auto-explorer"), v2Bin);

  const out1 = join(root, "out1");
  const pkg1 = packagePayload({
    inputDir: in1,
    pac: pacPath,
    outputDir: out1,
    emitFilemap: true,
    os: "linux",
    arch: hostArch,
    commit: "a".repeat(40),
    tag: "v0.1.0",
    entrypoint: "auto-explorer",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });

  const pacV2Path = join(root, "pac-v2.at");
  writeFileSync(
    pacV2Path,
    readFileSync(pacPath, "utf8").replace(/version:\s*"[^"]+"/u, 'version: "0.2.0"'),
    "utf8",
  );

  const out2 = join(root, "out2");
  const pkg2 = packagePayload({
    inputDir: in2,
    pac: pacV2Path,
    outputDir: out2,
    emitFilemap: true,
    patchFromDir: out1,
    os: "linux",
    arch: hostArch,
    commit: "b".repeat(40),
    tag: "v0.2.0",
    entrypoint: "auto-explorer",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });

  ok(Array.isArray(pkg2.patches) && pkg2.patches.length === 1);
  const patch = pkg2.patches[0];
  equal(patch.from_version, "0.1.0");
  equal(patch.target_path, "payload/auto-explorer");
  ok(patch.url.endsWith(".zstpatch"));
  ok(patch.bytes < pkg2.bytes / 10, `expected patch ${patch.bytes} << zip ${pkg2.bytes}`);

  const patchName = patch.url.slice(patch.url.lastIndexOf("/") + 1);
  ok(readdirSync(out2).includes(patchName));

  const art2 = JSON.parse(readFileSync(join(out2, "artifact.json"), "utf8"));
  equal(art2.patches.length, 1);
  equal(art2.patches[0].sha256, patch.sha256);

  // verifyPayload passes on intact bundle.
  const verified = verifyPayload({
    pac: pacV2Path,
    outputDir: out2,
    os: "linux",
    arch: hostArch,
    commit: "b".repeat(40),
    tag: "v0.2.0",
    entrypoint: "auto-explorer",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });
  equal(verified.verified, true);

  // pacs-indexer accepts candidate containing valid patches[].
  const candPath = join(root, "candidate.json");
  writeFileSync(
    candPath,
    JSON.stringify({
      schema: "auto-pacs-index/1",
      channel: "stable",
      sequence: 2,
      expires_at: fixtureExpiresAt,
      artifacts: [art2],
    }),
  );
  const zipBuf2 = readFileSync(join(out2, pkg2.zip));
  const outIdx = join(root, "index.json");
  await publishIndex({
    indexer: indexerExe,
    candidate: candPath,
    approvals: approvalsPath,
    output: outIdx,
    keyId: "test-key",
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async () => new Response(zipBuf2, { status: 200 }),
    now: fixtureNow,
  });
  const env = JSON.parse(readFileSync(outIdx, "utf8"));
  const decoded = JSON.parse(Buffer.from(env.payload_b64, "base64").toString("utf8"));
  equal(decoded.artifacts[0].patches[0].sha256, patch.sha256);

  // Tampering .zstpatch must fail verifyPayload.
  const patchPath = join(out2, patchName);
  const origPatch = readFileSync(patchPath);
  const tampered = Buffer.from(origPatch);
  tampered[tampered.length - 1] ^= 0xff;
  writeFileSync(patchPath, tampered);
  throws(
    () =>
      verifyPayload({
        pac: pacV2Path,
        outputDir: out2,
        os: "linux",
        arch: hostArch,
        commit: "b".repeat(40),
        tag: "v0.2.0",
        entrypoint: "auto-explorer",
        products: productsAtPath,
        approvals: approvalsPath,
        packager: packagerExe,
      }),
    /outer patch bytes or SHA-256 mismatch/u,
  );
  writeFileSync(patchPath, origPatch);

  // Invalid patch URL (wrong extension) must fail pacs-indexer.
  const badCandPath = join(root, "bad-candidate.json");
  const badArt = structuredClone(art2);
  badArt.patches[0].url = badArt.patches[0].url.replace(/\.zstpatch$/u, ".bin");
  writeFileSync(
    badCandPath,
    JSON.stringify({
      schema: "auto-pacs-index/1",
      channel: "stable",
      sequence: 3,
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
      keyId: "test-key",
      privateKey: testKey,
      publicKey: testPublicKey,
      fetchAsset: async () => new Response(new Uint8Array(0), { status: 200 }),
      now: fixtureNow,
    }),
    /invalid patch url/u,
  );
  ok(pkg1.zip);
});
