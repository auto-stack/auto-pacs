// Zero-dependency Atom (.at) metadata parser for AutoPacs catalogs and app pac.at files.
// Node.js and Bun compatible (uses only node:* built-ins).

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const DELIVERIES = new Set(["user-zip", "system-installer"]);

function stripComments(line) {
  let inString = false;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "#") {
      return line.slice(0, i);
    } else if (ch === "/" && line[i + 1] === "/") {
      return line.slice(0, i);
    }
  }
  return line;
}

function unquoteString(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return raw.slice(1, -1);
  }
}

function splitTopLevelCommas(text) {
  const parts = [];
  let inString = false;
  let escaped = false;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === ",") {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = text.slice(start).trim();
  if (tail.length > 0) parts.push(tail);
  return parts;
}

function parseAtomValue(raw) {
  const value = raw.trim();
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    return unquoteString(value);
  }
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return splitTopLevelCommas(inner).map((item) => parseAtomValue(item));
  }
  if (value === "true" || value === "on") return true;
  if (value === "false" || value === "off") return false;
  if (/^-?\d+$/u.test(value)) return Number(value);
  return value;
}

function countBracesOutsideStrings(line) {
  let delta = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") delta += 1;
    else if (ch === "}") delta -= 1;
  }
  return delta;
}

/**
 * Parse a flat/one-level-block Atom (.at) configuration file into:
 * `{ props: Record<string, any>, blocks: Array<{ kind, name, props }> }`.
 */
export function parseAtom(text) {
  const props = {};
  const blocks = [];
  let active = null;
  let skipDepth = 0;

  for (const rawLine of String(text).split(/\r?\n/u)) {
    const line = stripComments(rawLine).trim();
    if (!line) continue;

    if (skipDepth > 0) {
      skipDepth += countBracesOutsideStrings(line);
      if (skipDepth < 0) skipDepth = 0;
      continue;
    }

    if (active) {
      if (line === "}") {
        blocks.push(active);
        active = null;
        continue;
      }
      const braceDelta = countBracesOutsideStrings(line);
      if (braceDelta > 0) {
        skipDepth += braceDelta;
        continue;
      }
      const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$/u.exec(line);
      if (kv) {
        active.props[kv[1]] = parseAtomValue(kv[2]);
      }
      continue;
    }

    // Named or unnamed top-level block: `product "auto-edit" {`, `dep themes {`, `pacs {`
    const namedQuoted = /^([A-Za-z_][A-Za-z0-9_]*)\s+"([^"]+)"\s*\{\s*$/u.exec(line);
    if (namedQuoted) {
      active = { kind: namedQuoted[1], name: namedQuoted[2], props: {} };
      continue;
    }
    const namedBare = /^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z0-9_.-]+)\s*\{\s*$/u.exec(line);
    if (namedBare) {
      active = { kind: namedBare[1], name: namedBare[2], props: {} };
      continue;
    }
    const unnamed = /^([A-Za-z_][A-Za-z0-9_]*)\s*\{\s*$/u.exec(line);
    if (unnamed) {
      active = { kind: unnamed[1], name: null, props: {} };
      continue;
    }

    // Top-level object literal map (e.g. `npm_deps: { ... }`) — skip safely
    const mapKv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*\{/u.exec(line);
    if (mapKv) {
      const delta = countBracesOutsideStrings(line);
      if (delta > 0) skipDepth += delta;
      continue;
    }

    const kv = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$/u.exec(line);
    if (kv) {
      props[kv[1]] = parseAtomValue(kv[2]);
    }
  }

  if (active) {
    throw new Error(`unclosed Atom block: ${active.kind}${active.name ? ` "${active.name}"` : ""}`);
  }
  return { props, blocks };
}

function validateSlug(value, label) {
  if (typeof value !== "string" || !SLUG_RE.test(value)) {
    throw new Error(`invalid ${label}: ${String(value)}`);
  }
  return value;
}

function validateKeywords(value, label) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || item.trim().length === 0)) {
    throw new Error(`${label} must be an array of non-empty strings`);
  }
  return value;
}

/**
 * Load and validate `catalog/products.at` (schema `auto-pacs-products/2`).
 */
export function loadProductsAtom(filePath = join(repoRoot, "catalog", "products.at")) {
  const fullPath = resolve(filePath);
  const parsed = parseAtom(readFileSync(fullPath, "utf8"));
  if (parsed.props.schema !== "auto-pacs-products/2") {
    throw new Error(`products.at schema must be auto-pacs-products/2, got: ${String(parsed.props.schema)}`);
  }
  const products = [];
  const byId = new Map();
  const approvedRepositories = {};

  for (const block of parsed.blocks) {
    if (block.kind !== "product") continue;
    const id = validateSlug(block.name, "product id");
    if (byId.has(id)) {
      throw new Error(`duplicate product id in products.at: ${id}`);
    }
    const p = block.props;
    if (typeof p.title !== "string" || p.title.trim().length === 0) {
      throw new Error(`product ${id} is missing non-empty title`);
    }
    if (!DELIVERIES.has(p.delivery)) {
      throw new Error(`product ${id} has unsupported delivery: ${String(p.delivery)}`);
    }
    if (p.icon !== undefined) validateSlug(p.icon, `product ${id} icon`);
    if (p.category !== undefined) validateSlug(p.category, `product ${id} category`);
    if (p.title_zh !== undefined && (typeof p.title_zh !== "string" || p.title_zh.trim().length === 0)) {
      throw new Error(`product ${id} title_zh must be a non-empty string`);
    }
    const keywords = validateKeywords(p.keywords, `product ${id} keywords`);
    const entry = {
      id,
      title: p.title,
      ...(typeof p.title_zh === "string" ? { title_zh: p.title_zh } : {}),
      ...(typeof p.summary === "string" ? { summary: p.summary } : {}),
      delivery: p.delivery,
      ...(typeof p.repository === "string" ? { repository: p.repository } : {}),
      ...(typeof p.category === "string" ? { category: p.category } : {}),
      ...(typeof p.icon === "string" ? { icon: p.icon } : {}),
      ...(typeof p.icon_file === "string" ? { icon_file: p.icon_file } : {}),
      ...(keywords ? { keywords } : {}),
    };
    products.push(entry);
    byId.set(id, entry);
    if (entry.repository) approvedRepositories[id] = entry.repository;
  }

  return {
    schema: "auto-pacs-products/2",
    products,
    byId,
    v1Products: {
      schema: "auto-pacs-products/1",
      products: products.map(({ id, title, delivery }) => ({ id, title, delivery })),
    },
    approvedRepositories,
  };
}

export function loadDefaultProductsMap(filePath = join(repoRoot, "catalog", "products.at")) {
  if (!existsSync(filePath)) return new Map();
  return loadProductsAtom(filePath).byId;
}

/**
 * Load packaging metadata from an application's `pac.at` file plus build-time overrides.
 */
export function loadAppPacAtom(pacPath, overrides = {}) {
  const fullPath = resolve(pacPath);
  const parsed = parseAtom(readFileSync(fullPath, "utf8"));
  const pacsBlock = parsed.blocks.find((b) => b.kind === "pacs" && b.name === null)?.props ?? {};
  const top = parsed.props;

  const id = pacsBlock.id ?? top.name;
  validateSlug(id, "pac.at package id");
  const title = pacsBlock.title ?? top.title ?? id;
  const title_zh = pacsBlock.title_zh ?? top.title_zh;
  const summary = pacsBlock.summary ?? top.description ?? title;
  const version = overrides.version ?? top.version;
  if (typeof version !== "string" || version.trim().length === 0) {
    throw new Error(`pac.at ${fullPath} is missing version`);
  }
  const repository_url = overrides.repository_url ?? pacsBlock.repository;
  const icon = pacsBlock.icon ?? top.icon;
  const category = pacsBlock.category ?? top.category;
  const release_notes = overrides.release_notes ?? pacsBlock.release_notes ?? top.release_notes;
  const keywords = validateKeywords(pacsBlock.keywords, `pac.at ${id} keywords`);
  if (icon !== undefined) validateSlug(icon, `pac.at ${id} icon`);
  if (category !== undefined) validateSlug(category, `pac.at ${id} category`);
  if (release_notes !== undefined) {
    if (typeof release_notes !== "string" || release_notes.trim().length === 0) {
      throw new Error(`pac.at ${id} release_notes must be a non-empty string`);
    }
    if (Buffer.byteLength(release_notes, "utf8") > 2000) {
      throw new Error(`pac.at ${id} release_notes exceeds 2000 bytes`);
    }
  }

  const meta = {
    id,
    title,
    summary,
    version,
    ...(overrides.os ? { os: overrides.os } : {}),
    ...(overrides.arch ? { arch: overrides.arch } : {}),
    ...(overrides.source_commit ? { source_commit: overrides.source_commit } : {}),
    ...(repository_url ? { repository_url } : {}),
    ...(overrides.tag ? { tag: overrides.tag } : {}),
    ...(overrides.entrypoint ? { entrypoint: overrides.entrypoint } : {}),
    runtime_requirements: overrides.runtime_requirements ?? [],
    ...(typeof title_zh === "string" && title_zh.trim().length > 0 ? { title_zh } : {}),
    ...(typeof icon === "string" ? { icon } : {}),
    ...(typeof category === "string" ? { category } : {}),
    ...(typeof release_notes === "string" ? { release_notes } : {}),
    ...(keywords && keywords.length > 0 ? { keywords } : {}),
  };
  return meta;
}

function main() {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "verify-products") {
    const loaded = loadProductsAtom(arg ?? join(repoRoot, "catalog", "products.at"));
    process.stdout.write(`${JSON.stringify({ schema: loaded.schema, count: loaded.products.length, ids: loaded.products.map((p) => p.id) })}\n`);
    return;
  }
  if (cmd === "inspect-pac" && arg) {
    process.stdout.write(`${JSON.stringify(loadAppPacAtom(arg), null, 2)}\n`);
    return;
  }
  throw new Error("usage: node scripts/atom-metadata.mjs <verify-products [path] | inspect-pac <pac.at>>");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`atom-metadata failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
