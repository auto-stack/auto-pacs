#!/usr/bin/env node
// Shared validation & GitHub Release upload helpers for PLAN-011 dual-platform
// release orchestration (`scripts/release-dual-platform.ps1`).

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const SHA256_RE = /^[0-9a-f]{64}$/u;
const COMMIT_RE = /^[0-9a-f]{40}$/u;
const DEFAULT_GITHUB_API = "https://api.github.com";

function normalizePlatformMap(raw) {
  if (raw.platforms && typeof raw.platforms === "object" && !Array.isArray(raw.platforms)) {
    return raw.platforms;
  }
  const map = {};
  if (raw.spark_ssh_host) {
    map["linux-aarch64"] = {
      os: "linux",
      arch: "aarch64",
      mode: "ssh",
      ssh_host: raw.spark_ssh_host,
      autostack_root: raw.spark_autostack_root || "/home/zpm/autostack",
      prep_dir: raw.spark_prep_dir || `${raw.spark_autostack_root || "/home/zpm/autostack"}/plan-artifacts/payload-prep`,
      release_out_root: raw.spark_release_out_root || `${raw.spark_autostack_root || "/home/zpm/autostack"}/release-out`,
      worktree_root: raw.spark_worktree_root || `${raw.spark_autostack_root || "/home/zpm/autostack"}/release-work`,
    };
  }
  if (raw.windows_autostack_root) {
    map["windows-x86_64"] = {
      os: "windows",
      arch: "x86_64",
      mode: "local",
      autostack_root: raw.windows_autostack_root,
      prep_dir: raw.windows_prep_dir || `${raw.windows_autostack_root}/plan-artifacts/payload-prep`,
      worktree_root: raw.windows_worktree_root || `${raw.windows_autostack_root}/release-worktrees`,
    };
  }
  return map;
}

export function loadAndValidateHostConfig(configInput, requestedPlatforms) {
  const raw = typeof configInput === "string"
    ? JSON.parse(readFileSync(resolve(configInput), "utf8"))
    : configInput;

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("host config must be a JSON object");
  }

  const requiredStrings = [
    "windows_autostack_root",
    "windows_prep_dir",
    "windows_staging_root",
    "windows_worktree_root",
    "key_id",
    "private_key_path",
    "public_key_path",
  ];
  for (const field of requiredStrings) {
    if (typeof raw[field] !== "string" || raw[field].trim().length === 0) {
      throw new Error(`host config missing required string field: ${field}`);
    }
  }

  const platformMap = normalizePlatformMap(raw);
  const defaultPlatforms = Array.isArray(raw.default_platforms) && raw.default_platforms.length > 0
    ? raw.default_platforms
    : Object.keys(platformMap);

  if (defaultPlatforms.length === 0) {
    throw new Error("host config defines no platforms");
  }

  const activePlatforms = Array.isArray(requestedPlatforms) && requestedPlatforms.length > 0
    ? requestedPlatforms.map((p) => p.trim()).filter(Boolean)
    : defaultPlatforms;

  if (activePlatforms.length === 0) {
    throw new Error("at least one target platform must be selected");
  }

  const resolvedPlatforms = [];
  for (const key of activePlatforms) {
    const spec = platformMap[key];
    if (!spec || typeof spec !== "object") {
      throw new Error(`unknown platform '${key}' in host config (available: ${Object.keys(platformMap).join(", ")})`);
    }
    if (typeof spec.os !== "string" || !spec.os.trim()) {
      throw new Error(`platform '${key}' missing required field: os`);
    }
    if (typeof spec.arch !== "string" || !spec.arch.trim()) {
      throw new Error(`platform '${key}' missing required field: arch`);
    }
    if (spec.mode !== "ssh" && spec.mode !== "local") {
      throw new Error(`platform '${key}' has invalid mode '${spec.mode}' (expected 'ssh' or 'local')`);
    }
    if (spec.mode === "ssh") {
      for (const f of ["ssh_host", "autostack_root", "prep_dir", "release_out_root"]) {
        if (typeof spec[f] !== "string" || !spec[f].trim()) {
          throw new Error(`ssh platform '${key}' missing required field: ${f}`);
        }
      }
    }
    resolvedPlatforms.push({
      id: key,
      os: spec.os,
      arch: spec.arch,
      mode: spec.mode,
      ssh_host: spec.ssh_host ?? null,
      autostack_root: spec.autostack_root ?? raw.windows_autostack_root,
      prep_dir: spec.prep_dir ?? raw.windows_prep_dir,
      release_out_root: spec.release_out_root ?? null,
      worktree_root: spec.worktree_root ?? (spec.mode === "ssh"
        ? `${spec.autostack_root}/release-work`
        : raw.windows_worktree_root),
    });
  }

  return {
    key_id: raw.key_id,
    private_key_path: raw.private_key_path,
    public_key_path: raw.public_key_path,
    windows_autostack_root: raw.windows_autostack_root,
    windows_prep_dir: raw.windows_prep_dir,
    windows_staging_root: raw.windows_staging_root,
    windows_worktree_root: raw.windows_worktree_root,
    windows_auto_ui_tool: typeof raw.windows_auto_ui_tool === "string" && raw.windows_auto_ui_tool.trim()
      ? raw.windows_auto_ui_tool.trim()
      : null,
    windows_cargo_target_dir: typeof raw.windows_cargo_target_dir === "string" && raw.windows_cargo_target_dir.trim()
      ? raw.windows_cargo_target_dir.trim()
      : null,
    spark_ssh_host: raw.spark_ssh_host ?? platformMap["linux-aarch64"]?.ssh_host ?? null,
    spark_autostack_root: raw.spark_autostack_root ?? platformMap["linux-aarch64"]?.autostack_root ?? null,
    spark_prep_dir: raw.spark_prep_dir ?? platformMap["linux-aarch64"]?.prep_dir ?? null,
    spark_release_out_root: raw.spark_release_out_root ?? platformMap["linux-aarch64"]?.release_out_root ?? null,
    spark_worktree_root: raw.spark_worktree_root ?? platformMap["linux-aarch64"]?.worktree_root ?? null,
    default_platforms: defaultPlatforms,
    platforms: resolvedPlatforms,
  };
}

export function assertCommitConsistency({ tag, originCommit, windowsCommit, remoteCommits = {} }) {
  if (!tag || typeof tag !== "string") {
    throw new Error("tag is required for commit consistency check");
  }
  const entries = [
    ["origin", originCommit],
    ["windows", windowsCommit],
    ...Object.entries(remoteCommits),
  ].filter(([, sha]) => sha !== undefined && sha !== null && sha !== "");

  if (entries.length === 0) {
    throw new Error(`no commit SHAs provided for tag ${tag}`);
  }

  for (const [source, sha] of entries) {
    if (typeof sha !== "string" || !COMMIT_RE.test(sha)) {
      throw new Error(`invalid commit SHA for ${source} (${tag}): expected 40 lowercase hex chars, got '${sha}'`);
    }
  }

  const expected = originCommit && COMMIT_RE.test(originCommit) ? originCommit : entries[0][1];
  const mismatches = entries.filter(([, sha]) => sha !== expected);
  if (mismatches.length > 0) {
    const detail = entries.map(([src, sha]) => `${src}=${sha}`).join(", ");
    throw new Error(`commit SHA mismatch for tag ${tag}: ${detail}`);
  }
  return expected;
}

export function verifyStagedPlatformBundle({
  dir,
  product,
  tag,
  expectedCommit,
  expectedOs,
  expectedArch,
}) {
  const absDir = resolve(dir);
  if (!existsSync(absDir)) {
    throw new Error(`staged platform directory not found: ${absDir}`);
  }
  const names = readdirSync(absDir);
  const zips = names.filter((n) => n.endsWith(".zip"));
  if (zips.length !== 1) {
    throw new Error(`expected exactly 1 .zip file in ${absDir}, found ${zips.length}${zips.length ? `: ${zips.join(", ")}` : ""}`);
  }

  const zipName = zips[0];
  const requiredAssets = [
    zipName,
    `${zipName}.sha256`,
    `${zipName}.filemap.json`,
    `${zipName}.artifact.json`,
  ];
  for (const asset of requiredAssets) {
    const assetPath = join(absDir, asset);
    if (!existsSync(assetPath)) {
      throw new Error(`missing required staged asset in ${absDir}: ${asset}`);
    }
  }

  const zipPath = join(absDir, zipName);
  const zipBuf = readFileSync(zipPath);
  const actualBytes = zipBuf.length;
  const actualSha = createHash("sha256").update(zipBuf).digest("hex");

  const shaText = readFileSync(join(absDir, `${zipName}.sha256`), "utf8").trim();
  const declaredSha = (shaText.split(/\s+/u)[0] || "").toLowerCase();
  if (!SHA256_RE.test(declaredSha)) {
    throw new Error(`invalid SHA-256 format in ${zipName}.sha256: '${shaText}'`);
  }
  if (declaredSha !== actualSha) {
    throw new Error(
      `SHA-256 mismatch (possible SCP truncation/corruption) for ${zipName}: .sha256 says ${declaredSha}, actual is ${actualSha}`,
    );
  }

  const artifact = JSON.parse(readFileSync(join(absDir, `${zipName}.artifact.json`), "utf8"));
  if (artifact.sha256 !== actualSha) {
    throw new Error(
      `artifact.json SHA-256 mismatch for ${zipName}: artifact says ${artifact.sha256}, actual is ${actualSha}`,
    );
  }
  if (artifact.bytes !== actualBytes) {
    throw new Error(
      `artifact.json byte-size mismatch (possible SCP truncation) for ${zipName}: artifact says ${artifact.bytes}, actual is ${actualBytes}`,
    );
  }
  if (product && artifact.id !== product) {
    throw new Error(`artifact id mismatch in ${zipName}.artifact.json: expected ${product}, got ${artifact.id}`);
  }
  if (expectedOs && artifact.os !== expectedOs) {
    throw new Error(`artifact os mismatch in ${zipName}.artifact.json: expected ${expectedOs}, got ${artifact.os}`);
  }
  if (expectedArch && artifact.arch !== expectedArch) {
    throw new Error(`artifact arch mismatch in ${zipName}.artifact.json: expected ${expectedArch}, got ${artifact.arch}`);
  }
  if (expectedCommit && artifact.source_commit !== expectedCommit) {
    throw new Error(
      `artifact source_commit mismatch in ${zipName}.artifact.json: expected ${expectedCommit}, got ${artifact.source_commit}`,
    );
  }
  if (tag && (typeof artifact.release_url !== "string" || !artifact.release_url.endsWith(`/releases/tag/${tag}`))) {
    throw new Error(
      `artifact release_url mismatch in ${zipName}.artifact.json: expected suffix /releases/tag/${tag}, got ${artifact.release_url}`,
    );
  }
  if (typeof artifact.entrypoint !== "string" || artifact.entrypoint.trim().length === 0) {
    throw new Error(`artifact entrypoint missing in ${zipName}.artifact.json`);
  }

  // Validate filemap parses cleanly as JSON object
  const filemap = JSON.parse(readFileSync(join(absDir, `${zipName}.filemap.json`), "utf8"));
  if (!filemap || typeof filemap !== "object") {
    throw new Error(`invalid filemap JSON in ${zipName}.filemap.json`);
  }

  return {
    zipName,
    zipPath,
    bytes: actualBytes,
    sha256: actualSha,
    entrypoint: artifact.entrypoint,
    assets: requiredAssets,
    assetPaths: requiredAssets.map((a) => join(absDir, a)),
    artifact,
  };
}

export function resolveGitCredentialToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN;
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const res = spawnSync("git", ["credential", "fill"], {
    input: "protocol=https\nhost=github.com\n\n",
    encoding: "utf8",
  });
  if (res.status !== 0 || !res.stdout) return "";
  for (const line of res.stdout.split(/\r?\n/u)) {
    if (line.startsWith("password=")) {
      return line.slice("password=".length).trim();
    }
  }
  return "";
}

function buildGithubHeaders(token, accept = "application/vnd.github+json", contentType) {
  const headers = {
    Accept: accept,
    "User-Agent": "auto-pacs-dual-platform/1",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (contentType) headers["Content-Type"] = contentType;
  return headers;
}

export async function uploadGithubReleaseAssets({
  repoSlug,
  tag,
  title,
  assetPaths,
  githubApiBase = DEFAULT_GITHUB_API,
  token = resolveGitCredentialToken(),
  fetchImpl = fetch,
}) {
  if (!repoSlug || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repoSlug)) {
    throw new Error(`invalid repoSlug: ${repoSlug}`);
  }
  if (!tag) throw new Error("tag is required for uploadGithubReleaseAssets");
  if (!Array.isArray(assetPaths) || assetPaths.length === 0) {
    throw new Error("assetPaths must be a non-empty array");
  }
  if (!token) {
    throw new Error("missing GitHub token (set GH_TOKEN/GITHUB_TOKEN, install gh, or configure git credential helper)");
  }

  const apiBase = githubApiBase.replace(/\/$/u, "");
  const getUrl = `${apiBase}/repos/${repoSlug}/releases/tags/${encodeURIComponent(tag)}`;
  let relResp = await fetchImpl(getUrl, { headers: buildGithubHeaders(token) });
  let release;
  let created = false;

  if (relResp.status === 404) {
    const createResp = await fetchImpl(`${apiBase}/repos/${repoSlug}/releases`, {
      method: "POST",
      headers: buildGithubHeaders(token, "application/vnd.github+json", "application/json"),
      body: JSON.stringify({
        tag_name: tag,
        name: title || `${repoSlug.split("/")[1]} ${tag}`,
        generate_release_notes: true,
        draft: false,
        prerelease: false,
      }),
    });
    if (!createResp.ok) {
      const text = await createResp.text().catch(() => "");
      throw new Error(`failed to create GitHub Release ${repoSlug}@${tag}: HTTP ${createResp.status} ${text.slice(0, 300)}`);
    }
    release = await createResp.json();
    created = true;
  } else if (!relResp.ok) {
    const text = await relResp.text().catch(() => "");
    throw new Error(`failed to query GitHub Release ${repoSlug}@${tag}: HTTP ${relResp.status} ${text.slice(0, 300)}`);
  } else {
    release = await relResp.json();
  }

  const uploadUrlTemplate = release.upload_url;
  if (!uploadUrlTemplate || typeof uploadUrlTemplate !== "string") {
    throw new Error(`GitHub Release ${repoSlug}@${tag} response missing upload_url`);
  }
  const uploadBase = uploadUrlTemplate.replace(/\{[^}]*\}$/u, "");
  const existingAssets = new Map((Array.isArray(release.assets) ? release.assets : []).map((a) => [a.name, a]));
  const uploaded = [];

  for (const rawPath of assetPaths) {
    const absPath = resolve(rawPath);
    if (!existsSync(absPath) || !statSync(absPath).isFile()) {
      throw new Error(`release asset file not found: ${absPath}`);
    }
    const name = basename(absPath);
    const existing = existingAssets.get(name);
    if (existing?.id) {
      const delResp = await fetchImpl(`${apiBase}/repos/${repoSlug}/releases/assets/${existing.id}`, {
        method: "DELETE",
        headers: buildGithubHeaders(token),
      });
      if (!delResp.ok && delResp.status !== 404) {
        const text = await delResp.text().catch(() => "");
        throw new Error(`failed to delete existing asset ${name} (id=${existing.id}): HTTP ${delResp.status} ${text.slice(0, 200)}`);
      }
    }

    const bytes = readFileSync(absPath);
    const sep = uploadBase.includes("?") ? "&" : "?";
    const targetUrl = `${uploadBase}${sep}name=${encodeURIComponent(name)}`;
    const upResp = await fetchImpl(targetUrl, {
      method: "POST",
      headers: buildGithubHeaders(token, "application/vnd.github+json", "application/octet-stream"),
      body: bytes,
    });
    if (!upResp.ok) {
      const text = await upResp.text().catch(() => "");
      throw new Error(`failed to upload asset ${name}: HTTP ${upResp.status} ${text.slice(0, 300)}`);
    }
    const upJson = await upResp.json();
    uploaded.push({ name: upJson.name || name, size: upJson.size ?? bytes.length, id: upJson.id ?? null });
  }

  return {
    repoSlug,
    tag,
    releaseId: release.id,
    htmlUrl: release.html_url || `https://github.com/${repoSlug}/releases/tag/${tag}`,
    created,
    uploaded,
  };
}

async function main() {
  const cmd = process.argv[2];
  const rest = process.argv.slice(3);

  if (cmd === "validate-config") {
    const { values } = parseArgs({
      args: rest,
      options: {
        config: { type: "string" },
        platforms: { type: "string" },
      },
    });
    if (!values.config) throw new Error("--config <path> is required");
    const requested = values.platforms ? values.platforms.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
    const normalized = loadAndValidateHostConfig(values.config, requested);
    process.stdout.write(`${JSON.stringify(normalized, null, 2)}\n`);
    return;
  }

  if (cmd === "assert-commits") {
    const { values } = parseArgs({
      args: rest,
      options: {
        tag: { type: "string" },
        origin: { type: "string" },
        windows: { type: "string" },
        remote: { type: "string", multiple: true },
      },
    });
    const remoteCommits = {};
    for (const pair of values.remote || []) {
      const idx = pair.indexOf("=");
      if (idx <= 0) throw new Error(`invalid --remote entry '${pair}' (expected name=sha40)`);
      remoteCommits[pair.slice(0, idx)] = pair.slice(idx + 1);
    }
    const commit = assertCommitConsistency({
      tag: values.tag,
      originCommit: values.origin,
      windowsCommit: values.windows,
      remoteCommits,
    });
    process.stdout.write(`${JSON.stringify({ ok: true, tag: values.tag, commit })}\n`);
    return;
  }

  if (cmd === "verify-staged") {
    const { values } = parseArgs({
      args: rest,
      options: {
        dir: { type: "string" },
        product: { type: "string" },
        tag: { type: "string" },
        commit: { type: "string" },
        os: { type: "string" },
        arch: { type: "string" },
      },
    });
    if (!values.dir) throw new Error("--dir <path> is required");
    const verified = verifyStagedPlatformBundle({
      dir: values.dir,
      product: values.product,
      tag: values.tag,
      expectedCommit: values.commit,
      expectedOs: values.os,
      expectedArch: values.arch,
    });
    process.stdout.write(`${JSON.stringify(verified, null, 2)}\n`);
    return;
  }

  if (cmd === "upload-release") {
    const { values, positionals } = parseArgs({
      args: rest,
      allowPositionals: true,
      options: {
        repo: { type: "string" },
        tag: { type: "string" },
        title: { type: "string" },
        "github-api-base": { type: "string" },
      },
    });
    const result = await uploadGithubReleaseAssets({
      repoSlug: values.repo,
      tag: values.tag,
      title: values.title,
      assetPaths: positionals,
      githubApiBase: values["github-api-base"] || DEFAULT_GITHUB_API,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  throw new Error("usage: dual-platform-lib.mjs <validate-config|assert-commits|verify-staged|upload-release> [args]");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((err) => {
    process.stderr.write(`dual-platform-lib failed: ${err.message}\n`);
    process.exitCode = 1;
  });
}
