import { createHash } from "node:crypto";

// Detect the retired launcher layouts without excluding HTML documentation.
export function assertNativeDesktopFiles(os, files) {
  if (os !== "windows" && os !== "linux") return;
  for (const { path } of files) {
    const name = path.replaceAll("\\", "/").toLowerCase().replace(/^payload\//u, "");
    if (/^(?:web|www|dist|(?:gen\/front\/)?vue\/dist)\/index\.html?$/u.test(name)) {
      throw new Error("native desktop required on " + os + ": web launcher payload " + path);
    }
  }
}

export function verifyDesktopFilemap(record, zipName, bytes) {
  if (record.filemap_url !== record.url + ".filemap.json"
      || createHash("sha256").update(bytes).digest("hex") !== record.filemap_sha256) {
    throw new Error("invalid desktop filemap identity: " + zipName);
  }
  const map = JSON.parse(bytes.toString("utf8"));
  if (map.schema !== "auto-pacs-filemap/1" || map.zip_name !== zipName
      || map.zip_bytes !== record.bytes || map.zip_sha256 !== record.sha256
      || !Array.isArray(map.entries) || !map.entries.some(e => e.path === record.entrypoint)) {
    throw new Error("desktop filemap does not match ZIP: " + zipName);
  }
  assertNativeDesktopFiles(record.os, map.entries);
}
