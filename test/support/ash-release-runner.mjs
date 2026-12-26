import { spawn, spawnSync } from "node:child_process";
import { createHash, createPublicKey } from "node:crypto";
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import net from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { signIndex, verifyIndex } from "../../scripts/index-signature.mjs";
import { assertReviewedReleaseTransition } from "../../scripts/release-baseline.mjs";
import { testKey, testPublicKey } from "./fixture-key.mjs";

const KEY_ID = "fixture-v1";
const EXPIRY = "2099-01-01T00:00:00Z";
const PUBLIC_KEY_B64 = createPublicKey(testPublicKey)
  .export({ format: "der", type: "spki" })
  .subarray(-32)
  .toString("base64");

const ALL_IDS = ["ash", "auto-edit", "auto-explorer", "auto-scape"];
const PRIOR_IDS = ["auto-edit", "auto-explorer", "auto-scape"];
const VER = { "auto-edit": "0.5.1", "auto-scape": "0.1.0", "auto-explorer": "0.1.0", ash: "0.5.2" };

function sleep(ms) { return new Promise((done) => setTimeout(done, ms)); }
function sha256(bytes) { return createHash("sha256").update(bytes).digest("hex"); }
function readText(path, fallback = "") {
  try { return readFileSync(path, "utf8"); } catch { return fallback; }
}

function parseJson(text, label) {
  const clean = String(text || "").replace(/^\uFEFF/u, "").trim();
  try { return JSON.parse(clean); }
  catch (error) { throw new Error(`${label}: stdout is not JSON: ${error.message}; text=${clean.slice(0, 1200)}`); }
}

function zipName(artifact) {
  const name = decodeURIComponent(new URL(artifact.url).pathname.split("/").pop() || "");
  if (!name.endsWith(".zip")) throw new Error(`artifact URL has no zip name: ${artifact.url}`);
  return name;
}

function treeSnapshot(root) {
  if (!existsSync(root)) return null;
  const rows = [];
  const walk = (dir, prefix = "") => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      const st = statSync(full);
      if (st.isDirectory()) {
        rows.push({ path: rel, directory: true });
        walk(full, rel);
      } else {
        rows.push({ path: rel, bytes: st.size, sha256: sha256(readFileSync(full)) });
      }
    }
  };
  walk(root);
  return rows;
}

async function freePort() {
  return await new Promise((done, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => done(port));
    });
  });
}

async function killTree(pid) {
  spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { encoding: "utf8", windowsHide: true });
  await sleep(350);
}

function verifyAshCli(launcher, sb, logsDir, label, expect) {
  const samplePath = join(sb.dir, "ash-smoke.json");
  writeFileSync(samplePath, '{"jsonrpc":"2.0","id":36,"ok":true}\n', "utf8");
  const samplePosix = samplePath.replace(/\\/gu, "/");
  const cases = [
    { name: "version", args: ["--version"], check: (out) => out.includes("ash (AutoShell) v0.5.2") },
    { name: "expr", args: ["-c", "1 + 2"], check: (out) => out.trim() === "3" },
    { name: "show-pipe", args: ["-c", `show "${samplePosix}" | get id`], check: (out) => out.trim() === "36" },
  ];
  const results = [];
  for (const c of cases) {
    const res = spawnSync(launcher, c.args, { cwd: sb.outsideCwd, env: sb.env, encoding: "utf8", timeout: 30_000, windowsHide: true });
    writeFileSync(join(logsDir, `${label}-launch-ash-${c.name}.stdout.log`), res.stdout || "");
    writeFileSync(join(logsDir, `${label}-launch-ash-${c.name}.stderr.log`), res.stderr || "");
    const ok = res.status === 0 && c.check(res.stdout || "");
    results.push({ name: c.name, status: res.status, stdout: (res.stdout || "").trim(), stderr: (res.stderr || "").trim(), ok });
    expect(ok, `${label}: ash CLI ${c.name}`, results[results.length - 1]);
  }
  return results;
}

async function launchViaLauncher(sb, id, label, logsDir, expect, recordLaunches) {
  const launcher = join(sb.localappdata, "auto", "bin", `${id}.exe`);
  if (id === "ash") {
    const results = verifyAshCli(launcher, sb, logsDir, label, expect);
    const snapshot = { label, id, launcher, ready: results.every((r) => r.ok), why: "cli version/expr/show-pipe ok", cases: results };
    recordLaunches.push(snapshot);
    return snapshot;
  }
  const outPath = join(logsDir, `${label}-launch-${id}.stdout.log`);
  const errPath = join(logsDir, `${label}-launch-${id}.stderr.log`);
  const outFd = openSync(outPath, "w");
  const errFd = openSync(errPath, "w");
  const env = { ...sb.env };
  if (id === "auto-edit") {
    env.AUTO_BENCH = "1";
    env.AUTO_FRAME_BENCH = "0";
  } else if (id === "auto-explorer") {
    const explorerHome = join(sb.dir, "explorer-home");
    mkdirSync(join(explorerHome, "AppData", "Local"), { recursive: true });
    mkdirSync(join(explorerHome, "AppData", "Roaming"), { recursive: true });
    env.USERPROFILE = explorerHome;
    env.HOME = explorerHome;
    env.APPDATA = join(explorerHome, "AppData", "Roaming");
    env.WGPU_BACKEND = "vulkan";
    env.AUTO_EXPLORER_ROOT = explorerHome;
    env.AUTO_VM_TITLE = "AutoExplorer ash-release coexistence";
  } else {
    env.WEBVIEW2_USER_DATA_FOLDER = join(sb.dir, "webview2-profile");
  }
  env.AUTOUI_MCP_PORT = String(await freePort());
  const child = spawn(launcher, [], { cwd: sb.outsideCwd, env, stdio: ["ignore", outFd, errFd], windowsHide: true });
  closeSync(outFd);
  closeSync(errFd);
  let ready = false;
  let why = "";
  const deadline = Date.now() + (id === "auto-explorer" ? 30_000 : 15_000);
  try {
    while (Date.now() < deadline) {
      if (child.exitCode !== null) break;
      if (id === "auto-edit") {
        const text = readText(outPath);
        if (text.includes("Running with Iced backend") && text.includes("BENCH bench_ws_loaded")) { ready = true; why = "cold-start markers"; break; }
      } else if (id === "auto-explorer") {
        try {
          const response = await fetch(`http://127.0.0.1:${env.AUTOUI_MCP_PORT}/mcp`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              jsonrpc: "2.0", id: 1, method: "tools/call",
              params: { name: "autoui_state", arguments: {} },
            }),
            signal: AbortSignal.timeout(1500),
          });
          const body = await response.json();
          const text = (body.result?.content || []).map((item) => item.text || "").join("\n");
          if (text.includes("booted: true")) { ready = true; why = "native MCP state booted=true"; break; }
        } catch { /* not yet listening / painted */ }
        await sleep(500);
        continue;
      } else {
        await sleep(4_000);
        if (child.exitCode === null) { ready = true; why = "process remained alive 4s"; }
        break;
      }
      await sleep(250);
    }
  } finally {
    if (child.exitCode === null) await killTree(child.pid);
  }
  const snapshot = {
    label, id, launcher, pid: child.pid, ready, why, exitCode: child.exitCode,
    stdout: outPath, stderr: errPath, stdout_tail: readText(outPath).slice(-1200), stderr_tail: readText(errPath).slice(-800),
  };
  recordLaunches.push(snapshot);
  expect(ready, `${label}: ${id} launches through installed bin launcher`, snapshot);
  return snapshot;
}

async function runLocal(values) {
  const core = resolve(values.core);
  const autoEditZip = resolve(values["autoedit-zip"]);
  const autoEditArtifactPath = resolve(values["autoedit-artifact"]);
  const autoScapeZip = resolve(values["autoscape-zip"]);
  const explorerZip = resolve(values["explorer-zip"]);
  const explorerArtifactPath = resolve(values["explorer-artifact"]);
  const ashZip = resolve(values["ash-zip"]);
  const ashArtifactPath = resolve(values["ash-artifact"]);
  const candidateCatalogPath = resolve(values["scape-candidate"]);
  const evidenceRoot = resolve(values.evidence);
  const runId = `local-${new Date().toISOString().replace(/[:.]/gu, "-")}-${process.pid}`;
  const runDir = join(evidenceRoot, runId);
  const logsDir = join(runDir, "logs");
  mkdirSync(logsDir, { recursive: true });

  const record = {
    schema: "ash-release/local/1",
    started_at: new Date().toISOString(),
    run_dir: runDir,
    core,
    inputs: { autoEditZip, autoEditArtifactPath, autoScapeZip, explorerZip, explorerArtifactPath, ashZip, ashArtifactPath, candidateCatalogPath },
    checks: [],
    commands: [],
    launches: [],
    scenarios: [],
  };
  const logLines = [];
  const log = (line) => { process.stdout.write(line + "\n"); logLines.push(line); };
  let commandCounter = 0;
  let failed = false;

  const expect = (condition, name, detail = "") => {
    const ok = Boolean(condition);
    record.checks.push({ name, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
    log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
    if (!ok) throw new Error(`check failed: ${name}`);
  };

  const makeCoreEnv = (sb) => {
    const env = { ...process.env };
    for (const key of [
      "AUTO_PACS_PREVIEW", "AUTO_INSTALL_CATALOG", "AUTO_INSTALL_PROVIDER",
      "CARGO_MANIFEST_DIR", "AUTO_UI_TOOL_BIN", "AUTO_UI_ROOT",
    ]) delete env[key];
    return {
      ...env,
      AUTO_INSTALL_STATE_DIR: sb.state,
      LOCALAPPDATA: sb.localappdata,
      AUTO_INSTALL_WINGET_ARP_FILE: sb.arp,
    };
  };

  function runCore(sb, args, label, expectedStatus = 0, extraEnv = {}, timeout = 180_000) {
    commandCounter += 1;
    const stem = `${String(commandCounter).padStart(3, "0")}-${label.replace(/[^A-Za-z0-9_.-]+/gu, "_")}`;
    const stdoutPath = join(logsDir, `${stem}.stdout.txt`);
    const stderrPath = join(logsDir, `${stem}.stderr.txt`);
    const env = { ...sb.env, ...extraEnv };
    const res = spawnSync(core, args, { cwd: sb.outsideCwd, env, encoding: "utf8", timeout, windowsHide: true });
    writeFileSync(stdoutPath, res.stdout || "");
    writeFileSync(stderrPath, res.stderr || "");
    record.commands.push({ label, args, status: res.status, signal: res.signal, error: res.error?.message, stdout: stdoutPath, stderr: stderrPath });
    log(`$ auto ${args.join(" ")} [${label}] -> ${res.status}`);
    if (res.error) throw new Error(`${label}: could not launch Core: ${res.error.message}`);
    if (res.status !== expectedStatus) {
      throw new Error(`${label}: expected exit ${expectedStatus}, got ${res.status}; stdout=${(res.stdout || "").slice(0, 800)} stderr=${(res.stderr || "").slice(0, 800)}`);
    }
    return res;
  }

  function jsonResult(sb, args, label, expectedStatus = 0) {
    const res = runCore(sb, args, label, expectedStatus);
    return { res, json: parseJson(res.stdout, label) };
  }

  function writeTrust(sb, indexPath) {
    writeFileSync(join(sb.state, "pacs-trust.json"), JSON.stringify({
      key_id: KEY_ID,
      public_key_b64: PUBLIC_KEY_B64,
      fixture_index: resolve(indexPath),
      fixture_archives: resolve(sb.archives),
    }, null, 2) + "\n", "utf8");
  }

  function writeSignedIndex(path, sequence, artifacts) {
    const candidate = { schema: "auto-pacs-index/1", channel: "stable", sequence, expires_at: EXPIRY, artifacts };
    const payload = Buffer.from(JSON.stringify(candidate) + "\n", "utf8");
    const envelope = signIndex(payload, KEY_ID, testKey);
    writeFileSync(path, JSON.stringify(envelope) + "\n", "utf8");
    writeFileSync(path.replace(/\.json$/u, ".candidate.json"), JSON.stringify(candidate, null, 2) + "\n", "utf8");
    return candidate;
  }

  let editArtifact, scapeArtifact, explorerArtifact, ashArtifact;
  let indexFullPath, indexLowPath, indexHighPath;

  function makeSandbox(name, indexPath) {
    const dir = join(runDir, name);
    const sb = {
      name, dir,
      state: join(dir, "state"), localappdata: join(dir, "localappdata"),
      archives: join(dir, "archives"), outsideCwd: join(dir, "outside-cwd"),
      arp: join(dir, "arp.json"),
    };
    for (const d of [sb.state, sb.localappdata, sb.archives, sb.outsideCwd]) mkdirSync(d, { recursive: true });
    sb.env = makeCoreEnv(sb);
    writeFileSync(sb.arp, '{"user":{},"machine":{}}\n', "utf8");
    copyFileSync(autoEditZip, join(sb.archives, zipName(editArtifact)));
    copyFileSync(autoScapeZip, join(sb.archives, zipName(scapeArtifact)));
    copyFileSync(explorerZip, join(sb.archives, zipName(explorerArtifact)));
    copyFileSync(ashZip, join(sb.archives, zipName(ashArtifact)));
    writeTrust(sb, indexPath);
    log(`sandbox ${name}: ${dir}`);
    return sb;
  }

  function artifactsOf(sb) {
    const root = join(sb.localappdata, "auto");
    return { apps: join(root, "apps"), bin: join(root, "bin") };
  }

  function catalog(sb, label, expectedIds) {
    const { json } = jsonResult(sb, ["install", "catalog"], label);
    const ids = (json.entries || []).map((entry) => entry.id).sort();
    expect(JSON.stringify(ids) === JSON.stringify([...expectedIds].sort()), `${label}: catalog ids`, ids);
    return json;
  }

  function installOne(sb, id, expectedVersion, expectedIds, label) {
    const cat = catalog(sb, `${label}-catalog-before-${id}`, expectedIds);
    const entry = (cat.entries || []).find((item) => item.id === id);
    expect(entry && Array.isArray(entry.actions) && entry.actions.includes("install"), `${label}: catalog offers install for ${id}`, entry);
    const { json: plan } = jsonResult(sb, ["install", "plan", "--op", "install", "--id", id], `${label}-plan-${id}`);
    expect(typeof plan.plan_id === "string" && plan.plan_id.length > 0, `${label}: ${id} plan has plan_id`, plan.plan_id);
    expect(plan.target && plan.target.provider === "auto-pacs", `${label}: ${id} plan provider auto-pacs`, plan.target);
    expect(plan.target_version === expectedVersion, `${label}: ${id} plan version ${expectedVersion}`, plan.target_version);
    const { json: task } = jsonResult(sb, ["install", id, "--yes"], `${label}-install-${id}`);
    expect(task.state === "succeeded", `${label}: ${id} install succeeded`, task.state);
    const { json: inv } = jsonResult(sb, ["install", "inventory"], `${label}-inventory-after-${id}`);
    const installed = (inv.entries || []).filter((item) => item.package_id === id);
    expect(installed.length === 1, `${label}: one inventory entry for ${id}`, installed);
    expect(installed[0].provider === "auto-pacs" && installed[0].version === expectedVersion && installed[0].ownership === "managed",
      `${label}: ${id} inventory version/provider`, installed[0]);
    return { plan, task, inventory: inv };
  }

  function installedRecord(sb, id, artifact, expectedVersion) {
    const { apps, bin } = artifactsOf(sb);
    const appDir = join(apps, id);
    const exe = join(appDir, `${id}.exe`);
    const launcher = join(bin, `${id}.exe`);
    const receiptPath = join(appDir, ".auto-install.json");
    const manifestPath = join(appDir, "resources", "release-manifest.json");
    expect(existsSync(exe), `${sb.name}: ${id} payload exe exists`, exe);
    expect(existsSync(launcher), `${sb.name}: ${id} launcher exists`, launcher);
    expect(existsSync(receiptPath), `${sb.name}: ${id} receipt exists`, receiptPath);
    expect(existsSync(manifestPath), `${sb.name}: ${id} manifest exists`, manifestPath);
    const receipt = JSON.parse(readText(receiptPath));
    expect(receipt.id === id && receipt.version === expectedVersion, `${sb.name}: receipt id/version ${id}@${expectedVersion}`, { id: receipt.id, version: receipt.version });
    expect(receipt.archive_sha256 === artifact.sha256, `${sb.name}: receipt archive sha ${id}`, receipt.archive_sha256);
    const expectedEntry = String(artifact.entrypoint || "").replace(/^payload\//u, "");
    expect(String(receipt.entrypoint).replace(/^payload\//u, "") === expectedEntry, `${sb.name}: receipt entrypoint ${id}`, receipt.entrypoint);
    const manifest = JSON.parse(readText(manifestPath));
    expect(manifest.app === id && manifest.version === expectedVersion, `${sb.name}: installed manifest ${id}@${expectedVersion}`, { app: manifest.app, version: manifest.version });
    return { appDir, launcher, receiptPath, manifestPath, receipt, manifest };
  }

  const artMap = () => ({ "auto-edit": editArtifact, "auto-scape": scapeArtifact, "auto-explorer": explorerArtifact, ash: ashArtifact });

  async function freshOrder(name, order) {
    const sb = makeSandbox(name, indexFullPath);
    record.scenarios.push({ name, kind: "fresh-order", order });
    for (const id of order) installOne(sb, id, VER[id], ALL_IDS, name);
    const { json: inv } = jsonResult(sb, ["install", "inventory"], `${name}-inventory-all`);
    const expected = ALL_IDS.map((id) => [id, VER[id]]).sort();
    expect(JSON.stringify((inv.entries || []).map((e) => [e.package_id, e.version]).sort()) === JSON.stringify(expected),
      `${name}: inventory contains all four exact versions`, inv.entries);
    const recs = Object.fromEntries(ALL_IDS.map((id) => [id, installedRecord(sb, id, artMap()[id], VER[id])]));
    for (const id of ALL_IDS) await launchViaLauncher(sb, id, name, logsDir, expect, record.launches);
    for (const id of ALL_IDS) {
      writeFileSync(join(recs[id].appDir, "user-sample.txt"), `user-owned ${id} sample ${name}\n`, "utf8");
    }
    const snap = () => Object.fromEntries(ALL_IDS.map((id) => [id, {
      tree: treeSnapshot(recs[id].appDir),
      launcher: sha256(readFileSync(recs[id].launcher)),
      receipt: readText(recs[id].receiptPath),
    }]));
    const before = snap();
    for (const id of ALL_IDS) {
      const res = runCore(sb, ["install", id, "--yes"], `${name}-reinstall-${id}`, 1);
      expect(`${res.stdout || ""}\n${res.stderr || ""}`.includes("already installed"), `${name}: reinstall ${id} reports already installed`);
    }
    const after = snap();
    expect(JSON.stringify(before) === JSON.stringify(after), `${name}: reinstall did not overwrite apps, user samples, launchers or receipts`);
    writeFileSync(join(runDir, `${name}-preservation.json`), JSON.stringify({ before, after }, null, 2) + "\n", "utf8");
    const { json: inv2 } = jsonResult(sb, ["install", "inventory"], `${name}-inventory-after-reinstall`);
    expect((inv2.entries || []).length === 4, `${name}: inventory still has four apps after reinstall`);
  }

  async function sequenceUpgrade() {
    const sb = makeSandbox("existing-three-add-ash", indexLowPath);
    record.scenarios.push({ name: "existing-three-add-ash", kind: "high-sequence-add" });
    catalog(sb, "upgrade-low-catalog", PRIOR_IDS);
    for (const id of PRIOR_IDS) installOne(sb, id, VER[id], PRIOR_IDS, "upgrade-low");
    const priorRecs = Object.fromEntries(PRIOR_IDS.map((id) => [id, installedRecord(sb, id, artMap()[id], VER[id])]));
    for (const id of PRIOR_IDS) {
      writeFileSync(join(priorRecs[id].appDir, "user-sample.txt"), `existing ${id} user data\n`, "utf8");
    }
    const oldSnap = () => Object.fromEntries(PRIOR_IDS.map((id) => [id, {
      tree: treeSnapshot(priorRecs[id].appDir),
      launcher: sha256(readFileSync(priorRecs[id].launcher)),
      receipt: readText(priorRecs[id].receiptPath),
    }]));
    const before = oldSnap();
    writeTrust(sb, indexHighPath);
    catalog(sb, "upgrade-high-catalog", ALL_IDS);
    const { json: plan } = jsonResult(sb, ["install", "plan", "--op", "install", "--id", "ash"], "upgrade-high-plan-ash");
    expect(plan.target_version === VER.ash && plan.target?.provider === "auto-pacs", "upgrade: high-sequence plan selects ash 0.5.2", plan.target_version);
    const { json: task } = jsonResult(sb, ["install", "ash", "--yes"], "upgrade-high-install-ash");
    expect(task.state === "succeeded", "upgrade: ash install from high-sequence index succeeded", task.state);
    const { json: inv } = jsonResult(sb, ["install", "inventory"], "upgrade-high-inventory");
    const expected = ALL_IDS.map((id) => [id, VER[id]]).sort();
    expect(JSON.stringify((inv.entries || []).map((e) => [e.package_id, e.version]).sort()) === JSON.stringify(expected),
      "upgrade: all four apps installed after receiving high-sequence index", inv.entries);
    installedRecord(sb, "ash", ashArtifact, VER.ash);
    const after = oldSnap();
    expect(JSON.stringify(before) === JSON.stringify(after), "upgrade: pre-existing three app trees/user samples/launchers/receipts unchanged");
    writeFileSync(join(runDir, "existing-three-add-ash-preservation.json"), JSON.stringify({ before, after }, null, 2) + "\n", "utf8");
    await launchViaLauncher(sb, "ash", "upgrade-high-after", logsDir, expect, record.launches);
  }

  async function corruptAsh() {
    const sb = makeSandbox("corrupt-ash", indexFullPath);
    record.scenarios.push({ name: "corrupt-ash", kind: "damaged-ash-package" });
    const damagedPath = join(sb.archives, zipName(ashArtifact));
    const bytes = readFileSync(damagedPath);
    const goodSha = sha256(bytes);
    bytes[Math.floor(bytes.length / 2)] ^= 0x7f;
    writeFileSync(damagedPath, bytes);
    expect(sha256(bytes) !== goodSha, "corrupt: ash ZIP copy was actually altered", sha256(bytes));
    catalog(sb, "corrupt-catalog", ALL_IDS);
    for (const id of PRIOR_IDS) installOne(sb, id, VER[id], ALL_IDS, "corrupt");
    const priorRecs = Object.fromEntries(PRIOR_IDS.map((id) => [id, installedRecord(sb, id, artMap()[id], VER[id])]));
    for (const id of PRIOR_IDS) {
      writeFileSync(join(priorRecs[id].appDir, "user-sample.txt"), `${id} survives corrupt ash ZIP\n`, "utf8");
    }
    const oldSnap = () => Object.fromEntries(PRIOR_IDS.map((id) => [id, {
      tree: treeSnapshot(priorRecs[id].appDir),
      launcher: sha256(readFileSync(priorRecs[id].launcher)),
      receipt: readText(priorRecs[id].receiptPath),
    }]));
    const before = oldSnap();
    const bad = runCore(sb, ["install", "ash", "--yes"], "corrupt-install-ash", 1);
    expect(`${bad.stdout || ""}\n${bad.stderr || ""}`.length > 0, "corrupt: rejected installation carries error detail");
    const { json: inv } = jsonResult(sb, ["install", "inventory"], "corrupt-inventory");
    const expected = PRIOR_IDS.map((id) => [id, VER[id]]).sort();
    expect(JSON.stringify((inv.entries || []).map((e) => [e.package_id, e.version]).sort()) === JSON.stringify(expected),
      "corrupt: inventory still only pre-existing three apps", inv.entries);
    const after = oldSnap();
    expect(JSON.stringify(before) === JSON.stringify(after), "corrupt: all three pre-existing app trees/user samples/launchers/receipts unchanged");
    expect(!existsSync(join(artifactsOf(sb).apps, "ash")), "corrupt: rejected ash has no active app directory");
    writeFileSync(join(runDir, "corrupt-ash-preservation.json"), JSON.stringify({ before, after }, null, 2) + "\n", "utf8");
  }

  async function unpackFailureAsh() {
    const badBytes = Buffer.from("not a ZIP archive: ash unpack-failure probe\n", "utf8");
    const badArtifact = { ...ashArtifact, bytes: badBytes.length, sha256: sha256(badBytes) };
    const badIndexPath = join(runDir, "indexes", "unpack-failure-ash.json");
    writeSignedIndex(badIndexPath, 93, [scapeArtifact, editArtifact, explorerArtifact, badArtifact]);
    const sb = makeSandbox("unpack-failure-ash", badIndexPath);
    record.scenarios.push({ name: "unpack-failure-ash", kind: "checksum-valid-non-zip" });
    writeFileSync(join(sb.archives, zipName(badArtifact)), badBytes);
    catalog(sb, "unpack-catalog", ALL_IDS);
    for (const id of PRIOR_IDS) installOne(sb, id, VER[id], ALL_IDS, "unpack");
    const priorRecs = Object.fromEntries(PRIOR_IDS.map((id) => [id, installedRecord(sb, id, artMap()[id], VER[id])]));
    for (const id of PRIOR_IDS) {
      writeFileSync(join(priorRecs[id].appDir, "user-sample.txt"), `${id} survives ash unpack failure\n`, "utf8");
    }
    const oldSnap = () => Object.fromEntries(PRIOR_IDS.map((id) => [id, {
      tree: treeSnapshot(priorRecs[id].appDir),
      launcher: sha256(readFileSync(priorRecs[id].launcher)),
      receipt: readText(priorRecs[id].receiptPath),
    }]));
    const before = oldSnap();
    const bad = runCore(sb, ["install", "ash", "--yes"], "unpack-install-ash", 1);
    const detail = `${bad.stdout || ""}\n${bad.stderr || ""}`.trim();
    expect(detail.length > 0, "unpack: rejected installation carries error detail", detail.slice(0, 900));
    const { json: inv } = jsonResult(sb, ["install", "inventory"], "unpack-inventory");
    const expected = PRIOR_IDS.map((id) => [id, VER[id]]).sort();
    expect(JSON.stringify((inv.entries || []).map((e) => [e.package_id, e.version]).sort()) === JSON.stringify(expected),
      "unpack: inventory still only pre-existing three apps", inv.entries);
    const after = oldSnap();
    expect(JSON.stringify(before) === JSON.stringify(after), "unpack: all three pre-existing app trees/user samples/launchers/receipts unchanged");
    expect(!existsSync(join(artifactsOf(sb).apps, "ash")), "unpack: failed ash extraction has no active app directory");
    writeFileSync(join(runDir, "unpack-ash-preservation.json"), JSON.stringify({ before, after, detail }, null, 2) + "\n", "utf8");
  }

  try {
    for (const [path, label] of [
      [core, "core"], [autoEditZip, "autoedit zip"], [autoScapeZip, "autoscape zip"],
      [explorerZip, "autoexplorer zip"], [ashZip, "ash zip"],
    ]) {
      expect(existsSync(path), `input exists: ${label}`, path);
    }
    editArtifact = JSON.parse(readText(autoEditArtifactPath));
    explorerArtifact = JSON.parse(readText(explorerArtifactPath));
    ashArtifact = JSON.parse(readText(ashArtifactPath));
    const cat = JSON.parse(readText(candidateCatalogPath));
    scapeArtifact = (cat.artifacts || []).find((item) => item.id === "auto-scape");
    expect(editArtifact.id === "auto-edit" && editArtifact.version === VER["auto-edit"], "AutoEdit artifact matches 0.5.1");
    expect(scapeArtifact && scapeArtifact.version === VER["auto-scape"], "AutoScape artifact matches 0.1.0");
    expect(explorerArtifact.id === "auto-explorer" && explorerArtifact.version === VER["auto-explorer"], "AutoExplorer artifact matches 0.1.0");
    expect(ashArtifact.id === "ash" && ashArtifact.version === VER.ash && ashArtifact.entrypoint === "payload/ash.exe", "ash artifact matches 0.5.2 payload/ash.exe", ashArtifact);
    for (const [path, art, label] of [
      [autoEditZip, editArtifact, "AutoEdit"],
      [autoScapeZip, scapeArtifact, "AutoScape"],
      [explorerZip, explorerArtifact, "AutoExplorer"],
      [ashZip, ashArtifact, "ash"],
    ]) {
      expect(statSync(path).size === art.bytes && sha256(readFileSync(path)) === art.sha256, `${label} ZIP matches artifact bytes/sha256`);
    }
    record.inputs.artifacts = { editArtifact, scapeArtifact, explorerArtifact, ashArtifact };
    const indexesDir = join(runDir, "indexes");
    mkdirSync(indexesDir, { recursive: true });
    indexFullPath = join(indexesDir, "full.json");
    indexLowPath = join(indexesDir, "upgrade-low.json");
    indexHighPath = join(indexesDir, "upgrade-high.json");
    writeSignedIndex(indexFullPath, 41, [scapeArtifact, editArtifact, explorerArtifact, ashArtifact]);
    writeSignedIndex(indexLowPath, 91, [scapeArtifact, editArtifact, explorerArtifact]);
    writeSignedIndex(indexHighPath, 92, [scapeArtifact, editArtifact, explorerArtifact, ashArtifact]);

    await freshOrder("fresh-ash-first", ["ash", "auto-explorer", "auto-edit", "auto-scape"]);
    await sequenceUpgrade();
    await corruptAsh();
    await unpackFailureAsh();
  } catch (error) {
    failed = true;
    record.fatal = error.stack || String(error);
    log(`FATAL: ${record.fatal}`);
  }

  record.finished_at = new Date().toISOString();
  record.verdict = failed ? "fail" : "pass";
  const passed = record.checks.filter((check) => check.ok).length;
  record.counts = { passed, failed: record.checks.length - passed };
  writeFileSync(join(runDir, "checks.log"), logLines.join("\n") + "\n", "utf8");
  writeFileSync(join(runDir, "result.json"), JSON.stringify(record, null, 2) + "\n", "utf8");
  log(`ASH-RELEASE LOCAL ${record.verdict.toUpperCase()} checks=${passed}/${record.checks.length} run=${runDir}`);
  process.exitCode = failed ? 1 : 0;
}

async function runBaseline(values) {
  const evidenceRoot = resolve(values.evidence);
  const runDir = join(evidenceRoot, `baseline-${new Date().toISOString().replace(/[:.]/gu, "-")}-${process.pid}`);
  mkdirSync(runDir, { recursive: true });
  const record = { schema: "ash-release/baseline/1", started_at: new Date().toISOString(), inputs: {}, checks: [] };
  const logLines = [];
  const log = (line) => { process.stdout.write(line + "\n"); logLines.push(line); };
  let failed = false;
  const expect = (condition, name, detail = "") => {
    const ok = Boolean(condition);
    record.checks.push({ name, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
    log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
    if (!ok) throw new Error(`check failed: ${name}`);
  };
  try {
    const publicKey = readFileSync(resolve(values["public-key"]));
    const keyId = values["key-id"];
    const trustedKeys = new Map([[keyId, publicKey]]);
    const previousEnvelope = JSON.parse(readText(resolve(values.baseline), "{}"));
    const nextEnvelope = JSON.parse(readText(resolve(values["signed-snapshot"]), "{}"));
    const candidate = JSON.parse(readText(resolve(values.candidate), "{}"));
    const reviewedArtifact = JSON.parse(readText(resolve(values["reviewed-artifact"]), "{}"));
    const previousPayload = verifyIndex(previousEnvelope, trustedKeys);
    expect(true, "previous signed snapshot verifies with the supplied trusted key", keyId);
    const nextPayload = verifyIndex(nextEnvelope, trustedKeys);
    expect(true, "new signed snapshot verifies with the supplied trusted key", keyId);
    const previousIndex = JSON.parse(previousPayload.toString("utf8"));
    const nextIndex = JSON.parse(nextPayload.toString("utf8"));
    expect(isDeepStrictEqual(candidate, nextIndex), "new signed snapshot payload equals the reviewed candidate");
    expect(reviewedArtifact.id === "ash" && reviewedArtifact.version === "0.5.2",
      "reviewed release is ash 0.5.2", { id: reviewedArtifact.id, version: reviewedArtifact.version });
    assertReviewedReleaseTransition({ previousIndex, candidate, nextIndex, reviewedArtifact });
    expect(true, "trusted seq3 baseline retained in candidate and new snapshot; only reviewed ash added");
    expect(nextIndex.sequence > previousIndex.sequence, "new stable sequence is higher than the trusted baseline",
      `${previousIndex.sequence} -> ${nextIndex.sequence}`);
    const assertApprovedRecord = (records, label) => {
      const rec = (records || []).find((item) => item.id === reviewedArtifact.id
        && item.version === reviewedArtifact.version && item.os === reviewedArtifact.os && item.arch === reviewedArtifact.arch);
      if (!rec) throw new Error(`reviewed artifact missing from ${label}: ${reviewedArtifact.id}@${reviewedArtifact.version}`);
      if (!isDeepStrictEqual(rec, reviewedArtifact)) {
        const changed = [...new Set([...Object.keys(rec), ...Object.keys(reviewedArtifact)])]
          .sort().filter((key) => JSON.stringify(rec[key]) !== JSON.stringify(reviewedArtifact[key]));
        throw new Error(`reviewed artifact record differs from approved artifact.json in ${label}: changed fields: [${changed.join(", ")}]`);
      }
    };
    assertApprovedRecord(candidate.artifacts, "candidate");
    assertApprovedRecord(nextIndex.artifacts, "signed snapshot");
    expect(true, "reviewed candidate and signed snapshot exactly equal every field of approved ash artifact.json");

    const negatives = [];
    const reject = (name, pattern, fn) => {
      let message = "";
      try { fn(); } catch (error) { message = error.message || String(error); }
      const ok = pattern.test(message);
      expect(ok, name, message || "accepted unexpectedly");
      negatives.push({ name, rejected: message, matched: ok });
    };
    for (const dropId of ["auto-scape", "auto-explorer"]) {
      const dropped = candidate.artifacts.filter((item) => item.id !== dropId);
      const dropVer = VER[dropId];
      reject(`removing trusted ${dropId} from candidate and snapshot is rejected`,
        new RegExp(`previous release artifact is missing: ${dropId}@${dropVer.replace(/\./gu, "\\.")}`, "u"),
        () => assertReviewedReleaseTransition({
          previousIndex,
          candidate: { ...candidate, artifacts: structuredClone(dropped) },
          nextIndex: { ...nextIndex, artifacts: structuredClone(dropped) },
          reviewedArtifact,
        }));
    }
    reject("same-version auto-explorer digest change in candidate is rejected", /release artifact changed for an existing version: auto-explorer@0\.1\.0/u, () => {
      const changed = structuredClone(candidate);
      changed.artifacts.find((item) => item.id === "auto-explorer").sha256 = "a".repeat(64);
      assertReviewedReleaseTransition({ previousIndex, candidate: changed, nextIndex, reviewedArtifact });
    });
    for (const [field, value] of [["entrypoint", "payload/other.exe"], ["url", "https://github.com/auto-stack/auto-shell/releases/download/v0.5.2/other.zip"]]) {
      reject(`reviewed ash ${field} change disagrees with approved artifact.json`, new RegExp(`reviewed artifact record differs from approved artifact\\.json in candidate: changed fields: \\[${field}\\]`, "u"), () => {
        const changed = structuredClone(candidate);
        changed.artifacts.find((item) => item.id === "ash")[field] = value;
        assertApprovedRecord(changed.artifacts, "candidate");
      });
      reject(`reviewed ash ${field} change in signed snapshot disagrees with approved artifact.json`, new RegExp(`reviewed artifact record differs from approved artifact\\.json in signed snapshot: changed fields: \\[${field}\\]`, "u"), () => {
        const changed = structuredClone(nextIndex);
        changed.artifacts.find((item) => item.id === "ash")[field] = value;
        assertApprovedRecord(changed.artifacts, "signed snapshot");
      });
    }
    reject("unreviewed extra package hidden alongside ash is rejected", /unreviewed release artifact: unreviewed-app@9\.9\.9/u, () => {
      const rogue = structuredClone(reviewedArtifact);
      rogue.id = "unreviewed-app"; rogue.version = "9.9.9"; rogue.sha256 = "c".repeat(64);
      const extra = { ...candidate, artifacts: [...structuredClone(candidate.artifacts), rogue] };
      assertReviewedReleaseTransition({ previousIndex, candidate: extra, nextIndex: extra, reviewedArtifact });
    });
    reject("reviewed ash digest disagrees with approved artifact.json", /reviewed new release artifact changed: ash@0\.5\.2/u, () => {
      const changed = structuredClone(candidate);
      changed.artifacts.find((item) => item.id === "ash").sha256 = "d".repeat(64);
      assertReviewedReleaseTransition({ previousIndex, candidate: changed, nextIndex: { ...nextIndex, artifacts: structuredClone(changed.artifacts) }, reviewedArtifact });
    });
    reject("candidate and signed snapshot content mismatch is rejected", /signed snapshot artifact set differs from the reviewed candidate/u, () => {
      const changed = structuredClone(nextIndex);
      changed.artifacts.find((item) => item.id === "ash").summary = "signed copy differs from reviewed candidate";
      assertReviewedReleaseTransition({ previousIndex, candidate, nextIndex: changed, reviewedArtifact });
    });
    reject("non-advancing sequence is rejected", /new stable snapshot must have a higher sequence/u, () =>
      assertReviewedReleaseTransition({ previousIndex, candidate, nextIndex: { ...nextIndex, sequence: previousIndex.sequence }, reviewedArtifact }));

    record.result = {
      key_id: keyId,
      previous_sequence: previousIndex.sequence,
      next_sequence: nextIndex.sequence,
      previous_artifacts: previousIndex.artifacts.map((a) => `${a.id}@${a.version}/${a.os}/${a.arch}`),
      next_artifacts: nextIndex.artifacts.map((a) => `${a.id}@${a.version}/${a.os}/${a.arch}`),
      reviewed: { id: reviewedArtifact.id, version: reviewedArtifact.version, bytes: reviewedArtifact.bytes, sha256: reviewedArtifact.sha256 },
      payload_sha256_previous: sha256(previousPayload),
      payload_sha256_next: sha256(nextPayload),
      negative_checks: negatives,
    };
  } catch (error) {
    failed = true;
    record.fatal = error.stack || String(error);
    log(`FATAL: ${record.fatal}`);
  }
  record.finished_at = new Date().toISOString();
  record.verdict = failed ? "fail" : "pass";
  record.counts = { passed: record.checks.filter((c) => c.ok).length, failed: record.checks.filter((c) => !c.ok).length };
  writeFileSync(join(runDir, "checks.log"), logLines.join("\n") + "\n", "utf8");
  writeFileSync(join(runDir, "result.json"), JSON.stringify(record, null, 2) + "\n", "utf8");
  log(`ASH-RELEASE BASELINE ${record.verdict.toUpperCase()} checks=${record.counts.passed}/${record.checks.length} run=${runDir}`);
  process.exitCode = failed ? 1 : 0;
}

async function runPublished(values) {
  const evidenceRoot = resolve(values.evidence);
  const runDir = join(evidenceRoot, `published-${new Date().toISOString().replace(/[:.]/gu, "-")}-${process.pid}`);
  mkdirSync(runDir, { recursive: true });
  const record = { schema: "ash-release/published/1", started_at: new Date().toISOString(), inputs: {}, checks: [], commands: [], launches: [] };
  const logLines = [];
  const log = (line) => { process.stdout.write(line + "\n"); logLines.push(line); };
  let failed = false;
  const expect = (condition, name, detail = "") => {
    const ok = Boolean(condition);
    record.checks.push({ name, ok, detail: typeof detail === "string" ? detail : JSON.stringify(detail) });
    log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
    if (!ok) throw new Error(`check failed: ${name}`);
  };
  async function fetchBuffer(url, tries = 5) {
    let last;
    for (let i = 0; i < tries; i++) {
      try {
        const response = await fetch(url, { headers: { "User-Agent": "AutoPacs-Plan008-Published", Accept: "*/*" }, signal: AbortSignal.timeout(180_000) });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return { status: response.status, bytes: Buffer.from(await response.arrayBuffer()), url };
      } catch (error) { last = error; log(`fetch retry ${i + 1}/${tries}: ${url}: ${error.message}`); await sleep(1500); }
    }
    throw last;
  }
  try {
    const core = resolve(values.core);
    const publicKey = readFileSync(resolve(values["public-key"]));
    const trustPath = resolve(values.trust);
    const trust = JSON.parse(readText(trustPath));
    const candidate = JSON.parse(readText(resolve(values.candidate)));
    const keyId = values["key-id"];
    expect(keyId === trust.key_id, "published trust key_id matches requested key", keyId);
    const rawKeyB64 = createPublicKey(publicKey).export({ format: "der", type: "spki" }).subarray(-32).toString("base64");
    expect(rawKeyB64 === trust.public_key_b64, "published PEM matches trusted public_key_b64");
    expect(!Object.keys(trust).includes("fixture_index") && !Object.keys(trust).includes("fixture_archives"),
      "published trust contains no fixture paths", Object.keys(trust));

    const liveStable = await fetchBuffer(values["stable-index-url"]);
    const livePayload = verifyIndex(JSON.parse(liveStable.bytes.toString("utf8")), new Map([[keyId, publicKey]]));
    const liveIndex = JSON.parse(livePayload.toString("utf8"));
    expect(isDeepStrictEqual(candidate, liveIndex), "live signed stable index equals the official reviewed candidate");
    expect(liveIndex.sequence >= 4 && ALL_IDS.every((id) => liveIndex.artifacts.some((a) => a.id === id && a.version === VER[id])),
      "live signed stable index publishes all four expected products", liveIndex.artifacts.map((a) => `${a.id}@${a.version}`));

    const preview = await fetchBuffer(values["preview-index-url"]);
    JSON.parse(preview.bytes.toString("utf8"));
    expect(preview.status === 200 && preview.bytes.length > 0, "legacy preview entry remains anonymously readable", preview.bytes.length);
    const siteBase = values["site-base-url"].replace(/\/$/u, "");
    for (const [pathname, marker] of [
      ["/", 'data-pacs-page="catalog"'],
      ["/packages/auto-edit/", 'data-pacs-package-id="auto-edit"'],
      ["/packages/auto-scape/", 'data-pacs-package-id="auto-scape"'],
      ["/packages/auto-explorer/", 'data-pacs-package-id="auto-explorer"'],
      ["/packages/ash/", 'data-pacs-package-id="ash"'],
    ]) {
      const page = await fetchBuffer(siteBase + pathname);
      expect(page.status === 200 && page.bytes.toString("utf8").includes(marker), `live site page ${pathname} is reachable and bound`);
    }

    const sb = {
      dir: join(runDir, "profile"),
      state: join(runDir, "profile/state"),
      localappdata: join(runDir, "profile/localappdata"),
      outsideCwd: join(runDir, "profile/outside-cwd"),
      arp: join(runDir, "profile/arp.json"),
    };
    mkdirSync(sb.state, { recursive: true });
    mkdirSync(sb.localappdata, { recursive: true });
    mkdirSync(sb.outsideCwd, { recursive: true });
    writeFileSync(sb.arp, '{"user":{},"machine":{}}\n', "utf8");
    copyFileSync(trustPath, join(sb.state, "pacs-trust.json"));
    const env = { ...process.env };
    for (const key of ["AUTO_PACS_PREVIEW", "AUTO_INSTALL_CATALOG", "AUTO_INSTALL_PROVIDER", "CARGO_MANIFEST_DIR", "AUTO_UI_TOOL_BIN", "AUTO_UI_ROOT"]) delete env[key];
    sb.env = { ...env, AUTO_INSTALL_STATE_DIR: sb.state, LOCALAPPDATA: sb.localappdata, AUTO_INSTALL_WINGET_ARP_FILE: sb.arp };

    const logsDir = join(runDir, "logs");
    mkdirSync(logsDir, { recursive: true });
    let counter = 0;
    function jsonCore(args, label) {
      counter += 1;
      const stem = `${String(counter).padStart(3, "0")}-${label}`;
      const res = spawnSync(core, args, { cwd: sb.outsideCwd, env: sb.env, encoding: "utf8", timeout: 300_000, windowsHide: true });
      writeFileSync(join(logsDir, `${stem}.stdout.txt`), res.stdout || "");
      writeFileSync(join(logsDir, `${stem}.stderr.txt`), res.stderr || "");
      if (res.status !== 0) throw new Error(`${label}: exit ${res.status}: ${(res.stderr || res.stdout || "").slice(0, 800)}`);
      return parseJson(res.stdout, label);
    }

    const cat = jsonCore(["install", "catalog"], "published-catalog");
    expect(JSON.stringify((cat.entries || []).map((e) => e.id).sort()) === JSON.stringify([...ALL_IDS].sort()), "published catalog lists all four real products");
    for (const id of ALL_IDS) {
      const expected = liveIndex.artifacts.find((a) => a.id === id);
      const task = jsonCore(["install", id, "--yes"], `published-install-${id}`);
      expect(task.state === "succeeded", `published install ${id} succeeded`);
      const appDir = join(sb.localappdata, "auto", "apps", id);
      const receipt = JSON.parse(readText(join(appDir, ".auto-install.json")));
      expect(receipt.id === id && receipt.version === expected.version && receipt.archive_sha256 === expected.sha256, `published receipt ${id} matches`);
      await launchViaLauncher(sb, id, "published", logsDir, expect, record.launches);
    }
    record.result = { fresh_profile: sb.dir, installed: ALL_IDS.map((id) => `${id}@${VER[id]}`) };
  } catch (error) {
    failed = true;
    record.fatal = error.stack || String(error);
    log(`FATAL: ${record.fatal}`);
  }
  record.finished_at = new Date().toISOString();
  record.verdict = failed ? "fail" : "pass";
  record.counts = { passed: record.checks.filter((c) => c.ok).length, failed: record.checks.filter((c) => !c.ok).length };
  writeFileSync(join(runDir, "checks.log"), logLines.join("\n") + "\n", "utf8");
  writeFileSync(join(runDir, "result.json"), JSON.stringify(record, null, 2) + "\n", "utf8");
  log(`ASH-RELEASE PUBLISHED ${record.verdict.toUpperCase()} checks=${record.counts.passed}/${record.checks.length} run=${runDir}`);
  process.exitCode = failed ? 1 : 0;
}

const [mode, ...args] = process.argv.slice(2);
if (!["local", "baseline", "published"].includes(mode)) {
  console.error("usage: ash-release-runner.mjs local|baseline|published ...");
  process.exitCode = 2;
} else if (mode === "local") {
  const { values } = parseArgs({
    args,
    options: {
      core: { type: "string" },
      "autoedit-zip": { type: "string" },
      "autoedit-artifact": { type: "string" },
      "autoscape-zip": { type: "string" },
      "explorer-zip": { type: "string" },
      "explorer-artifact": { type: "string" },
      "ash-zip": { type: "string" },
      "ash-artifact": { type: "string" },
      "scape-candidate": { type: "string" },
      evidence: { type: "string" },
    },
    allowPositionals: false,
  });
  for (const key of ["core", "autoedit-zip", "autoedit-artifact", "autoscape-zip", "explorer-zip", "explorer-artifact", "ash-zip", "ash-artifact", "scape-candidate", "evidence"]) {
    if (!values[key]) throw new Error(`missing --${key}`);
  }
  await runLocal(values);
} else if (mode === "baseline") {
  const { values } = parseArgs({
    args,
    options: {
      baseline: { type: "string" },
      candidate: { type: "string" },
      "signed-snapshot": { type: "string" },
      "public-key": { type: "string" },
      "key-id": { type: "string" },
      "reviewed-artifact": { type: "string" },
      evidence: { type: "string" },
    },
    allowPositionals: false,
  });
  for (const key of ["baseline", "candidate", "signed-snapshot", "public-key", "key-id", "reviewed-artifact", "evidence"]) {
    if (!values[key]) throw new Error(`missing --${key}`);
  }
  await runBaseline(values);
} else {
  const { values } = parseArgs({
    args,
    options: {
      core: { type: "string" }, "public-key": { type: "string" }, trust: { type: "string" },
      "key-id": { type: "string" }, candidate: { type: "string" },
      "stable-index-url": { type: "string" }, "preview-index-url": { type: "string" },
      "site-base-url": { type: "string" }, evidence: { type: "string" },
    },
    allowPositionals: false,
  });
  for (const key of ["core", "public-key", "trust", "key-id", "candidate", "stable-index-url", "preview-index-url", "site-base-url", "evidence"]) {
    if (!values[key]) throw new Error(`missing --${key}`);
  }
  await runPublished(values);
}
