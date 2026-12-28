import { test } from "node:test";
import { throws, doesNotThrow } from "node:assert/strict";
import { createHash } from "node:crypto";
import { assertNativeDesktopFiles, verifyDesktopFilemap } from "../scripts/native-desktop.mjs";

for (const os of ["windows", "linux"]) {
  test(os + " rejects retired web launchers in input and packaged paths", { timeout: 2000 }, () => {
    for (const path of ["web/index.html", "payload/Web/INDEX.html", "dist/index.htm",
      "gen/front/vue/dist/index.html", "payload\\vue\\dist\\index.html"]) {
      throws(() => assertNativeDesktopFiles(os, [{ path }]), /native desktop required/);
    }
  });
  test(os + " checks bound filemap before adding a release", { timeout: 2000 }, () => {
    const entrypoint = os === "windows" ? "payload/app.exe" : "payload/app";
    const record = { os, entrypoint, bytes: 123, sha256: "a".repeat(64), url: "https://example.org/app.zip" };
    record.filemap_url = record.url + ".filemap.json";
    const check = (path, zip_bytes = 123) => {
      const bytes = Buffer.from(JSON.stringify({ schema: "auto-pacs-filemap/1", zip_name: "app.zip",
        zip_sha256: record.sha256, zip_bytes, entries: [{ path: entrypoint }, { path }] }));
      record.filemap_sha256 = createHash("sha256").update(bytes).digest("hex");
      verifyDesktopFilemap(record, "app.zip", bytes);
    };
    doesNotThrow(() => check("payload/help/index.html"));
    throws(() => check("payload/web/index.html"), /native desktop required/);
    throws(() => check("payload/app.dll", 456), /does not match ZIP/);
    throws(() => verifyDesktopFilemap(record, "app.zip", Buffer.from("{}")), /identity/);
  });
}
