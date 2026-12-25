import { deepEqual, equal, match, ok, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, createPublicKey } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { packagePayload, verifyPayload } from "../scripts/package-payload.mjs";
import { publishIndex } from "../scripts/publish-index.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";
import { resolveAutoExecutable } from "./support/tooling.mjs";
import { readZipEntries } from "./support/zip-codec.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const realProducts = join(repoRoot, "catalog", "products.json");
const realApprovals = join(repoRoot, "catalog", "approved-repositories.json");
const prepDir = process.env.PACS_PAYLOAD_PREP;
if (!prepDir) {
  throw new Error("preparation failure: PACS_PAYLOAD_PREP must point to scripts/prepare-payload-tools.mjs output");
}
const packagerExe = process.env.PACS_PACKAGER ?? join(prepDir, "build-packager", "pacs-packager");
const indexerExe = process.env.PACS_INDEXER ?? join(prepDir, "build-indexer", "pacs-indexer");
const coreBin = process.env.PACS_CORE_BIN ?? resolveAutoExecutable();
const hostArch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : process.arch;

const scratchRoot = resolve(process.env.PACS_TEST_ROOT ?? tmpdir());
mkdirSync(scratchRoot, { recursive: true });
const KEY_ID = "fixture-v1";
const MANIFEST_ZIP = "payload/resources/release-manifest.json";
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const saveJson = (path, value) => {
  writeFileSync(path, JSON.stringify(value, null, 2), "utf8");
  return path;
};

function freshDir(prefix) {
  return mkdtempSync(join(scratchRoot, prefix));
}

function cleanupDirs(t, ...dirs) {
  t.after(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });
}

function treeShaMap(rootDir) {
  const out = {};
  const walk = (dir) => {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, item.name);
      if (item.isDirectory()) walk(full);
      else out[full.slice(rootDir.length + 1)] = sha256(readFileSync(full));
    }
  };
  walk(rootDir);
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

function expectedZipName(meta) {
  return `${meta.id}-${meta.version}-${meta.os}-${meta.arch}-${meta.source_commit.slice(0, 12)}.zip`;
}

function readZipUnixModes(zipBuffer) {
  let eocd = -1;
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 65558); i -= 1) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  ok(eocd >= 0, "EOCD found");
  const count = zipBuffer.readUInt16LE(eocd + 10);
  let offset = zipBuffer.readUInt32LE(eocd + 16);
  const modes = new Map();
  for (let i = 0; i < count; i += 1) {
    const nameLen = zipBuffer.readUInt16LE(offset + 28);
    const extraLen = zipBuffer.readUInt16LE(offset + 30);
    const commentLen = zipBuffer.readUInt16LE(offset + 32);
    const externalAttr = zipBuffer.readUInt32LE(offset + 38);
    const name = zipBuffer.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    modes.set(name, externalAttr >>> 16);
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return modes;
}

function makeSandbox(root, name, indexPath, publicKeyB64) {
  const dir = join(root, name);
  const state = join(dir, "state");
  const dataHome = join(dir, "xdg-data");
  const archives = join(dir, "archives");
  const outsideCwd = join(dir, "outside-cwd");
  for (const d of [state, dataHome, archives, outsideCwd]) mkdirSync(d, { recursive: true });
  saveJson(join(state, "pacs-trust.json"), {
    key_id: KEY_ID,
    public_key_b64: publicKeyB64,
    fixture_index: indexPath,
    fixture_archives: archives,
  });
  return { dir, state, dataHome, archives, outsideCwd };
}

function runCore(sandbox, args, cwd = sandbox.outsideCwd) {
  const env = { ...process.env };
  for (const key of ["AUTO_PACS_PREVIEW", "AUTO_INSTALL_CATALOG", "AUTO_INSTALL_PROVIDER", "LOCALAPPDATA"]) {
    delete env[key];
  }
  Object.assign(env, {
    AUTO_INSTALL_STATE_DIR: sandbox.state,
    XDG_DATA_HOME: sandbox.dataHome,
  });
  return spawnSync(coreBin, args, { cwd, env, encoding: "utf8", timeout: 20_000 });
}

test("Linux packages two products with hidden/unicode files, preserves +x, and VerifyOnly is read-only", (t) => {
  if (process.platform === "win32") return;
  const root = freshDir("pacs-linux-v01-");
  cleanupDirs(t, root);
  const specs = [
    {
      id: "auto-edit",
      title: "AutoEdit",
      version: "1.2.3-alpha.1",
      commit: "a".repeat(40),
      repo: "https://github.com/auto-stack/auto-edit",
      tag: "v1.2.3-alpha.1",
      entry: "bin 目录/auto-edit",
      arch: hostArch,
    },
    {
      id: "auto-explorer",
      title: "AutoExplorer",
      version: "0.9.0+build.7",
      commit: "b".repeat(40),
      repo: "https://github.com/auto-stack/auto-explorer",
      tag: "v0.9.0",
      entry: "auto-explorer",
      arch: "x86_64",
    },
  ];
  for (const spec of specs) {
    const dir = join(root, spec.id);
    const inputDir = join(dir, "input");
    const entryDir = dirname(spec.entry);
    if (entryDir !== ".") mkdirSync(join(inputDir, ...entryDir.split("/")), { recursive: true });
    mkdirSync(join(inputDir, "资源 目录"), { recursive: true });
    mkdirSync(join(inputDir, ".hidden-dir"), { recursive: true });
    writeFileSync(join(inputDir, ...spec.entry.split("/")), Buffer.from(`#!/bin/sh\necho ${spec.id}\n`));
    writeFileSync(join(inputDir, "资源 目录", "说明 文件.txt"), Buffer.from("中文资源内容\n", "utf8"));
    writeFileSync(join(inputDir, ".env.hidden"), Buffer.from("hidden-file"));
    writeFileSync(join(inputDir, ".hidden-dir", ".nested"), Buffer.from("nested-hidden"));

    const meta = {
      id: spec.id,
      title: spec.title,
      summary: `${spec.title} Linux 打包样本`,
      version: spec.version,
      os: "linux",
      arch: spec.arch,
      source_commit: spec.commit,
      repository_url: spec.repo,
      tag: spec.tag,
      entrypoint: spec.entry,
      runtime_requirements: [],
    };
    const metaPath = saveJson(join(dir, "metadata.json"), meta);
    const outDir = join(dir, "out");
    const result = packagePayload({
      inputDir,
      metadata: metaPath,
      outputDir: outDir,
      products: realProducts,
      approvals: realApprovals,
      packager: packagerExe,
    });
    const zipName = expectedZipName(meta);
    equal(result.zip, zipName);
    equal(result.os, "linux");
    equal(result.arch, spec.arch);
    deepEqual(readdirSync(outDir).sort(), [zipName, `${zipName}.sha256`, "artifact.json"].sort());

    const zipBytes = readFileSync(join(outDir, zipName));
    const modes = readZipUnixModes(zipBytes);
    equal(modes.get(`payload/${spec.entry}`), 0o100755, "entrypoint must carry Unix +x mode");
    equal(modes.get(MANIFEST_ZIP), 0o100644, "manifest must carry regular file mode");
    const entries = readZipEntries(zipBytes).filter((e) => !e.isDir);
    ok(entries.some((e) => e.name === "payload/.env.hidden"), "hidden file preserved");
    ok(entries.some((e) => e.name === "payload/资源 目录/说明 文件.txt"), "unicode path preserved");

    const beforeOut = treeShaMap(outDir);
    const beforeIn = treeShaMap(inputDir);
    const verified = verifyPayload({
      metadata: metaPath,
      outputDir: outDir,
      products: realProducts,
      approvals: realApprovals,
      packager: packagerExe,
    });
    equal(verified.verified, true);
    equal(verified.os, "linux");
    equal(verified.arch, spec.arch);
    deepEqual(treeShaMap(outDir), beforeOut);
    deepEqual(treeShaMap(inputDir), beforeIn);
  }
});

test("Linux rejects invalid targets, .exe entrypoints, windows runtimes, symlinks, tamper, and faults", (t) => {
  if (process.platform === "win32") return;
  const root = freshDir("pacs-linux-neg-");
  cleanupDirs(t, root);
  const inputDir = join(root, "input");
  mkdirSync(inputDir, { recursive: true });
  writeFileSync(join(inputDir, "alpha-app"), Buffer.from("#!/bin/sh\necho hi\n"));
  writeFileSync(join(inputDir, "alpha-app.exe"), Buffer.from("MZ"));
  const productsPath = saveJson(join(root, "products.json"), {
    schema: "auto-pacs-products/1",
    products: [{ id: "alpha-app", title: "Alpha App", delivery: "user-zip" }],
  });
  const approvalsPath = saveJson(join(root, "approvals.json"), {});
  const baseMeta = {
    id: "alpha-app",
    title: "Alpha App",
    summary: "Alpha Linux sample",
    version: "0.2.0",
    os: "linux",
    arch: hostArch,
    source_commit: "0123456789abcdef0123456789abcdef01234567",
    repository_url: "https://github.com/auto-stack/alpha-app",
    tag: "v0.2.0",
    entrypoint: "alpha-app",
    runtime_requirements: [],
  };

  const cases = [
    ["exe entrypoint on linux", { entrypoint: "alpha-app.exe" }, /linux entrypoint must not point to an \.exe/u],
    [
      "windows runtime on linux",
      { runtime_requirements: [{ id: "windows-webview2", name: "WebView2" }] },
      /unsupported runtime_requirements id for linux/u,
    ],
    ["unsupported target", { os: "windows", arch: "aarch64" }, /unsupported artifact target: windows\/aarch64/u],
  ];
  for (const [idx, [label, patch, pattern]] of cases.entries()) {
    const metaPath = saveJson(join(root, `meta-${idx}.json`), { ...baseMeta, ...patch });
    throws(
      () => packagePayload({
        inputDir,
        metadata: metaPath,
        outputDir: join(root, `bad-${idx}`),
        products: productsPath,
        approvals: approvalsPath,
        packager: packagerExe,
      }),
      pattern,
      label,
    );
  }

  // Metadata inside InputDir rejected
  const insideMeta = saveJson(join(inputDir, "inside-meta.json"), baseMeta);
  throws(
    () => packagePayload({
      inputDir,
      metadata: insideMeta,
      outputDir: join(root, "bad-inside"),
      products: productsPath,
      approvals: approvalsPath,
      packager: packagerExe,
    }),
    /outside InputDir/u,
  );
  rmSync(insideMeta);

  // Symlink inside InputDir rejected
  const linkPath = join(inputDir, "link-file");
  symlinkSync(join(inputDir, "alpha-app"), linkPath);
  const validMeta = saveJson(join(root, "valid-meta.json"), baseMeta);
  throws(
    () => packagePayload({
      inputDir,
      metadata: validMeta,
      outputDir: join(root, "bad-symlink"),
      products: productsPath,
      approvals: approvalsPath,
      packager: packagerExe,
    }),
    /symlink/u,
  );
  rmSync(linkPath);

  // Outer tamper check
  const goodOut = join(root, "good-out");
  const pkg = packagePayload({
    inputDir,
    metadata: validMeta,
    outputDir: goodOut,
    products: productsPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });
  const artPath = join(goodOut, "artifact.json");
  const origArt = JSON.parse(readFileSync(artPath, "utf8"));
  saveJson(artPath, { ...origArt, sha256: "0".repeat(64) });
  throws(
    () => verifyPayload({
      metadata: validMeta,
      outputDir: goodOut,
      products: productsPath,
      approvals: approvalsPath,
      packager: packagerExe,
    }),
    /outer-verify:/u,
  );
  saveJson(artPath, origArt);

  // Inner tamper check (corrupt zip byte + sync artifact sha/bytes)
  const tamperedOut = join(root, "tampered-out");
  cpSync(goodOut, tamperedOut, { recursive: true });
  const zipPath = join(tamperedOut, pkg.zip);
  const buf = Buffer.from(readFileSync(zipPath));
  buf[Math.floor(buf.length / 2)] ^= 0x5a;
  writeFileSync(zipPath, buf);
  const tamperedSha = sha256(buf);
  saveJson(join(tamperedOut, "artifact.json"), { ...origArt, bytes: buf.length, sha256: tamperedSha });
  writeFileSync(join(tamperedOut, `${pkg.zip}.sha256`), `${tamperedSha}\n`);
  throws(
    () => verifyPayload({
      metadata: validMeta,
      outputDir: tamperedOut,
      products: productsPath,
      approvals: approvalsPath,
      packager: packagerExe,
    }),
    /inner-verify:/u,
  );

  // Fault injection checks
  const prevFault = process.env.PACS_PACKAGE_FAULT;
  try {
    process.env.PACS_PACKAGE_FAULT = "compress";
    throws(
      () => packagePayload({
        inputDir,
        metadata: validMeta,
        outputDir: join(root, "fault-compress"),
        products: productsPath,
        approvals: approvalsPath,
        packager: packagerExe,
      }),
      /compress:/u,
    );
    equal(existsSync(join(root, "fault-compress")), false);

    process.env.PACS_PACKAGE_FAULT = "commit";
    throws(
      () => packagePayload({
        inputDir,
        metadata: validMeta,
        outputDir: join(root, "fault-commit"),
        products: productsPath,
        approvals: approvalsPath,
        packager: packagerExe,
      }),
      /commit:/u,
    );
    deepEqual(readdirSync(join(root, "fault-commit")), ["occupied.txt"]);

    process.env.PACS_PACKAGE_FAULT = "cleanup";
    let cleanupErr = null;
    try {
      packagePayload({
        inputDir,
        metadata: validMeta,
        outputDir: join(root, "fault-cleanup"),
        products: productsPath,
        approvals: approvalsPath,
        packager: packagerExe,
      });
    } catch (err) {
      cleanupErr = err;
    }
    ok(cleanupErr, "cleanup fault must throw");
    match(cleanupErr.message, /cleanup:/u);
    const leftover = cleanupErr.message.match(/leftover temporary data at: ([^\r\n)]+)/u);
    ok(leftover, `expected leftover path in: ${cleanupErr.message}`);
    ok(existsSync(leftover[1].trim()));
    rmSync(leftover[1].trim(), { recursive: true, force: true });
  } finally {
    if (prevFault === undefined) delete process.env.PACS_PACKAGE_FAULT;
    else process.env.PACS_PACKAGE_FAULT = prevFault;
  }
});

test("Linux end-to-end dual-platform index, A2R indexer, AutoMan CLI install, launcher, and corrupt-zip isolation", async (t) => {
  if (process.platform === "win32") return;
  const root = freshDir("pacs-linux-e2e-");
  cleanupDirs(t, root);
  const products = [
    { id: "alpha-app", title: "Alpha App", delivery: "user-zip" },
    { id: "beta-reader", title: "Beta Reader", delivery: "user-zip" },
  ];
  const repos = {
    "alpha-app": "https://github.com/auto-stack/alpha-app",
    "beta-reader": "https://github.com/auto-stack/beta-reader",
  };
  const productsPath = saveJson(join(root, "products.json"), { schema: "auto-pacs-products/1", products });
  const approvalsPath = saveJson(join(root, "approvals.json"), repos);
  const artifacts = [];
  const zipByUrl = new Map();

  const samples = [
    {
      id: "alpha-app",
      title: "Alpha App",
      exe: "AuroraNote",
      resRel: "resources/aurora-marker.txt",
      marker: "AURORA_RUN_MARKER|aurora-linux-001",
      commit: "d".repeat(40),
    },
    {
      id: "beta-reader",
      title: "Beta Reader",
      exe: "QuartzPad",
      resRel: "data/quartz-note.txt",
      marker: "QUARTZ_RUN_MARKER|quartz-linux-002",
      commit: "e".repeat(40),
    },
  ];
  for (const s of samples) {
    const dir = join(root, s.id);
    const inputDir = join(dir, "input");
    mkdirSync(join(inputDir, dirname(s.resRel)), { recursive: true });
    cpSync(join(prepDir, "samples", s.exe), join(inputDir, s.exe));
    writeFileSync(join(inputDir, ...s.resRel.split("/")), `${s.marker.split("|")[1]}\n`, "utf8");
    const meta = {
      id: s.id,
      title: s.title,
      summary: `${s.title} native Linux sample`,
      version: "1.0.0",
      os: "linux",
      arch: hostArch,
      source_commit: s.commit,
      repository_url: repos[s.id],
      tag: "v1.0.0",
      entrypoint: s.exe,
      runtime_requirements: [],
    };
    const metaPath = saveJson(join(dir, "meta.json"), meta);
    const outDir = join(dir, "out");
    packagePayload({
      inputDir,
      metadata: metaPath,
      outputDir: outDir,
      products: productsPath,
      approvals: approvalsPath,
      packager: packagerExe,
    });
    const verified = verifyPayload({
      metadata: metaPath,
      outputDir: outDir,
      products: productsPath,
      approvals: approvalsPath,
      packager: packagerExe,
    });
    equal(verified.verified, true);
    const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
    artifacts.push(artifact);
    const zipPath = join(outDir, expectedZipName(meta));
    zipByUrl.set(artifact.url, { zipPath, data: readFileSync(zipPath) });
  }

  // Coexist with a windows/x86_64 artifact of the exact same (id, version).
  const winBytes = Buffer.from("windows-companion-placeholder");
  const winSha = sha256(winBytes);
  const winArtifact = {
    ...structuredClone(artifacts[0]),
    os: "windows",
    arch: "x86_64",
    url: "https://github.com/auto-stack/alpha-app/releases/download/v1.0.0/alpha-app-1.0.0-windows-x86_64-dddddddddddd.zip",
    bytes: winBytes.byteLength,
    sha256: winSha,
    entrypoint: "payload/AuroraNote.exe",
  };
  zipByUrl.set(winArtifact.url, { zipPath: null, data: winBytes });

  const candidatePath = saveJson(join(root, "candidate.json"), {
    schema: "auto-pacs-index/1",
    channel: "stable",
    sequence: 11,
    expires_at: "2030-01-01T00:00:00Z",
    artifacts: [...artifacts, winArtifact],
  });
  const indexPath = join(root, "signed-index.json");
  const receipt = await publishIndex({
    indexer: indexerExe,
    candidate: candidatePath,
    approvals: approvalsPath,
    output: indexPath,
    keyId: KEY_ID,
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async (url) => {
      const item = zipByUrl.get(url.href);
      ok(item, `unexpected asset URL: ${url.href}`);
      return new Response(item.data);
    },
  });
  equal(receipt.assets.length, 3);

  const spki = createPublicKey(testPublicKey).export({ format: "der", type: "spki" });
  const publicKeyB64 = spki.subarray(spki.length - 32).toString("base64");
  const appsRoot = (sb) => join(sb.dataHome, "auto", "apps");
  const binRoot = (sb) => join(sb.dataHome, "auto", "bin");
  const inventoryVersions = (sb) => {
    const res = runCore(sb, ["install", "inventory"]);
    equal(res.status, 0, `inventory failed: ${res.stderr}`);
    return JSON.parse(res.stdout).entries.map((e) => [e.package_id, e.version]).sort();
  };

  // Sandbox 1: install and launch both native Linux binaries.
  const s1 = makeSandbox(root, "sandbox-one", indexPath, publicKeyB64);
  for (const [url, item] of zipByUrl) {
    if (item.zipPath) cpSync(item.zipPath, join(s1.archives, basename(new URL(url).pathname)));
  }
  const cat = runCore(s1, ["install", "catalog"]);
  equal(cat.status, 0, cat.stderr);
  const catEntries = JSON.parse(cat.stdout).entries;
  deepEqual(catEntries.map((e) => e.id).sort(), ["alpha-app", "beta-reader"]);
  for (const entry of catEntries) {
    equal(entry.availability, "supported");
    equal(entry.mapping.platform.os, "linux");
    equal(entry.mapping.platform.arch, hostArch);
  }

  for (const id of ["alpha-app", "beta-reader"]) {
    const install = runCore(s1, ["install", id, "--yes"]);
    equal(install.status, 0, `install ${id} failed: ${install.stdout} ${install.stderr}`);
    equal(JSON.parse(install.stdout).state, "succeeded");
  }
  deepEqual(inventoryVersions(s1), [["alpha-app", "1.0.0"], ["beta-reader", "1.0.0"]]);

  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const appDir = join(appsRoot(s1), s.id);
    const receiptJson = JSON.parse(readFileSync(join(appDir, ".auto-install.json"), "utf8"));
    equal(receiptJson.id, s.id);
    equal(receiptJson.version, "1.0.0");
    equal(receiptJson.archive_sha256, artifacts[i].sha256);
    equal(receiptJson.entrypoint, s.exe);
    const launcherPath = join(binRoot(s1), s.id);
    ok((statSync(launcherPath).mode & 0o111) !== 0, "launcher must be executable");
    const launch = spawnSync(launcherPath, [], { cwd: s1.outsideCwd, encoding: "utf8", timeout: 10_000 });
    equal(launch.status, 0, `launcher ${s.id} failed: ${launch.stderr}`);
    ok(launch.stdout.includes(s.marker), `launcher stdout: ${launch.stdout}`);
  }

  // Sandbox 2: corrupt second ZIP leaves first app untouched.
  const s2 = makeSandbox(root, "sandbox-two", indexPath, publicKeyB64);
  for (const [url, item] of zipByUrl) {
    if (!item.zipPath) continue;
    const dest = join(s2.archives, basename(new URL(url).pathname));
    if (url === artifacts[1].url) {
      const damaged = Buffer.from(item.data);
      damaged[Math.floor(damaged.length / 2)] ^= 0x7f;
      writeFileSync(dest, damaged);
    } else {
      cpSync(item.zipPath, dest);
    }
  }
  equal(runCore(s2, ["install", "alpha-app", "--yes"]).status, 0);
  const appA2Dir = join(appsRoot(s2), "alpha-app");
  const a2Before = treeShaMap(appA2Dir);
  equal(runCore(s2, ["install", "beta-reader", "--yes"]).status, 1);
  deepEqual(inventoryVersions(s2), [["alpha-app", "1.0.0"]]);
  deepEqual(treeShaMap(appA2Dir), a2Before);
  const relaunch = spawnSync(join(binRoot(s2), "alpha-app"), [], { cwd: s2.outsideCwd, encoding: "utf8", timeout: 10_000 });
  equal(relaunch.status, 0, relaunch.stderr);
  ok(relaunch.stdout.includes("AURORA_RUN_MARKER|aurora-linux-001"));
});
