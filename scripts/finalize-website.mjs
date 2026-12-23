import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadDefaultTrust, verifyAndReconcileIndex } from "./prepare-website.mjs";

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function readBundleTexts(distDir, artifactId) {
  const files = [
    resolve(distDir, "index.html"),
    resolve(distDir, "packages", artifactId, "index.html"),
  ];
  const assetsDir = resolve(distDir, "assets");
  try {
    const entries = await readdir(assetsDir);
    for (const entry of entries) {
      if (entry.endsWith(".js") || entry.endsWith(".html")) {
        files.push(resolve(assetsDir, entry));
      }
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const contents = await Promise.all(files.map((file) => readFile(file, "utf8")));
  return { files, combined: contents.join("\n") };
}

export async function reconcileRenderedDist(distDir, indexBytes, trustOptions) {
  const anchors = trustOptions?.publicKeyPem
    ? trustOptions
    : await loadDefaultTrust(trustOptions);
  const verified = verifyAndReconcileIndex(indexBytes, anchors);
  const { artifact, index, envelope, target, installCommand, envelopeSha256, payloadSha256 } = verified;

  const catalogHtmlPath = resolve(distDir, "index.html");
  const detailHtmlPath = resolve(distDir, "packages", artifact.id, "index.html");
  const stableIndexPath = resolve(distDir, "v1", "stable", "index.json");

  const [catalogHtml, detailHtml, stableBytes] = await Promise.all([
    readFile(catalogHtmlPath, "utf8"),
    readFile(detailHtmlPath, "utf8"),
    readFile(stableIndexPath),
  ]);

  const rawBuffer = Buffer.isBuffer(indexBytes) ? indexBytes : Buffer.from(indexBytes);
  if (!stableBytes.equals(rawBuffer)) {
    throw new Error("dist/v1/stable/index.json does not match the verified input index bytes");
  }
  if (!catalogHtml.includes('data-pacs-page="catalog"')) {
    throw new Error("catalog index.html is missing data-pacs-page=\"catalog\"");
  }
  const expectedTitle = `<title>${escapeHtml(artifact.title)} · AutoPacs</title>`;
  if (!detailHtml.includes('data-pacs-page="detail"') || !detailHtml.includes(expectedTitle)) {
    throw new Error("package detail index.html failed metadata check");
  }

  const { files, combined } = await readBundleTexts(distDir, artifact.id);
  const requiredTokens = [
    ["id", artifact.id],
    ["title", artifact.title],
    ["version", artifact.version],
    ["target", target],
    ["install_command", installCommand],
    ["url", artifact.url],
    ["release_url", artifact.release_url],
    ["repository_url", artifact.repository_url],
    ["sha256", artifact.sha256],
    ["signed_index_path", "/v1/stable/index.json"],
  ];
  for (const [label, token] of requiredTokens) {
    if (!combined.includes(token)) {
      throw new Error(`rendered distribution missing reconciled ${label}: ${token}`);
    }
  }

  return {
    schema: "auto-pacs-reconciliation/1",
    channel: index.channel,
    sequence: index.sequence,
    expires_at: index.expires_at,
    key_id: envelope.key_id,
    envelope_sha256: envelopeSha256,
    payload_sha256: payloadSha256,
    source_commit: artifact.source_commit,
    id: artifact.id,
    version: artifact.version,
    target,
    install_command: installCommand,
    url: artifact.url,
    release_url: artifact.release_url,
    repository_url: artifact.repository_url,
    bytes: artifact.bytes,
    sha256: artifact.sha256,
    verified_files: files.length,
  };
}

async function main() {
  const [distArg, indexFile, previewIndexFile] = process.argv.slice(2);
  if (!distArg || !indexFile) {
    throw new Error("usage: finalize-website <dist> <verified-index.json> [preview-index.json]");
  }

  const dist = resolve(distArg);
  const rawIndex = await readFile(indexFile);
  const anchors = await loadDefaultTrust();
  const verified = verifyAndReconcileIndex(rawIndex, anchors);
  const { artifact } = verified;

  const detailPath = resolve(dist, "packages", artifact.id);
  const indexPath = resolve(dist, "index.html");
  const shell = await readFile(indexPath, "utf8");
  if (!shell.includes('<div id="app"></div>') || !shell.includes("<body>")) {
    throw new Error("unexpected AutoUI HTML shell");
  }

  const styles = await readFile(new URL("../website/browser/catalog.css", import.meta.url));
  const browser = await readFile(new URL("../website/browser/catalog.js", import.meta.url));
  const suffix = createHash("sha256").update(styles).update(browser).digest("hex").slice(0, 12);
  const stylesheet = `pacs-site-${suffix}.css`;
  const behavior = `pacs-site-${suffix}.js`;
  const html = shell
    .replaceAll('"./assets/', '"/assets/')
    .replace(/\s*<link rel="icon" href="\/favicon\.ico">/u, "")
    .replace("</head>", `  <link rel="stylesheet" href="/assets/${stylesheet}">\n    <script type="module" src="/assets/${behavior}"></script>\n  </head>`);

  await mkdir(detailPath, { recursive: true });
  await mkdir(resolve(dist, "v1", "stable"), { recursive: true });
  const detailTitle = escapeHtml(artifact.title);
  const writes = [
    writeFile(indexPath, html.replace("<body>", '<body data-pacs-page="catalog">')),
    writeFile(resolve(detailPath, "index.html"), html
      .replace("<body>", '<body data-pacs-page="detail">')
      .replace("<title>AutoPacs</title>", `<title>${detailTitle} · AutoPacs</title>`)),
    writeFile(resolve(dist, "assets", stylesheet), styles),
    writeFile(resolve(dist, "assets", behavior), browser),
    copyFile(indexFile, resolve(dist, "v1", "stable", "index.json")),
  ];

  let previewSha256 = null;
  if (previewIndexFile) {
    const previewBytes = await readFile(previewIndexFile);
    if (previewBytes.length === 0) throw new Error("empty preview index file");
    JSON.parse(previewBytes.toString("utf8"));
    previewSha256 = createHash("sha256").update(previewBytes).digest("hex");
    await mkdir(resolve(dist, "v1", "preview"), { recursive: true });
    writes.push(copyFile(previewIndexFile, resolve(dist, "v1", "preview", "index.json")));
  }

  await Promise.all(writes);
  const reconciliation = await reconcileRenderedDist(dist, rawIndex, anchors);
  if (previewSha256) reconciliation.preview_envelope_sha256 = previewSha256;
  await writeFile(resolve(dist, "reconciliation.json"), JSON.stringify(reconciliation, null, 2) + "\n");
  console.log(JSON.stringify(reconciliation));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
