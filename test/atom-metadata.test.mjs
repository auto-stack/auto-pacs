import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadAppPacAtom, loadProductsAtom } from "../scripts/atom-metadata.mjs";
import { packagePayload, verifyPayload } from "../scripts/package-payload.mjs";
import { renderWebsiteApp, verifyAndReconcileIndex } from "../scripts/prepare-website.mjs";
import { publishIndex } from "../scripts/publish-index.mjs";
import { testKey, testPublicKey } from "./support/fixture-key.mjs";
import { fixtureExpiresAt, fixtureNow, fixtureTrust, signCandidate } from "./support/website-catalog-fixture.mjs";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const productsAtPath = join(repoRoot, "catalog", "products.at");
const productsJsonPath = join(repoRoot, "catalog", "products.json");
const approvalsPath = join(repoRoot, "catalog", "approved-repositories.json");
const template = readFileSync(join(repoRoot, "website", "src", "front", "app.at"), "utf8");
const hostArch = process.arch === "arm64" ? "aarch64" : process.arch === "x64" ? "x86_64" : process.arch;

test("catalog/products.at matches products.json, approved-repositories.json, and ships valid SVGs", () => {
  const atom = loadProductsAtom(productsAtPath);
  const v1 = JSON.parse(readFileSync(productsJsonPath, "utf8"));
  const approvals = JSON.parse(readFileSync(approvalsPath, "utf8"));

  deepEqual(atom.v1Products, v1);
  for (const [id, repoUrl] of Object.entries(approvals)) {
    equal(atom.byId.get(id)?.repository, repoUrl, `approved repo mismatch for ${id}`);
  }
  for (const product of atom.products) {
    ok(product.icon, `${product.id} declares semantic icon`);
    ok(product.icon_file, `${product.id} declares icon_file`);
    const iconFull = join(repoRoot, product.icon_file);
    ok(existsSync(iconFull), `icon file exists: ${iconFull}`);
    const svg = readFileSync(iconFull, "utf8");
    ok(svg.includes("<svg") && svg.includes("</svg>"), `valid SVG: ${product.icon_file}`);
  }
});

test("loadAppPacAtom reads pac.at files from real sibling Auto apps", () => {
  const expectations = [
    { app: "auto-scape", id: "auto-scape", icon: "globe", category: "browser", optionalCategory: true },
    { app: "auto-explorer", id: "auto-explorer", icon: "folder", category: "system", title_zh: "文件管理器" },
    { app: "auto-jade", id: "auto-jade", icon: "book-open", category: "editor", title_zh: "玉简编辑" },
    { app: "auto-store", id: "auto-store", icon: "package", category: "system", title_zh: "Auto Store · 软件中心" },
    { app: "auto-todo", id: "auto-todo", icon: "list-checks", category: "productivity", title_zh: "AutoTodo · 专业事务与项目" },
    { app: "auto-reader", id: "auto-reader", icon: "book-open-text", category: "reading", title_zh: "AutoReader · 电子书与古籍阅读器" },
    { app: "auto-calendar", id: "auto-calendar", icon: "calendar", category: "productivity", title_zh: "AutoCalendar 日历" },
    { app: "auto-calc", id: "auto-calc", icon: "calculator", category: "utilities", title_zh: "AutoCalc 计算器" },
  ];
  for (const exp of expectations) {
    const pacPath = resolve(repoRoot, "..", exp.app, "pac.at");
    if (!existsSync(pacPath)) continue;
    const meta = loadAppPacAtom(pacPath, {
      os: "linux",
      arch: hostArch,
      source_commit: "a".repeat(40),
      tag: "v0.1.0",
      entrypoint: exp.id,
    });
    equal(meta.id, exp.id, `${exp.app} id`);
    equal(meta.icon, exp.icon, `${exp.app} icon`);
    if (exp.title_zh) equal(meta.title_zh, exp.title_zh, `${exp.app} title_zh`);
    if (!exp.optionalCategory) equal(meta.category, exp.category, `${exp.app} category`);
    ok(meta.repository_url?.startsWith("https://github.com/auto-stack/"), `${exp.app} repository_url`);
  }
});

test("end-to-end packaging from pac.at + products.at flows icon/title_zh/category to index and website", async (t) => {
  const prepDir = process.env.PACS_PAYLOAD_PREP;
  const packagerExe = process.env.PACS_PACKAGER ?? (prepDir ? join(prepDir, "build-packager", "pacs-packager") : undefined);
  const indexerExe = process.env.PACS_INDEXER ?? (prepDir ? join(prepDir, "build-indexer", "pacs-indexer") : undefined);
  if (!packagerExe || !indexerExe || !existsSync(packagerExe) || !existsSync(indexerExe)) {
    throw new Error("preparation failure: PACS_PACKAGER and PACS_INDEXER are required");
  }
  const pacPath = resolve(repoRoot, "..", "auto-explorer", "pac.at");
  ok(existsSync(pacPath), "auto-explorer/pac.at must exist");

  const root = mkdtempSync(join(tmpdir(), "pacs-atom-e2e-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const inputDir = join(root, "input");
  mkdirSync(inputDir, { recursive: true });
  writeFileSync(join(inputDir, "auto-explorer"), "#!/bin/sh\necho explorer\n");
  const outDir = join(root, "out");
  const pkg = packagePayload({
    inputDir,
    pac: pacPath,
    outputDir: outDir,
    os: "linux",
    arch: hostArch,
    commit: "c".repeat(40),
    tag: "v0.1.0",
    entrypoint: "auto-explorer",
    releaseNotes: "支持双栏文件浏览与快捷键操作",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });
  const verifiedPkg = verifyPayload({
    pac: pacPath,
    outputDir: outDir,
    os: "linux",
    arch: hostArch,
    commit: "c".repeat(40),
    tag: "v0.1.0",
    entrypoint: "auto-explorer",
    releaseNotes: "支持双栏文件浏览与快捷键操作",
    products: productsAtPath,
    approvals: approvalsPath,
    packager: packagerExe,
  });
  equal(verifiedPkg.verified, true);

  const artifact = JSON.parse(readFileSync(join(outDir, "artifact.json"), "utf8"));
  equal(artifact.id, "auto-explorer");
  equal(artifact.icon, "folder");
  equal(artifact.title_zh, "文件管理器");
  equal(artifact.category, "system");
  equal(artifact.release_notes, "支持双栏文件浏览与快捷键操作");
  deepEqual(artifact.keywords, ["files", "explorer", "文件管理器"]);

  const zipBytes = readFileSync(join(outDir, pkg.zip));
  const candidate = {
    schema: "auto-pacs-index/1",
    channel: "stable",
    sequence: 1,
    expires_at: fixtureExpiresAt,
    artifacts: [artifact],
  };
  const candidatePath = join(root, "candidate.json");
  writeFileSync(candidatePath, JSON.stringify(candidate));
  const indexPath = join(root, "index.json");
  await publishIndex({
    indexer: indexerExe,
    candidate: candidatePath,
    approvals: approvalsPath,
    output: indexPath,
    keyId: fixtureTrust.key_id,
    privateKey: testKey,
    publicKey: testPublicKey,
    fetchAsset: async () => new Response(zipBytes),
    now: fixtureNow,
  });

  const rawEnvelope = readFileSync(indexPath);
  const reconciled = verifyAndReconcileIndex(rawEnvelope, {
    publicKeyPem: testPublicKey,
    trust: fixtureTrust,
    candidate,
    now: fixtureNow,
  });
  equal(reconciled.products[0].icon, "folder");
  equal(reconciled.products[0].title_zh, "文件管理器");
  equal(reconciled.products[0].category, "system");

  const rendered = renderWebsiteApp(reconciled, template, { detailId: "auto-explorer" });
  ok(rendered.includes('icon (name: "folder", size: 26)'), "catalog row uses product icon");
  ok(rendered.includes('icon (name: "folder", size: 48)'), "detail hero uses product icon");
  ok(!/__[A-Z][A-Z0-9_]*__/u.test(rendered), "no unresolved template tokens");

  // Reject mismatch on optional field during website reconciliation
  const badCandidate = structuredClone(candidate);
  badCandidate.artifacts[0].icon = "globe";
  throws(
    () => verifyAndReconcileIndex(signCandidate(candidate), {
      publicKeyPem: testPublicKey,
      trust: fixtureTrust,
      candidate: badCandidate,
      now: fixtureNow,
    }),
    /field "icon" does not match release candidate/u,
  );
});
