import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { fixtureCandidate, fixtureTrust, signCandidate } from "./website-catalog-fixture.mjs";
import { repoRoot, resolveAutoExecutable, resolveAutoUiTool } from "./tooling.mjs";

// Explicit pre-test build stage for test/website-browser.test.mjs. The test
// itself never invokes AutoUI: it consumes the isolated, test-anchored dist.
const { values } = parseArgs({
  options: {
    out: { type: "string" },
  },
});
if (!values.out) {
  throw new Error("usage: node test/support/prepare-browser-site.mjs --out <scratch-dir>");
}

const out = resolve(values.out);
const fixtureDir = resolve(out, "fixture");
const buildRoot = resolve(out, "build");
await mkdir(fixtureDir, { recursive: true });
await mkdir(buildRoot, { recursive: true });

const candidate = fixtureCandidate({ count: 6, sequence: 7 });
const candidatePath = resolve(fixtureDir, "candidate.json");
const indexBytes = signCandidate(candidate);
const indexPath = resolve(fixtureDir, "index.json");
const previewBytes = Buffer.from(
  JSON.stringify({ fixture: "autopacs-browser-preview", preserved: true }) + "\n",
);
const previewPath = resolve(fixtureDir, "preview.json");
const trustPath = resolve(fixtureDir, "trust.json");
const publicKeyPath = resolve(repoRoot, "test/fixtures/v1/test-public-key.pem");
await writeFile(candidatePath, JSON.stringify(candidate, null, 2) + "\n");
await writeFile(indexPath, indexBytes);
await writeFile(previewPath, previewBytes);
await writeFile(trustPath, JSON.stringify(fixtureTrust, null, 2) + "\n");

const autoExe = resolveAutoExecutable();
const autoUiTool = resolveAutoUiTool();
if (!autoUiTool) throw new Error("PREPARATION_REQUIRED: could not locate auto-ui-tool.exe");

const args = [
  "-NoProfile",
  "-File",
  resolve(repoRoot, "scripts/build-website.ps1"),
  "-ArtifactRoot",
  buildRoot,
  "-IndexFile",
  indexPath,
  "-PreviewIndexFile",
  previewPath,
  "-AutoExe",
  autoExe,
  "-AutoUiTool",
  autoUiTool,
  "-PublicKey",
  publicKeyPath,
  "-Trust",
  trustPath,
  "-Candidate",
  candidatePath,
];
const result = spawnSync("pwsh", args, {
  cwd: repoRoot,
  encoding: "utf8",
  timeout: 1_800_000,
  maxBuffer: 64 * 1024 * 1024,
  env: { ...process.env },
});
const log = `${result.stdout ?? ""}${result.stderr ?? ""}`;
await writeFile(resolve(out, "prepare-browser-site.log"), log);
if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error(`browser fixture build failed with exit ${result.status}; see ${resolve(out, "prepare-browser-site.log")}`);
}
const matches = [...log.matchAll(/^AutoPacs distribution:\s*(.+)$/gmu)];
if (matches.length === 0) throw new Error("build script did not report the distribution directory");
const dist = matches.at(-1)[1].trim();
const info = {
  schema: "auto-pacs-browser-fixture/1",
  auto_exe: autoExe,
  auto_ui_tool: autoUiTool,
  candidate: candidatePath,
  index: indexPath,
  preview: previewPath,
  preview_sha256: createHash("sha256").update(previewBytes).digest("hex"),
  dist,
};
await writeFile(resolve(out, "fixture-info.json"), JSON.stringify(info, null, 2) + "\n");
console.log(JSON.stringify(info, null, 2));
