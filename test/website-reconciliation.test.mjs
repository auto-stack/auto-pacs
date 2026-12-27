import { deepEqual, equal, ok, rejects, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { composeWebsite, reconcileRenderedDist } from "../scripts/finalize-website.mjs";
import {
  parseSemverVersion,
  renderWebsiteApp,
  verifyAndReconcileIndex,
  compareSemver,
} from "../scripts/prepare-website.mjs";
import { testPublicKey } from "./support/fixture-key.mjs";
import { resolveAutoExecutable } from "./support/tooling.mjs";
import {
  defaultArtifacts,
  defaultProductIds,
  expectedDefaultVersions,
  fixtureCandidate,
  fixtureExpiresAt,
  fixtureNow,
  fixturePublicKeyB64,
  fixtureTrust,
  signCandidate,
} from "./support/website-catalog-fixture.mjs";

const template = await readFile(new URL("../website/src/front/app.at", import.meta.url), "utf8");
const frozenSingleOfficialCandidate = JSON.parse(
  await readFile(new URL("./fixtures/auto-edit-pilot/seq1-auto-scape.candidate.json", import.meta.url), "utf8"),
);
const officialCandidate = JSON.parse(
  await readFile(new URL("../catalog/stable-candidate.json", import.meta.url), "utf8"),
);

function anchorsFor(candidate) {
  return { publicKeyPem: testPublicKey, trust: fixtureTrust, candidate, now: fixtureNow };
}

function verifyFixture(count = 6) {
  const candidate = fixtureCandidate({ count });
  const raw = signCandidate(candidate);
  return { candidate, raw, verified: verifyAndReconcileIndex(raw, anchorsFor(candidate)) };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function runCliCatalog(raw) {
  const sandbox = await mkdtemp(join(tmpdir(), "autopacs-catalog-cli-"));
  try {
    const state = join(sandbox, "state");
    const localappdata = join(sandbox, "localappdata");
    const indexFile = join(sandbox, "index.json");
    const hostCatalog = join(sandbox, "catalog.json");
    const arpFile = join(sandbox, "arp.json");
    await mkdir(state);
    await mkdir(localappdata);
    await writeFile(indexFile, raw);
    await writeFile(arpFile, '{"user":{},"machine":{}}');
    await writeFile(hostCatalog, JSON.stringify({ schema: "auto-install-catalog/1", revision: "empty", items: [] }));
    await writeFile(
      join(state, "pacs-trust.json"),
      JSON.stringify({
        key_id: fixtureTrust.key_id,
        public_key_b64: fixturePublicKeyB64,
        fixture_index: indexFile,
      }),
    );
    const env = { ...process.env };
    for (const name of [
      "AUTO_PACS_PREVIEW",
      "AUTO_INSTALL_PROVIDER",
      "CARGO_MANIFEST_DIR",
      "AUTO_UI_TOOL_BIN",
      "AUTO_UI_ROOT",
    ]) {
      delete env[name];
    }
    env.AUTO_INSTALL_STATE_DIR = state;
    env.LOCALAPPDATA = localappdata;
    env.AUTO_INSTALL_CATALOG = hostCatalog;
    env.AUTO_INSTALL_WINGET_ARP_FILE = arpFile;
    const executable = resolveAutoExecutable();
    const result = spawnSync(executable, ["install", "catalog"], {
      cwd: sandbox,
      env,
      encoding: "utf8",
      windowsHide: true,
      timeout: 20000,
    });
    equal(result.error, undefined, `could not launch ${executable}: ${result.error}`);
    equal(result.status, 0, `auto install catalog failed: ${result.stderr}\n${result.stdout}`);
    return JSON.parse(result.stdout);
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
}

test("valid signed frozen single-product official snapshot yields one product and escaped multi-row markup", () => {
  const raw = signCandidate(frozenSingleOfficialCandidate);
  const verified = verifyAndReconcileIndex(raw, anchorsFor(frozenSingleOfficialCandidate));
  equal(verified.artifacts.length, 1);
  equal(verified.products.length, 1);
  equal(verified.products[0].id, "auto-scape");
  equal(verified.products[0].version, "0.1.0");
  equal(verified.products[0].target, "Windows x64");

  const rendered = renderWebsiteApp(verified, template, { detailId: "auto-scape" });
  equal(rendered.includes("auto install auto-scape"), true);
  equal(rendered.includes("/v1/stable/index.json"), true);
  equal(rendered.includes("/v1/preview/index.json"), false);
  equal(/__[A-Z][A-Z0-9_]*__/u.test(rendered), false);
  equal(rendered.includes(verified.products[0].sha256), true);
  equal(rendered.includes(verified.products[0].url), true);
  equal(rendered.includes("pacs-row-auto-scape"), true);
  equal(rendered.includes("pacs-package-detail-auto-scape"), true);
  equal((rendered.match(/li \{ text /gu) ?? []).length, 2);
});

test("V-01 selects the same IDs and default versions as AutoMan CLI for 1, 2, 5, and 6 products", async () => {
  for (const count of [1, 2, 5, 6]) {
    const candidate = fixtureCandidate({ count });
    const raw = signCandidate(candidate);
    const verified = verifyAndReconcileIndex(raw, anchorsFor(candidate));
    equal(verified.products.length, count, `product count for ${count} records`);
    ok(verified.artifacts.length > count, "fixture keeps historical records beyond one per product");
    deepEqual(
      Object.fromEntries(verified.products.map((product) => [product.id, product.version])),
      expectedDefaultVersions(count),
    );
    deepEqual(verified.products.map((product) => product.id), defaultProductIds.slice(0, count));
    equal(verified.products.find((product) => product.id === "alpha-app")?.version, "0.10.0");
    if (count > 1) equal(verified.products.find((product) => product.id === "bravo-app")?.version, "1.0.0+build.2");
    if (count === 6) {
      deepEqual(
        verified.products.map((product) => product.runtime_requirements.length),
        [3, 2, 1, 0, 2, 1],
      );
    }

    const cli = await runCliCatalog(raw);
    deepEqual(cli.entries.map((entry) => entry.id), verified.products.map((product) => product.id));
    equal(cli.entries.length, count);
    for (const product of verified.products) {
      const entry = cli.entries.find((item) => item.id === product.id);
      ok(entry, `CLI catalog has ${product.id}`);
      equal(entry.title, product.title);
      equal(entry.summary, product.summary);
      if (process.platform === "win32" && process.arch === "x64") {
        equal(entry.availability, "supported");
        equal(entry.mapping?.version, product.version, `CLI default version for ${product.id}`);
        equal(entry.mapping?.platform?.os, product.os);
        equal(entry.mapping?.platform?.arch, product.arch);
      } else {
        equal(entry.availability, "unsupported");
      }
    }
  }
});

test("V-01 frozen official single-product snapshot still yields exactly AutoScape in the CLI catalog", async () => {
  const raw = signCandidate(frozenSingleOfficialCandidate);
  const cli = await runCliCatalog(raw);
  equal(cli.entries.length, 1);
  equal(cli.entries[0].id, "auto-scape");
  if (process.platform === "win32" && process.arch === "x64") {
    equal(cli.entries[0].availability, "supported");
    equal(cli.entries[0].mapping.version, "0.1.0");
  } else {
    equal(cli.entries[0].availability, "unsupported");
  }
});

test("current official seq14 candidate reconciles AutoCalc (dual-platform), AutoCalendar (dual-platform), AutoJade (dual-platform), Auto Store (3-platform), AutoReader, AutoTodo (dual-platform), ash (dual-platform), AutoExplorer (dual-platform v0.1.1), AutoEdit (dual-platform v0.5.1) and AutoScape (dual-platform v0.1.1)", () => {
  const raw = signCandidate(officialCandidate);
  const verified = verifyAndReconcileIndex(raw, anchorsFor(officialCandidate));
  equal(verified.index.sequence, 14);
  equal(verified.artifacts.length, 22);
  equal(verified.products.length, 10);
  const editProduct = verified.products.find((product) => product.id === "auto-edit");
  equal(editProduct?.version, "0.5.1");
  equal(editProduct?.target, "Windows x64 · Linux arm64");
  equal(editProduct?.targets.length, 2);
  const explorerProduct = verified.products.find((product) => product.id === "auto-explorer");
  equal(explorerProduct?.version, "0.1.1");
  equal(explorerProduct?.target, "Windows x64 · Linux arm64");
  equal(explorerProduct?.targets.length, 2);
  const scapeProduct = verified.products.find((product) => product.id === "auto-scape");
  equal(scapeProduct?.version, "0.1.1");
  equal(scapeProduct?.target, "Windows x64 · Linux arm64");
  equal(scapeProduct?.targets.length, 2);
  const ashProduct = verified.products.find((product) => product.id === "ash");
  equal(ashProduct?.version, "0.5.2");
  equal(ashProduct?.target, "Windows x64 · Linux arm64");
  equal(ashProduct?.targets.length, 2);
  equal(verified.products.find((product) => product.id === "auto-todo")?.version, "2.1.1");
  equal(verified.products.find((product) => product.id === "auto-reader")?.version, "0.1.0");
  equal(verified.products.find((product) => product.id === "auto-store")?.version, "0.1.1");
  equal(verified.products.find((product) => product.id === "auto-jade")?.version, "0.6.1");
  equal(verified.products.find((product) => product.id === "auto-calendar")?.version, "0.5.1");
  equal(verified.products.find((product) => product.id === "auto-calc")?.version, "2.1.0");
});

test("V-01 semver ordering follows Rust semver including prerelease and build metadata", () => {
  const ordered = [
    "0.9.0",
    "0.10.0-rc.1",
    "0.10.0",
    "1.0.0-alpha",
    "1.0.0-alpha.1",
    "1.0.0-alpha.beta",
    "1.0.0-beta",
    "1.0.0-beta.2",
    "1.0.0-beta.11",
    "1.0.0-rc.1",
    "1.0.0",
    "1.0.0+build.1",
    "1.0.0+build.2",
    "1.0.0+build.10",
  ];
  for (let index = 0; index < ordered.length - 1; index += 1) {
    const left = parseSemverVersion(ordered[index]);
    const right = parseSemverVersion(ordered[index + 1]);
    ok(left && right, `parse ${ordered[index]} and ${ordered[index + 1]}`);
    equal(compareSemver(left, right), -1, `${ordered[index]} < ${ordered[index + 1]}`);
  }
  equal(compareSemver(parseSemverVersion("1.0.0+001"), parseSemverVersion("1.0.0+01")), 1);
  equal(parseSemverVersion("1.0"), null);
  equal(parseSemverVersion("01.0.0"), null);
  equal(parseSemverVersion("1.0.0-01"), null);
});

test("V-02 artifact and runtime_requirements reordering does not change reconciliation", () => {
  const candidate = fixtureCandidate({ count: 2 });
  const raw = signCandidate(candidate);
  const reordered = structuredClone(candidate);
  reordered.artifacts.reverse();
  const artifactWithRuntime = reordered.artifacts.find(
    (artifact) => artifact.runtime_requirements.length > 1,
  );
  artifactWithRuntime.runtime_requirements.reverse();
  const verified = verifyAndReconcileIndex(raw, anchorsFor(reordered));
  equal(verified.products.length, 2);
  deepEqual(
    Object.fromEntries(verified.products.map((product) => [product.id, product.version])),
    expectedDefaultVersions(2),
  );
});

test("V-01 replaying the full six-product set exposes historical versions, ordering, runtime counts and escaping", () => {
  const { candidate, raw, verified } = verifyFixture(6);
  equal(verified.artifacts.length, defaultArtifacts().length);
  equal(verified.products.length, 6);
  deepEqual(
    verified.products.map((product) => product.id),
    defaultProductIds,
  );
  deepEqual(
    verified.products.map((product) => product.runtime_requirements.length),
    [3, 2, 1, 0, 2, 1],
  );
  // alpha has 3 artifacts, 2 of which are historical or prerelease.
  equal(verified.artifacts.filter((artifact) => artifact.id === "alpha-app").length, 3);
  equal(verified.products.find((product) => product.id === "alpha-app").version, "0.10.0");

  const rendered = renderWebsiteApp(verified, template, { detailId: "charlie-app" });
  equal(/__[A-Z][A-Z0-9_]*__/u.test(rendered), false);
  for (const product of verified.products) {
    equal(rendered.includes(`pacs-row-${product.id}`), true, `row ${product.id}`);
    equal(rendered.includes(`href: "/packages/${product.id}/"`), true, `route ${product.id}`);
  }
  equal(rendered.includes("Charlie <Notes> & Tasks"), true);
  equal(rendered.includes("Edit <draft> & preview safely"), true);
  equal(rendered.includes('Delta \\"Quotes\\" App'), true);
  equal(rendered.includes("Echo's App"), true);
  equal(rendered.includes("Charlie <Notes> & Tasks runtime 1"), true);
  equal(rendered.includes("auto install charlie-app"), true);
  equal(rendered.includes("pacs-package-detail-charlie-app"), true);
  equal(rendered.includes("No additional runtime requirements declared."), false);

  const delta = renderWebsiteApp(verified, template, { detailId: "delta-app" });
  equal(delta.includes("No additional runtime requirements declared."), true);
  equal(delta.includes("ul {"), false);
  equal((delta.match(/li \{ text /gu) ?? []).length, 0);
  equal(delta.includes('Delta \\"Quotes\\" App'), true);

  const alpha = renderWebsiteApp(verified, template, { detailId: "alpha-app" });
  equal((alpha.match(/li \{ text /gu) ?? []).length, 3);
  equal(alpha.includes("Alpha App runtime 3"), true);

  equal(candidate.sequence, 1);
  equal(candidate.expires_at, fixtureExpiresAt);
  ok(raw.length > 0);
});

test("V-02 rejects missing, duplicate, historical-field, sequence, expiry, signature and target errors", () => {
  const { candidate, raw } = verifyFixture(2);
  const canonical = anchorsFor(candidate);

  const missingCandidate = structuredClone(candidate);
  missingCandidate.artifacts = missingCandidate.artifacts.filter((artifact) => artifact.id !== "bravo-app");
  throws(
    () => verifyAndReconcileIndex(raw, { ...canonical, candidate: missingCandidate }),
    /artifact bravo-app.* missing from release candidate/u,
  );

  const extraCandidate = structuredClone(candidate);
  extraCandidate.artifacts.push(defaultArtifacts().find((artifact) => artifact.id === "charlie-app"));
  throws(
    () => verifyAndReconcileIndex(raw, { ...canonical, candidate: extraCandidate }),
    /artifact charlie-app.* missing from stable index/u,
  );

  const duplicate = structuredClone(candidate);
  duplicate.artifacts.push(structuredClone(duplicate.artifacts[0]));
  throws(
    () => verifyAndReconcileIndex(signCandidate(duplicate), { ...canonical, candidate: duplicate }),
    /duplicate artifact .* in stable index/u,
  );
  throws(
    () => verifyAndReconcileIndex(raw, { ...canonical, candidate: duplicate }),
    /duplicate artifact .* in release candidate/u,
  );

  const historicalDigest = structuredClone(candidate);
  const historical = historicalDigest.artifacts.find(
    (artifact) => artifact.id === "alpha-app" && artifact.version === "0.9.0",
  );
  ok(historical, "historical alpha 0.9.0 record exists");
  historical.sha256 = "0".repeat(64);
  throws(
    () => verifyAndReconcileIndex(signCandidate(historicalDigest), canonical),
    /alpha-app@0\.9\.0 .*field "sha256" does not match/u,
  );

  const sequence = structuredClone(candidate);
  sequence.sequence += 1;
  throws(
    () => verifyAndReconcileIndex(signCandidate(sequence), canonical),
    /sequence .* does not match index sequence/u,
  );

  const expiryMismatch = structuredClone(candidate);
  expiryMismatch.expires_at = "2099-01-01T00:00:01Z";
  throws(
    () => verifyAndReconcileIndex(signCandidate(expiryMismatch), canonical),
    /expires_at .* does not match index expires_at/u,
  );

  const expired = structuredClone(candidate);
  expired.expires_at = "2020-01-01T00:00:00Z";
  throws(
    () => verifyAndReconcileIndex(signCandidate(expired), { ...canonical, candidate: expired }),
    /index expired at 2020-01-01T00:00:00Z/u,
  );
  throws(
    () => verifyAndReconcileIndex(raw, { ...canonical, candidate: expired }),
    /release candidate expired at 2020-01-01T00:00:00Z/u,
  );

  const changedChannel = structuredClone(candidate);
  changedChannel.channel = "preview";
  throws(
    () => verifyAndReconcileIndex(raw, { ...canonical, candidate: changedChannel }),
    /expected release candidate stable channel/u,
  );

  const emptyCandidate = structuredClone(candidate);
  emptyCandidate.artifacts = [];
  throws(
    () => verifyAndReconcileIndex(raw, { ...canonical, candidate: emptyCandidate }),
    /release candidate must contain at least one artifact/u,
  );
  throws(
    () => verifyAndReconcileIndex(signCandidate(emptyCandidate), { ...canonical, candidate: emptyCandidate }),
    /index must contain at least one artifact/u,
  );

  const changedRuntime = structuredClone(candidate);
  changedRuntime.artifacts[0].runtime_requirements[0].name = "changed runtime";
  throws(
    () => verifyAndReconcileIndex(signCandidate(changedRuntime), canonical),
    /field "runtime_requirements" does not match release candidate/u,
  );

  const envelope = JSON.parse(raw.toString("utf8"));
  const badSignature = Buffer.from(envelope.signature_b64, "base64");
  badSignature[0] ^= 0xff;
  throws(
    () =>
      verifyAndReconcileIndex(
        Buffer.from(JSON.stringify({ ...envelope, signature_b64: badSignature.toString("base64") })),
        canonical,
      ),
    /invalid index signature/u,
  );

  for (const [label, mutate, pattern] of [
    ["unsupported target", (c) => { c.artifacts[0].arch = "aarch64"; }, /unsupported website target: windows\/aarch64/u],
    ["invalid id", (c) => { c.artifacts[0].id = "Bad_ID"; }, /invalid package id: Bad_ID/u],
    ["invalid version", (c) => { c.artifacts[0].version = "1.0"; }, /field "version" is not valid semantic version/u],
    [
      "runtime requirement shape",
      (c) => { c.artifacts[0].runtime_requirements = "not-an-array"; },
      /field "runtime_requirements" must be an array/u,
    ],
  ]) {
    const mutated = structuredClone(candidate);
    mutate(mutated);
    let error;
    try {
      verifyAndReconcileIndex(signCandidate(mutated), { ...canonical, candidate: mutated });
    } catch (caught) {
      error = caught;
    }
    ok(error, `${label} must throw`);
    ok(pattern.test(error.message), `${label} error was: ${error.message}`);
    ok(!/invalid index signature/u.test(error.message), `${label} must pass signature verification`);
  }

  // The unaffected control remains valid after every rejection case.
  equal(verifyAndReconcileIndex(raw, canonical).products.length, 2);
});

test("V-01 multi-platform (windows/x86_64 + linux/x86_64 + linux/aarch64) reconciles website and AutoMan CLI on host target", async () => {
  const winBase = structuredClone(frozenSingleOfficialCandidate.artifacts[0]);
  const linuxX64 = {
    ...structuredClone(winBase),
    os: "linux",
    arch: "x86_64",
    url: "https://github.com/auto-stack/auto-scape/releases/download/v0.1.0/auto-scape-0.1.0-linux-x86_64-0169b30b9444.zip",
    entrypoint: "payload/auto-scape",
    runtime_requirements: [],
  };
  const linuxArm64 = {
    ...structuredClone(winBase),
    os: "linux",
    arch: "aarch64",
    url: "https://github.com/auto-stack/auto-scape/releases/download/v0.1.0/auto-scape-0.1.0-linux-aarch64-0169b30b9444.zip",
    entrypoint: "payload/auto-scape",
    runtime_requirements: [],
  };
  const candidate = {
    schema: "auto-pacs-index/1",
    channel: "stable",
    sequence: 4,
    expires_at: fixtureExpiresAt,
    artifacts: [winBase, linuxX64, linuxArm64],
  };
  const raw = signCandidate(candidate);
  const verified = verifyAndReconcileIndex(raw, anchorsFor(candidate));
  equal(verified.artifacts.length, 3);
  equal(verified.products.length, 1);
  const product = verified.products[0];
  equal(product.target, "Windows x64 · Linux x64 · Linux arm64");
  equal(product.targets.length, 3);
  deepEqual(product.targets.map((t) => t.target), ["Windows x64", "Linux x64", "Linux arm64"]);

  const rendered = renderWebsiteApp(verified, template, { detailId: "auto-scape" });
  for (const label of ["Windows x64", "Linux x64", "Linux arm64"]) {
    equal(rendered.includes(`option (value: "${label}")`), true, `platform option ${label}`);
  }
  equal(rendered.includes(linuxArm64.url), true, "release table includes Linux arm64 ZIP URL");
  equal(rendered.includes(linuxX64.url), true, "release table includes Linux x64 ZIP URL");

  const cli = await runCliCatalog(raw);
  equal(cli.entries.length, 1);
  const entry = cli.entries[0];
  equal(entry.id, "auto-scape");
  equal(entry.availability, "supported");
  const expectedOs = process.platform === "win32" ? "windows" : "linux";
  const expectedArch = process.arch === "arm64" ? "aarch64" : "x86_64";
  equal(entry.mapping?.platform?.os, expectedOs);
  equal(entry.mapping?.platform?.arch, expectedArch);
});

test("V-04 per-page reconciliation reports artifact and product counts separately", async () => {
  const { candidate, raw, verified } = verifyFixture(6);
  const dist = await mkdtemp(join(tmpdir(), "autopacs-dist-control-"));
  try {
    await writeSyntheticDist(dist, verified, raw);
    const summary = await reconcileRenderedDist(dist, raw, anchorsFor(candidate));
    equal(summary.schema, "auto-pacs-reconciliation/2");
    equal(summary.channel, "stable");
    equal(summary.sequence, candidate.sequence);
    equal(summary.expires_at, candidate.expires_at);
    equal(summary.key_id, fixtureTrust.key_id);
    equal(summary.artifact_count, 11);
    equal(summary.product_count, 6);
    equal(summary.reconciled_artifacts.length, 11);
    equal(summary.products.length, 6);
    equal(summary.products.find((product) => product.id === "alpha-app").version, "0.10.0");
    equal(summary.products.find((product) => product.id === "bravo-app").version, "1.0.0+build.2");
    equal(summary.products.find((product) => product.id === "delta-app").runtime_requirements.length, 0);
    equal(summary.products.find((product) => product.id === "charlie-app").detail_path, "/packages/charlie-app/");
    ok(summary.verified_files > 0);
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});

test("V-04 rejects swapped detail bindings, edited single-page links, missing details and replaced stable bytes", async () => {
  const { candidate, raw, verified } = verifyFixture(6);
  const anchor = anchorsFor(candidate);

  async function withSyntheticDist(message, mutate) {
    const dist = await mkdtemp(join(tmpdir(), "autopacs-dist-mutate-"));
    try {
      await writeSyntheticDist(dist, verified, raw);
      await mutate(dist);
      await rejects(reconcileRenderedDist(dist, raw, anchor), message);
    } finally {
      await rm(dist, { recursive: true, force: true });
    }
  }

  await withSyntheticDist(/detail page alpha-app bundle binding is wrong: found \[bravo-app\]/u, async (dist) => {
    const assetsDir = join(dist, "assets");
    const names = await readdir(assetsDir);
    const alphaBundle = names.find((name) => name === "pacs-package-alpha-app-bundle.js");
    const bravoBundle = names.find((name) => name === "pacs-package-bravo-app-bundle.js");
    ok(alphaBundle && bravoBundle);
    const alphaPath = join(dist, "packages", "alpha-app", "index.html");
    const bravoPath = join(dist, "packages", "bravo-app", "index.html");
    const alphaHtml = await readFile(alphaPath, "utf8");
    const bravoHtml = await readFile(bravoPath, "utf8");
    await writeFile(alphaPath, alphaHtml.replace(alphaBundle, "__SWAP__"));
    await writeFile(bravoPath, bravoHtml.replace(bravoBundle, alphaBundle));
    await writeFile(alphaPath, (await readFile(alphaPath, "utf8")).replace("__SWAP__", bravoBundle));
  });

  await withSyntheticDist(/detail page charlie-app is missing reconciled url/u, async (dist) => {
    const bundlePath = join(dist, "assets", "pacs-package-charlie-app-bundle.js");
    const original = await readFile(bundlePath, "utf8");
    const product = verified.products.find((entry) => entry.id === "charlie-app");
    const replaced = original.replace(product.url, "https://example.invalid/tampered.zip");
    ok(replaced !== original);
    await writeFile(bundlePath, replaced);
  });

  await withSyntheticDist(/detail routes do not match reconciled products.*charlie-app/u, async (dist) => {
    await rm(join(dist, "packages", "charlie-app"), { recursive: true, force: true });
  });

  await withSyntheticDist(/dist\/v1\/stable\/index\.json does not match/u, async (dist) => {
    const stablePath = join(dist, "v1", "stable", "index.json");
    const original = await readFile(stablePath);
    const altered = Buffer.from(original);
    altered[altered.length - 1] ^= 0x20;
    await writeFile(stablePath, altered);
  });

  const untouched = await mkdtemp(join(tmpdir(), "autopacs-dist-untouched-"));
  try {
    await writeSyntheticDist(untouched, verified, raw);
    equal((await reconcileRenderedDist(untouched, raw, anchor)).product_count, 6);
    // A rejected reconciliation does not manufacture a passing report.
    equal(existsSync(join(untouched, "reconciliation.json")), false);
  } finally {
    await rm(untouched, { recursive: true, force: true });
  }
});

async function writeSyntheticDist(dist, verified, rawBytes, { previewBytes } = {}) {
  await mkdir(join(dist, "assets"), { recursive: true });
  await mkdir(join(dist, "v1", "stable"), { recursive: true });
  await writeFile(join(dist, "assets", "pacs-site-shared.js"), "// shared browser behavior\n");
  await writeFile(join(dist, "assets", "pacs-site-shared.css"), "/* shared */\n");
  await writeFile(join(dist, "assets", "pacs-package-main.css"), "/* package styles */\n");

  const homeBundleName = `pacs-package-${verified.products[0].id}-home.js`;
  const homeBundle = [
    ...verified.products.map(
      (product) => `class:"pacs-catalog-row pacs-row-${product.id}" href:"${product.detailPath}"`,
    ),
    "/v1/stable/index.json",
  ].join("\n");
  await writeFile(join(dist, "assets", homeBundleName), homeBundle);
  await writeFile(
    join(dist, "index.html"),
    `<!DOCTYPE html><html><head><title>AutoPacs</title><link rel="stylesheet" href="/assets/pacs-site-shared.css"><link rel="stylesheet" href="/assets/pacs-package-main.css"><script type="module" src="/assets/${homeBundleName}"></script><script type="module" src="/assets/pacs-site-shared.js"></script></head><body data-pacs-page="catalog"><div id="app"></div></body></html>`,
  );

  for (const product of verified.products) {
    const bundleName = `pacs-package-${product.id}-bundle.js`;
    const bundle = [
      `pacs-package-detail-${product.id}`,
      product.title,
      product.summary,
      product.version,
      product.target,
      product.installCommand,
      product.url,
      product.release_url,
      product.repository_url,
      product.sha256,
      "/v1/stable/index.json",
      ...product.runtime_requirements.map((requirement) => requirement.name),
      ...(product.runtime_requirements.length === 0 ? ["No additional runtime requirements declared."] : []),
      ...verified.products.map((entry) => `pacs-row-${entry.id}`),
    ].join("\n");
    await writeFile(join(dist, "assets", bundleName), bundle);
    const detailDir = join(dist, "packages", product.id);
    await mkdir(detailDir, { recursive: true });
    await writeFile(
      join(detailDir, "index.html"),
      `<!DOCTYPE html><html><head><title>${escapeHtml(product.title)} · AutoPacs</title><link rel="stylesheet" href="/assets/pacs-site-shared.css"><link rel="stylesheet" href="/assets/pacs-package-main.css"><script type="module" src="/assets/${bundleName}"></script><script type="module" src="/assets/pacs-site-shared.js"></script></head><body data-pacs-page="detail" data-pacs-package-id="${escapeHtml(product.id)}"><div id="app"></div></body></html>`,
    );
  }
  await writeFile(join(dist, "v1", "stable", "index.json"), rawBytes);
  if (previewBytes) {
    await mkdir(join(dist, "v1", "preview"), { recursive: true });
    await writeFile(join(dist, "v1", "preview", "index.json"), previewBytes);
  }
}

async function writeSyntheticBuiltSites(root, verified) {
  const sites = [];
  for (const product of verified.products) {
    const site = join(root, "site", product.id);
    await mkdir(join(site, "assets"), { recursive: true });
    await writeFile(
      join(site, "index.html"),
      '<!DOCTYPE html><html><head><title>AutoPacs</title><script type="module" crossorigin src="/assets/index.js"></script><link rel="stylesheet" crossorigin href="/assets/index.css"></head><body><div id="app"></div></body></html>',
    );
    const bundle = [
      ...verified.products.map(
        (entry) => `class:"pacs-catalog-row pacs-row-${entry.id}" href:"${entry.detailPath}"`,
      ),
      "/v1/stable/index.json",
      `pacs-package-detail-${product.id}`,
      product.title,
      product.summary,
      product.version,
      product.target,
      product.installCommand,
      product.url,
      product.release_url,
      product.repository_url,
      product.sha256,
      ...product.runtime_requirements.map((requirement) => requirement.name),
      ...(product.runtime_requirements.length === 0 ? ["No additional runtime requirements declared."] : []),
    ].join("\n");
    await writeFile(join(site, "assets", "index.js"), bundle);
    await writeFile(join(site, "assets", "index.css"), "/* per-site vendor css */");
    sites.push({ id: product.id, distDir: site });
  }
  return sites;
}

test("V-04 compose preserves preview bytes and never overwrites a usable catalog after failure", async () => {
  const { candidate, raw, verified } = verifyFixture(6);
  const anchors = anchorsFor(candidate);
  const previewBytes = Buffer.from(JSON.stringify({ schema: "auto-pacs-preview-history", marker: "keep-me" }));
  const root = await mkdtemp(join(tmpdir(), "autopacs-compose-"));
  try {
    const sites = await writeSyntheticBuiltSites(root, verified);
    const dest = join(root, "dist");
    const result = await composeWebsite({
      destDir: dest,
      sites,
      indexBytes: raw,
      anchors,
      previewBytes,
    });
    equal(result.reconciliation.product_count, 6);
    equal(result.reconciliation.preview_envelope_sha256, sha256(previewBytes));
    deepEqual(await readFile(join(dest, "v1", "preview", "index.json")), previewBytes);
    deepEqual(await readFile(join(dest, "v1", "stable", "index.json")), Buffer.from(raw));
    const report = JSON.parse(await readFile(join(dest, "reconciliation.json"), "utf8"));
    equal(report.schema, "auto-pacs-reconciliation/2");
    equal(report.artifact_count, 11);
    equal(report.product_count, 6);
    const before = {
      html: await readFile(join(dest, "index.html")),
      report: await readFile(join(dest, "reconciliation.json")),
      preview: await readFile(join(dest, "v1", "preview", "index.json")),
    };

    // Damage one source build and make sure an existing usable distribution is untouched.
    const brokenSites = structuredClone(sites);
    const brokenSite = brokenSites.find((site) => site.id === "charlie-app");
    const brokenBundlePath = join(brokenSite.distDir, "assets", "index.js");
    const product = verified.products.find((entry) => entry.id === "charlie-app");
    const broken = (await readFile(brokenBundlePath, "utf8")).replace(
      product.url,
      "https://example.invalid/tampered.zip",
    );
    await writeFile(brokenBundlePath, broken);
    await rejects(
      composeWebsite({ destDir: dest, sites: brokenSites, indexBytes: raw, anchors, previewBytes }),
      /detail page charlie-app is missing reconciled url/u,
    );
    deepEqual(await readFile(join(dest, "index.html")), before.html);
    deepEqual(await readFile(join(dest, "reconciliation.json")), before.report);
    deepEqual(await readFile(join(dest, "v1", "preview", "index.json")), before.preview);

    const failedDest = join(root, "failed-dist");
    await rejects(
      composeWebsite({ destDir: failedDest, sites: brokenSites, indexBytes: raw, anchors, previewBytes }),
      /detail page charlie-app is missing reconciled url/u,
    );
    equal(existsSync(failedDest), false);
    const siblings = await readdir(root);
    equal(siblings.some((name) => name.startsWith("failed-dist.staging-")), false);
    equal(existsSync(join(failedDest, "reconciliation.json")), false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("optional release_notes field reconciles strictly and propagates to products and targets", () => {
  const candidate = fixtureCandidate({ count: 2 });
  const targetArt = candidate.artifacts[0];
  targetArt.release_notes = "新增增量更新与回滚能力";
  const raw = signCandidate(candidate);
  const verified = verifyAndReconcileIndex(raw, anchorsFor(candidate));

  const product = verified.products.find((p) => p.id === targetArt.id);
  ok(product);
  const matchingTarget = product.targets.find(
    (t) => t.os === targetArt.os && t.arch === targetArt.arch && t.version === targetArt.version,
  );
  ok(matchingTarget);
  equal(matchingTarget.release_notes, "新增增量更新与回滚能力");
  if (product.version === targetArt.version && product.os === targetArt.os && product.arch === targetArt.arch) {
    equal(product.release_notes, "新增增量更新与回滚能力");
  }

  const mismatched = structuredClone(candidate);
  mismatched.artifacts[0].release_notes = "篡改后的更新日志";
  throws(
    () => verifyAndReconcileIndex(raw, anchorsFor(mismatched)),
    /field "release_notes" does not match release candidate/u,
  );

  const missing = structuredClone(candidate);
  delete missing.artifacts[0].release_notes;
  throws(
    () => verifyAndReconcileIndex(raw, anchorsFor(missing)),
    /optional field "release_notes" is missing from release candidate/u,
  );
});
