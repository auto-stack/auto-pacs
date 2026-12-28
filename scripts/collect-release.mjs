#!/usr/bin/env node
// Plan A Multi-Platform Release Collector for AutoPacs.
//
// Aggregates per-platform `*.artifact.json` (or `artifact.json`) assets from a
// GitHub Release (e.g. linux/x86_64, linux/aarch64, windows/x86_64), verifies
// repository approval, release URLs, attached ZIP sizes, and optional `.sha256`
// files, then safely merges them onto the trusted baseline index (preserving
// every historical artifact byte-for-byte and bumping `sequence` +1).
//
// Zero private keys are required here; the resulting candidate JSON is fed into
// `scripts/publish-index.mjs publish` on the signing machine.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { verifyIndex } from "./index-signature.mjs";
import { verifyDesktopFilemap } from "./native-desktop.mjs";
import { artifactIdentity, assertBaselineRetained } from "./release-baseline.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_CANDIDATE = join(repoRoot, "catalog", "stable-candidate.json");
const DEFAULT_APPROVALS = join(repoRoot, "catalog", "approved-repositories.json");
const DEFAULT_PUBLIC_KEY = join(repoRoot, "catalog", "official-public-key.pem");
const DEFAULT_GITHUB_API = "https://api.github.com";
const GITHUB_REPO_RE = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/u;
const OWNER_REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;
const SHA256_RE = /^[0-9a-f]{64}$/u;
const COMMIT_RE = /^[0-9a-f]{40}$/u;

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}

function canonicalJson(value) {
  return JSON.stringify(canonical(value));
}

function formatUtcTimestamp(date) {
  return date.toISOString().replace(/\.\d{3}Z$/u, "Z");
}

function isArtifactJsonAsset(name) {
  return name === "artifact.json" || name.endsWith(".artifact.json") || name.endsWith("-artifact.json");
}

function buildGithubHeaders(token, accept = "application/vnd.github+json") {
  const headers = {
    Accept: accept,
    "User-Agent": "auto-pacs-collect-release/1",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export function resolveRepoSlug({ repo, product, approvals }) {
  if (repo) {
    const trimmed = repo.trim().replace(/^https:\/\/github\.com\//u, "").replace(/\.git$/u, "").replace(/\/$/u, "");
    if (!OWNER_REPO_RE.test(trimmed)) {
      throw new Error(`invalid --repo value: ${repo}`);
    }
    const repoUrl = `https://github.com/${trimmed}`;
    const approvedEntry = Object.entries(approvals).find(([, url]) => url === repoUrl);
    if (!approvedEntry) {
      throw new Error(`repository is not approved in approved-repositories.json: ${repoUrl}`);
    }
    if (product && approvedEntry[0] !== product) {
      throw new Error(`--product ${product} does not match approved repository ${repoUrl} (${approvedEntry[0]})`);
    }
    return { productId: approvedEntry[0], repoSlug: trimmed, repositoryUrl: repoUrl };
  }
  if (product) {
    const repoUrl = approvals[product];
    if (!repoUrl) {
      throw new Error(`product is not approved in approved-repositories.json: ${product}`);
    }
    const match = GITHUB_REPO_RE.exec(repoUrl);
    if (!match) {
      throw new Error(`invalid approved repository URL for ${product}: ${repoUrl}`);
    }
    return { productId: product, repoSlug: match[1], repositoryUrl: repoUrl };
  }
  throw new Error("either --repo <owner/name> or --product <id> is required");
}

function validateCollectedArtifact(record, { expectedProductId, expectedRepositoryUrl, tag, assetsByName }) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    throw new Error("collected artifact record must be a JSON object");
  }
  const requiredStrings = [
    "id",
    "title",
    "version",
    "os",
    "arch",
    "repository_url",
    "release_url",
    "url",
    "source_commit",
    "sha256",
    "archive",
    "manifest_path",
    "entrypoint",
  ];
  for (const field of requiredStrings) {
    if (typeof record[field] !== "string" || record[field].trim().length === 0) {
      throw new Error(`artifact record missing required field: ${field}`);
    }
  }
  if (!Number.isSafeInteger(record.bytes) || record.bytes < 1) {
    throw new Error(`artifact ${record.id} has invalid bytes: ${record.bytes}`);
  }
  if (!SHA256_RE.test(record.sha256)) {
    throw new Error(`artifact ${record.id} has invalid sha256: ${record.sha256}`);
  }
  if (!COMMIT_RE.test(record.source_commit)) {
    throw new Error(`artifact ${record.id} has invalid source_commit: ${record.source_commit}`);
  }
  if (record.id !== expectedProductId) {
    throw new Error(`artifact id mismatch: expected ${expectedProductId}, got ${record.id}`);
  }
  if (record.repository_url !== expectedRepositoryUrl) {
    throw new Error(`artifact repository_url mismatch: expected ${expectedRepositoryUrl}, got ${record.repository_url}`);
  }
  const expectedReleaseUrl = `${expectedRepositoryUrl}/releases/tag/${tag}`;
  if (record.release_url !== expectedReleaseUrl) {
    throw new Error(`artifact release_url mismatch: expected ${expectedReleaseUrl}, got ${record.release_url}`);
  }
  const assetPrefix = `${expectedRepositoryUrl}/releases/download/${tag}/`;
  if (!record.url.startsWith(assetPrefix)) {
    throw new Error(`artifact url does not match release ${tag}: ${record.url}`);
  }
  const zipName = record.url.slice(assetPrefix.length);
  if (!zipName.endsWith(".zip") || zipName.includes("/")) {
    throw new Error(`artifact url must reference a direct .zip asset: ${record.url}`);
  }
  const zipAsset = assetsByName.get(zipName);
  if (!zipAsset) {
    throw new Error(`referenced ZIP asset is missing from GitHub Release ${tag}: ${zipName}`);
  }
  if (typeof zipAsset.size === "number" && zipAsset.size !== record.bytes) {
    throw new Error(
      `ZIP asset size mismatch for ${zipName}: artifact.json says ${record.bytes} bytes, GitHub Release has ${zipAsset.size} bytes`,
    );
  }
  return { zipName, zipAsset };
}

export async function collectReleaseArtifacts({
  repo,
  product,
  tag,
  approvals,
  githubApiBase = DEFAULT_GITHUB_API,
  token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "",
  fetchImpl = fetch,
  verifySha256Files = true,
}) {
  if (!tag || typeof tag !== "string" || tag.trim().length === 0) {
    throw new Error("--tag <vX.Y.Z> is required");
  }
  const resolved = resolveRepoSlug({ repo, product, approvals });
  const apiBase = githubApiBase.replace(/\/$/u, "");
  const releaseApiUrl = `${apiBase}/repos/${resolved.repoSlug}/releases/tags/${encodeURIComponent(tag)}`;

  const relResp = await fetchImpl(releaseApiUrl, {
    headers: buildGithubHeaders(token),
  });
  if (!relResp.ok) {
    const detail = await relResp.text().catch(() => "");
    throw new Error(`failed to fetch GitHub Release ${resolved.repoSlug}@${tag}: HTTP ${relResp.status} ${detail.slice(0, 200)}`);
  }
  const release = await relResp.json();
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const assetsByName = new Map(assets.map((a) => [a.name, a]));

  const artifactAssets = assets
    .filter((a) => typeof a.name === "string" && isArtifactJsonAsset(a.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (artifactAssets.length === 0) {
    throw new Error(
      `no *.artifact.json or artifact.json assets found in GitHub Release ${resolved.repoSlug}@${tag} (found ${assets.length} total assets)`,
    );
  }

  const collected = [];
  const seenIdentities = new Set();

  for (const asset of artifactAssets) {
    const downloadUrl = asset.browser_download_url || asset.url;
    if (!downloadUrl) {
      throw new Error(`release asset ${asset.name} has no download URL`);
    }
    const resp = await fetchImpl(downloadUrl, {
      headers: buildGithubHeaders(token, "application/octet-stream"),
    });
    if (!resp.ok) {
      throw new Error(`failed to download ${asset.name}: HTTP ${resp.status}`);
    }
    const record = JSON.parse(await resp.text());
    const { zipName } = validateCollectedArtifact(record, {
      expectedProductId: resolved.productId,
      expectedRepositoryUrl: resolved.repositoryUrl,
      tag,
      assetsByName,
    });

    const identity = artifactIdentity(record);
    if (seenIdentities.has(identity)) {
      throw new Error(
        `duplicate artifact identity in release ${tag}: ${record.id}@${record.version} (${record.os}/${record.arch})`,
      );
    }
    seenIdentities.add(identity);

    const shaAsset = assetsByName.get(`${zipName}.sha256`);
    if (verifySha256Files && shaAsset) {
      const shaUrl = shaAsset.browser_download_url || shaAsset.url;
      const shaResp = await fetchImpl(shaUrl, {
        headers: buildGithubHeaders(token, "application/octet-stream"),
      });
      if (!shaResp.ok) {
        throw new Error(`failed to download ${shaAsset.name}: HTTP ${shaResp.status}`);
      }
      const shaText = (await shaResp.text()).trim();
      const firstToken = shaText.split(/\s+/u)[0]?.toLowerCase() ?? "";
      if (firstToken !== record.sha256) {
        throw new Error(
          `SHA-256 mismatch between ${asset.name} (${record.sha256}) and ${shaAsset.name} (${firstToken})`,
        );
      }
    }

    collected.push({
      assetName: asset.name,
      zipName,
      hasFilemap: assetsByName.has(`${zipName}.filemap.json`),
      filemapAsset: assetsByName.get(`${zipName}.filemap.json`),
      hasSha256: Boolean(shaAsset),
      record,
    });
  }

  return {
    productId: resolved.productId,
    repoSlug: resolved.repoSlug,
    repositoryUrl: resolved.repositoryUrl,
    tag,
    releaseHtmlUrl: release.html_url || `${resolved.repositoryUrl}/releases/tag/${tag}`,
    collected,
  };
}

export function mergeReleaseCandidate({
  baseline,
  newRecords,
  expiresDays,
  allowNoop = false,
  now = new Date(),
}) {
  if (!baseline || baseline.schema !== "auto-pacs-index/1" || baseline.channel !== "stable") {
    throw new Error("baseline must be a valid stable auto-pacs-index/1 document");
  }
  if (!Number.isSafeInteger(baseline.sequence) || baseline.sequence < 1) {
    throw new Error(`invalid baseline sequence: ${baseline.sequence}`);
  }
  if (!Array.isArray(baseline.artifacts)) {
    throw new Error("baseline.artifacts must be an array");
  }

  const existingByIdentity = new Map(baseline.artifacts.map((r) => [artifactIdentity(r), r]));
  const mergedArtifacts = [...baseline.artifacts];
  const added = [];
  const skippedIdentical = [];

  for (const record of newRecords) {
    const idKey = artifactIdentity(record);
    const existing = existingByIdentity.get(idKey);
    if (existing) {
      if (canonicalJson(existing) === canonicalJson(record)) {
        skippedIdentical.push(record);
        continue;
      }
      throw new Error(
        `cannot mutate already-published artifact ${record.id}@${record.version} (${record.os}/${record.arch}); cut a new version instead`,
      );
    }
    existingByIdentity.set(idKey, record);
    mergedArtifacts.push(record);
    added.push(record);
  }

  if (added.length === 0 && !allowNoop) {
    throw new Error("no new platform artifacts to add (all collected artifacts already exist identically in baseline)");
  }

  let expiresAt = baseline.expires_at;
  const parsedExpiry = new Date(baseline.expires_at);
  const minSafeMs = 14 * 24 * 60 * 60 * 1000;
  if (typeof expiresDays === "number" && Number.isFinite(expiresDays) && expiresDays > 0) {
    expiresAt = formatUtcTimestamp(new Date(now.getTime() + expiresDays * 24 * 60 * 60 * 1000));
  } else if (!Number.isFinite(+parsedExpiry) || +parsedExpiry - now.getTime() < minSafeMs) {
    expiresAt = formatUtcTimestamp(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000));
  }

  const nextCandidate = {
    schema: "auto-pacs-index/1",
    channel: "stable",
    sequence: added.length > 0 ? baseline.sequence + 1 : baseline.sequence,
    expires_at: expiresAt,
    artifacts: mergedArtifacts,
  };

  assertBaselineRetained(baseline.artifacts, nextCandidate.artifacts);

  return {
    candidate: nextCandidate,
    previousSequence: baseline.sequence,
    nextSequence: nextCandidate.sequence,
    added,
    skippedIdentical,
  };
}

export async function loadBaseline({
  baselineFile,
  baselineUrl,
  keyId = "official-20261223",
  publicKeyPath = DEFAULT_PUBLIC_KEY,
  fetchImpl = fetch,
}) {
  if (baselineUrl) {
    const resp = await fetchImpl(baselineUrl, { headers: { Accept: "application/json" } });
    if (!resp.ok) {
      throw new Error(`failed to fetch live baseline index from ${baselineUrl}: HTTP ${resp.status}`);
    }
    const envelope = JSON.parse(await resp.text());
    const trustedKeys = new Map([[keyId, readFileSync(publicKeyPath, "utf8")]]);
    const verifiedPayload = verifyIndex(envelope, trustedKeys);
    return JSON.parse(verifiedPayload.toString("utf8"));
  }
  const sourcePath = resolve(baselineFile || DEFAULT_CANDIDATE);
  const raw = JSON.parse(readFileSync(sourcePath, "utf8"));
  if (raw.schema === "auto-pacs-index-envelope/1" || (raw.payload_b64 && raw.signature_b64)) {
    const trustedKeys = new Map([[keyId, readFileSync(publicKeyPath, "utf8")]]);
    const verifiedPayload = verifyIndex(raw, trustedKeys);
    return JSON.parse(verifiedPayload.toString("utf8"));
  }
  return raw;
}

export async function collectAndMergeRelease({
  repo,
  product,
  tag,
  approvalsPath = DEFAULT_APPROVALS,
  baselineFile,
  baselineUrl,
  keyId = "official-20261223",
  publicKeyPath = DEFAULT_PUBLIC_KEY,
  githubApiBase = DEFAULT_GITHUB_API,
  token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "",
  expiresDays,
  allowNoop = false,
  outPath,
  writeCandidate = false,
  fetchImpl = fetch,
  now = new Date(),
}) {
  const approvals = JSON.parse(readFileSync(resolve(approvalsPath), "utf8"));
  const baseline = await loadBaseline({ baselineFile, baselineUrl, keyId, publicKeyPath, fetchImpl });
  const collected = await collectReleaseArtifacts({
    repo,
    product,
    tag,
    approvals,
    githubApiBase,
    token,
    fetchImpl,
  });
  const merged = mergeReleaseCandidate({
    baseline,
    newRecords: collected.collected.map((c) => c.record),
    expiresDays,
    allowNoop,
    now,
  });

  // Adding another platform must not reinterpret immutable historical bundles.
  for (const { record, zipName, hasSha256, filemapAsset } of collected.collected) {
    if (!merged.added.includes(record) || !["windows", "linux"].includes(record.os)) continue;
    if (!hasSha256) throw new Error("missing SHA-256 file for new desktop release: " + zipName);
    const url = filemapAsset?.browser_download_url || filemapAsset?.url;
    if (!url) throw new Error("missing filemap for new desktop release: " + zipName);
    const response = await fetchImpl(url, { headers: buildGithubHeaders(token, "application/octet-stream") });
    if (!response.ok) throw new Error("failed to download filemap for " + zipName);
    verifyDesktopFilemap(record, zipName, Buffer.from(await response.arrayBuffer()));
  }
  const targetOut = outPath ? resolve(outPath) : writeCandidate ? resolve(baselineFile || DEFAULT_CANDIDATE) : null;
  if (targetOut) {
    mkdirSync(dirname(targetOut), { recursive: true });
    writeFileSync(targetOut, `${JSON.stringify(merged.candidate, null, 2)}\n`, "utf8");
  }

  return {
    productId: collected.productId,
    repoSlug: collected.repoSlug,
    tag: collected.tag,
    previousSequence: merged.previousSequence,
    nextSequence: merged.nextSequence,
    expiresAt: merged.candidate.expires_at,
    totalArtifacts: merged.candidate.artifacts.length,
    addedCount: merged.added.length,
    addedTargets: merged.added.map((a) => `${a.id}@${a.version} (${a.os}/${a.arch}, ${a.bytes} B)`),
    skippedIdenticalCount: merged.skippedIdentical.length,
    writtenPath: targetOut,
    candidate: merged.candidate,
  };
}

async function main() {
  const { values } = parseArgs({
    options: {
      repo: { type: "string" },
      product: { type: "string" },
      tag: { type: "string" },
      approvals: { type: "string" },
      "baseline-file": { type: "string" },
      "baseline-url": { type: "string" },
      "key-id": { type: "string" },
      "public-key": { type: "string" },
      "github-api-base": { type: "string" },
      "expires-days": { type: "string" },
      out: { type: "string" },
      write: { type: "boolean", default: false },
      "allow-noop": { type: "boolean", default: false },
    },
  });

  const expiresDays = values["expires-days"] ? Number(values["expires-days"]) : undefined;
  const result = await collectAndMergeRelease({
    repo: values.repo,
    product: values.product,
    tag: values.tag,
    approvalsPath: values.approvals || DEFAULT_APPROVALS,
    baselineFile: values["baseline-file"],
    baselineUrl: values["baseline-url"],
    keyId: values["key-id"] || "official-20261223",
    publicKeyPath: values["public-key"] || DEFAULT_PUBLIC_KEY,
    githubApiBase: values["github-api-base"] || DEFAULT_GITHUB_API,
    expiresDays,
    allowNoop: Boolean(values["allow-noop"]),
    outPath: values.out,
    writeCandidate: Boolean(values.write),
  });

  const summary = {
    product: result.productId,
    repo: result.repoSlug,
    tag: result.tag,
    sequence: `${result.previousSequence} -> ${result.nextSequence}`,
    expires_at: result.expiresAt,
    total_artifacts: result.totalArtifacts,
    added: result.addedTargets,
    skipped_identical: result.skippedIdenticalCount,
    written: result.writtenPath ?? "(dry-run; pass --out <file> or --write to persist)",
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    process.stderr.write(`collect-release failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
