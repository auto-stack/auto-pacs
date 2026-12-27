#!/usr/bin/env node
// Centralized Atom (.at) release readiness tracker for AutoPacs.
// Node.js and Bun compatible (zero external dependencies; imports only ./atom-metadata.mjs).
//
// Canonical file format (`catalog/releases/<product>.at`):
//   version: "2.1.2"
//   platforms: {
//       linux_aarch64: { ready: true, commit: "3819d8f02fae" }
//   }
//   done: false

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadProductsAtom } from "./atom-metadata.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_RELEASES_DIR = join(repoRoot, "catalog", "releases");
const DEFAULT_PRODUCTS_AT = join(repoRoot, "catalog", "products.at");

export const CANONICAL_PLATFORMS = ["linux_aarch64", "windows_x86_64", "linux_x86_64"];

const PLATFORM_ALIASES = new Map([
  ["linux_aarch64", "linux_aarch64"],
  ["linux-aarch64", "linux_aarch64"],
  ["linux/aarch64", "linux_aarch64"],
  ["linux_arm64", "linux_aarch64"],
  ["linux-arm64", "linux_aarch64"],
  ["linux/arm64", "linux_aarch64"],
  ["windows_x86_64", "windows_x86_64"],
  ["windows-x86_64", "windows_x86_64"],
  ["windows/x86_64", "windows_x86_64"],
  ["win_x64", "windows_x86_64"],
  ["win-x64", "windows_x86_64"],
  ["win/x64", "windows_x86_64"],
  ["windows_x64", "windows_x86_64"],
  ["windows-x64", "windows_x86_64"],
  ["linux_x86_64", "linux_x86_64"],
  ["linux-x86_64", "linux_x86_64"],
  ["linux/x86_64", "linux_x86_64"],
  ["linux_x64", "linux_x86_64"],
  ["linux-x64", "linux_x86_64"],
  ["linux/x64", "linux_x86_64"],
]);

const PLATFORM_TO_HYPHEN = {
  linux_aarch64: "linux-aarch64",
  windows_x86_64: "windows-x86_64",
  linux_x86_64: "linux-x86_64",
};

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u;
const COMMIT_HEX_RE = /^[0-9a-f]{7,40}$/iu;
const ALLOWED_TOP_KEYS = new Set(["version", "platforms", "done"]);
const ALLOWED_ENTRY_KEYS = new Set(["ready", "commit"]);

export function normalizePlatformKey(raw) {
  if (typeof raw !== "string") {
    throw new Error(`platform key must be a string, got: ${typeof raw}`);
  }
  const key = raw.trim().toLowerCase();
  const canonical = PLATFORM_ALIASES.get(key);
  if (!canonical) {
    throw new Error(
      `unknown platform '${raw}' (supported: ${CANONICAL_PLATFORMS.join(", ")})`,
    );
  }
  return canonical;
}

export function platformKeyToHyphen(key) {
  const canonical = normalizePlatformKey(key);
  return PLATFORM_TO_HYPHEN[canonical];
}

export function normalizeVersion(raw) {
  if (typeof raw !== "string") {
    throw new Error(`version must be a string, got: ${typeof raw}`);
  }
  let v = raw.trim();
  if (v.startsWith("v") && v.length > 1 && /^\d/u.test(v[1])) {
    v = v.slice(1);
  }
  if (!SEMVER_RE.test(v)) {
    throw new Error(`invalid semver version: '${raw}'`);
  }
  return v;
}

function normalizeCommit(raw, label = "commit") {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw !== "string" || !COMMIT_HEX_RE.test(raw.trim())) {
    throw new Error(`invalid ${label}: expected 7-40 hex chars, got '${String(raw)}'`);
  }
  return raw.trim().toLowerCase();
}

function shortenCommit(commit) {
  if (!commit) return undefined;
  return commit.length > 12 ? commit.slice(0, 12) : commit;
}

function isIdentStart(ch) {
  return (ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_";
}

function isIdentChar(ch) {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9") || ch === "-";
}

function isDigit(ch) {
  return ch >= "0" && ch <= "9";
}

/**
 * Recursive-descent parser for Atom (.at) documents.
 * Supports:
 *   - No outer `{ }` at document root
 *   - Bare identifier keys (`[A-Za-z_][A-Za-z0-9_-]*`) and quoted string keys
 *   - Nested `{ ... }` maps and `[ ... ]` arrays (inline or multi-line)
 *   - Double-quoted strings with JSON-compatible escapes
 *   - Booleans (`true`/`false`/`on`/`off`) and signed integers
 *   - `//` and `#` line comments
 *   - Optional commas between entries when separated by newlines (and trailing commas)
 */
export function parseAtomDocument(text) {
  const src = String(text);
  const len = src.length;
  let pos = 0;
  let line = 1;
  let col = 1;

  function error(msg) {
    return new Error(`Atom syntax error at ${line}:${col}: ${msg}`);
  }

  function advance() {
    const ch = src[pos];
    pos += 1;
    if (ch === "\n") {
      line += 1;
      col = 1;
    } else {
      col += 1;
    }
    return ch;
  }

  function skipLineComment() {
    while (pos < len && src[pos] !== "\n") {
      advance();
    }
  }

  // Advances over whitespace and comments, returning `{ sawNewline }`.
  function skipTrivia() {
    let sawNewline = false;
    while (pos < len) {
      const ch = src[pos];
      if (ch === "\n") {
        sawNewline = true;
        advance();
      } else if (ch === "\r" || ch === " " || ch === "\t") {
        advance();
      } else if (ch === "#") {
        skipLineComment();
      } else if (ch === "/" && src[pos + 1] === "/") {
        advance();
        advance();
        skipLineComment();
      } else {
        break;
      }
    }
    return { sawNewline };
  }

  function parseString() {
    const startLine = line;
    const startCol = col;
    let raw = advance(); // opening quote
    while (pos < len) {
      const ch = src[pos];
      if (ch === "\n" || ch === "\r") {
        throw new Error(`Atom syntax error at ${startLine}:${startCol}: unclosed string literal`);
      }
      if (ch === "\\") {
        raw += advance();
        if (pos >= len) {
          throw new Error(`Atom syntax error at ${startLine}:${startCol}: unclosed escape sequence`);
        }
        raw += advance();
        continue;
      }
      if (ch === '"') {
        raw += advance();
        try {
          return JSON.parse(raw);
        } catch (err) {
          throw new Error(`Atom syntax error at ${startLine}:${startCol}: invalid string escape (${err.message})`);
        }
      }
      raw += advance();
    }
    throw new Error(`Atom syntax error at ${startLine}:${startCol}: unclosed string literal`);
  }

  function parseBareToken() {
    let out = "";
    while (pos < len && isIdentChar(src[pos])) {
      out += advance();
    }
    return out;
  }

  function parseKey() {
    if (pos >= len) throw error("expected key");
    if (src[pos] === '"') return parseString();
    if (isIdentStart(src[pos])) return parseBareToken();
    throw error(`expected key, got '${src[pos]}'`);
  }

  function parseMapEntries(closingChar) {
    const obj = {};
    const seenKeys = new Set();
    let expectNext = false;
    let hadFirst = false;

    while (pos < len) {
      const trivia = skipTrivia();
      if (pos >= len) {
        if (closingChar) {
          throw error(`unclosed '{' (expected '${closingChar}')`);
        }
        break;
      }
      if (closingChar && src[pos] === closingChar) {
        advance();
        return obj;
      }
      if (src[pos] === ",") {
        if (!hadFirst) throw error("unexpected leading ','");
        advance();
        expectNext = true;
        continue;
      }
      if (hadFirst && !expectNext && !trivia.sawNewline) {
        throw error(`expected ',' or newline before '${src[pos]}'`);
      }

      const keyLine = line;
      const keyCol = col;
      const key = parseKey();
      if (seenKeys.has(key)) {
        throw new Error(`Atom syntax error at ${keyLine}:${keyCol}: duplicate key '${key}'`);
      }
      seenKeys.add(key);

      skipTrivia();
      if (pos >= len || src[pos] !== ":") {
        throw error(`expected ':' after key '${key}'`);
      }
      advance(); // consume ':'

      skipTrivia();
      obj[key] = parseValue();
      hadFirst = true;
      expectNext = false;
    }

    if (closingChar) {
      throw error(`unclosed '{' (expected '${closingChar}')`);
    }
    return obj;
  }

  function parseArray() {
    advance(); // consume '['
    const items = [];
    let expectNext = false;
    let hadFirst = false;

    while (pos < len) {
      const trivia = skipTrivia();
      if (pos >= len) throw error("unclosed '['");
      if (src[pos] === "]") {
        advance();
        return items;
      }
      if (src[pos] === ",") {
        if (!hadFirst) throw error("unexpected leading ',' in array");
        advance();
        expectNext = true;
        continue;
      }
      if (hadFirst && !expectNext && !trivia.sawNewline) {
        throw error(`expected ',' or newline in array before '${src[pos]}'`);
      }
      items.push(parseValue());
      hadFirst = true;
      expectNext = false;
    }
    throw error("unclosed '['");
  }

  function parseValue() {
    if (pos >= len) throw error("expected value");
    const ch = src[pos];
    if (ch === "{") {
      advance();
      return parseMapEntries("}");
    }
    if (ch === "[") {
      return parseArray();
    }
    if (ch === '"') {
      return parseString();
    }
    if (ch === "-" || isDigit(ch)) {
      let raw = "";
      if (ch === "-") raw += advance();
      if (pos >= len || !isDigit(src[pos])) {
        throw error(`invalid number starting with '${raw}'`);
      }
      while (pos < len && isDigit(src[pos])) raw += advance();
      // Ensure not followed by identifier chars (e.g. unquoted commit/version)
      if (pos < len && (isIdentChar(src[pos]) || src[pos] === ".")) {
        throw error(`unexpected character '${src[pos]}' after number '${raw}'`);
      }
      return Number(raw);
    }
    if (isIdentStart(ch)) {
      const tok = parseBareToken();
      if (tok === "true" || tok === "on") return true;
      if (tok === "false" || tok === "off") return false;
      throw error(`unexpected bare word '${tok}' (quote strings with double quotes)`);
    }
    throw error(`unexpected token '${ch}'`);
  }

  return parseMapEntries(null);
}

/**
 * Parse and strictly validate a `catalog/releases/<product>.at` tracker document.
 */
export function parseReleaseTrackerAtom(text) {
  const raw = parseAtomDocument(text);
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_TOP_KEYS.has(key)) {
      throw new Error(`unknown top-level key in release tracker: '${key}'`);
    }
  }
  if (raw.version === undefined) {
    throw new Error("release tracker missing required field: version");
  }
  const version = normalizeVersion(raw.version);

  let done = false;
  if (raw.done !== undefined) {
    if (typeof raw.done !== "boolean") {
      throw new Error(`release tracker 'done' must be boolean, got: ${typeof raw.done}`);
    }
    done = raw.done;
  }

  const platforms = {};
  if (raw.platforms !== undefined) {
    if (!raw.platforms || typeof raw.platforms !== "object" || Array.isArray(raw.platforms)) {
      throw new Error("release tracker 'platforms' must be a map object");
    }
    for (const [rawKey, rawVal] of Object.entries(raw.platforms)) {
      const canonKey = normalizePlatformKey(rawKey);
      if (Object.hasOwn(platforms, canonKey)) {
        throw new Error(`duplicate platform entry for '${canonKey}' (via '${rawKey}')`);
      }
      if (typeof rawVal === "boolean") {
        platforms[canonKey] = { ready: rawVal };
      } else if (rawVal && typeof rawVal === "object" && !Array.isArray(rawVal)) {
        for (const ek of Object.keys(rawVal)) {
          if (!ALLOWED_ENTRY_KEYS.has(ek)) {
            throw new Error(`unknown key '${ek}' in platform '${canonKey}'`);
          }
        }
        if (typeof rawVal.ready !== "boolean") {
          throw new Error(`platform '${canonKey}' field 'ready' must be boolean`);
        }
        const entry = { ready: rawVal.ready };
        if (rawVal.commit !== undefined) {
          const commit = normalizeCommit(rawVal.commit, `platform '${canonKey}' commit`);
          if (commit) entry.commit = commit;
        }
        platforms[canonKey] = entry;
      } else {
        throw new Error(`platform '${canonKey}' entry must be a boolean or { ready, commit? } object`);
      }
    }
  }

  const orderedPlatforms = {};
  for (const key of CANONICAL_PLATFORMS) {
    if (Object.hasOwn(platforms, key)) {
      orderedPlatforms[key] = platforms[key];
    }
  }

  const readyCount = Object.values(orderedPlatforms).filter((p) => p.ready === true).length;
  if (done && readyCount === 0) {
    throw new Error("release tracker cannot set done: true when no platform is ready");
  }

  return {
    version,
    tag: `v${version}`,
    platforms: orderedPlatforms,
    done,
  };
}

/**
 * Serialize a validated release tracker into canonical Atom format:
 * no outer `{ }`, unquoted keys, newline-separated entries without commas,
 * omitting platforms that are not ready.
 */
export function formatReleaseTrackerAtom(tracker) {
  const version = normalizeVersion(tracker.version);
  const done = Boolean(tracker.done);
  const readyLines = [];

  for (const key of CANONICAL_PLATFORMS) {
    const entry = tracker.platforms?.[key];
    if (!entry || entry.ready !== true) continue;
    const commit = entry.commit ? normalizeCommit(entry.commit, `platform '${key}' commit`) : undefined;
    if (commit) {
      readyLines.push(`    ${key}: { ready: true, commit: ${JSON.stringify(commit)} }`);
    } else {
      readyLines.push(`    ${key}: { ready: true }`);
    }
  }

  if (done && readyLines.length === 0) {
    throw new Error("cannot format release tracker with done: true and no ready platforms");
  }

  const lines = [`version: ${JSON.stringify(version)}`];
  if (readyLines.length === 0) {
    lines.push("platforms: {}");
  } else {
    lines.push("platforms: {");
    lines.push(...readyLines);
    lines.push("}");
  }
  lines.push(`done: ${done ? "true" : "false"}`);
  return `${lines.join("\n")}\n`;
}

function assertProductExists(product, productsAtPath = DEFAULT_PRODUCTS_AT) {
  if (typeof product !== "string" || product.trim().length === 0) {
    throw new Error("product id is required");
  }
  const catalog = loadProductsAtom(productsAtPath);
  if (!catalog.byId.has(product)) {
    throw new Error(
      `unknown product '${product}' (not found in ${productsAtPath})`,
    );
  }
  return product;
}

function trackerFilePath(product, releasesDir = DEFAULT_RELEASES_DIR) {
  return join(resolve(releasesDir), `${product}.at`);
}

function readTrackerOptional(product, releasesDir = DEFAULT_RELEASES_DIR) {
  const filePath = trackerFilePath(product, releasesDir);
  if (!existsSync(filePath)) return { filePath, tracker: null };
  const tracker = parseReleaseTrackerAtom(readFileSync(filePath, "utf8"));
  return { filePath, tracker };
}

function writeTracker(filePath, tracker) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, formatReleaseTrackerAtom(tracker), "utf8");
}

function commitsMatch(a, b) {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  return left.startsWith(right) || right.startsWith(left);
}

export function loadReleaseTracker({
  product,
  releasesDir = DEFAULT_RELEASES_DIR,
  productsAtPath = DEFAULT_PRODUCTS_AT,
}) {
  assertProductExists(product, productsAtPath);
  const { filePath, tracker } = readTrackerOptional(product, releasesDir);
  if (!tracker) {
    throw new Error(`release tracker not found for '${product}': ${filePath}`);
  }
  return { product, filePath, ...tracker };
}

export function markPlatformReady({
  product,
  version,
  platform,
  commit,
  releasesDir = DEFAULT_RELEASES_DIR,
  productsAtPath = DEFAULT_PRODUCTS_AT,
  force = false,
}) {
  assertProductExists(product, productsAtPath);
  const normVersion = normalizeVersion(version);
  const canonPlat = normalizePlatformKey(platform);
  const shortCommit = shortenCommit(normalizeCommit(commit));

  const { filePath, tracker: existing } = readTrackerOptional(product, releasesDir);
  let nextPlatforms = {};
  if (existing && existing.version === normVersion) {
    if (existing.done && !force) {
      throw new Error(
        `release tracker for ${product}@${normVersion} is already marked done: true (use --force to override)`,
      );
    }
    nextPlatforms = { ...existing.platforms };
  }

  nextPlatforms[canonPlat] = {
    ready: true,
    ...(shortCommit ? { commit: shortCommit } : {}),
  };

  const next = {
    version: normVersion,
    tag: `v${normVersion}`,
    platforms: nextPlatforms,
    done: false,
  };
  writeTracker(filePath, next);
  return { product, filePath, ...next };
}

export function checkReleaseReadiness({
  product,
  version,
  platforms,
  commit,
  allowCommitDrift = false,
  allowDone = false,
  releasesDir = DEFAULT_RELEASES_DIR,
  productsAtPath = DEFAULT_PRODUCTS_AT,
}) {
  const loaded = loadReleaseTracker({ product, releasesDir, productsAtPath });
  if (version !== undefined && version !== null && version !== "") {
    const expectedVer = normalizeVersion(version);
    if (loaded.version !== expectedVer) {
      throw new Error(
        `release tracker version mismatch for '${product}': tracker has '${loaded.version}', requested '${expectedVer}'`,
      );
    }
  }
  if (loaded.done && !allowDone) {
    throw new Error(
      `release tracker for ${product}@${loaded.version} is already marked done: true`,
    );
  }

  const checkedPlatforms = Array.isArray(platforms) && platforms.length > 0
    ? platforms.map((p) => normalizePlatformKey(p))
    : Object.entries(loaded.platforms)
        .filter(([, entry]) => entry.ready === true)
        .map(([key]) => key);

  if (checkedPlatforms.length === 0) {
    throw new Error(`release tracker for ${product}@${loaded.version} has no ready platforms`);
  }

  const missing = [];
  for (const key of checkedPlatforms) {
    if (loaded.platforms[key]?.ready !== true) {
      missing.push(key);
    }
  }
  if (missing.length > 0) {
    throw new Error(
      `release tracker for ${product}@${loaded.version} is missing ready status for: ${missing.join(", ")}`,
    );
  }

  const commitDrift = [];
  if (commit !== undefined && commit !== null && commit !== "") {
    const targetCommit = normalizeCommit(commit, "target commit");
    for (const key of checkedPlatforms) {
      const recorded = loaded.platforms[key]?.commit;
      if (recorded && !commitsMatch(targetCommit, recorded)) {
        commitDrift.push({ platform: key, recorded, target: shortenCommit(targetCommit) });
      }
    }
    if (commitDrift.length > 0 && !allowCommitDrift) {
      const detail = commitDrift
        .map((d) => `${d.platform} recorded=${d.recorded} vs target=${d.target}`)
        .join(", ");
      throw new Error(
        `release tracker commit drift for ${product}@${loaded.version}: ${detail}`,
      );
    }
  }

  return {
    ok: true,
    product,
    filePath: loaded.filePath,
    version: loaded.version,
    tag: loaded.tag,
    platforms: checkedPlatforms,
    done: loaded.done,
    commitDrift,
  };
}

export function markReleaseDone({
  product,
  version,
  platforms,
  commit,
  releasesDir = DEFAULT_RELEASES_DIR,
  productsAtPath = DEFAULT_PRODUCTS_AT,
}) {
  assertProductExists(product, productsAtPath);
  const normVersion = normalizeVersion(version);
  const shortCommit = shortenCommit(normalizeCommit(commit));
  const { filePath, tracker: existing } = readTrackerOptional(product, releasesDir);

  const nextPlatforms = existing && existing.version === normVersion
    ? { ...existing.platforms }
    : {};

  if (Array.isArray(platforms) && platforms.length > 0) {
    for (const rawPlat of platforms) {
      const key = normalizePlatformKey(rawPlat);
      const prevCommit = nextPlatforms[key]?.commit;
      const finalCommit = shortCommit ?? prevCommit;
      nextPlatforms[key] = {
        ready: true,
        ...(finalCommit ? { commit: finalCommit } : {}),
      };
    }
  }

  const readyCount = Object.values(nextPlatforms).filter((p) => p.ready === true).length;
  if (readyCount === 0) {
    throw new Error(
      `cannot mark ${product}@${normVersion} done: no ready platforms recorded or supplied`,
    );
  }

  const next = {
    version: normVersion,
    tag: `v${normVersion}`,
    platforms: nextPlatforms,
    done: true,
  };
  writeTracker(filePath, next);
  return { product, filePath, ...next };
}

export function listReleaseTrackers({
  releasesDir = DEFAULT_RELEASES_DIR,
  productsAtPath = DEFAULT_PRODUCTS_AT,
} = {}) {
  const dir = resolve(releasesDir);
  if (!existsSync(dir)) return [];
  const files = readdirSync(dir)
    .filter((n) => n.endsWith(".at"))
    .sort();
  return files.map((fileName) => {
    const product = fileName.slice(0, -3);
    assertProductExists(product, productsAtPath);
    const filePath = join(dir, fileName);
    const tracker = parseReleaseTrackerAtom(readFileSync(filePath, "utf8"));
    return { product, filePath, ...tracker };
  });
}

function detectGitShortCommit(repoDir) {
  const absDir = resolve(repoDir);
  const res = spawnSync("git", ["-C", absDir, "rev-parse", "--short=12", "HEAD"], {
    encoding: "utf8",
  });
  if (res.status !== 0 || !res.stdout) {
    throw new Error(`failed to detect git HEAD commit in ${absDir}: ${(res.stderr || "").trim()}`);
  }
  return res.stdout.trim().toLowerCase();
}

function parseCsvList(raw) {
  if (!raw) return undefined;
  return raw.split(",").map((s) => s.trim()).filter(Boolean);
}

function formatStatusTable(items) {
  if (items.length === 0) return "No release trackers found.\n";
  const lines = [];
  for (const item of items) {
    const readyList = CANONICAL_PLATFORMS
      .filter((k) => item.platforms[k]?.ready === true)
      .map((k) => (item.platforms[k].commit ? `${k}@${item.platforms[k].commit}` : k));
    const state = item.done ? "done" : "pending";
    lines.push(`${item.product}  ${item.tag}  [${state}]  ${readyList.join(", ") || "(none)"}`);
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  const cmd = process.argv[2];
  const rest = process.argv.slice(3);

  if (cmd === "mark-ready") {
    const { values } = parseArgs({
      args: rest,
      options: {
        product: { type: "string" },
        version: { type: "string" },
        platform: { type: "string" },
        commit: { type: "string" },
        "repo-dir": { type: "string" },
        "releases-dir": { type: "string" },
        "products-at": { type: "string" },
        force: { type: "boolean" },
      },
    });
    if (!values.product || !values.version || !values.platform) {
      throw new Error("usage: release-tracker.mjs mark-ready --product <id> --version <ver> --platform <plat> [--commit <sha>] [--repo-dir <dir>] [--force]");
    }
    const commit = values.commit ?? detectGitShortCommit(values["repo-dir"] ?? resolve(repoRoot, "..", values.product));
    const result = markPlatformReady({
      product: values.product,
      version: values.version,
      platform: values.platform,
      commit,
      releasesDir: values["releases-dir"] ?? DEFAULT_RELEASES_DIR,
      productsAtPath: values["products-at"] ?? DEFAULT_PRODUCTS_AT,
      force: Boolean(values.force),
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (cmd === "check") {
    const { values } = parseArgs({
      args: rest,
      options: {
        product: { type: "string" },
        version: { type: "string" },
        platforms: { type: "string" },
        commit: { type: "string" },
        "allow-commit-drift": { type: "boolean" },
        "allow-done": { type: "boolean" },
        "releases-dir": { type: "string" },
        "products-at": { type: "string" },
      },
    });
    if (!values.product) {
      throw new Error("usage: release-tracker.mjs check --product <id> [--version <ver>] [--platforms <csv>] [--commit <sha>] [--allow-commit-drift] [--allow-done]");
    }
    const result = checkReleaseReadiness({
      product: values.product,
      version: values.version,
      platforms: parseCsvList(values.platforms),
      commit: values.commit,
      allowCommitDrift: Boolean(values["allow-commit-drift"]),
      allowDone: Boolean(values["allow-done"]),
      releasesDir: values["releases-dir"] ?? DEFAULT_RELEASES_DIR,
      productsAtPath: values["products-at"] ?? DEFAULT_PRODUCTS_AT,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (cmd === "mark-done") {
    const { values } = parseArgs({
      args: rest,
      options: {
        product: { type: "string" },
        version: { type: "string" },
        platforms: { type: "string" },
        commit: { type: "string" },
        "releases-dir": { type: "string" },
        "products-at": { type: "string" },
      },
    });
    if (!values.product || !values.version) {
      throw new Error("usage: release-tracker.mjs mark-done --product <id> --version <ver> [--platforms <csv>] [--commit <sha>]");
    }
    const result = markReleaseDone({
      product: values.product,
      version: values.version,
      platforms: parseCsvList(values.platforms),
      commit: values.commit,
      releasesDir: values["releases-dir"] ?? DEFAULT_RELEASES_DIR,
      productsAtPath: values["products-at"] ?? DEFAULT_PRODUCTS_AT,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (cmd === "show") {
    const { values } = parseArgs({
      args: rest,
      options: {
        product: { type: "string" },
        "releases-dir": { type: "string" },
        "products-at": { type: "string" },
        json: { type: "boolean" },
      },
    });
    if (!values.product) {
      throw new Error("usage: release-tracker.mjs show --product <id> [--json]");
    }
    const loaded = loadReleaseTracker({
      product: values.product,
      releasesDir: values["releases-dir"] ?? DEFAULT_RELEASES_DIR,
      productsAtPath: values["products-at"] ?? DEFAULT_PRODUCTS_AT,
    });
    if (values.json) {
      process.stdout.write(`${JSON.stringify(loaded, null, 2)}\n`);
    } else {
      process.stdout.write(formatReleaseTrackerAtom(loaded));
    }
    return;
  }

  if (cmd === "status" || cmd === "list") {
    const { values } = parseArgs({
      args: rest,
      options: {
        "releases-dir": { type: "string" },
        "products-at": { type: "string" },
        json: { type: "boolean" },
      },
    });
    const items = listReleaseTrackers({
      releasesDir: values["releases-dir"] ?? DEFAULT_RELEASES_DIR,
      productsAtPath: values["products-at"] ?? DEFAULT_PRODUCTS_AT,
    });
    if (values.json) {
      process.stdout.write(`${JSON.stringify(items, null, 2)}\n`);
    } else {
      process.stdout.write(formatStatusTable(items));
    }
    return;
  }

  throw new Error(
    "usage: node scripts/release-tracker.mjs <mark-ready|check|mark-done|show|status|list> [options]",
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((err) => {
    process.stderr.write(`release-tracker failed: ${err.message}\n`);
    process.exitCode = 1;
  });
}
