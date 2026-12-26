import { deepStrictEqual } from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadDefaultProductsMap } from "./atom-metadata.mjs";
import { verifyIndex } from "./index-signature.mjs";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const sourceDir = resolve(repoRoot, "website");
const defaultCatalogDir = resolve(repoRoot, "catalog");

export const RECONCILED_ARTIFACT_FIELDS = [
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

export const OPTIONAL_RECONCILED_FIELDS = ["title_zh", "icon", "category", "keywords", "release_notes"];

const packageIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const targetOrder = ["windows\u0000x86_64", "linux\u0000x86_64", "linux\u0000aarch64"];
const targetName = new Map([
  ["windows\u0000x86_64", "Windows x64"],
  ["linux\u0000x86_64", "Linux x64"],
  ["linux\u0000aarch64", "Linux arm64"],
]);

export function formatTarget(artifact) {
  const name = targetName.get(`${artifact.os}\u0000${artifact.arch}`);
  if (name) return name;
  throw new Error(`unsupported website target: ${artifact.os}/${artifact.arch}`);
}

function describeArtifact(artifact) {
  return `${artifact.id}@${artifact.version} (${artifact.os}/${artifact.arch})`;
}

function artifactKey(artifact) {
  return JSON.stringify([artifact.id, artifact.version, artifact.os, artifact.arch]);
}

function parseUtcExpiry(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u.test(value)) {
    throw new Error(`invalid ${label} expires_at format: ${value}`);
  }
  const expiry = new Date(value);
  if (!Number.isFinite(+expiry) || expiry.toISOString().replace(".000Z", "Z") !== value) {
    throw new Error(`invalid ${label} expires_at date: ${value}`);
  }
  return expiry;
}

function validateDocument(document, label) {
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new Error(`invalid ${label} document`);
  }
  if (document.schema !== "auto-pacs-index/1") {
    throw new Error(`unexpected ${label} schema: ${document.schema}`);
  }
  if (document.channel !== "stable") {
    throw new Error(`expected ${label} stable channel, got: ${document.channel}`);
  }
  if (!Number.isSafeInteger(document.sequence) || document.sequence < 1) {
    throw new Error(`invalid ${label} sequence: ${document.sequence}`);
  }
  if (!Array.isArray(document.artifacts)) {
    throw new Error(`${label} must contain an artifacts array`);
  }
  if (document.artifacts.length === 0) {
    throw new Error(`${label} must contain at least one artifact`);
  }
}

// semver::Version 1.0's total ordering. The CLI uses `version > slot.0`, so
// build metadata participates in the comparison just like the Rust crate.
export function parseSemverVersion(text) {
  if (typeof text !== "string") return null;
  const numeric = "(?:0|[1-9][0-9]*)";
  const prereleaseIdentifier = `(?:${numeric}|[0-9A-Za-z-]*[A-Za-z-][0-9A-Za-z-]*)`;
  const buildIdentifier = "[0-9A-Za-z-]+";
  const match = new RegExp(
    `^(${numeric})\\.(${numeric})\\.(${numeric})` +
      `(?:-(${prereleaseIdentifier}(?:\\.${prereleaseIdentifier})*))?` +
      `(?:\\+(${buildIdentifier}(?:\\.${buildIdentifier})*))?$`,
    "u",
  ).exec(text);
  if (!match) return null;
  const [, major, minor, patch, prereleaseText, buildText] = match;
  for (const number of [major, minor, patch]) {
    if (BigInt(number) > 18446744073709551615n) return null;
  }
  return {
    major: BigInt(major),
    minor: BigInt(minor),
    patch: BigInt(patch),
    prerelease: prereleaseText ? prereleaseText.split(".") : [],
    build: buildText ? buildText.split(".") : [],
  };
}

function compareBigInt(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function comparePrereleaseIdentifier(left, right) {
  const leftNumeric = /^[0-9]+$/u.test(left);
  const rightNumeric = /^[0-9]+$/u.test(right);
  if (leftNumeric && rightNumeric) {
    return compareBigInt(BigInt(left), BigInt(right));
  }
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return left < right ? -1 : left > right ? 1 : 0;
}

function comparePrerelease(left, right) {
  if (left.length === 0 || right.length === 0) {
    if (left.length === 0 && right.length === 0) return 0;
    return left.length === 0 ? 1 : -1;
  }
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (index >= left.length) return -1;
    if (index >= right.length) return 1;
    const order = comparePrereleaseIdentifier(left[index], right[index]);
    if (order !== 0) return order;
  }
  return 0;
}

function compareBuildIdentifier(left, right) {
  const leftNumeric = /^[0-9]+$/u.test(left);
  const rightNumeric = /^[0-9]+$/u.test(right);
  if (leftNumeric && rightNumeric) {
    // Rust's BuildMetadata ordering: 0 < 00 < 1 < 01 < 001 < 2 < 02 < 002 < 10.
    const leftTrimmed = left.replace(/^0+/u, "");
    const rightTrimmed = right.replace(/^0+/u, "");
    return (
      leftTrimmed.length - rightTrimmed.length ||
      (leftTrimmed < rightTrimmed ? -1 : leftTrimmed > rightTrimmed ? 1 : 0) ||
      left.length - right.length
    );
  }
  if (leftNumeric) return -1;
  if (rightNumeric) return 1;
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareBuild(left, right) {
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (index >= left.length) return -1;
    if (index >= right.length) return 1;
    const order = compareBuildIdentifier(left[index], right[index]);
    if (order !== 0) return order;
  }
  return 0;
}

export function compareSemver(left, right) {
  return (
    compareBigInt(left.major, right.major) ||
    compareBigInt(left.minor, right.minor) ||
    compareBigInt(left.patch, right.patch) ||
    comparePrerelease(left.prerelease, right.prerelease) ||
    compareBuild(left.build, right.build)
  );
}

function validateRuntimeRequirements(artifact, label) {
  const requirements = artifact.runtime_requirements;
  if (!Array.isArray(requirements)) {
    throw new Error(`${describeArtifact(artifact)} ${label}: field "runtime_requirements" must be an array`);
  }
  const ids = new Set();
  for (const requirement of requirements) {
    if (
      !requirement ||
      typeof requirement !== "object" ||
      Array.isArray(requirement) ||
      typeof requirement.id !== "string" ||
      requirement.id.length === 0 ||
      typeof requirement.name !== "string" ||
      requirement.name.length === 0
    ) {
      throw new Error(
        `${describeArtifact(artifact)} ${label}: field "runtime_requirements" contains an invalid entry`,
      );
    }
    if (ids.has(requirement.id)) {
      throw new Error(
        `${describeArtifact(artifact)} ${label}: field "runtime_requirements" repeats id ${requirement.id}`,
      );
    }
    ids.add(requirement.id);
  }
}

function validateArtifact(artifact, label) {
  if (!artifact || typeof artifact !== "object" || Array.isArray(artifact)) {
    throw new Error(`${label} contains an invalid artifact record`);
  }
  if (typeof artifact.id !== "string" || !packageIdPattern.test(artifact.id)) {
    throw new Error(`${label} contains invalid package id: ${artifact.id}`);
  }
  if (typeof artifact.version !== "string" || !parseSemverVersion(artifact.version)) {
    throw new Error(`${describeArtifact(artifact)} ${label}: field "version" is not valid semantic version`);
  }
  formatTarget(artifact);
  validateRuntimeRequirements(artifact, label);
}

function indexArtifacts(document, label) {
  const artifacts = new Map();
  for (const artifact of document.artifacts) {
    validateArtifact(artifact, label);
    const key = artifactKey(artifact);
    if (artifacts.has(key)) {
      throw new Error(`duplicate artifact ${describeArtifact(artifact)} in ${label}`);
    }
    artifacts.set(key, artifact);
  }
  return artifacts;
}

function runtimeSignature(artifact) {
  return [...artifact.runtime_requirements]
    .map((requirement) => JSON.stringify(requirement))
    .sort()
    .join("\n");
}

function compareArtifact(indexArtifact, candidateArtifact) {
  for (const field of RECONCILED_ARTIFACT_FIELDS) {
    if (!Object.hasOwn(indexArtifact, field) || !Object.hasOwn(candidateArtifact, field)) {
      throw new Error(
        `${describeArtifact(indexArtifact)}: field "${field}" is missing from ${Object.hasOwn(indexArtifact, field) ? "release candidate" : "stable index"}`,
      );
    }
    if (field === "runtime_requirements") {
      if (runtimeSignature(indexArtifact) !== runtimeSignature(candidateArtifact)) {
        throw new Error(
          `${describeArtifact(indexArtifact)}: field "runtime_requirements" does not match release candidate`,
        );
      }
      continue;
    }
    try {
      deepStrictEqual(indexArtifact[field], candidateArtifact[field]);
    } catch {
      throw new Error(
        `${describeArtifact(indexArtifact)}: field "${field}" does not match release candidate`,
      );
    }
  }
  for (const field of OPTIONAL_RECONCILED_FIELDS) {
    const inIndex = Object.hasOwn(indexArtifact, field);
    const inCandidate = Object.hasOwn(candidateArtifact, field);
    if (!inIndex && !inCandidate) continue;
    if (inIndex !== inCandidate) {
      throw new Error(
        `${describeArtifact(indexArtifact)}: optional field "${field}" is missing from ${inIndex ? "release candidate" : "stable index"}`,
      );
    }
    try {
      deepStrictEqual(indexArtifact[field], candidateArtifact[field]);
    } catch {
      throw new Error(
        `${describeArtifact(indexArtifact)}: field "${field}" does not match release candidate`,
      );
    }
  }
}

function buildProducts(artifacts, productMetaMap = loadDefaultProductsMap()) {
  const latestPerTarget = new Map();
  for (const artifact of artifacts) {
    const parsed = parseSemverVersion(artifact.version);
    const key = JSON.stringify([artifact.id, artifact.os, artifact.arch]);
    const previous = latestPerTarget.get(key);
    if (!previous || compareSemver(parsed, previous.version) > 0) {
      latestPerTarget.set(key, { artifact, version: parsed });
    }
  }
  const byId = new Map();
  for (const entry of latestPerTarget.values()) {
    const list = byId.get(entry.artifact.id) ?? [];
    list.push(entry);
    byId.set(entry.artifact.id, list);
  }
  const targetRank = (artifact) => {
    const idx = targetOrder.indexOf(`${artifact.os}\u0000${artifact.arch}`);
    return idx >= 0 ? idx : targetOrder.length;
  };
  return [...byId.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([, entries]) => {
      entries.sort((left, right) => targetRank(left.artifact) - targetRank(right.artifact));
      const primaryEntry = entries.reduce((best, item) => {
        const cmp = compareSemver(item.version, best.version);
        if (cmp > 0) return item;
        if (cmp === 0 && targetRank(item.artifact) < targetRank(best.artifact)) return item;
        return best;
      });
      const artifact = primaryEntry.artifact;
      const catalogMeta = productMetaMap.get(artifact.id);
      const targets = entries.map((entry) => ({
        os: entry.artifact.os,
        arch: entry.artifact.arch,
        target: formatTarget(entry.artifact),
        version: entry.artifact.version,
        url: entry.artifact.url,
        release_url: entry.artifact.release_url,
        bytes: entry.artifact.bytes,
        sha256: entry.artifact.sha256,
        source_commit: entry.artifact.source_commit,
        release_notes: entry.artifact.release_notes ?? "",
        runtime_requirements: entry.artifact.runtime_requirements,
      }));
      return {
        id: artifact.id,
        title: artifact.title,
        title_zh: artifact.title_zh ?? catalogMeta?.title_zh ?? "",
        summary: artifact.summary,
        icon: artifact.icon ?? catalogMeta?.icon ?? "app-window",
        category: artifact.category ?? catalogMeta?.category ?? "",
        keywords: artifact.keywords ?? catalogMeta?.keywords ?? [],
        release_notes: artifact.release_notes ?? "",
        version: artifact.version,
        os: artifact.os,
        arch: artifact.arch,
        target: targets.length === 1 ? targets[0].target : targets.map((t) => t.target).join(" · "),
        targets,
        source_commit: artifact.source_commit,
        url: artifact.url,
        release_url: artifact.release_url,
        repository_url: artifact.repository_url,
        bytes: artifact.bytes,
        sha256: artifact.sha256,
        runtime_requirements: artifact.runtime_requirements,
        detailPath: `/packages/${artifact.id}/`,
        installCommand: `auto install ${artifact.id}`,
      };
    });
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

  validateDocument(index, "index");
  const expiry = parseUtcExpiry(index.expires_at, "index");
  if (+expiry <= now) throw new Error(`index expired at ${index.expires_at}`);

  validateDocument(candidate, "release candidate");
  const candidateExpiry = parseUtcExpiry(candidate.expires_at, "release candidate");
  if (+candidateExpiry <= now) {
    throw new Error(`release candidate expired at ${candidate.expires_at}`);
  }
  if (candidate.channel !== index.channel) {
    throw new Error(`release candidate channel ${candidate.channel} does not match stable index channel ${index.channel}`);
  }
  if (candidate.sequence !== index.sequence) {
    throw new Error(`release candidate sequence ${candidate.sequence} does not match index sequence ${index.sequence}`);
  }
  if (candidate.expires_at !== index.expires_at) {
    throw new Error(
      `release candidate expires_at ${candidate.expires_at} does not match index expires_at ${index.expires_at}`,
    );
  }

  const indexMap = indexArtifacts(index, "stable index");
  const candidateMap = indexArtifacts(candidate, "release candidate");
  for (const [key, artifact] of indexMap) {
    const expected = candidateMap.get(key);
    if (!expected) {
      throw new Error(`artifact ${describeArtifact(artifact)} missing from release candidate`);
    }
    compareArtifact(artifact, expected);
  }
  for (const [key, artifact] of candidateMap) {
    if (!indexMap.has(key)) {
      throw new Error(`artifact ${describeArtifact(artifact)} missing from stable index`);
    }
  }

  const artifacts = [...indexMap.values()].sort((left, right) => {
    if (left.id !== right.id) return left.id < right.id ? -1 : 1;
    return compareSemver(parseSemverVersion(left.version), parseSemverVersion(right.version));
  });
  const products = buildProducts(artifacts);

  const envelopeSha256 = createHash("sha256").update(bytes).digest("hex");
  const payloadSha256 = createHash("sha256").update(payload).digest("hex");
  return {
    envelope,
    index,
    payload,
    artifacts,
    products,
    envelopeSha256,
    payloadSha256,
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

function atString(value) {
  return JSON.stringify(String(value));
}

function atContent(value) {
  return atString(value).slice(1, -1);
}

function renderCatalogRow(product) {
  return [
    "                    div {",
    `                        link (href: ${atString(product.detailPath)}) {`,
    "                            div {",
    `                                icon (name: ${atString(product.icon || "app-window")}, size: 26)`,
    '                                style: "pacs-app-icon"',
    "                            }",
    "                            div {",
    `                                h2 { text ${atString(product.title)} }`,
    `                                p { text ${atString(product.summary)} }`,
    '                                style: "pacs-package-text"',
    "                            }",
    `                            text ${atString(product.target)} { style: "pacs-package-platform" }`,
    `                            text ${atString(`v${product.version}`)} { style: "pacs-package-version" }`,
    '                            icon (name: "chevron-right", size: 21)',
    "                        }",
    `                        style: "pacs-catalog-row pacs-row-${product.id}"`,
    "                    }",
  ].join("\n");
}

function renderRuntimeRequirements(runtimeRequirements) {
  if (runtimeRequirements.length === 0) {
    return '                                p { text "No additional runtime requirements declared." }';
  }
  const items = runtimeRequirements.map(
    (requirement) => `                                    li { text ${atString(requirement.name)} }`,
  );
  return ["                                ul {", ...items, "                                }"].join("\n");
}

function renderPlatformOptions(products) {
  const targets = [...new Set(products.flatMap((product) => product.targets.map((t) => t.target)))].sort();
  return targets
    .map((target) => `                        option (value: ${atString(target)}) { text ${atString(target)} }`)
    .join("\n");
}

function renderReleaseRows(detail) {
  if (detail.targets.length === 1) {
    const t = detail.targets[0];
    return [
      "                                    tr {",
      `                                        td { text ${atString(`v${t.version}`)} }`,
      `                                        td { text ${atString(t.target)} }`,
      `                                        td { link (href: ${atString(t.release_url)}, text: "GitHub Release ↗") }`,
      "                                    }",
    ].join("\n");
  }
  return detail.targets
    .map((t) =>
      [
        "                                    tr {",
        `                                        td { text ${atString(`v${t.version}`)} }`,
        `                                        td { text ${atString(t.target)} }`,
        "                                        td {",
        `                                            link (href: ${atString(t.url)}, text: "Download ZIP ↗")`,
        `                                            link (href: ${atString(t.release_url)}, text: "GitHub Release ↗")`,
        "                                        }",
        "                                    }",
      ].join("\n"),
    )
    .join("\n");
}

export function renderWebsiteApp(verified, template, { detailId } = {}) {
  if (!verified || !Array.isArray(verified.products) || verified.products.length === 0) {
    throw new Error("renderWebsiteApp needs at least one reconciled product");
  }
  const products = verified.products;
  const selectedId = detailId ?? products[0].id;
  const detail = products.find((product) => product.id === selectedId);
  if (!detail) throw new Error(`unknown detail package: ${selectedId}`);
  if (!detail.runtime_requirements.every((requirement) => requirement && typeof requirement.name === "string")) {
    throw new Error(`invalid runtime requirements for ${detail.id}`);
  }

  const replacements = {
    CATALOG_ROWS: products.map(renderCatalogRow).join("\n"),
    PLATFORM_OPTIONS: renderPlatformOptions(products),
    GUIDE_PATH: atContent(`${products[0].detailPath}#install`),
    RESULT_COUNT: atContent(`${products.length} package${products.length === 1 ? "" : "s"} found`),
    DETAIL_ID: atContent(detail.id),
    DETAIL_ICON: atContent(detail.icon || "app-window"),
    DETAIL_TITLE: atContent(detail.title),
    DETAIL_SUMMARY: atContent(detail.summary),
    DETAIL_VERSION: atContent(detail.version),
    DETAIL_TARGET: atContent(detail.target),
    DETAIL_INSTALL_COMMAND: atContent(detail.installCommand),
    DETAIL_SHA256: atContent(detail.sha256),
    DETAIL_REPOSITORY_URL: atContent(detail.repository_url),
    DETAIL_RELEASE_URL: atContent(detail.release_url),
    DETAIL_ASSET_URL: atContent(detail.url),
    DETAIL_RELEASE_ROWS: renderReleaseRows(detail),
    DETAIL_RUNTIME: renderRuntimeRequirements(detail.runtime_requirements),
  };

  const tokenPattern = /__([A-Z][A-Z0-9_]*)__/gu;
  const rendered = template.replace(tokenPattern, (_, field) => {
    const value = replacements[field];
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(`invalid website field: ${field}`);
    }
    return value;
  });
  return rendered;
}

export async function writeWebsiteProject(projectDir, verified, template, { detailId, pacAt } = {}) {
  const project = resolve(projectDir);
  await mkdir(resolve(project, "src/front"), { recursive: true });
  await writeFile(resolve(project, "pac.at"), pacAt ?? (await readFile(resolve(sourceDir, "pac.at"))));
  await writeFile(resolve(project, "src/front/app.at"), renderWebsiteApp(verified, template, { detailId }));
  return project;
}

async function prepareAll({ buildDir, indexBytes, anchors, template, pacAt }) {
  const verified = verifyAndReconcileIndex(indexBytes, anchors);
  const sites = [];
  for (const product of verified.products) {
    const project = await writeWebsiteProject(resolve(buildDir, "sites", product.id), verified, template, {
      detailId: product.id,
      pacAt,
    });
    sites.push({
      id: product.id,
      project,
      dist: resolve(project, "gen/front/vue/dist"),
    });
  }
  const manifestPath = resolve(buildDir, "sites.json");
  await writeFile(
    manifestPath,
    JSON.stringify(
      {
        schema: "auto-pacs-build-sites/1",
        index_file: resolve(buildDir, "stable-index.json"),
        sites,
      },
      null,
      2,
    ) + "\n",
  );
  return { verified, manifestPath, sites };
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      "public-key": { type: "string" },
      trust: { type: "string" },
      candidate: { type: "string" },
      all: { type: "boolean", default: false },
      detail: { type: "string" },
    },
  });
  const [projectArg, indexArg] = positionals;
  if (!projectArg || !indexArg) {
    throw new Error(
      "usage: prepare-website <project-dir|build-dir> <index.json> [--all] [--detail <id>] [--public-key <pem>] [--trust <json>] [--candidate <json>]",
    );
  }
  const project = resolve(projectArg);
  const raw = await readFile(indexArg);
  const anchors = await loadDefaultTrust({
    publicKeyPath: values["public-key"],
    trustPath: values.trust,
    candidatePath: values.candidate,
  });
  const template = await readFile(resolve(sourceDir, "src/front/app.at"), "utf8");
  const pacAt = await readFile(resolve(sourceDir, "pac.at"));
  if (values.all) {
    const prepared = await prepareAll({ buildDir: project, indexBytes: raw, anchors, template, pacAt });
    console.log(JSON.stringify({ manifest: prepared.manifestPath, sites: prepared.sites.length }));
    return;
  }
  const verified = verifyAndReconcileIndex(raw, anchors);
  await writeWebsiteProject(project, verified, template, { detailId: values.detail, pacAt });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
