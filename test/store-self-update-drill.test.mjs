import { deepEqual, equal, ok } from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, createPublicKey } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { packageAutoStoreLinux } from "../../auto-store/scripts/package-linux.mjs";
import { packagePayload } from "../scripts/package-payload.mjs";
import { publishIndex } from "../scripts/publish-index.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";
import { fixtureExpiresAt, fixtureNow } from "./support/website-catalog-fixture.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workspaceRoot = resolve(repoRoot, "..");
const productsAtPath = join(repoRoot, "catalog", "products.at");
const prodApprovalsPath = join(repoRoot, "catalog", "approved-repositories.json");
const coreBin = resolve(workspaceRoot, "auto-man", "target", "debug", "auto");
const realBridgeElf = resolve(workspaceRoot, "auto-store", "bridge", "target", "debug", "auto-store-bridge");
const realLauncherElf = resolve(workspaceRoot, "auto-store", "bridge", "target", "debug", "auto-store");
const realThemesAt = resolve(workspaceRoot, "auto-store", "vendor", "themes", "themes.at");
const explorerPacAt = resolve(workspaceRoot, "auto-explorer", "pac.at");
const hostArch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : process.arch;
const KEY_ID = "self-update-drill-20261226";

function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function requireTools() {
  const prepDir = process.env.PACS_PAYLOAD_PREP;
  const packagerExe = process.env.PACS_PACKAGER ?? (prepDir ? join(prepDir, "build-packager", "pacs-packager") : undefined);
  const indexerExe = process.env.PACS_INDEXER ?? (prepDir ? join(prepDir, "build-indexer", "pacs-indexer") : undefined);
  if (!packagerExe || !indexerExe || !existsSync(packagerExe) || !existsSync(indexerExe)) {
    throw new Error("preparation failure: PACS_PACKAGER and PACS_INDEXER are required");
  }
  if (!existsSync(coreBin)) throw new Error(`missing real auto CLI binary: ${coreBin}`);
  if (!existsSync(realBridgeElf)) throw new Error(`missing real auto-store-bridge ELF: ${realBridgeElf}`);
  if (!existsSync(realLauncherElf)) throw new Error(`missing real auto-store launcher ELF: ${realLauncherElf}`);
  return { packagerExe, indexerExe };
}

function runCore(sandbox, args) {
  const env = { ...process.env };
  for (const key of ["AUTO_PACS_PREVIEW", "AUTO_INSTALL_CATALOG", "AUTO_INSTALL_PROVIDER", "LOCALAPPDATA"]) {
    delete env[key];
  }
  Object.assign(env, {
    AUTO_INSTALL_STATE_DIR: sandbox.state,
    XDG_DATA_HOME: sandbox.dataHome,
    XDG_STATE_HOME: sandbox.xdgState,
  });
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(coreBin, args, { cwd: sandbox.outsideCwd, env });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      rejectPromise(new Error(`auto ${args.join(" ")} timed out`));
    }, 30_000);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (err) => {
      clearTimeout(timer);
      rejectPromise(err);
    });
    child.on("close", (status) => {
      clearTimeout(timer);
      resolvePromise({ status, stdout, stderr });
    });
  });
}

function runSimple(exe, args, cwd) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(exe, args, { cwd });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      rejectPromise(new Error(`${exe} ${args.join(" ")} timed out`));
    }, 10_000);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (c) => { stdout += c; });
    child.stderr.on("data", (c) => { stderr += c; });
    child.on("error", (err) => { clearTimeout(timer); rejectPromise(err); });
    child.on("close", (status) => { clearTimeout(timer); resolvePromise({ status, stdout, stderr }); });
  });
}

function waitForFile(path, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolvePromise, rejectPromise) => {
    const tick = () => {
      if (existsSync(path)) return resolvePromise();
      if (Date.now() > deadline) return rejectPromise(new Error(`timed out waiting for ${path}`));
      setTimeout(tick, 25);
    };
    tick();
  });
}

function startRangeServer(fileDirs) {
  let wireBytes = 0;
  let requests = [];
  const server = createServer((req, res) => {
    const rawPath = (req.url ?? "/").split("?")[0];
    const name = basename(decodeURIComponent(rawPath));
    let filePath = null;
    for (const dir of fileDirs) {
      const candidate = join(dir, name);
      if (existsSync(candidate)) {
        filePath = candidate;
        break;
      }
    }
    if (!filePath) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    const buf = readFileSync(filePath);
    const range = req.headers.range;
    if (range && /^bytes=\d+-\d+$/u.test(range)) {
      const [, s, e] = /^bytes=(\d+)-(\d+)$/u.exec(range);
      const start = Number(s);
      const end = Number(e);
      if (start <= end && end < buf.length) {
        const slice = buf.subarray(start, end + 1);
        wireBytes += slice.length;
        requests.push({ name, status: 206, bytes: slice.length });
        res.writeHead(206, {
          "Content-Type": "application/octet-stream",
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${start}-${end}/${buf.length}`,
          "Content-Length": String(slice.length),
        });
        res.end(slice);
        return;
      }
    }
    wireBytes += buf.length;
    requests.push({ name, status: 200, bytes: buf.length });
    res.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Content-Length": String(buf.length),
    });
    res.end(buf);
  });
  return new Promise((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolvePromise({
        baseUrl: `http://127.0.0.1:${port}`,
        reset() { wireBytes = 0; requests = []; },
        stats() { return { wireBytes, requests: [...requests] }; },
        close() {
          server.closeAllConnections?.();
          return new Promise((r) => server.close(r));
        },
      });
    });
  });
}

test("multi-app dual-platform release & live AutoStore self-update while running", { timeout: 60_000 }, async (t) => {
  if (process.platform === "win32") return;
  const startedAt = Date.now();
  const { packagerExe, indexerExe } = requireTools();
  const root = mkdtempSync(join(tmpdir(), "pacs-selfupd-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  // Temporary approvals file adding auto-store without modifying production catalog/approved-repositories.json.
  const prodApprovals = JSON.parse(readFileSync(prodApprovalsPath, "utf8"));
  const drillApprovalsPath = join(root, "approved-repositories.json");
  writeFileSync(
    drillApprovalsPath,
    JSON.stringify({ ...prodApprovals, "auto-store": "https://github.com/auto-stack/auto-store" }, null, 2),
  );

  // Package auto-store v0.1.0 & v0.1.1 using its real scripts/package-linux.mjs.
  const storeOutV1 = join(root, "store-v1");
  const storePkg1 = packageAutoStoreLinux({
    outputDir: storeOutV1,
    commit: "1".repeat(40),
    tag: "v0.1.0",
    version: "0.1.0",
    arch: hostArch,
    bridge: realBridgeElf,
    launcher: realLauncherElf,
    products: productsAtPath,
    approvals: drillApprovalsPath,
    packager: packagerExe,
  });

  const storeOutV2 = join(root, "store-v2");
  const storePkg2 = packageAutoStoreLinux({
    outputDir: storeOutV2,
    commit: "2".repeat(40),
    tag: "v0.1.1",
    version: "0.1.1",
    arch: hostArch,
    bridge: realBridgeElf,
    launcher: realLauncherElf,
    patchFromDir: storeOutV1,
    products: productsAtPath,
    approvals: drillApprovalsPath,
    packager: packagerExe,
    releaseNotes: "v0.1.1 自更新演练：验证运行中零中断升级与回滚",
  });

  // Package auto-explorer v0.1.0 for multi-app coexistence.
  const expIn = join(root, "exp-in");
  mkdirSync(expIn, { recursive: true });
  writeFileSync(join(expIn, "auto-explorer"), "#!/bin/sh\necho explorer-0.1.0\n", { mode: 0o755 });
  const expOut = join(root, "exp-v1");
  const expPkg = packagePayload({
    inputDir: expIn,
    pac: explorerPacAt,
    outputDir: expOut,
    emitFilemap: true,
    os: "linux",
    arch: hostArch,
    commit: "3".repeat(40),
    tag: "v0.1.0",
    entrypoint: "auto-explorer",
    releaseNotes: "双栏文件管理首版",
    products: productsAtPath,
    approvals: drillApprovalsPath,
    packager: packagerExe,
  });

  const storeArt1 = JSON.parse(readFileSync(join(storeOutV1, "artifact.json"), "utf8"));
  const storeArt2 = JSON.parse(readFileSync(join(storeOutV2, "artifact.json"), "utf8"));
  const expArt1 = JSON.parse(readFileSync(join(expOut, "artifact.json"), "utf8"));

  // Companion windows/x86_64 record to verify dual-platform coexistence in the signed index.
  const winBytes = Buffer.from("windows-x64-companion");
  const winArt = {
    ...structuredClone(expArt1),
    os: "windows",
    arch: "x86_64",
    url: "https://github.com/auto-stack/auto-explorer/releases/download/v0.1.0/auto-explorer-0.1.0-windows-x86_64-333333333333.zip",
    bytes: winBytes.byteLength,
    sha256: sha256(winBytes),
    entrypoint: "payload/auto-explorer.exe",
  };
  delete winArt.filemap_url;
  delete winArt.filemap_sha256;

  const assetMap = new Map([
    [storeArt1.url, readFileSync(join(storeOutV1, storePkg1.zip))],
    [storeArt2.url, readFileSync(join(storeOutV2, storePkg2.zip))],
    [expArt1.url, readFileSync(join(expOut, expPkg.zip))],
    [winArt.url, winBytes],
  ]);

  const signSeq = async (sequence, artifacts, outPath) => {
    const candPath = join(root, `cand-${sequence}.json`);
    writeFileSync(
      candPath,
      JSON.stringify({ schema: "auto-pacs-index/1", channel: "stable", sequence, expires_at: fixtureExpiresAt, artifacts }),
    );
    await publishIndex({
      indexer: indexerExe,
      candidate: candPath,
      approvals: drillApprovalsPath,
      output: outPath,
      keyId: KEY_ID,
      privateKey: testKey,
      publicKey: testPublicKey,
      fetchAsset: async (url) => {
        const buf = assetMap.get(url.href);
        ok(buf, `unexpected asset URL: ${url.href}`);
        return new Response(buf);
      },
      now: fixtureNow,
    });
  };

  const idx1Path = join(root, "idx-1.json");
  const idx2Path = join(root, "idx-2.json");
  await signSeq(1, [storeArt1, expArt1, winArt], idx1Path);
  await signSeq(2, [storeArt2, expArt1, winArt], idx2Path);

  const srv = await startRangeServer([storeOutV1, storeOutV2, expOut]);
  t.after(() => srv.close());

  const spki = createPublicKey(testPublicKey).export({ format: "der", type: "spki" });
  const publicKeyB64 = spki.subarray(spki.length - 32).toString("base64");
  const sandbox = {
    state: join(root, "sb", "state"),
    dataHome: join(root, "sb", "data"),
    xdgState: join(root, "sb", "xdg-state"),
    archives: join(root, "sb", "archives"),
    outsideCwd: join(root, "sb", "cwd"),
  };
  for (const d of Object.values(sandbox)) mkdirSync(d, { recursive: true });
  const liveIndex = join(root, "sb", "live-index.json");
  cpSync(idx1Path, liveIndex);
  cpSync(join(storeOutV1, storePkg1.zip), join(sandbox.archives, storePkg1.zip));
  cpSync(join(expOut, expPkg.zip), join(sandbox.archives, expPkg.zip));
  writeFileSync(
    join(sandbox.state, "pacs-trust.json"),
    JSON.stringify({
      key_id: KEY_ID,
      public_key_b64: publicKeyB64,
      fixture_index: liveIndex,
      fixture_archives: sandbox.archives,
      fixture_base_url: srv.baseUrl,
    }),
  );

  // 1. Catalog check for both apps + Atom metadata including release_notes.
  const cat = JSON.parse((await runCore(sandbox, ["install", "catalog"])).stdout);
  const storeCat = cat.entries.find((e) => e.id === "auto-store");
  const expCat = cat.entries.find((e) => e.id === "auto-explorer");
  ok(storeCat && expCat);
  equal(storeCat.mapping.platform.os, "linux");
  equal(storeCat.mapping.platform.arch, hostArch);
  equal(storeCat.title_zh, "Auto Store · 软件中心");
  equal(storeCat.category, "system");
  ok(storeCat.release_notes.includes("自动检查更新"));
  equal(expCat.release_notes, "双栏文件管理首版");

  // 2. Install both apps and verify .desktop entries.
  for (const id of ["auto-store", "auto-explorer"]) {
    const p = await runCore(sandbox, ["install", "plan", "--op", "install", "--id", id, "--scope", "user"]);
    equal(p.status, 0, p.stderr);
    const s = await runCore(sandbox, ["install", "submit", "--plan", JSON.parse(p.stdout).plan_id]);
    equal(s.status, 0, s.stderr);
    equal(JSON.parse(s.stdout).state, "succeeded");
  }
  const appsDir = join(sandbox.dataHome, "applications");
  const storeDesktop = join(appsDir, "auto-pacs-auto-store.desktop");
  const expDesktop = join(appsDir, "auto-pacs-auto-explorer.desktop");
  ok(existsSync(storeDesktop) && existsSync(expDesktop));
  const storeDeskV1 = readFileSync(storeDesktop, "utf8");
  ok(storeDeskV1.includes("Name[zh_CN]=Auto Store · 软件中心"));
  ok(storeDeskV1.includes("X-AutoPacs-Version=0.1.0"));

  const storeLauncher = join(sandbox.dataHome, "auto", "bin", "auto-store");
  const expLauncher = join(sandbox.dataHome, "auto", "bin", "auto-explorer");
  equal((await runSimple(storeLauncher, ["--self-check"], sandbox.outsideCwd)).stdout.trim(), "ok 0.1.0");

  // 3. Keep old auto-store v0.1.0 actively running while self-updating to v0.1.1!
  const readyFile = join(root, "v1-ready.txt");
  const stopFile = join(root, "v1-stop.txt");
  const oldProc = spawn(storeLauncher, ["--hold", readyFile, stopFile], { cwd: sandbox.outsideCwd });
  let oldStdout = "";
  oldProc.stdout.setEncoding("utf8");
  oldProc.stdout.on("data", (c) => { oldStdout += c; });
  const oldExitPromise = new Promise((r) => oldProc.on("close", (code) => r(code)));
  await waitForFile(readyFile);
  ok(readFileSync(readyFile, "utf8").startsWith("0.1.0|"));

  srv.reset();
  cpSync(idx2Path, liveIndex);
  const pu = await runCore(sandbox, ["install", "plan", "--op", "update", "--id", "auto-store", "--scope", "user"]);
  equal(pu.status, 0, pu.stderr);
  const planU = JSON.parse(pu.stdout);
  equal(planU.target_version, "0.1.1");
  const su = await runCore(sandbox, ["install", "submit", "--plan", planU.plan_id]);
  equal(su.status, 0, su.stderr);
  const subU = JSON.parse(su.stdout);
  equal(subU.state, "succeeded");

  // Confirm old v0.1.0 process was still alive during update, then stop it cleanly.
  equal(oldProc.exitCode, null, "running v0.1.0 process must remain undisturbed during self-update");
  writeFileSync(stopFile, "stop\n");
  equal(await oldExitPromise, 0);
  ok(oldStdout.includes("stopped 0.1.0"));

  const { wireBytes, requests } = srv.stats();
  const savingsPct = Number((((storePkg2.bytes - wireBytes) / storePkg2.bytes) * 100).toFixed(2));
  ok(wireBytes < storePkg2.bytes * 0.05, `expected wireBytes ${wireBytes} < 5% of full zip ${storePkg2.bytes}`);

  const taskU = JSON.parse((await runCore(sandbox, ["install", "task", subU.task_id])).stdout);
  const stdoutTail = taskU.outcome?.stdout_tail ?? "";
  ok(stdoutTail.includes("saved 99."), `expected saved 99.x% in stdout_tail: ${stdoutTail}`);

  // Verify both native ELFs and vendor/themes/themes.at were locally reused (non-symlink) inside v0.1.1.
  const v2Dir = join(sandbox.dataHome, "auto", "apps", "auto-store", "versions", "0.1.1");
  const reusedElf = join(v2Dir, "auto-store-bridge");
  const reusedLauncher = join(v2Dir, "auto-store");
  const reusedThemes = join(v2Dir, "vendor", "themes", "themes.at");
  for (const [reused, orig] of [
    [reusedElf, realBridgeElf],
    [reusedLauncher, realLauncherElf],
    [reusedThemes, realThemesAt],
  ]) {
    equal(lstatSync(reused).isSymbolicLink(), false);
    equal(sha256(readFileSync(reused)), sha256(readFileSync(orig)));
  }

  // Restarting auto-store now launches v0.1.1; .desktop tracks v0.1.1; auto-explorer stays intact.
  equal((await runSimple(storeLauncher, ["--version"], sandbox.outsideCwd)).stdout.trim(), "0.1.1");
  ok(readFileSync(storeDesktop, "utf8").includes("X-AutoPacs-Version=0.1.1"));
  equal((await runSimple(expLauncher, [], sandbox.outsideCwd)).stdout.trim(), "explorer-0.1.0");

  // Rollback restores v0.1.0 + .desktop version 0.1.0.
  const rb = await runCore(sandbox, ["install", "rollback", "auto-store"]);
  equal(rb.status, 0, rb.stderr);
  equal((await runSimple(storeLauncher, ["--version"], sandbox.outsideCwd)).stdout.trim(), "0.1.0");
  ok(readFileSync(storeDesktop, "utf8").includes("X-AutoPacs-Version=0.1.0"));
  deepEqual(
    JSON.parse((await runCore(sandbox, ["install", "inventory"])).stdout).entries.map((e) => [e.package_id, e.version]).sort(),
    [["auto-explorer", "0.1.0"], ["auto-store", "0.1.0"]],
  );

  const metrics = {
    target: `linux/${hostArch}`,
    launcher_elf_bytes: readFileSync(realLauncherElf).byteLength,
    bridge_elf_bytes: readFileSync(realBridgeElf).byteLength,
    store_v1_zip_bytes: storePkg1.bytes,
    store_v2_zip_bytes: storePkg2.bytes,
    self_update_wire_bytes: wireBytes,
    savings_pct: savingsPct,
    http_requests: requests,
    stdout_tail: stdoutTail,
    elapsed_ms: Date.now() - startedAt,
  };
  process.stdout.write(`SELF_UPDATE_DRILL_METRICS=${JSON.stringify(metrics)}\n`);
});
