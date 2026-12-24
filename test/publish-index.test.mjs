import { deepEqual, equal, rejects } from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { publishIndex, verifyPublishedIndex } from "../scripts/publish-index.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";

const indexer = process.env.PACS_INDEXER;
if (!indexer) throw new Error("PACS_INDEXER must name a prepared package-level A2R executable");
const approvals = fileURLToPath(new URL("../catalog/approved-repositories.json", import.meta.url));
const candidateTemplate = JSON.parse(await readFile(new URL("fixtures/v1/payload.json", import.meta.url), "utf8"));
const bytes = Buffer.from("fixture ZIP bytes for download validation");
const sha256 = createHash("sha256").update(bytes).digest("hex");
const now = Date.UTC(2027, 0, 1);
const publicUrl = "https://pacs.auto-lang.cn/v1/stable/index.json";

async function preparedCase(t) {
  const scratchRoot = resolve(process.env.PACS_TEST_ROOT ?? tmpdir());
  const dir = await mkdtemp(join(scratchRoot, "autopacs-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const candidate = join(dir, "candidate.json");
  const output = join(dir, "index.json");
  const index = structuredClone(candidateTemplate);
  Object.assign(index.artifacts[0], { bytes: bytes.byteLength, sha256 });
  async function save() { await writeFile(candidate, JSON.stringify(index)); }
  const context = {
    indexer: resolve(indexer), candidate, approvals, output, keyId: "fixture-v1",
    privateKey: testKey, publicKey: testPublicKey, fetchAsset: async () => new Response(bytes), now,
  };
  await save();
  return { save, index, context };
}

test("A2R creates a reproducible signed snapshot and the reader verifies its artifact", async (t) => {
  const { context, index } = await preparedCase(t);
  const receipt = await publishIndex(context);
  const snapshot = await readFile(context.output);
  await publishIndex(context);
  deepEqual(await readFile(context.output), snapshot);
  const result = await verifyPublishedIndex(publicUrl, context.keyId, context.publicKey, async (url) => {
    if (url.href === publicUrl) return new Response(snapshot);
    equal(url.href, index.artifacts[0].url);
    return new Response(bytes);
  }, now);
  deepEqual(result.assets, receipt.assets);
  equal(result.sequence, 1);
});

test("the Auto generator rejects duplicate and unapproved records before network access", async (t) => {
  const { context, index, save } = await preparedCase(t);
  context.fetchAsset = async () => { throw new Error("unexpected download"); };
  index.artifacts.push(structuredClone(index.artifacts[0]));
  await save();
  await rejects(() => publishIndex(context), /duplicate artifact identity/u);
  index.artifacts.pop();
  index.artifacts[0].repository_url = "https://github.com/other/auto-scape";
  await save();
  await rejects(() => publishIndex(context), /unapproved repository/u);
});

test("failed download and conflicting sequence retain the last signed snapshot", async (t) => {
  const { context, index, save } = await preparedCase(t);
  await publishIndex(context);
  const snapshot = await readFile(context.output);
  const baselineArtifact = structuredClone(index.artifacts[0]);
  index.artifacts[0].sha256 = "0".repeat(64);
  await save();
  await rejects(() => publishIndex(context), /conflicts with the current snapshot/u);

  index.sequence = 2;
  await save();
  await rejects(() => publishIndex(context), /changed for an existing version/u);

  // Preserve the baseline record and add a newer reviewed version whose
  // declared digest does not match the downloaded bytes.
  const newerArtifact = structuredClone(index.artifacts[0]);
  newerArtifact.version = "0.1.1-fixture";
  index.artifacts = [baselineArtifact, newerArtifact];
  await save();
  await rejects(() => publishIndex(context), /SHA-256 mismatch/u);
  await rejects(() => publishIndex({ ...context, fetchAsset: async () => new Response(null, { status: 404 }) }), /HTTP 404/u);
  deepEqual(await readFile(context.output), snapshot);
});
