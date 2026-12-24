import { createHash, createPublicKey } from "node:crypto";
import { signIndex } from "../../scripts/index-signature.mjs";
import { testKey } from "./fixture-key.mjs";

export const fixtureNow = Date.parse("2026-12-24T12:00:00Z");
export const fixtureExpiresAt = "2099-01-01T00:00:00Z";
export const fixtureTrust = { key_id: "fixture-v1" };
export const fixturePublicKeyB64 = Buffer.from(
  createPublicKey(testKey).export({ format: "jwk" }).x,
  "base64url",
).toString("base64");

const products = [
  {
    id: "alpha-app",
    title: "Alpha App",
    summary: "First sample application",
    runtimeCount: 3,
    versions: ["0.9.0", "0.10.0-rc.1", "0.10.0"],
  },
  {
    id: "bravo-app",
    title: "Bravo App",
    summary: "Second sample application",
    runtimeCount: 2,
    versions: ["1.0.0", "1.0.0+build.1", "1.0.0+build.2"],
  },
  {
    id: "charlie-app",
    title: "Charlie <Notes> & Tasks",
    summary: "Edit <draft> & preview safely",
    runtimeCount: 1,
    versions: ["2.0.0", "2.1.0-rc.1"],
  },
  {
    id: "delta-app",
    title: 'Delta "Quotes" App',
    summary: "Quoted summary & details",
    runtimeCount: 0,
    versions: ["0.9.0"],
  },
  {
    id: "echo-app",
    title: "Echo's App",
    summary: "Apostrophes remain visible",
    runtimeCount: 2,
    versions: ["3.0.0"],
  },
  {
    id: "foxtrot-app",
    title: "Foxtrot App",
    summary: "Sixth sample application",
    runtimeCount: 1,
    versions: ["1.2.3+build.9"],
  },
];

export const defaultProductIds = products.map((product) => product.id);

function runtimeRequirements(index, count) {
  return Array.from({ length: count }, (_, offset) => ({
    id: `${products[index].id}-runtime-${offset + 1}`,
    name: `${products[index].title} runtime ${offset + 1}`,
  }));
}

function makeArtifact(index, version) {
  const product = products[index];
  const safeVersion = version.replaceAll("+", ".");
  const digest = createHash("sha256").update(`${product.id}@${version}`).digest("hex");
  return {
    id: product.id,
    title: product.title,
    summary: product.summary,
    version,
    os: "windows",
    arch: "x86_64",
    repository_url: `https://github.com/auto-stack/${product.id}`,
    release_url: `https://github.com/auto-stack/${product.id}/releases/tag/v${safeVersion}`,
    url: `https://github.com/auto-stack/${product.id}/releases/download/v${safeVersion}/${product.id}-${safeVersion}.zip`,
    source_commit: digest.slice(0, 40),
    bytes: 100000 + index * 1000 + Math.round(version.length),
    sha256: digest,
    archive: "zip",
    manifest_path: "payload/resources/release-manifest.json",
    entrypoint: `payload/${product.id}.exe`,
    runtime_requirements: runtimeRequirements(index, product.runtimeCount),
  };
}

export function defaultArtifacts() {
  const artifacts = [];
  products.forEach((product, index) => {
    for (const version of product.versions) artifacts.push(makeArtifact(index, version));
  });
  return artifacts;
}

export function fixtureCandidate({ count = 6, sequence = 1, expiresAt = fixtureExpiresAt } = {}) {
  const artifacts = [];
  for (let index = 0; index < count; index += 1) {
    for (const version of products[index].versions) artifacts.push(makeArtifact(index, version));
  }
  // Deliberately reorder the release records; matching must be keyed by identity.
  const ordered = count % 2 === 0 ? artifacts.toReversed() : [...artifacts.slice(-1), ...artifacts.slice(0, -1)];
  return {
    schema: "auto-pacs-index/1",
    channel: "stable",
    sequence,
    expires_at: expiresAt,
    artifacts: ordered,
  };
}

export function signCandidate(candidate, { keyId = fixtureTrust.key_id, privateKey = testKey } = {}) {
  const payload = Buffer.from(JSON.stringify(candidate));
  return Buffer.from(JSON.stringify(signIndex(payload, keyId, privateKey)));
}

export function expectedDefaultVersions(count = 6) {
  const expected = {};
  for (let index = 0; index < count; index += 1) {
    const product = products[index];
    expected[product.id] = product.versions.at(-1);
  }
  return expected;
}

export function expectedTitles(count = 6) {
  return Object.fromEntries(products.slice(0, count).map((product) => [product.id, product.title]));
}
