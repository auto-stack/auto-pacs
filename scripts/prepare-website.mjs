import { deepStrictEqual } from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { verifyIndex } from "./index-signature.mjs";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const sourceDir = resolve(repoRoot, "website");
const defaultCatalogDir = resolve(repoRoot, "catalog");

const RECONCILED_ARTIFACT_FIELDS = [
  "id",
  "title",
  "summary",
  "version",
  "os",
  "arch",
  "source_commit",
  "url",
  "bytes",
  "sha256",
  "release_url",
  "repository_url",
  "archive",
  "manifest_path",
  "entrypoint",
  "runtime_requirements",
];

function formatTarget(artifact) {
  if (artifact.os === "windows" && artifact.arch === "x86_64") return "Windows x64";
  throw new Error(`unsupported website target: ${artifact.os}/${artifact.arch}`);
}

export function verifyAndReconcileIndex(rawBytes, { publicKeyPem, trust, candidate, now = Date.now() }) {
  const bytes = Buffer.isBuffer(rawBytes) ? rawBytes : Buffer.from(rawBytes);
  if (bytes.length === 0) throw new Error("empty index envelope");
  if (!trust || typeof trust.key_id !== "string" || !publicKeyPem || !candidate) {
    throw new Error("missing trust anchor or release candidate");
  }

  let envelope;
  try {
    envelope = JSON.parse(bytes.toString("utf8"));
  } catch (error) {
    throw new Error(`invalid index envelope JSON: ${error.message}`, { cause: error });
  }

  const trustedKeys = new Map([[trust.key_id, publicKeyPem]]);
  const payload = verifyIndex(envelope, trustedKeys);

  let index;
  try {
    index = JSON.parse(payload.toString("utf8"));
  } catch (error) {
    throw new Error(`invalid index payload JSON: ${error.message}`, { cause: error });
  }

  if (index.schema !== "auto-pacs-index/1") {
    throw new Error(`unexpected index schema: ${index.schema}`);
  }
  if (index.channel !== "stable") {
    throw new Error(`expected stable channel, got: ${index.channel}`);
  }
  if (!Number.isSafeInteger(index.sequence) || index.sequence < 1) {
    throw new Error(`invalid index sequence: ${index.sequence}`);
  }
  if (typeof index.expires_at !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(index.expires_at)) {
    throw new Error(`invalid expires_at format: ${index.expires_at}`);
  }
  const expiry = new Date(index.expires_at);
  if (!Number.isFinite(+expiry) || expiry.toISOString().replace(".000Z", "Z") !== index.expires_at) {
    throw new Error(`invalid expires_at date: ${index.expires_at}`);
  }
  if (+expiry <= now) {
    throw new Error(`index expired at ${index.expires_at}`);
  }

  if (!Array.isArray(index.artifacts) || index.artifacts.length !== 1) {
    throw new Error("expected exactly one artifact in the stable catalog index");
  }
  if (!Array.isArray(candidate.artifacts) || candidate.artifacts.length === 0) {
    throw new Error("invalid candidate artifacts");
  }

  const artifact = index.artifacts[0];
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(artifact.id)) {
    throw new Error(`invalid package id: ${artifact.id}`);
  }
  formatTarget(artifact);

  const expected = candidate.artifacts.find((entry) => entry.id === artifact.id);
  if (!expected) {
    throw new Error(`artifact ${artifact.id} missing from release candidate`);
  }

  for (const field of RECONCILED_ARTIFACT_FIELDS) {
    try {
      deepStrictEqual(artifact[field], expected[field]);
    } catch {
      throw new Error(`reconciliation mismatch for field "${field}"`);
    }
  }

  if (!Array.isArray(artifact.runtime_requirements) || artifact.runtime_requirements.length < 2) {
    throw new Error("artifact must declare at least two runtime requirements");
  }

  const envelopeSha256 = createHash("sha256").update(bytes).digest("hex");
  const payloadSha256 = createHash("sha256").update(payload).digest("hex");
  return {
    envelope,
    index,
    artifact,
    payload,
    envelopeSha256,
    payloadSha256,
    target: formatTarget(artifact),
    installCommand: `auto install ${artifact.id}`,
  };
}

export async function loadDefaultTrust({ publicKeyPath, trustPath, candidatePath } = {}) {
  const [publicKeyPem, trustRaw, candidateRaw] = await Promise.all([
    readFile(publicKeyPath ?? resolve(defaultCatalogDir, "official-public-key.pem")),
    readFile(trustPath ?? resolve(defaultCatalogDir, "stable-trust.json"), "utf8"),
    readFile(candidatePath ?? resolve(defaultCatalogDir, "stable-candidate.json"), "utf8"),
  ]);
  return {
    publicKeyPem,
    trust: JSON.parse(trustRaw),
    candidate: JSON.parse(candidateRaw),
  };
}

export function renderWebsiteApp(artifact, template) {
  const replacements = {
    PACKAGE_ID: artifact.id,
    PACKAGE_TITLE: artifact.title,
    PACKAGE_VERSION: artifact.version,
    PACKAGE_SUMMARY: artifact.summary,
    PACKAGE_TARGET: formatTarget(artifact),
    PACKAGE_DETAIL_PATH: `/packages/${artifact.id}/`,
    PACKAGE_INSTALL_COMMAND: `auto install ${artifact.id}`,
    PACKAGE_SHA256: artifact.sha256,
    PACKAGE_REPOSITORY_URL: artifact.repository_url,
    PACKAGE_RELEASE_URL: artifact.release_url,
    PACKAGE_ASSET_URL: artifact.url,
    PACKAGE_RUNTIME_PRIMARY: artifact.runtime_requirements[0]?.name,
    PACKAGE_RUNTIME_SECONDARY: artifact.runtime_requirements[1]?.name,
  };
  return template.replace(/__([A-Z0-9_]+)__/gu, (_, field) => {
    const value = replacements[field];
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(`invalid website field: ${field}`);
    }
    return JSON.stringify(value).slice(1, -1);
  });
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      "public-key": { type: "string" },
      trust: { type: "string" },
      candidate: { type: "string" },
    },
  });
  const [projectArg, indexArg] = positionals;
  if (!projectArg || !indexArg) {
    throw new Error("usage: prepare-website <project-dir> <index.json> [--public-key <pem>] [--trust <json>] [--candidate <json>]");
  }
  const project = resolve(projectArg);
  const raw = await readFile(indexArg);
  const anchors = await loadDefaultTrust({
    publicKeyPath: values["public-key"],
    trustPath: values.trust,
    candidatePath: values.candidate,
  });
  const verified = verifyAndReconcileIndex(raw, anchors);
  const template = await readFile(resolve(sourceDir, "src/front/app.at"), "utf8");
  const app = renderWebsiteApp(verified.artifact, template);
  await mkdir(resolve(project, "src/front"), { recursive: true });
  await copyFile(resolve(sourceDir, "pac.at"), resolve(project, "pac.at"));
  await writeFile(resolve(project, "src/front/app.at"), app);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
