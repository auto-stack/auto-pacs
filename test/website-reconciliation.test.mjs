import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { reconcileRenderedDist } from "../scripts/finalize-website.mjs";
import { signIndex } from "../scripts/index-signature.mjs";
import { renderWebsiteApp, verifyAndReconcileIndex } from "../scripts/prepare-website.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";

const candidate = JSON.parse(await readFile(new URL("../catalog/stable-candidate.json", import.meta.url), "utf8"));
const template = await readFile(new URL("../website/src/front/app.at", import.meta.url), "utf8");
const trust = { key_id: "fixture-v1" };
const validNow = Date.parse("2026-12-23T12:00:00Z");

function makeEnvelope(payloadObj = candidate, { keyId = trust.key_id, privateKey = testKey } = {}) {
  const payload = Buffer.from(JSON.stringify(payloadObj));
  const envelope = signIndex(payload, keyId, privateKey);
  return Buffer.from(JSON.stringify(envelope));
}

function cloneCandidate(mutate) {
  const copy = structuredClone(candidate);
  mutate(copy);
  return copy;
}

test("valid signed stable index reconciles against candidate and renders install command", () => {
  const raw = makeEnvelope();
  const verified = verifyAndReconcileIndex(raw, { publicKeyPem: testPublicKey, trust, candidate, now: validNow });
  equal(verified.artifact.id, "auto-scape");
  equal(verified.target, "Windows x64");
  equal(verified.installCommand, "auto install auto-scape");

  const rendered = renderWebsiteApp(verified.artifact, template);
  equal(rendered.includes("auto install auto-scape"), true);
  equal(rendered.includes("/v1/stable/index.json"), true);
  equal(rendered.includes("/v1/preview/index.json"), false);
  equal(rendered.includes("__PACKAGE_"), false);
  equal(rendered.includes(verified.artifact.sha256), true);
  equal(rendered.includes(verified.artifact.url), true);
});

test("rejects tampered signature and expired index", () => {
  const envelope = JSON.parse(makeEnvelope().toString("utf8"));
  const badSig = Buffer.from(envelope.signature_b64, "base64");
  badSig[0] ^= 0xff;
  const tampered = Buffer.from(JSON.stringify({ ...envelope, signature_b64: badSig.toString("base64") }));
  throws(
    () => verifyAndReconcileIndex(tampered, { publicKeyPem: testPublicKey, trust, candidate, now: validNow }),
    /invalid index signature/u,
  );

  const expiredNow = Date.parse(candidate.expires_at) + 1000;
  throws(
    () => verifyAndReconcileIndex(makeEnvelope(), { publicKeyPem: testPublicKey, trust, candidate, now: expiredNow }),
    /index expired/u,
  );
});

test("rejects version, target, download URL, and SHA-256 mismatches against candidate", () => {
  const cases = [
    ["version", (c) => { c.artifacts[0].version = "0.1.1"; }, /"version"/u],
    ["arch", (c) => { c.artifacts[0].arch = "aarch64"; }, /unsupported website target/u],
    ["url", (c) => { c.artifacts[0].url = "https://github.com/auto-stack/auto-scape/releases/download/v0.1.0/other.zip"; }, /"url"/u],
    ["sha256", (c) => { c.artifacts[0].sha256 = "0".repeat(64); }, /"sha256"/u],
  ];
  for (const [name, mutate, expectedError] of cases) {
    const raw = makeEnvelope(cloneCandidate(mutate));
    throws(
      () => verifyAndReconcileIndex(raw, { publicKeyPem: testPublicKey, trust, candidate, now: validNow }),
      expectedError,
      `expected mismatch error for ${name}`,
    );
  }
});

test("reconcileRenderedDist verifies generated bundle parity and rejects missing command or version", async () => {
  const raw = makeEnvelope();
  const artifact = candidate.artifacts[0];
  const dist = await mkdtemp(join(tmpdir(), "autopacs-reconcile-"));
  try {
    await mkdir(join(dist, "packages", artifact.id), { recursive: true });
    await mkdir(join(dist, "v1", "stable"), { recursive: true });
    await mkdir(join(dist, "assets"), { recursive: true });
    await writeFile(join(dist, "index.html"), '<body data-pacs-page="catalog"><title>AutoPacs</title></body>');
    await writeFile(join(dist, "packages", artifact.id, "index.html"), '<body data-pacs-page="detail"><title>AutoScape · AutoPacs</title></body>');
    await writeFile(join(dist, "v1", "stable", "index.json"), raw);
    const bundle = [
      artifact.id,
      artifact.title,
      artifact.version,
      "Windows x64",
      `auto install ${artifact.id}`,
      artifact.url,
      artifact.release_url,
      artifact.repository_url,
      artifact.sha256,
      "/v1/stable/index.json",
    ].join("\n");
    await writeFile(join(dist, "assets", "app.js"), bundle);

    const summary = await reconcileRenderedDist(dist, raw, { publicKeyPem: testPublicKey, trust, candidate, now: validNow });
    equal(summary.id, artifact.id);
    equal(summary.version, artifact.version);
    equal(summary.install_command, `auto install ${artifact.id}`);
    deepEqual(summary.target, "Windows x64");
    equal(summary.verified_files, 3);

    await writeFile(join(dist, "assets", "app.js"), bundle.replace(`auto install ${artifact.id}`, ""));
    await rejects(
      reconcileRenderedDist(dist, raw, { publicKeyPem: testPublicKey, trust, candidate, now: validNow }),
      /missing reconciled install_command/u,
    );
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});
