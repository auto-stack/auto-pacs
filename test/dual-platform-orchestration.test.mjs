import { deepEqual, equal, match, ok, rejects, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  assertCommitConsistency,
  loadAndValidateHostConfig,
  uploadGithubReleaseAssets,
  verifyStagedPlatformBundle,
} from "../scripts/dual-platform-lib.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const sparkScriptPath = join(repoRoot, "scripts", "spark-build-release.sh");
const configExamplePath = join(repoRoot, "docs", "guides", "release-host-config.example.json");
const COMMIT_A = "1111111111111111111111111111111111111111";
const COMMIT_B = "2222222222222222222222222222222222222222";

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function makeTempDir(t, prefix = "autopacs-p011-") {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function resolveUnixBash() {
  if (process.platform === "win32") {
    for (const candidate of [
      "C:\\Program Files\\Git\\usr\\bin\\bash.exe",
      "C:\\Program Files\\Git\\bin\\bash.exe",
    ]) {
      if (existsSync(candidate)) return candidate;
    }
    return null;
  }
  return "bash";
}

function toPosixPath(p) {
  return resolve(p).replaceAll("\\", "/");
}

function writeValidStagedBundle(dir, {
  product = "auto-todo",
  version = "2.1.1",
  os = "linux",
  arch = "aarch64",
  commit = COMMIT_A,
  tag = "v2.1.1",
  zipContent = Buffer.from("PK\x03\x04mock-zip-payload-bytes"),
} = {}) {
  mkdirSync(dir, { recursive: true });
  const zipName = `${product}-${version}-${os}-${arch}-${commit.slice(0, 12)}.zip`;
  const sha = sha256Hex(zipContent);
  const entry = os === "windows" ? `payload/${product}.exe` : `payload/${product}`;
  const artifact = {
    id: product,
    title: "AutoTodo",
    version,
    os,
    arch,
    repository_url: `https://github.com/auto-stack/${product}`,
    release_url: `https://github.com/auto-stack/${product}/releases/tag/${tag}`,
    url: `https://github.com/auto-stack/${product}/releases/download/${tag}/${zipName}`,
    source_commit: commit,
    bytes: zipContent.length,
    sha256: sha,
    archive: "zip",
    manifest_path: "payload/resources/release-manifest.json",
    entrypoint: entry,
  };
  writeFileSync(join(dir, zipName), zipContent);
  writeFileSync(join(dir, `${zipName}.sha256`), `${sha}  ${zipName}\n`, "utf8");
  writeFileSync(join(dir, `${zipName}.filemap.json`), JSON.stringify({ schema: "auto-pacs-filemap/1", entries: [] }), "utf8");
  writeFileSync(join(dir, `${zipName}.artifact.json`), JSON.stringify(artifact, null, 2) + "\n", "utf8");
  return { zipName, sha, bytes: zipContent.length, artifact };
}

test("loadAndValidateHostConfig validates example config and rejects missing fields or unknown platforms", () => {
  const cfg = loadAndValidateHostConfig(configExamplePath);
  equal(cfg.key_id, "official-20261223");
  deepEqual(cfg.default_platforms, ["linux-aarch64", "windows-x86_64"]);
  equal(cfg.platforms.length, 2);
  equal(cfg.platforms[0].mode, "ssh");
  equal(cfg.platforms[1].mode, "local");

  const single = loadAndValidateHostConfig(configExamplePath, ["linux-aarch64"]);
  equal(single.platforms.length, 1);
  equal(single.platforms[0].os, "linux");

  const flat = loadAndValidateHostConfig({
    spark_ssh_host: "spark",
    spark_autostack_root: "/home/zpm/autostack",
    windows_autostack_root: "D:/autostack",
    windows_prep_dir: "D:/autostack/plan-artifacts/payload-prep",
    windows_staging_root: "D:/autostack/release-staging",
    windows_worktree_root: "D:/autostack/release-worktrees",
    key_id: "official-20261223",
    private_key_path: "D:/autostack/keys/test.pem",
    public_key_path: "D:/autostack/auto-pacs/catalog/official-public-key.pem",
  });
  equal(flat.platforms.length, 2);

  throws(
    () => loadAndValidateHostConfig(configExamplePath, ["macos-arm64"]),
    /unknown platform 'macos-arm64'/u,
  );
  throws(
    () => loadAndValidateHostConfig({ key_id: "k" }),
    /missing required string field/u,
  );
});

test("assertCommitConsistency enforces exact 40-char SHA parity across origin, windows, and remote builders", () => {
  equal(
    assertCommitConsistency({
      tag: "v2.1.1",
      originCommit: COMMIT_A,
      windowsCommit: COMMIT_A,
      remoteCommits: { "linux-aarch64": COMMIT_A },
    }),
    COMMIT_A,
  );

  throws(
    () => assertCommitConsistency({
      tag: "v2.1.1",
      originCommit: COMMIT_A,
      windowsCommit: COMMIT_A,
      remoteCommits: { "linux-aarch64": COMMIT_B },
    }),
    /commit SHA mismatch/u,
  );

  throws(
    () => assertCommitConsistency({
      tag: "v2.1.1",
      originCommit: COMMIT_A,
      windowsCommit: COMMIT_B,
    }),
    /commit SHA mismatch/u,
  );

  throws(
    () => assertCommitConsistency({
      tag: "v2.1.1",
      originCommit: "shortsha",
      windowsCommit: "shortsha",
    }),
    /invalid commit SHA/u,
  );
});

test("verifyStagedPlatformBundle passes valid bundle and rejects SCP truncation, corruption, missing files, and metadata drift", (t) => {
  const root = makeTempDir(t, "autopacs-staged-");
  const okDir = join(root, "ok");
  const bundle = writeValidStagedBundle(okDir);
  const verified = verifyStagedPlatformBundle({
    dir: okDir,
    product: "auto-todo",
    tag: "v2.1.1",
    expectedCommit: COMMIT_A,
    expectedOs: "linux",
    expectedArch: "aarch64",
  });
  equal(verified.zipName, bundle.zipName);
  equal(verified.sha256, bundle.sha);
  equal(verified.bytes, bundle.bytes);
  equal(verified.assets.length, 4);

  // 1-byte SCP truncation
  const truncDir = join(root, "trunc");
  const trunc = writeValidStagedBundle(truncDir);
  const raw = readFileSync(join(truncDir, trunc.zipName));
  writeFileSync(join(truncDir, trunc.zipName), raw.subarray(0, raw.length - 1));
  throws(
    () => verifyStagedPlatformBundle({ dir: truncDir, product: "auto-todo", tag: "v2.1.1", expectedCommit: COMMIT_A }),
    /SHA-256 mismatch/u,
  );

  // Single-byte corruption (same length)
  const corruptDir = join(root, "corrupt");
  const corrupt = writeValidStagedBundle(corruptDir);
  const cBuf = Buffer.from(readFileSync(join(corruptDir, corrupt.zipName)));
  cBuf[cBuf.length - 1] ^= 0xff;
  writeFileSync(join(corruptDir, corrupt.zipName), cBuf);
  throws(
    () => verifyStagedPlatformBundle({ dir: corruptDir, product: "auto-todo", tag: "v2.1.1", expectedCommit: COMMIT_A }),
    /SHA-256 mismatch/u,
  );

  // Missing .filemap.json
  const missingDir = join(root, "missing");
  const missing = writeValidStagedBundle(missingDir);
  rmSync(join(missingDir, `${missing.zipName}.filemap.json`));
  throws(
    () => verifyStagedPlatformBundle({ dir: missingDir }),
    /missing required staged asset/u,
  );

  // Commit mismatch
  throws(
    () => verifyStagedPlatformBundle({ dir: okDir, expectedCommit: COMMIT_B }),
    /source_commit mismatch/u,
  );

  // Arch mismatch
  throws(
    () => verifyStagedPlatformBundle({ dir: okDir, expectedOs: "linux", expectedArch: "x86_64" }),
    /arch mismatch/u,
  );
});

test("spark-build-release.sh has LF endings, builds in detached worktree without touching dirty repo, runs self-check, and rejects mismatches", (t) => {
  const scriptBytes = readFileSync(sparkScriptPath);
  equal(scriptBytes.includes(0x0d), false, "spark-build-release.sh must use LF endings only (no CR bytes)");

  const bash = resolveUnixBash();
  if (!bash) {
    t.skip("Unix bash unavailable");
    return;
  }

  // Also ensure unzip is available in the chosen bash environment
  const toolCheck = spawnSync(bash, ["-lc", "command -v git && command -v unzip && (command -v node || command -v bun)"], {
    encoding: "utf8",
  });
  if (toolCheck.status !== 0) {
    t.skip(`bash environment missing required tools (git/unzip/node): ${toolCheck.stdout} ${toolCheck.stderr}`);
    return;
  }

  const root = makeTempDir(t, "autopacs-sparksh-");
  const productRepo = join(root, "mock-app");
  const worktreeRoot = join(root, "worktrees");
  const outDir = join(root, "out");
  mkdirSync(join(productRepo, "scripts"), { recursive: true });

  const mockHook = `#!/usr/bin/env bash
set -euo pipefail
TAG="" COMMIT="" OUT="" OS="" ARCH=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --tag) TAG="$2"; shift 2 ;;
    --commit) COMMIT="$2"; shift 2 ;;
    --output-dir) OUT="$2"; shift 2 ;;
    --os) OS="$2"; shift 2 ;;
    --arch) ARCH="$2"; shift 2 ;;
    *) shift 2 ;;
  esac
done
mkdir -p "$OUT"
ZIP_NAME="mock-app-1.0.0-\${OS}-\${ARCH}-\${COMMIT:0:12}.zip"
SELF_CHECK_RC="\${MOCK_SELF_CHECK_RC:-0}"
node -e '
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { deflateRawSync } = require("node:zlib");
const [outDir, zipName, commit, os, arch, tag, rcStr] = process.argv.slice(1);
const entryName = "payload/mock-app";
const entryData = Buffer.from("#!/bin/sh\\nif [ \\"$1\\" = \\"--self-check\\" ]; then echo MOCK_OK; exit " + rcStr + "; fi\\n", "utf8");
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xffffffff) >>> 0;
}
const nameBuf = Buffer.from(entryName, "utf8");
const comp = deflateRawSync(entryData);
const crc = crc32(entryData);
const local = Buffer.alloc(30);
local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18);
local.writeUInt32LE(entryData.length, 22); local.writeUInt16LE(nameBuf.length, 26);
const central = Buffer.alloc(46);
central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE((3 << 8) | 20, 4); central.writeUInt16LE(20, 6);
central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16);
central.writeUInt32LE(comp.length, 20); central.writeUInt32LE(entryData.length, 24);
central.writeUInt16LE(nameBuf.length, 28); central.writeUInt32LE((0o100755 << 16) >>> 0, 38);
const eocd = Buffer.alloc(22);
const cdSize = 46 + nameBuf.length;
const cdOffset = 30 + nameBuf.length + comp.length;
eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(cdOffset, 16);
const zipBuf = Buffer.concat([local, nameBuf, comp, central, nameBuf, eocd]);
fs.writeFileSync(path.join(outDir, zipName), zipBuf);
const sha = crypto.createHash("sha256").update(zipBuf).digest("hex");
fs.writeFileSync(path.join(outDir, zipName + ".sha256"), sha + "  " + zipName + "\\n");
fs.writeFileSync(path.join(outDir, zipName + ".filemap.json"), JSON.stringify({ schema: "auto-pacs-filemap/1", entries: [] }));
fs.writeFileSync(path.join(outDir, zipName + ".artifact.json"), JSON.stringify({
  id: "mock-app", title: "Mock", version: "1.0.0", os, arch,
  repository_url: "https://github.com/auto-stack/mock-app",
  release_url: "https://github.com/auto-stack/mock-app/releases/tag/" + tag,
  url: "https://github.com/auto-stack/mock-app/releases/download/" + tag + "/" + zipName,
  source_commit: commit, bytes: zipBuf.length, sha256: sha,
  archive: "zip", manifest_path: "payload/resources/release-manifest.json", entrypoint: entryName
}, null, 2));
' "$OUT" "$ZIP_NAME" "$COMMIT" "$OS" "$ARCH" "$TAG" "$SELF_CHECK_RC"
`;
  writeFileSync(join(productRepo, "scripts", "build-release.sh"), mockHook, { encoding: "utf8", mode: 0o755 });
  writeFileSync(join(productRepo, "README.md"), "clean v1\n", "utf8");

  const gitEnv = {
    ...process.env,
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
  const g = (...args) => {
    const r = spawnSync("git", args, { cwd: productRepo, encoding: "utf8", env: gitEnv });
    equal(r.status, 0, `git ${args.join(" ")} failed: ${r.stderr}`);
    return r.stdout.trim();
  };
  g("init", "-b", "main");
  g("add", ".");
  g("commit", "-m", "initial release");
  const commit = g("rev-parse", "HEAD");
  g("tag", "-a", "v1.0.0", "-m", "v1.0.0");
  // Dirty the main working tree to prove detached worktree isolation leaves it intact
  writeFileSync(join(productRepo, "README.md"), "DIRTY LOCAL WORK\n", "utf8");

  // 1. Positive run
  const runOk = spawnSync(
    bash,
    [
      toPosixPath(sparkScriptPath),
      "--product", "mock-app",
      "--repo-dir", toPosixPath(productRepo),
      "--tag", "v1.0.0",
      "--expected-commit", commit,
      "--worktree-root", toPosixPath(worktreeRoot),
      "--output-dir", toPosixPath(outDir),
      "--os", "linux",
      "--arch", "aarch64",
      "--skip-fetch",
    ],
    { encoding: "utf8" },
  );
  equal(runOk.status, 0, `spark-build-release.sh failed:\n${runOk.stdout}\n${runOk.stderr}`);
  match(runOk.stdout, /MOCK_OK/u);
  equal(readFileSync(join(productRepo, "README.md"), "utf8"), "DIRTY LOCAL WORK\n");
  equal(existsSync(join(worktreeRoot, "mock-app-v1.0.0")), false, "detached worktree must be cleaned up");
  const summary = JSON.parse(readFileSync(join(outDir, "manifest-summary.json"), "utf8"));
  equal(summary.source_commit, commit);
  equal(summary.assets.length, 4);

  // 2. Commit mismatch rejected
  const runBadSha = spawnSync(
    bash,
    [
      toPosixPath(sparkScriptPath),
      "--product", "mock-app",
      "--repo-dir", toPosixPath(productRepo),
      "--tag", "v1.0.0",
      "--expected-commit", COMMIT_B,
      "--worktree-root", toPosixPath(worktreeRoot),
      "--output-dir", toPosixPath(join(root, "out-bad")),
      "--skip-fetch",
    ],
    { encoding: "utf8" },
  );
  ok(runBadSha.status !== 0);
  match(runBadSha.stderr, /commit mismatch/u);

  // 3. Failing --self-check exits non-zero and cleans up worktree
  const runBadCheck = spawnSync(
    bash,
    [
      toPosixPath(sparkScriptPath),
      "--product", "mock-app",
      "--repo-dir", toPosixPath(productRepo),
      "--tag", "v1.0.0",
      "--expected-commit", commit,
      "--worktree-root", toPosixPath(worktreeRoot),
      "--output-dir", toPosixPath(join(root, "out-failcheck")),
      "--skip-fetch",
    ],
    { encoding: "utf8", env: { ...process.env, MOCK_SELF_CHECK_RC: "7" } },
  );
  ok(runBadCheck.status !== 0);
  equal(existsSync(join(worktreeRoot, "mock-app-v1.0.0")), false, "worktree must be cleaned up even on self-check failure");
});

test("uploadGithubReleaseAssets creates missing release, uploads 8 assets, and replaces existing ones", async (t) => {
  const root = makeTempDir(t, "autopacs-upload-");
  const linux = writeValidStagedBundle(join(root, "linux"), { os: "linux", arch: "aarch64" });
  const win = writeValidStagedBundle(join(root, "win"), { os: "windows", arch: "x86_64" });
  const allAssets = [
    ...Object.keys({ [linux.zipName]: 1, [`${linux.zipName}.sha256`]: 1, [`${linux.zipName}.filemap.json`]: 1, [`${linux.zipName}.artifact.json`]: 1 }).map((n) => join(root, "linux", n)),
    ...Object.keys({ [win.zipName]: 1, [`${win.zipName}.sha256`]: 1, [`${win.zipName}.filemap.json`]: 1, [`${win.zipName}.artifact.json`]: 1 }).map((n) => join(root, "win", n)),
  ];

  let releaseExists = false;
  let nextAssetId = 100;
  const storedAssets = new Map();
  let deletedCount = 0;

  let baseUrl = "";
  const server = createServer((req, res) => {
    const u = new URL(req.url, baseUrl);
    if (req.method === "GET" && u.pathname === "/repos/auto-stack/auto-todo/releases/tags/v2.1.1") {
      if (!releaseExists) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ message: "Not Found" }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        id: 1,
        html_url: "https://github.com/auto-stack/auto-todo/releases/tag/v2.1.1",
        upload_url: `${baseUrl}/upload/releases/1/assets{?name,label}`,
        assets: [...storedAssets.values()].map((a) => ({ id: a.id, name: a.name, size: a.bytes.length })),
      }));
      return;
    }
    if (req.method === "POST" && u.pathname === "/repos/auto-stack/auto-todo/releases") {
      releaseExists = true;
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        id: 1,
        html_url: "https://github.com/auto-stack/auto-todo/releases/tag/v2.1.1",
        upload_url: `${baseUrl}/upload/releases/1/assets{?name,label}`,
        assets: [],
      }));
      return;
    }
    if (req.method === "DELETE" && u.pathname.startsWith("/repos/auto-stack/auto-todo/releases/assets/")) {
      const id = Number(u.pathname.split("/").pop());
      for (const [k, v] of storedAssets.entries()) {
        if (v.id === id) {
          storedAssets.delete(k);
          deletedCount += 1;
        }
      }
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method === "POST" && u.pathname === "/upload/releases/1/assets") {
      const name = u.searchParams.get("name");
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const bytes = Buffer.concat(chunks);
        const id = nextAssetId++;
        storedAssets.set(name, { id, name, bytes });
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ id, name, size: bytes.length }));
      });
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  t.after(() => new Promise((done) => server.close(done)));

  // First upload creates release and uploads all 8 assets
  const first = await uploadGithubReleaseAssets({
    repoSlug: "auto-stack/auto-todo",
    tag: "v2.1.1",
    title: "AutoTodo v2.1.1",
    assetPaths: allAssets,
    githubApiBase: baseUrl,
    token: "mock-token",
  });
  equal(first.created, true);
  equal(first.uploaded.length, 8);
  equal(storedAssets.size, 8);

  // Second upload replaces existing assets cleanly without duplication
  const second = await uploadGithubReleaseAssets({
    repoSlug: "auto-stack/auto-todo",
    tag: "v2.1.1",
    title: "AutoTodo v2.1.1",
    assetPaths: allAssets,
    githubApiBase: baseUrl,
    token: "mock-token",
  });
  equal(second.created, false);
  equal(second.uploaded.length, 8);
  equal(deletedCount, 8);
  equal(storedAssets.size, 8);

  // Missing token fails loudly
  await rejects(
    () => uploadGithubReleaseAssets({
      repoSlug: "auto-stack/auto-todo",
      tag: "v2.1.1",
      assetPaths: allAssets,
      githubApiBase: baseUrl,
      token: "",
    }),
    /missing GitHub token/u,
  );
});
