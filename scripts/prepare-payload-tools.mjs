// Explicit pre-test preparation stage. Never called from test bodies.
// Builds A2R packager and indexer executables plus two runtime-independent sample binaries.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveAutoExecutable } from "../test/support/tooling.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const exeExt = process.platform === "win32" ? ".exe" : "";
const autoExe = process.env.PACS_AUTO_EXE ?? process.env.PACS_CORE_BIN ?? resolveAutoExecutable();

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed (${result.status}):\n${result.stdout}\n${result.stderr}`);
  }
  return result.stdout.trim();
}

function buildA2R(sourceDir, outDir, exeName) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(sourceDir)) {
    if (name.endsWith(".at")) copyFileSync(join(sourceDir, name), join(outDir, name));
  }
  const proofPath = join(outDir, "a2r-proof.json");
  const env = { ...process.env, AUTO_RUST_ENGINE: "ace", AUTO_ACE_RUST_PROOF: proofPath };
  const transcript = run(autoExe, ["trans", "--path", "main.at", "rust"], { cwd: outDir, env });
  const proof = JSON.parse(readFileSync(proofPath, "utf8"));
  if (proof.engine !== "a2r" || proof.a2r_dispatches !== 1 || proof.legacy_dispatches !== 0) {
    throw new Error(`unexpected A2R proof for ${exeName}: ${JSON.stringify(proof)}`);
  }
  const exe = join(outDir, exeName);
  const rustcArgs = ["--edition=2021", "-Awarnings"];
  if (process.platform === "win32") rustcArgs.push("-C", "link-args=/STACK:16777216");
  rustcArgs.push(join(outDir, "rust/src/main.rs"), "-o", exe);
  run("rustc", rustcArgs, { cwd: outDir });
  return { exe, proof, transcript: transcript.split(/\r?\n/u).slice(-3).join("\n") };
}

function buildSample(srcPath, srcCode, outExe) {
  writeFileSync(srcPath, srcCode, "utf8");
  run("rustc", ["--edition=2021", srcPath, "-o", outExe], { cwd: dirname(outExe) });
  return outExe;
}

function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

const samples = [
  {
    file: `AuroraNote${exeExt}`,
    source: `fn main() {
    let exe = std::env::current_exe().unwrap();
    let dir = exe.parent().unwrap();
    let marker = std::fs::read_to_string(dir.join("resources/aurora-marker.txt")).unwrap();
    println!("AURORA_RUN_MARKER|{}", marker.trim());
}
`,
  },
  {
    file: `QuartzPad${exeExt}`,
    source: `fn main() {
    let exe = std::env::current_exe().unwrap();
    let dir = exe.parent().unwrap();
    let marker = std::fs::read_to_string(dir.join("data/quartz-note.txt")).unwrap();
    println!("QUARTZ_RUN_MARKER|{}", marker.trim());
}
`,
  },
];

const outIndex = process.argv.indexOf("--out");
if (outIndex < 0 || !process.argv[outIndex + 1]) {
  throw new Error("usage: node scripts/prepare-payload-tools.mjs --out <external-preparation-dir>");
}
const outDir = resolve(process.argv[outIndex + 1]);
if (outDir.startsWith(repoRoot + "\\") || outDir.startsWith(repoRoot + "/") || outDir === repoRoot) {
  throw new Error(`preparation output must be outside the checkout: ${outDir}`);
}
mkdirSync(outDir, { recursive: true });

const packager = buildA2R(join(repoRoot, "packager"), join(outDir, "build-packager"), `pacs-packager${exeExt}`);
const indexer = buildA2R(join(repoRoot, "indexer"), join(outDir, "build-indexer"), `pacs-indexer${exeExt}`);
const coreBin = process.env.PACS_CORE_BIN ?? autoExe;
if (!existsSync(coreBin)) throw new Error(`AutoMan Core executable not found: ${coreBin}`);
const samplesDir = join(outDir, "samples");
mkdirSync(samplesDir, { recursive: true });
const samplePaths = samples.map((sample) => buildSample(
  join(samplesDir, `${exeExt ? basename(sample.file, exeExt) : sample.file}.rs`), sample.source, join(samplesDir, sample.file),
));

const receipt = {
  schema: "pacs-payload-prep/1",
  prepared_at: new Date().toISOString(),
  repo_root: repoRoot,
  git_revision: run("git", ["rev-parse", "HEAD"], { cwd: repoRoot }),
  auto_version: run(autoExe, ["--version"]),
  rustc_version: run("rustc", ["--version"]),
  packager: { path: packager.exe, sha256: sha256File(packager.exe), proof: packager.proof },
  indexer: { path: indexer.exe, sha256: sha256File(indexer.exe), proof: indexer.proof },
  samples: samplePaths.map((p) => ({ path: p, sha256: sha256File(p) })),
  core: { path: coreBin, sha256: sha256File(coreBin), version: run(coreBin, ["--version"]) },
};
writeFileSync(join(outDir, "receipt.json"), JSON.stringify(receipt, null, 2) + "\n", "utf8");
if (receipt.packager.proof.legacy_dispatches !== 0 || !existsSync(packager.exe)) process.exit(1);
console.log(JSON.stringify({ packager: packager.exe, indexer: indexer.exe, receipt: join(outDir, "receipt.json") }));
