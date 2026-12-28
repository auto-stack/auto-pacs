import { assertNativeDesktopFiles } from "./native-desktop.mjs";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { loadAppPacAtom, loadProductsAtom } from "./atom-metadata.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_FULL = "payload/resources/release-manifest.json";
const MAX_ENTRIES = 10_000;
const MAX_MANIFEST_BYTES = 4_194_304;

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function sha256Buffer(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function digestFile(filePath) {
  const hash = createHash("sha256");
  const fd = openSync(filePath, "r");
  const buf = Buffer.allocUnsafe(65536);
  let bytes = 0;
  try {
    while (true) {
      const read = readSync(fd, buf, 0, buf.length, null);
      if (read <= 0) break;
      hash.update(read === buf.length ? buf : buf.subarray(0, read));
      bytes += read;
    }
  } finally {
    closeSync(fd);
  }
  return { bytes, sha256: hash.digest("hex") };
}

function isSameOrChild(child, parent) {
  const rel = relative(resolve(parent), resolve(child));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function enumerateInputFiles(rootFull) {
  const results = [];
  const stack = [rootFull];
  while (stack.length > 0) {
    const current = stack.pop();
    let names;
    try {
      names = readdirSync(current);
    } catch (error) {
      throw new Error(`input-files: cannot enumerate directory ${current}: ${error.message}`, { cause: error });
    }
    for (const name of names) {
      const entryPath = join(current, name);
      let stat;
      try {
        stat = lstatSync(entryPath);
      } catch (error) {
        throw new Error(`input-files: failed to inspect ${entryPath}: ${error.message}`, { cause: error });
      }
      if (stat.isSymbolicLink()) {
        throw new Error(`input-files: symlink is not allowed in input: ${entryPath}`);
      }
      if (stat.isDirectory()) {
        stack.push(entryPath);
      } else if (stat.isFile()) {
        const rel = relative(rootFull, entryPath).split(sep).join("/");
        const digest = digestFile(entryPath);
        const exec = process.platform !== "win32" && (stat.mode & 0o111) !== 0;
        results.push({ path: rel, bytes: digest.bytes, sha256: digest.sha256, exec });
      } else {
        throw new Error(`input-files: unsupported filesystem entry in input: ${entryPath}`);
      }
    }
  }
  return results;
}

function invokePackager(packagerExe, args, stage, cwd) {
  const opts = {
    encoding: "utf8",
    ...(cwd ? { cwd } : {}),
    ...(process.platform !== "win32" ? { argv0: "pacs-packager" } : {}),
  };
  const res = spawnSync(packagerExe, args, opts);
  if (res.error) {
    throw new Error(`${stage} failed: could not execute packager: ${res.error.message}`);
  }
  const combined = `${res.stdout ?? ""}${res.stderr ? `\n${res.stderr}` : ""}`;
  if (combined.trim() !== "value:0") {
    const detail = combined.replace(/\s*value:\d+\s*$/u, "").trim();
    throw new Error(`${stage} failed: ${detail || `exit ${res.status}`}`);
  }
}

function createZipArchiveWithMap(entries) {
  const locals = [];
  const centrals = [];
  const filemapEntries = [];
  let localOffset = 0;
  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, "utf8");
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data);
    const crc = crc32(raw);
    const sha256 = sha256Buffer(raw);
    const compressed = deflateRawSync(raw, { level: 6 });
    const method = 8;
    const isUnix = typeof entry.unixMode === "number";
    const versionMadeBy = isUnix ? (3 << 8) | 20 : 20;
    const externalAttr = isUnix ? ((entry.unixMode << 16) >>> 0) : 0;
    const dataOffset = localOffset + 30 + nameBytes.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    locals.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(versionMadeBy, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(externalAttr, 38);
    central.writeUInt32LE(localOffset, 42);
    centrals.push(central, nameBytes);
    filemapEntries.push({
      path: entry.name,
      data_offset: dataOffset,
      compressed_size: compressed.length,
      uncompressed_size: raw.length,
      method,
      crc32: crc,
      sha256,
      ...(isUnix ? { unix_mode: entry.unixMode } : {}),
    });
    localOffset += 30 + nameBytes.length + compressed.length;
  }
  const cd = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(localOffset, 16);
  eocd.writeUInt16LE(0, 20);
  filemapEntries.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { buffer: Buffer.concat([...locals, cd, eocd]), filemapEntries };
}

function createZipArchive(entries) {
  return createZipArchiveWithMap(entries).buffer;
}

function extractZipEntryBytes(zipPath, targetEntryName) {
  const buffer = readFileSync(zipPath);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65558); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error(`cannot read ZIP archive ${zipPath}: EOCD not found`);
  const count = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`invalid central directory header in ${zipPath}`);
    }
    const method = buffer.readUInt16LE(offset + 10);
    const headerCrc = buffer.readUInt32LE(offset + 16);
    const compSize = buffer.readUInt32LE(offset + 20);
    const uncompSize = buffer.readUInt32LE(offset + 24);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    offset += 46 + nameLen + extraLen + commentLen;
    if (name !== targetEntryName) continue;
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const compressed = buffer.subarray(dataStart, dataStart + compSize);
    const data = method === 8 ? inflateRawSync(compressed) : method === 0 ? Buffer.from(compressed) : null;
    if (!data) throw new Error(`unsupported ZIP compression method ${method} for ${name}`);
    if (data.byteLength !== uncompSize || crc32(data) !== headerCrc) {
      throw new Error(`ZIP integrity mismatch while reading ${name} from ${zipPath}`);
    }
    return data;
  }
  throw new Error(`entry ${targetEntryName} not found in ${zipPath}`);
}

function resolveZstdExe() {
  return existsSync("/usr/bin/zstd") ? "/usr/bin/zstd" : "zstd";
}

function buildBinaryPatchIfSmaller({
  patchFromDir,
  plan,
  inputFull,
  filemapEntries,
  stageRoot,
  stageOut,
  zipName,
}) {
  const oldDir = resolve(patchFromDir);
  const oldArtPath = join(oldDir, "artifact.json");
  if (!existsSync(oldArtPath)) {
    throw new Error(`patch-from-dir: missing artifact.json in ${oldDir}`);
  }
  const oldArt = JSON.parse(readFileSync(oldArtPath, "utf8"));
  if (oldArt.id !== plan.id || oldArt.os !== plan.os || oldArt.arch !== plan.arch) {
    throw new Error(`patch-from-dir: artifact identity mismatch (${oldArt.id} ${oldArt.os}/${oldArt.arch})`);
  }
  if (oldArt.version === plan.version) {
    return null;
  }
  const oldZipName = String(oldArt.url).slice(String(oldArt.url).lastIndexOf("/") + 1);
  const oldZipPath = join(oldDir, oldZipName);
  if (!existsSync(oldZipPath)) {
    throw new Error(`patch-from-dir: missing previous ZIP ${oldZipPath}`);
  }
  const oldEntryBytes = extractZipEntryBytes(oldZipPath, String(oldArt.entrypoint));
  const oldEntrySha = sha256Buffer(oldEntryBytes);

  const newEntryRel = String(plan.entrypoint).slice(8);
  const newEntryFull = join(inputFull, ...newEntryRel.split("/"));
  const newEntryBytes = readFileSync(newEntryFull);
  const newEntrySha = sha256Buffer(newEntryBytes);
  const fmEntry = filemapEntries.find((e) => e.path === plan.entrypoint);
  const newCompressedSize = fmEntry ? fmEntry.compressed_size : deflateRawSync(newEntryBytes, { level: 6 }).length;

  const oldBinPath = join(stageRoot, "patch-old.bin");
  const patchFileName = `${zipName.replace(/\.zip$/u, "")}-from-${oldArt.version}.zstpatch`;
  const patchOutPath = join(stageOut, patchFileName);
  const verifyOutPath = join(stageRoot, "patch-restored.bin");
  writeFileSync(oldBinPath, oldEntryBytes);

  const zstdExe = resolveZstdExe();
  const enc = spawnSync(
    zstdExe,
    [`--patch-from=${oldBinPath}`, "-19", "--long=27", newEntryFull, "-o", patchOutPath, "--force", "--quiet"],
    { encoding: "utf8" },
  );
  if (enc.error || enc.status !== 0) {
    if (existsSync(patchOutPath)) rmSync(patchOutPath, { force: true });
    throw new Error(`zstd patch encode failed: ${enc.error?.message || enc.stderr || enc.status}`);
  }

  // Round-trip verify reconstructed bytes match the new entrypoint strictly.
  const dec = spawnSync(
    zstdExe,
    ["-d", `--patch-from=${oldBinPath}`, patchOutPath, "-o", verifyOutPath, "--force", "--quiet"],
    { encoding: "utf8" },
  );
  if (dec.error || dec.status !== 0) {
    rmSync(patchOutPath, { force: true });
    throw new Error(`zstd patch round-trip verify failed: ${dec.error?.message || dec.stderr || dec.status}`);
  }
  const restored = readFileSync(verifyOutPath);
  if (restored.byteLength !== newEntryBytes.byteLength || sha256Buffer(restored) !== newEntrySha) {
    rmSync(patchOutPath, { force: true });
    throw new Error("zstd patch round-trip checksum mismatch");
  }

  const patchBuf = readFileSync(patchOutPath);
  if (patchBuf.byteLength >= newCompressedSize) {
    rmSync(patchOutPath, { force: true });
    return null;
  }
  const baseDirUrl = String(plan.url).slice(0, String(plan.url).lastIndexOf("/") + 1);
  return {
    filename: patchFileName,
    record: {
      from_version: String(oldArt.version),
      from_sha256: oldEntrySha,
      target_path: String(plan.entrypoint),
      target_sha256: newEntrySha,
      target_bytes: newEntryBytes.byteLength,
      url: `${baseDirUrl}${patchFileName}`,
      bytes: patchBuf.byteLength,
      sha256: sha256Buffer(patchBuf),
    },
  };
}

function readAndVerifyZip(zipPath) {
  const buffer = readFileSync(zipPath);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65558); i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("cannot read ZIP archive: EOCD not found");
  const count = buffer.readUInt16LE(eocd + 10);
  if (count > MAX_ENTRIES) throw new Error(`archive contains too many entries: ${count}`);
  let offset = buffer.readUInt32LE(eocd + 16);
  const dirs = [];
  const files = [];
  let manifestData = null;

  for (let i = 0; i < count; i += 1) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error("cannot read ZIP archive: invalid central directory header");
    }
    const method = buffer.readUInt16LE(offset + 10);
    const headerCrc = buffer.readUInt32LE(offset + 16);
    const compSize = buffer.readUInt32LE(offset + 20);
    const uncompSize = buffer.readUInt32LE(offset + 24);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    offset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/")) {
      dirs.push({ path: name });
      continue;
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`cannot read ZIP archive: invalid local header for ${name}`);
    }
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compSize > buffer.length) {
      throw new Error(`cannot read ZIP archive: truncated entry data for ${name}`);
    }
    const compressed = buffer.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 8) {
      data = inflateRawSync(compressed);
    } else if (method === 0) {
      data = Buffer.from(compressed);
    } else {
      throw new Error(`unsupported ZIP compression method ${method} for ${name}`);
    }
    if (data.byteLength !== uncompSize) {
      throw new Error(`ZIP entry uncompressed size mismatch: ${name}`);
    }
    const computedCrc = crc32(data);
    if (computedCrc !== headerCrc) {
      throw new Error(
        `ZIP entry CRC32 checksum mismatch for ${name}: computed ${computedCrc.toString(16).padStart(8, "0")}, header ${headerCrc.toString(16).padStart(8, "0")}`,
      );
    }
    if (name === MANIFEST_FULL) {
      if (data.byteLength > MAX_MANIFEST_BYTES) {
        throw new Error("release manifest exceeds 4 MiB size limit");
      }
      manifestData = data;
    }
    files.push({ path: name, bytes: data.byteLength, sha256: sha256Buffer(data) });
  }
  return { dirs, files, manifestData };
}

function assertBundleValid(packagerExe, bundleDir, metaPath, prodPath, apprPath, workDir) {
  let zipName;
  let art;
  try {
    if (!existsSync(bundleDir) || !lstatSync(bundleDir).isDirectory()) {
      throw new Error(`output directory does not exist: ${bundleDir}`);
    }
    const artPath = join(bundleDir, "artifact.json");
    if (!existsSync(artPath)) {
      throw new Error(`missing artifact.json in ${bundleDir}`);
    }
    const artStageCopy = join(workDir, "check-artifact.json");
    writeFileSync(artStageCopy, readFileSync(artPath, "utf8"), "utf8");
    invokePackager(
      packagerExe,
      ["check-outer", relative(workDir, metaPath), relative(workDir, prodPath), relative(workDir, apprPath), "check-artifact.json"],
      "check-outer",
      workDir,
    );
    const meta = JSON.parse(readFileSync(metaPath, "utf8"));
    art = JSON.parse(readFileSync(artPath, "utf8"));
    const targetOs = art.os ?? meta.os ?? "windows";
    const targetArch = art.arch ?? meta.arch ?? "x86_64";
    zipName = `${meta.id}-${meta.version}-${targetOs}-${targetArch}-${meta.source_commit.slice(0, 12)}.zip`;
    const shaName = `${zipName}.sha256`;
    const filemapName = `${zipName}.filemap.json`;
    const hasFilemapUrl = Object.hasOwn(art, "filemap_url");
    const hasFilemapSha = Object.hasOwn(art, "filemap_sha256");
    if (hasFilemapUrl !== hasFilemapSha) {
      throw new Error("artifact filemap_url and filemap_sha256 must appear together");
    }
    const expectFilemap = hasFilemapUrl && hasFilemapSha;
    const baseDirUrl = String(art.url).slice(0, String(art.url).lastIndexOf("/") + 1);
    const patchList = Array.isArray(art.patches) ? art.patches : [];
    const patchNames = patchList.map((p) => {
      if (!p || typeof p.url !== "string" || !p.url.startsWith(baseDirUrl) || !p.url.endsWith(".zstpatch")) {
        throw new Error(`invalid patch url in artifact.json: ${p?.url}`);
      }
      return p.url.slice(baseDirUrl.length);
    });

    const names = readdirSync(bundleDir);
    for (const name of names) {
      if (lstatSync(join(bundleDir, name)).isDirectory()) {
        throw new Error(`unexpected subdirectory in output: ${join(bundleDir, name)}`);
      }
    }
    const required = [
      zipName,
      shaName,
      ...(expectFilemap ? [filemapName] : []),
      ...patchNames,
      "artifact.json",
    ];
    for (const reqName of required) {
      if (!names.includes(reqName)) {
        throw new Error(`missing expected output file: ${reqName}`);
      }
    }
    if (names.length !== required.length) {
      throw new Error(
        `output directory must contain exactly ${required.join(", ")} (found ${names.length} entries)`,
      );
    }

    const zipPath = join(bundleDir, zipName);
    const digest = digestFile(zipPath);
    if (Number(art.bytes) !== digest.bytes) {
      throw new Error(`outer artifact bytes mismatch for ${zipName}: artifact declares ${art.bytes}, archive has ${digest.bytes}`);
    }
    if (art.sha256 !== digest.sha256) {
      throw new Error(`outer artifact sha256 mismatch for ${zipName}`);
    }
    const shaText = readFileSync(join(bundleDir, shaName), "utf8").trim();
    if (!/^[0-9a-f]{64}$/u.test(shaText) || shaText !== digest.sha256) {
      throw new Error(`outer .zip.sha256 content does not match archive SHA-256 (${shaName})`);
    }

    if (expectFilemap) {
      if (art.filemap_url !== `${art.url}.filemap.json`) {
        throw new Error(`artifact filemap_url must equal ${art.url}.filemap.json`);
      }
      const fmBuf = readFileSync(join(bundleDir, filemapName));
      const fmSha = sha256Buffer(fmBuf);
      if (art.filemap_sha256 !== fmSha) {
        throw new Error(`outer .zip.filemap.json SHA-256 mismatch (${filemapName})`);
      }
      const fm = JSON.parse(fmBuf.toString("utf8"));
      if (
        fm.schema !== "auto-pacs-filemap/1" ||
        fm.zip_name !== zipName ||
        fm.zip_bytes !== digest.bytes ||
        fm.zip_sha256 !== digest.sha256 ||
        !Array.isArray(fm.entries)
      ) {
        throw new Error(`invalid filemap header in ${filemapName}`);
      }
      const zipBuf = readFileSync(zipPath);
      for (const e of fm.entries) {
        const start = Number(e.data_offset);
        const compLen = Number(e.compressed_size);
        const uncompLen = Number(e.uncompressed_size);
        if (!Number.isInteger(start) || !Number.isInteger(compLen) || start < 0 || compLen < 0 || start + compLen > zipBuf.length) {
          throw new Error(`filemap byte range out of bounds for ${e.path}`);
        }
        const slice = zipBuf.subarray(start, start + compLen);
        let inflated;
        if (e.method === 8) {
          inflated = inflateRawSync(slice);
        } else if (e.method === 0) {
          inflated = Buffer.from(slice);
        } else {
          throw new Error(`unsupported filemap method ${e.method} for ${e.path}`);
        }
        if (inflated.byteLength !== uncompLen || crc32(inflated) !== e.crc32 || sha256Buffer(inflated) !== e.sha256) {
          throw new Error(`filemap integrity mismatch for ${e.path}`);
        }
      }
    }
    for (let i = 0; i < patchList.length; i += 1) {
      const p = patchList[i];
      const patchName = patchNames[i];
      const pDigest = digestFile(join(bundleDir, patchName));
      if (Number(p.bytes) !== pDigest.bytes || p.sha256 !== pDigest.sha256) {
        throw new Error(`outer patch bytes or SHA-256 mismatch for ${patchName}`);
      }
    }
  } catch (error) {
    throw new Error(`outer-verify: ${error.message}`, { cause: error });
  }

  try {
    const zipPath = join(bundleDir, zipName);
    const { dirs, files, manifestData } = readAndVerifyZip(zipPath);
    assertNativeDesktopFiles(art.os ?? "windows", files);
    if (!manifestData) {
      throw new Error(`release manifest is missing from ZIP: ${MANIFEST_FULL}`);
    }
    const manifestPath = join(workDir, "inner-manifest.json");
    writeFileSync(manifestPath, manifestData);
    try {
      JSON.parse(manifestData.toString("utf8"));
    } catch (error) {
      throw new Error(`release manifest is not valid JSON: ${error.message}`, { cause: error });
    }
    const zipEntriesPath = join(workDir, "zip-entries.json");
    writeFileSync(zipEntriesPath, JSON.stringify({ dirs, files }));
    invokePackager(
      packagerExe,
      ["check-inner", "check-artifact.json", "inner-manifest.json", "zip-entries.json"],
      "check-inner",
      workDir,
    );
  } catch (error) {
    throw new Error(`inner-verify: ${error.message}`, { cause: error });
  }
  return art;
}

export function verifyPayload({
  metadata,
  pac,
  os,
  arch,
  commit,
  tag,
  entrypoint,
  repository,
  releaseNotes,
  outputDir,
  emitFilemap = false,
  products = join(repoRoot, "catalog", "products.json"),
  approvals = join(repoRoot, "catalog", "approved-repositories.json"),
  packager = process.env.PACS_PACKAGER,
}) {
  if (!metadata && !pac) throw new Error("metadata: --metadata or --pac must be provided");
  if (!outputDir) throw new Error("output-dir: --output-dir must be a non-empty path");
  if (!packager || !existsSync(packager)) {
    throw new Error("preparation: prepared A2R pacs-packager is required via --packager or PACS_PACKAGER");
  }
  const packagerExe = resolve(packager);
  const productsFull = resolve(products);
  const approvalsFull = resolve(approvals);
  const outputFull = resolve(outputDir);
  const metaText = pac
    ? JSON.stringify(loadAppPacAtom(pac, { os, arch, source_commit: commit, tag, entrypoint, repository_url: repository, ...(releaseNotes !== undefined ? { release_notes: releaseNotes } : {}) }))
    : readFileSync(resolve(metadata), "utf8");
  const prodText = productsFull.endsWith(".at")
    ? JSON.stringify(loadProductsAtom(productsFull).v1Products)
    : readFileSync(productsFull, "utf8");
  readFileSync(approvalsFull, "utf8");

  const workRoot = join(dirname(outputFull), `.pacs-verify-${randomUUID().replaceAll("-", "")}`);
  mkdirSync(workRoot, { recursive: true });
  try {
    const metaStage = join(workRoot, "metadata.json");
    const prodStage = join(workRoot, "products.json");
    const apprStage = join(workRoot, "approvals.json");
    writeFileSync(metaStage, metaText, "utf8");
    writeFileSync(prodStage, prodText, "utf8");
    writeFileSync(apprStage, readFileSync(approvalsFull, "utf8"), "utf8");
    const art = assertBundleValid(packagerExe, outputFull, metaStage, prodStage, apprStage, workRoot);
    return { verified: true, id: art.id, version: art.version, os: art.os, arch: art.arch, sha256: art.sha256, bytes: art.bytes };
  } finally {
    rmSync(workRoot, { recursive: true, force: true });
  }
}

export function packagePayload({
  inputDir,
  metadata,
  pac,
  os,
  arch,
  commit,
  tag,
  entrypoint,
  repository,
  releaseNotes,
  outputDir,
  emitFilemap = false,
  patchFromDir,
  products = join(repoRoot, "catalog", "products.json"),
  approvals = join(repoRoot, "catalog", "approved-repositories.json"),
  packager = process.env.PACS_PACKAGER,
}) {
  if (!inputDir) throw new Error("input: --input-dir is required when packaging");
  if (!metadata && !pac) throw new Error("metadata: --metadata or --pac must be provided");
  if (!outputDir) throw new Error("output-dir: --output-dir must be a non-empty path");
  if (!packager || !existsSync(packager)) {
    throw new Error("preparation: prepared A2R pacs-packager is required via --packager or PACS_PACKAGER");
  }
  const packagerExe = resolve(packager);
  const productsFull = resolve(products);
  const approvalsFull = resolve(approvals);
  const inputFull = resolve(inputDir);
  const metadataSourceFull = resolve(pac ?? metadata);
  const outputFull = resolve(outputDir);
  const fault = process.env.PACS_PACKAGE_FAULT ?? "";

  const prodText = productsFull.endsWith(".at")
    ? JSON.stringify(loadProductsAtom(productsFull).v1Products)
    : readFileSync(productsFull, "utf8");
  readFileSync(approvalsFull, "utf8");
  if (!existsSync(inputFull)) throw new Error(`input: InputDir does not exist: ${inputFull}`);
  const inputStat = lstatSync(inputFull);
  if (inputStat.isSymbolicLink()) throw new Error(`input: InputDir must not be a symlink: ${inputFull}`);
  if (!inputStat.isDirectory()) throw new Error(`input: InputDir must be a directory: ${inputFull}`);
  if (!existsSync(metadataSourceFull)) throw new Error(`input: metadata/pac file does not exist: ${metadataSourceFull}`);
  if (isSameOrChild(metadataSourceFull, inputFull)) {
    throw new Error(`metadata: metadata file must be outside InputDir: ${metadataSourceFull}`);
  }
  if (isSameOrChild(outputFull, inputFull) || isSameOrChild(inputFull, outputFull)) {
    throw new Error(`output-dir: OutputDir must be separate from InputDir: ${outputFull}`);
  }
  if (existsSync(outputFull)) {
    throw new Error(`output-dir: OutputDir already exists and will not be overwritten: ${outputFull}`);
  }

  const metaText = pac
    ? JSON.stringify(loadAppPacAtom(pac, { os, arch, source_commit: commit, tag, entrypoint, repository_url: repository, ...(releaseNotes !== undefined ? { release_notes: releaseNotes } : {}) }))
    : readFileSync(metadataSourceFull, "utf8");

  const inputFiles = enumerateInputFiles(inputFull);
  const parentDir = dirname(outputFull);
  mkdirSync(parentDir, { recursive: true });

  const stageRoot = join(parentDir, `.pacs-stage-${randomUUID().replaceAll("-", "")}`);
  const stageOut = join(stageRoot, "out");
  let keepStageOnError = false;
  mkdirSync(stageOut, { recursive: true });

  try {
    const metaStage = join(stageRoot, "metadata.json");
    const prodStage = join(stageRoot, "products.json");
    const apprStage = join(stageRoot, "approvals.json");
    writeFileSync(metaStage, metaText, "utf8");
    writeFileSync(prodStage, prodText, "utf8");
    writeFileSync(apprStage, readFileSync(approvalsFull, "utf8"), "utf8");
    const filesJson = join(stageRoot, "files.json");
    writeFileSync(
      filesJson,
      JSON.stringify({ files: inputFiles.map(({ path, bytes, sha256 }) => ({ path, bytes, sha256 })) }),
      "utf8",
    );

    const bundlePath = join(stageRoot, "bundle.json");
    invokePackager(
      packagerExe,
      ["prepare", "metadata.json", "products.json", "approvals.json", "files.json", "bundle.json"],
      "prepare",
      stageRoot,
    );
    const bundle = JSON.parse(readFileSync(bundlePath, "utf8"));
    const plan = bundle.plan;
    assertNativeDesktopFiles(plan.os ?? "windows", inputFiles);
    const manifestRaw = JSON.stringify(bundle.manifest);
    const planPath = join(stageRoot, "plan.json");
    writeFileSync(planPath, JSON.stringify(plan), "utf8");

    const zipName = String(plan.zip_name);
    const zipPath = join(stageOut, zipName);
    const isLinux = plan.os === "linux";

    let filemapEntries = [];
    try {
      if (fault === "compress") throw new Error("injected compression failure (PACS_PACKAGE_FAULT=compress)");
      const sorted = [...inputFiles].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
      const zipEntries = sorted.map((file) => {
        const entryName = `payload/${file.path}`;
        const unixMode = isLinux
          ? (entryName === plan.entrypoint || file.exec ? 0o100755 : 0o100644)
          : undefined;
        return {
          name: entryName,
          data: readFileSync(join(inputFull, ...file.path.split("/"))),
          unixMode,
        };
      });
      zipEntries.push({
        name: MANIFEST_FULL,
        data: Buffer.from(manifestRaw, "utf8"),
        unixMode: isLinux ? 0o100644 : undefined,
      });
      const built = createZipArchiveWithMap(zipEntries);
      filemapEntries = built.filemapEntries;
      writeFileSync(zipPath, built.buffer);
    } catch (error) {
      throw new Error(`compress: failed to create archive ${zipName}: ${error.message}`, { cause: error });
    }

    const zipDigest = digestFile(zipPath);
    const zipStats = { bytes: zipDigest.bytes, sha256: zipDigest.sha256 };
    let filemapSha256;
    if (emitFilemap) {
      const fmBuf = Buffer.from(
        JSON.stringify({
          schema: "auto-pacs-filemap/1",
          zip_name: zipName,
          zip_bytes: zipDigest.bytes,
          zip_sha256: zipDigest.sha256,
          entries: filemapEntries,
        }),
        "utf8",
      );
      filemapSha256 = sha256Buffer(fmBuf);
      writeFileSync(join(stageOut, `${zipName}.filemap.json`), fmBuf);
      zipStats.filemap_sha256 = filemapSha256;
    }
    let patchRecord = null;
    if (patchFromDir) {
      const builtPatch = buildBinaryPatchIfSmaller({
        patchFromDir,
        plan,
        inputFull,
        filemapEntries,
        stageRoot,
        stageOut,
        zipName,
      });
      if (builtPatch) {
        patchRecord = builtPatch;
        zipStats.patches = [builtPatch.record];
      }
    }
    const statsPath = join(stageRoot, "zip-stats.json");
    writeFileSync(statsPath, JSON.stringify(zipStats), "utf8");
    const artStagePath = join(stageOut, "artifact.json");
    invokePackager(packagerExe, ["record", "plan.json", "zip-stats.json", "out/artifact.json"], "record", stageRoot);
    writeFileSync(join(stageOut, `${zipName}.sha256`), `${zipDigest.sha256}\n`, "utf8");

    assertBundleValid(packagerExe, stageOut, metaStage, prodStage, apprStage, stageRoot);

    try {
      if (fault === "cleanup") throw new Error("injected staging cleanup failure (PACS_PACKAGE_FAULT=cleanup)");
      for (const name of readdirSync(stageRoot)) {
        if (name === "out") continue;
        rmSync(join(stageRoot, name), { recursive: true, force: true });
      }
      const remaining = readdirSync(stageRoot);
      if (remaining.length !== 1 || remaining[0] !== "out") {
        throw new Error("temporary files remain in staging after cleanup");
      }
    } catch (error) {
      keepStageOnError = true;
      throw new Error(`cleanup: failed to clean staging data for ${outputFull}: ${error.message}`, { cause: error });
    }

    if (fault === "commit") {
      mkdirSync(outputFull, { recursive: true });
      writeFileSync(join(outputFull, "occupied.txt"), "external occupant", "utf8");
    }
    try {
      if (existsSync(outputFull)) {
        throw new Error("output directory already exists at commit time");
      }
      renameSync(stageOut, outputFull);
    } catch (error) {
      throw new Error(`commit: could not publish output directory ${outputFull}: ${error.message}`, { cause: error });
    }
    rmSync(stageRoot, { recursive: true, force: true });
    return {
      output_dir: outputFull,
      zip: zipName,
      ...(emitFilemap ? { filemap: `${zipName}.filemap.json`, filemap_sha256: filemapSha256 } : {}),
      ...(patchRecord ? { patches: [patchRecord.record] } : {}),
      os: plan.os,
      arch: plan.arch,
      sha256: zipDigest.sha256,
      bytes: zipDigest.bytes,
    };
  } catch (error) {
    if (!keepStageOnError && existsSync(stageRoot)) {
      rmSync(stageRoot, { recursive: true, force: true });
    }
    const suffix = existsSync(stageRoot) ? ` (leftover temporary data at: ${stageRoot})` : "";
    throw new Error(`${error.message}${suffix}`, { cause: error });
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      "input-dir": { type: "string" },
      metadata: { type: "string" },
      pac: { type: "string" },
      os: { type: "string" },
      arch: { type: "string" },
      commit: { type: "string" },
      tag: { type: "string" },
      entrypoint: { type: "string" },
      repository: { type: "string" },
      "release-notes": { type: "string" },
      "output-dir": { type: "string" },
      "emit-filemap": { type: "boolean", default: false },
      "patch-from-dir": { type: "string" },
      "verify-only": { type: "boolean", default: false },
      products: { type: "string" },
      approvals: { type: "string" },
      packager: { type: "string" },
    },
  });
  const result = values["verify-only"]
    ? verifyPayload({
        metadata: values.metadata,
        pac: values.pac,
        os: values.os,
        arch: values.arch,
        commit: values.commit,
        tag: values.tag,
        entrypoint: values.entrypoint,
        repository: values.repository,
        releaseNotes: values["release-notes"],
        outputDir: values["output-dir"],
        emitFilemap: values["emit-filemap"],
        products: values.products,
        approvals: values.approvals,
        packager: values.packager,
      })
    : packagePayload({
        inputDir: values["input-dir"],
        metadata: values.metadata,
        pac: values.pac,
        os: values.os,
        arch: values.arch,
        commit: values.commit,
        tag: values.tag,
        entrypoint: values.entrypoint,
        repository: values.repository,
        releaseNotes: values["release-notes"],
        outputDir: values["output-dir"],
        emitFilemap: values["emit-filemap"],
        patchFromDir: values["patch-from-dir"],
        products: values.products,
        approvals: values.approvals,
        packager: values.packager,
      });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`package-payload failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
