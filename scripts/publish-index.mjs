import { execFile as execFileCallback } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, open, readFile, rename, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { signIndex, verifyIndex } from "./index-signature.mjs";

const execFile = promisify(execFileCallback);
const releaseAssetHosts = new Set(["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"]);
const githubRepository = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;
const safeComponent = /^[A-Za-z0-9_.+-]+$/u;

function checkedAssetUrl(record) {
  if (!githubRepository.test(record.repository_url)) throw new Error("invalid GitHub repository");
  const releasePrefix = record.repository_url + "/releases/tag/";
  if (!record.release_url.startsWith(releasePrefix)) throw new Error("release URL does not name the product repository");
  const tag = record.release_url.slice(releasePrefix.length);
  if (!safeComponent.test(tag) || tag === "." || tag === "..") throw new Error("invalid release tag");
  const assetPrefix = record.repository_url + "/releases/download/" + tag + "/";
  if (!record.url.startsWith(assetPrefix)) throw new Error("asset URL does not match the fixed release");
  const asset = record.url.slice(assetPrefix.length);
  if (!safeComponent.test(asset) || !asset.endsWith(".zip")) throw new Error("invalid release asset name");
  return new URL(record.url);
}

function checkedIndex(payload, now) {
  const index = JSON.parse(payload.toString("utf8"));
  if (index.schema !== "auto-pacs-index/1" || index.channel !== "stable"
      || !Number.isSafeInteger(index.sequence) || index.sequence < 1
      || !Array.isArray(index.artifacts) || index.artifacts.length === 0) {
    throw new Error("invalid stable index");
  }
  const expiry = new Date(index.expires_at);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(index.expires_at)
      || !Number.isFinite(+expiry) || expiry.toISOString().replace(".000Z", "Z") !== index.expires_at
      || +expiry <= now) {
    throw new Error("invalid or expired index");
  }
  return index;
}

export async function checkReleaseAsset(record, fetchAsset = fetch) {
  if (!Number.isSafeInteger(record.bytes) || record.bytes < 1 || !/^[0-9a-f]{64}$/u.test(record.sha256)
      || !/^[0-9a-f]{40}$/u.test(record.source_commit)) {
    throw new Error("invalid release size, digest, or revision");
  }
  let url = checkedAssetUrl(record);
  let response;
  const signal = AbortSignal.timeout(180_000);
  for (let redirects = 0; redirects <= 5; redirects++) {
    response = await fetchAsset(url, { redirect: "manual", signal, headers: { "Accept-Encoding": "identity" } });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    await response.body?.cancel();
    if (!location || redirects === 5) throw new Error("release asset redirects did not resolve");
    url = new URL(location, url);
    if (url.protocol !== "https:" || !releaseAssetHosts.has(url.hostname) || url.username || url.password || url.port) {
      throw new Error("unexpected release asset redirect destination");
    }
  }
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel();
    throw new Error(`release asset unavailable: HTTP ${response.status}`);
  }

  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > record.bytes) throw new Error("release asset byte length mismatch");
    hash.update(chunk);
  }
  if (bytes !== record.bytes) throw new Error("release asset byte length mismatch");
  const sha256 = hash.digest("hex");
  if (sha256 !== record.sha256) throw new Error("release asset SHA-256 mismatch");
  return { id: record.id, version: record.version, bytes, sha256 };
}

async function currentSnapshot(output, trustedKeys) {
  let raw;
  try {
    raw = await readFile(output);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  const payload = verifyIndex(JSON.parse(raw.toString("utf8")), trustedKeys);
  return { bytes: raw, payload, index: JSON.parse(payload.toString("utf8")) };
}

function assertTransition(previous, index, payload) {
  if (!previous) return;
  if (index.sequence < previous.index.sequence
      || (index.sequence === previous.index.sequence && !payload.equals(previous.payload))) {
    throw new Error("index sequence is older than or conflicts with the current snapshot");
  }
  for (const artifact of index.artifacts) {
    const earlier = previous.index.artifacts.find((record) =>
      record.id === artifact.id && record.version === artifact.version
      && record.os === artifact.os && record.arch === artifact.arch);
    if (earlier && (earlier.bytes !== artifact.bytes || earlier.sha256 !== artifact.sha256)) {
      throw new Error(`release artifact changed for an existing version: ${artifact.id}@${artifact.version}`);
    }
  }
}

async function generatePayload(indexer, candidate, approvals) {
  const staging = await mkdtemp(join(tmpdir(), "autopacs-indexer-"));
  const output = join(staging, "payload.json");
  try {
    let result;
    try {
      result = await execFile(indexer, [candidate, approvals, output], { timeout: 15_000 });
    } catch (error) {
      throw new Error(`Auto index generator failed: ${error.stderr || error.stdout || error.message}`, { cause: error });
    }
    const status = result.stdout.trim();
    if (status !== "value:0") throw new Error(`Auto index generator failed: ${status}`);
    try {
      return await readFile(output);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      throw new Error(`Auto index generator did not produce a payload: ${result.stdout.trim()}`);
    }
  } finally {
    try {
      await unlink(output);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await rmdir(staging);
  }
}

export async function publishIndex({
  indexer, candidate, approvals, output, keyId, privateKey, publicKey, fetchAsset = fetch, now = Date.now(),
}) {
  const payload = await generatePayload(indexer, candidate, approvals);
  const index = checkedIndex(payload, now);
  const trustedKeys = new Map([[keyId, publicKey]]);
  assertTransition(await currentSnapshot(output, trustedKeys), index, payload);

  const assets = [];
  for (const artifact of index.artifacts) {
    assets.push(await checkReleaseAsset(artifact, fetchAsset));
  }
  const envelope = signIndex(payload, keyId, privateKey);
  verifyIndex(envelope, trustedKeys);
  const bytes = Buffer.from(JSON.stringify(envelope) + "\n");

  await mkdir(dirname(output), { recursive: true });
  const lockPath = `${output}.lock`;
  const lock = await open(lockPath, "wx");
  try {
    await lock.writeFile(`${process.pid}\n`);
    const current = await currentSnapshot(output, trustedKeys);
    assertTransition(current, index, payload);
    if (!current?.bytes.equals(bytes)) {
      const staging = `${output}.${randomUUID()}.tmp`;
      const candidateFile = await open(staging, "wx");
      try {
        try {
          await candidateFile.writeFile(bytes);
        } finally {
          await candidateFile.close();
        }
        await rename(staging, output);
      } finally {
        try {
          await unlink(staging);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
    }
  } finally {
    await lock.close();
    await unlink(lockPath);
  }
  return { sequence: index.sequence, assets };
}

export async function verifyPublishedIndex(indexUrl, keyId, publicKey, fetchAsset = fetch, now = Date.now()) {
  const url = new URL(indexUrl);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("expected a public HTTPS index URL");
  const response = await fetchAsset(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok || new URL(response.url || url).protocol !== "https:") {
    await response.body?.cancel();
    throw new Error(`index unavailable: HTTP ${response.status}`);
  }
  const envelope = await response.json();
  const payload = verifyIndex(envelope, new Map([[keyId, publicKey]]));
  const index = checkedIndex(payload, now);
  const assets = [];
  for (const artifact of index.artifacts) {
    assets.push(await checkReleaseAsset(artifact, fetchAsset));
  }
  return { sequence: index.sequence, key_id: keyId, payload_sha256: createHash("sha256").update(payload).digest("hex"), assets };
}

async function main() {
  const [action, ...args] = process.argv.slice(2);
  const fields = action === "publish"
    ? ["indexer", "candidate", "approvals", "output", "key-id", "private-key", "public-key"]
    : ["url", "key-id", "public-key"];
  if (action !== "publish" && action !== "verify") throw new Error("expected publish or verify");
  const options = Object.fromEntries(fields.map((field) => [field, { type: "string" }]));
  const { values } = parseArgs({ args, options });
  for (const field of fields) {
    if (!values[field]) throw new Error(`missing --${field}`);
  }
  const publicKey = await readFile(values["public-key"]);
  const result = action === "verify"
    ? await verifyPublishedIndex(values.url, values["key-id"], publicKey)
    : await publishIndex({
      indexer: resolve(values.indexer), candidate: resolve(values.candidate), approvals: resolve(values.approvals),
      output: resolve(values.output), keyId: values["key-id"], publicKey, privateKey: await readFile(values["private-key"]),
    });
  console.log(JSON.stringify(result));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
