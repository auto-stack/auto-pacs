import { deepEqual, equal, ok } from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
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
import { packagePayload, verifyPayload } from "../scripts/package-payload.mjs";
import { publishIndex } from "../scripts/publish-index.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";
import { fixtureExpiresAt, fixtureNow } from "./support/website-catalog-fixture.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workspaceRoot = resolve(repoRoot, "..");
const productsAtPath = join(repoRoot, "catalog", "products.at");
const prodApprovalsPath = join(repoRoot, "catalog", "approved-repositories.json");
const coreBin = resolve(workspaceRoot, "auto-man", "target", "debug", "auto");
const realBridgeElf = resolve(workspaceRoot, "auto-store", "bridge", "target", "debug", "auto-store-bridge");
const realPacAt = resolve(workspaceRoot, "auto-store", "pac.at");
const realAppAt = resolve(workspaceRoot, "auto-store", "src", "front", "app.at");
const realApiAt = resolve(workspaceRoot, "auto-store", "src", "back", "api.at");
const hostArch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : process.arch;
const KEY_ID = "drill-20261226";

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
        requests.push({ name, status: 206, bytes: slice.length, range });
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
    requests.push({ name, status: 200, bytes: buf.length, range: range ?? null });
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
        reset() {
          wireBytes = 0;
          requests = [];
        },
        stats() {
          return { wireBytes, requests: [...requests] };
        },
        close() {
          server.closeAllConnections?.();
          return new Promise((r) => server.close(r));
        },
      });
    });
  });
}

test("real-app Linux/arm64 release drill: Atom + filemap + zstpatch + install/update/rollback/uninstall", { timeout: 60_000 }, async (t) => {
  if (process.platform === "win32") return;
  const startedAt = Date.now();
  const { packagerExe, indexerExe } = requireTools();
  const root = mkdtempSync(join(tmpdir(), "pacs-drill-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  // Temporary approvals file adding auto-store without modifying production catalog/approved-repositories.json.
  const prodApprovals = JSON.parse(readFileSync(prodApprovalsPath, "utf8"));
  const drillApprovalsPath = join(root, "approved-repositories.json");
  writeFileSync(
    drillApprovalsPath,
    JSON.stringify({ ...prodApprovals, "auto-store": "https://github.com/auto-stack/auto-store" }, null, 2),
  );

  // Build v0.1.0 and v0.1.1 payloads from the real compiled auto-store-bridge ELF + real .at assets.
  const elfV1 = readFileSync(realBridgeElf);
  const trailer = Buffer.alloc(4096, 0x42);
  trailer.write("AUTO-STORE-DRILL-v0.1.1-TRAILER", 0, "utf8");
  const elfV2 = Buffer.concat([elfV1, trailer]);
  const elfV1Sha = sha256(elfV1);
  const elfV2Sha = sha256(elfV2);
  const appAtBuf = readFileSync(realAppAt);
  const apiAtBuf = readFileSync(realApiAt);

  const in1 = join(root, "in-v1");
  const in2 = join(root, "in-v2");
  for (const dir of [in1, in2]) {
    mkdirSync(join(dir, "assets", "front"), { recursive: true });
    mkdirSync(join(dir, "assets", "back"), { recursive: true });
    writeFileSync(join(dir, "assets", "front", "app.at"), appAtBuf);
    writeFileSync(join(dir, "assets", "back", "api.at"), apiAtBuf);
  }
  writeFileSync(join(in1, "auto-store"), elfV1, { mode: 0o755 });
  writeFileSync(join(in2, "auto-store"), elfV2, { mode: 0o755 });

  const pacV1Path = join(root, "pac-v1.at");
  writeFileSync(
    pacV1Path,
    readFileSync(realPacAt, "utf8").replace(/version:\s*"[^"]+"/u, 'version: "0.1.0"'),
    "utf8",
  );

  const pacV2Path = join(root, "pac-v2.at");
  writeFileSync(
    pacV2Path,
    readFileSync(realPacAt, "utf8").replace(/version:\s*"[^"]+"/u, 'version: "0.1.1"'),
    "utf8",
  );

  const outV1 = join(root, "out-v1");
  const pkg1 = packagePayload({
    inputDir: in1,
    pac: pacV1Path,
    outputDir: outV1,
    emitFilemap: true,
    os: "linux",
    arch: hostArch,
    commit: "1".repeat(40),
    tag: "v0.1.0",
    entrypoint: "auto-store",
    products: productsAtPath,
    approvals: drillApprovalsPath,
    packager: packagerExe,
  });

  const outV2 = join(root, "out-v2");
  const pkg2 = packagePayload({
    inputDir: in2,
    pac: pacV2Path,
    outputDir: outV2,
    emitFilemap: true,
    patchFromDir: outV1,
    os: "linux",
    arch: hostArch,
    commit: "2".repeat(40),
    tag: "v0.1.1",
    entrypoint: "auto-store",
    products: productsAtPath,
    approvals: drillApprovalsPath,
    packager: packagerExe,
  });

  ok(Array.isArray(pkg2.patches) && pkg2.patches.length === 1, "expected .zstpatch for v0.1.1");
  const art1 = JSON.parse(readFileSync(join(outV1, "artifact.json"), "utf8"));
  const art2 = JSON.parse(readFileSync(join(outV2, "artifact.json"), "utf8"));
  const zip1Buf = readFileSync(join(outV1, pkg1.zip));
  const zip2Buf = readFileSync(join(outV2, pkg2.zip));
  const fm2Bytes = readFileSync(join(outV2, `${pkg2.zip}.filemap.json`)).byteLength;
  const patch2 = art2.patches[0];

  equal(
    verifyPayload({
      pac: pacV2Path,
      outputDir: outV2,
      os: "linux",
      arch: hostArch,
      commit: "2".repeat(40),
      tag: "v0.1.1",
      entrypoint: "auto-store",
      products: productsAtPath,
      approvals: drillApprovalsPath,
      packager: packagerExe,
    }).verified,
    true,
  );

  // Sign seq 1 and seq 2 using real pacs-indexer + publishIndex.
  const idx1Path = join(root, "index-seq1.json");
  const idx2Path = join(root, "index-seq2.json");
  const cand1 = join(root, "cand1.json");
  const cand2 = join(root, "cand2.json");
  writeFileSync(
    cand1,
    JSON.stringify({ schema: "auto-pacs-index/1", channel: "stable", sequence: 1, expires_at: fixtureExpiresAt, artifacts: [art1] }),
  );
  writeFileSync(
    cand2,
    JSON.stringify({ schema: "auto-pacs-index/1", channel: "stable", sequence: 2, expires_at: fixtureExpiresAt, artifacts: [art2] }),
  );
  await publishIndex({
    indexer: indexerExe,
    candidate: cand1,
    approvals: drillApprovalsPath,
    output: idx1Path,
    keyId: KEY_ID,
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async () => new Response(zip1Buf),
    now: fixtureNow,
  });
  await publishIndex({
    indexer: indexerExe,
    candidate: cand2,
    approvals: drillApprovalsPath,
    output: idx2Path,
    keyId: KEY_ID,
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async () => new Response(zip2Buf),
    now: fixtureNow,
  });

  // Start local HTTP/1.1 Range server counting exact wire bytes.
  const srv = await startRangeServer([outV1, outV2]);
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
  cpSync(join(outV1, pkg1.zip), join(sandbox.archives, pkg1.zip));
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

  // 1. Catalog check: Atom metadata propagated cleanly.
  const catRes = await runCore(sandbox, ["install", "catalog"]);
  equal(catRes.status, 0, catRes.stderr);
  const catEntry = JSON.parse(catRes.stdout).entries.find((e) => e.id === "auto-store");
  ok(catEntry, "auto-store must appear in catalog");
  equal(catEntry.icon, "package");
  equal(catEntry.title_zh, "Auto Store · 软件中心");
  equal(catEntry.category, "system");
  equal(catEntry.mapping.version, "0.1.0");

  // 2. Install v0.1.0.
  const p1 = await runCore(sandbox, ["install", "plan", "--op", "install", "--id", "auto-store", "--scope", "user"]);
  equal(p1.status, 0, p1.stderr);
  const plan1 = JSON.parse(p1.stdout);
  const s1 = await runCore(sandbox, ["install", "submit", "--plan", plan1.plan_id]);
  equal(s1.status, 0, s1.stderr);
  equal(JSON.parse(s1.stdout).state, "succeeded");

  const appDir = join(sandbox.dataHome, "auto", "apps", "auto-store");
  const launcher = join(sandbox.dataHome, "auto", "bin", "auto-store");
  ok(existsSync(launcher), "launcher must exist after install");
  equal(sha256(readFileSync(join(appDir, "auto-store"))), elfV1Sha);

  // 3. Place user data file outside apps/<id>.
  const userPrefs = join(sandbox.dataHome, "auto-store-user", "prefs.json");
  mkdirSync(join(sandbox.dataHome, "auto-store-user"), { recursive: true });
  writeFileSync(userPrefs, '{"theme":"dark","drill":true}', "utf8");

  // 4. Publish seq 2 (v0.1.1) and perform incremental update over HTTP Range + zstd patch.
  srv.reset();
  cpSync(idx2Path, liveIndex);
  const p2 = await runCore(sandbox, ["install", "plan", "--op", "update", "--id", "auto-store", "--scope", "user"]);
  equal(p2.status, 0, p2.stderr);
  const plan2 = JSON.parse(p2.stdout);
  equal(plan2.target_version, "0.1.1");
  const s2 = await runCore(sandbox, ["install", "submit", "--plan", plan2.plan_id]);
  equal(s2.status, 0, s2.stderr);
  const sub2 = JSON.parse(s2.stdout);
  equal(sub2.state, "succeeded");

  const { wireBytes, requests } = srv.stats();
  const savingsPct = Number((((pkg2.bytes - wireBytes) / pkg2.bytes) * 100).toFixed(2));
  ok(wireBytes < pkg2.bytes * 0.05, `expected wireBytes ${wireBytes} < 5% of full zip ${pkg2.bytes}`);

  const task2 = JSON.parse((await runCore(sandbox, ["install", "task", sub2.task_id])).stdout);
  const stdoutTail = task2.outcome?.stdout_tail ?? "";
  ok(stdoutTail.includes("patched 1 files"), `expected patched 1 files in stdout_tail: ${stdoutTail}`);
  ok(stdoutTail.includes("reused 2 files"), `expected reused 2 files in stdout_tail: ${stdoutTail}`);

  const v2Dir = join(appDir, "versions", "0.1.1");
  equal(sha256(readFileSync(join(v2Dir, "auto-store"))), elfV2Sha);
  const reusedAppAt = join(v2Dir, "assets", "front", "app.at");
  const reusedApiAt = join(v2Dir, "assets", "back", "api.at");
  equal(lstatSync(reusedAppAt).isSymbolicLink(), false);
  equal(lstatSync(reusedApiAt).isSymbolicLink(), false);
  equal(sha256(readFileSync(reusedAppAt)), sha256(appAtBuf));
  equal(sha256(readFileSync(reusedApiAt)), sha256(apiAtBuf));

  // 5. Rollback to v0.1.0.
  const rb = await runCore(sandbox, ["install", "rollback", "auto-store"]);
  equal(rb.status, 0, rb.stderr);
  const rbJson = JSON.parse(rb.stdout);
  equal(rbJson.from_version, "0.1.1");
  equal(rbJson.to_version, "0.1.0");
  const activeTarget = readFileSync(join(appDir, ".auto-launch-target"), "utf8").trim();
  equal(sha256(readFileSync(join(appDir, activeTarget))), elfV1Sha);

  // 6. Preserve-data uninstall.
  const pu = await runCore(sandbox, ["install", "plan", "--op", "uninstall", "--id", "auto-store", "--scope", "user"]);
  equal(pu.status, 0, pu.stderr);
  const su = await runCore(sandbox, ["install", "submit", "--plan", JSON.parse(pu.stdout).plan_id]);
  equal(su.status, 0, su.stderr);
  equal(JSON.parse(su.stdout).state, "succeeded");
  equal(existsSync(appDir), false);
  equal(existsSync(launcher), false);
  equal(readFileSync(userPrefs, "utf8"), '{"theme":"dark","drill":true}');
  deepEqual(JSON.parse((await runCore(sandbox, ["install", "inventory"])).stdout).entries, []);

  const metrics = {
    app: "auto-store",
    target: `linux/${hostArch}`,
    elf_v1_bytes: elfV1.byteLength,
    elf_v2_bytes: elfV2.byteLength,
    zip_v1_bytes: pkg1.bytes,
    zip_v2_bytes: pkg2.bytes,
    filemap_v2_bytes: fm2Bytes,
    zstpatch_bytes: patch2.bytes,
    update_http_wire_bytes: wireBytes,
    savings_pct: savingsPct,
    http_requests: requests.map((r) => ({ name: r.name, status: r.status, bytes: r.bytes })),
    elapsed_ms: Date.now() - startedAt,
  };
  process.stdout.write(`RELEASE_DRILL_METRICS=${JSON.stringify(metrics)}\n`);
});
