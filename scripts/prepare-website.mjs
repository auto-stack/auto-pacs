import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../website/", import.meta.url));
const [projectArg, indexArg] = process.argv.slice(2);
if (!projectArg || !indexArg) throw new Error("usage: prepare-website <project-dir> <index.json>");
const project = resolve(projectArg);
const raw = await readFile(indexArg);
const preview = JSON.parse(await readFile(resolve(source, "preview.json"), "utf8"));
if (createHash("sha256").update(raw).digest("hex") !== preview.sha256) {
  throw new Error("preview snapshot does not match the pinned release");
}
const envelope = JSON.parse(raw);
const index = JSON.parse(Buffer.from(envelope.payload_b64, "base64"));
if (envelope.schema !== "auto-pacs-index-envelope/1" || index.schema !== "auto-pacs-index/1"
    || index.artifacts.length !== 1 || index.artifacts[0].id !== "auto-scape") {
  throw new Error("unexpected website preview record");
}
const artifact = index.artifacts[0];
const replacements = {
  PACKAGE_ID: artifact.id,
  PACKAGE_TITLE: artifact.title,
  PACKAGE_VERSION: artifact.version,
  PACKAGE_SUMMARY: artifact.summary,
  PACKAGE_TARGET: artifact.os === "windows" && artifact.arch === "x86_64" ? "Windows x64" : null,
  PACKAGE_DETAIL_PATH: `/packages/${artifact.id}/`,
  PACKAGE_SHA256: artifact.sha256,
  PACKAGE_REPOSITORY_URL: artifact.repository_url,
  PACKAGE_RELEASE_URL: artifact.release_url,
  PACKAGE_ASSET_URL: artifact.url,
  PACKAGE_RUNTIME_PRIMARY: artifact.runtime_requirements[0]?.name,
  PACKAGE_RUNTIME_SECONDARY: artifact.runtime_requirements[1]?.name,
};
const app = (await readFile(resolve(source, "src/front/app.at"), "utf8")).replace(
  /__([A-Z0-9_]+)__/gu,
  (_, field) => {
    if (typeof replacements[field] !== "string") throw new Error(`invalid website field: ${field}`);
    return JSON.stringify(replacements[field]).slice(1, -1);
  },
);
await mkdir(resolve(project, "src/front"), { recursive: true });
await copyFile(resolve(source, "pac.at"), resolve(project, "pac.at"));
await writeFile(resolve(project, "src/front/app.at"), app);
