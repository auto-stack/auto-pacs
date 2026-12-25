import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { loadDefaultTrust, verifyAndReconcileIndex } from "./prepare-website.mjs";

const NO_RUNTIME_REQUIREMENTS = "No additional runtime requirements declared.";

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function moduleScriptSources(html) {
  const sources = [];
  for (const match of html.matchAll(/<script\b[^>]*>/gu)) {
    const tag = match[0];
    if (!/\btype="module"/u.test(tag)) continue;
    const source = /\bsrc="([^"]+)"/u.exec(tag)?.[1];
    if (source) sources.push(source);
  }
  return sources;
}

function stylesheetSources(html) {
  const sources = [];
  for (const match of html.matchAll(/<link\b[^>]*>/gu)) {
    const tag = match[0];
    if (!/\brel="stylesheet"/u.test(tag)) continue;
    const source = /\bhref="([^"]+)"/u.exec(tag)?.[1];
    if (source) sources.push(source);
  }
  return sources;
}

function assetFile(distDir, url) {
  if (typeof url !== "string" || !url.startsWith("/assets/") || url.includes("?") || url.includes("#")) {
    throw new Error(`invalid rendered asset reference: ${url}`);
  }
  const root = resolve(distDir);
  const file = resolve(distDir, url.slice(1));
  if (file !== root && !file.startsWith(`${root}${sep}`)) {
    throw new Error(`rendered asset escapes the distribution: ${url}`);
  }
  return file;
}

function valueForms(value) {
  const text = String(value);
  const escaped = escapeHtml(text);
  return escaped === text ? [text] : [text, escaped];
}

function bundleIncludes(bundle, value) {
  return valueForms(value).some((form) => bundle.includes(form));
}

export async function reconcileRenderedDist(distDir, indexBytes, trustOptions) {
  const anchors = trustOptions?.publicKeyPem ? trustOptions : await loadDefaultTrust(trustOptions);
  const verified = verifyAndReconcileIndex(indexBytes, anchors);
  const { products, artifacts, index, envelope, envelopeSha256, payloadSha256 } = verified;
  const productIds = products.map((product) => product.id);
  const productIdSet = new Set(productIds);
  const readFiles = new Set();

  async function trackedRead(file) {
    readFiles.add(resolve(file));
    return readFile(file);
  }

  const rawBuffer = Buffer.isBuffer(indexBytes) ? indexBytes : Buffer.from(indexBytes);
  const stableIndexPath = resolve(distDir, "v1", "stable", "index.json");
  const stableBytes = await trackedRead(stableIndexPath);
  if (!stableBytes.equals(rawBuffer)) {
    throw new Error("dist/v1/stable/index.json does not match the verified input index bytes");
  }

  const catalogHtmlPath = resolve(distDir, "index.html");
  const catalogHtml = (await trackedRead(catalogHtmlPath)).toString("utf8");
  if (!catalogHtml.includes('data-pacs-page="catalog"')) {
    throw new Error('catalog index.html is missing data-pacs-page="catalog"');
  }
  if (!/<title>AutoPacs<\/title>/u.test(catalogHtml)) {
    throw new Error("catalog index.html is missing the AutoPacs title");
  }

  const catalogModules = moduleScriptSources(catalogHtml);
  const catalogShared = catalogModules.filter((url) => /\/assets\/pacs-site-[^/]+\.js$/u.test(url));
  if (catalogShared.length !== 1) {
    throw new Error(`catalog index.html must load one shared behavior script, found ${catalogShared.length}`);
  }
  const catalogBundles = catalogModules.filter((url) => !catalogShared.includes(url));
  if (catalogBundles.length !== 1) {
    throw new Error(`catalog index.html must load one A2Vue bundle, found ${catalogBundles.length}`);
  }
  const catalogStyles = stylesheetSources(catalogHtml);
  const catalogSharedStyles = catalogStyles.filter((url) => /\/assets\/pacs-site-[^/]+\.css$/u.test(url));
  if (catalogSharedStyles.length !== 1) {
    throw new Error(`catalog index.html must load one shared stylesheet, found ${catalogSharedStyles.length}`);
  }
  const catalogStylesheets = catalogStyles.filter((url) => !catalogSharedStyles.includes(url));
  if (catalogStylesheets.length !== 1) {
    throw new Error(`catalog index.html must load one A2Vue stylesheet, found ${catalogStylesheets.length}`);
  }
  await trackedRead(assetFile(distDir, catalogSharedStyles[0]));
  await trackedRead(assetFile(distDir, catalogStylesheets[0]));
  const catalogBundlePath = assetFile(distDir, catalogBundles[0]);
  const catalogBundle = (await trackedRead(catalogBundlePath)).toString("utf8");
  if (!catalogBundle.includes("/v1/stable/index.json")) {
    throw new Error("catalog bundle is missing the signed index path");
  }

  const rowPattern = /pacs-row-([a-z0-9]+(?:-[a-z0-9]+)*)/gu;
  const rows = [...catalogBundle.matchAll(rowPattern)].map((match) => match[1]);
  const rowCounts = new Map();
  for (const id of rows) rowCounts.set(id, (rowCounts.get(id) ?? 0) + 1);
  const extraRows = [...rowCounts.keys()].filter((id) => !productIdSet.has(id)).sort();
  const missingRows = productIds.filter((id) => !rowCounts.has(id)).sort();
  const repeatedRows = [...rowCounts].filter(([, count]) => count !== 1).map(([id]) => id).sort();
  if (extraRows.length > 0 || missingRows.length > 0 || repeatedRows.length > 0) {
    throw new Error(
      `catalog rows do not match reconciled products one-to-one: extra=[${extraRows.join(",")}] missing=[${missingRows.join(",")}] repeated=[${repeatedRows.join(",")}]`,
    );
  }

  const routePattern = /\/packages\/([a-z0-9]+(?:-[a-z0-9]+)*)\//gu;
  const catalogRoutes = new Set([...catalogBundle.matchAll(routePattern)].map((match) => match[1]));
  const extraRoutes = [...catalogRoutes].filter((id) => !productIdSet.has(id)).sort();
  const missingRoutes = productIds.filter((id) => !catalogRoutes.has(id)).sort();
  if (extraRoutes.length > 0 || missingRoutes.length > 0) {
    throw new Error(
      `catalog detail links do not match reconciled products one-to-one: extra=[${extraRoutes.join(",")}] missing=[${missingRoutes.join(",")}]`,
    );
  }

  const packagesDir = resolve(distDir, "packages");
  let packageEntries;
  try {
    packageEntries = await readdir(packagesDir, { withFileTypes: true });
  } catch (error) {
    throw new Error(`missing packages directory: ${error.message}`, { cause: error });
  }
  const detailDirectories = packageEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const expectedDirectories = [...productIds].sort();
  if (JSON.stringify(detailDirectories) !== JSON.stringify(expectedDirectories)) {
    throw new Error(
      `detail routes do not match reconciled products: expected=[${expectedDirectories.join(",")}] actual=[${detailDirectories.join(",")}]`,
    );
  }

  const detailBundles = new Map();
  for (const product of products) {
    const detailHtmlPath = resolve(packagesDir, product.id, "index.html");
    let detailHtml;
    try {
      detailHtml = (await trackedRead(detailHtmlPath)).toString("utf8");
    } catch (error) {
      throw new Error(`detail page missing for ${product.id}: ${error.message}`, { cause: error });
    }
    if (!detailHtml.includes('data-pacs-page="detail"')) {
      throw new Error(`detail page ${product.id} is missing data-pacs-page="detail"`);
    }
    if (!detailHtml.includes(`data-pacs-package-id="${escapeHtml(product.id)}"`)) {
      throw new Error(`detail page ${product.id} is bound to another package id`);
    }
    const expectedTitle = `<title>${escapeHtml(product.title)} · AutoPacs</title>`;
    if (!detailHtml.includes(expectedTitle)) {
      throw new Error(`detail page ${product.id} title does not match the reconciled package title`);
    }

    const detailModules = moduleScriptSources(detailHtml);
    const detailShared = detailModules.filter((url) => /\/assets\/pacs-site-[^/]+\.js$/u.test(url));
    if (detailShared.length !== 1) {
      throw new Error(`detail page ${product.id} must load one shared behavior script, found ${detailShared.length}`);
    }
    const detailBundleUrls = detailModules.filter((url) => !detailShared.includes(url));
    if (detailBundleUrls.length !== 1) {
      throw new Error(`detail page ${product.id} must load one A2Vue bundle, found ${detailBundleUrls.length}`);
    }
    const detailStyles = stylesheetSources(detailHtml);
    const detailSharedStyles = detailStyles.filter((url) => /\/assets\/pacs-site-[^/]+\.css$/u.test(url));
    if (detailSharedStyles.length !== 1) {
      throw new Error(`detail page ${product.id} must load one shared stylesheet, found ${detailSharedStyles.length}`);
    }
    const detailStylesheets = detailStyles.filter((url) => !detailSharedStyles.includes(url));
    if (detailStylesheets.length !== 1) {
      throw new Error(`detail page ${product.id} must load one A2Vue stylesheet, found ${detailStylesheets.length}`);
    }
    await trackedRead(assetFile(distDir, detailSharedStyles[0]));
    await trackedRead(assetFile(distDir, detailStylesheets[0]));
    const detailBundlePath = assetFile(distDir, detailBundleUrls[0]);
    const detailBundle = (await trackedRead(detailBundlePath)).toString("utf8");
    const previousOwner = detailBundles.get(detailBundlePath);
    if (previousOwner) {
      throw new Error(`detail pages ${previousOwner} and ${product.id} share the same A2Vue bundle`);
    }
    detailBundles.set(detailBundlePath, product.id);

    const markerPattern = /pacs-package-detail-([a-z0-9]+(?:-[a-z0-9]+)*)/gu;
    const markers = [...new Set([...detailBundle.matchAll(markerPattern)].map((match) => match[1]))];
    if (markers.length !== 1 || markers[0] !== product.id) {
      throw new Error(
        `detail page ${product.id} bundle binding is wrong: found [${markers.join(",")}]`,
      );
    }

    const requiredValues = [
      ["title", product.title],
      ["summary", product.summary],
      ["version", product.version],
      ["target", product.target],
      ["install_command", product.installCommand],
      ["url", product.url],
      ["release_url", product.release_url],
      ["repository_url", product.repository_url],
      ["sha256", product.sha256],
    ];
    for (const [label, value] of requiredValues) {
      if (!bundleIncludes(detailBundle, value)) {
        throw new Error(`detail page ${product.id} is missing reconciled ${label}: ${value}`);
      }
    }
    if (product.targets && product.targets.length > 1) {
      for (const t of product.targets) {
        for (const [label, value] of [
          ["target", t.target],
          ["version", t.version],
          ["url", t.url],
          ["release_url", t.release_url],
        ]) {
          if (!bundleIncludes(detailBundle, value)) {
            throw new Error(`detail page ${product.id} is missing reconciled multi-target ${label}: ${value}`);
          }
        }
      }
    }
    if (!detailBundle.includes("/v1/stable/index.json")) {
      throw new Error(`detail page ${product.id} is missing the signed index path`);
    }
    for (const requirement of product.runtime_requirements) {
      if (!bundleIncludes(detailBundle, requirement.name)) {
        throw new Error(`detail page ${product.id} is missing reconciled runtime requirement: ${requirement.name}`);
      }
    }
    if (product.runtime_requirements.length === 0 && !detailBundle.includes(NO_RUNTIME_REQUIREMENTS)) {
      throw new Error(`detail page ${product.id} is missing the empty runtime requirement message`);
    }
  }

  const summary = {
    schema: "auto-pacs-reconciliation/2",
    channel: index.channel,
    sequence: index.sequence,
    expires_at: index.expires_at,
    key_id: envelope.key_id,
    envelope_sha256: envelopeSha256,
    payload_sha256: payloadSha256,
    artifact_count: artifacts.length,
    product_count: products.length,
    reconciled_artifacts: artifacts.map((artifact) => ({
      id: artifact.id,
      version: artifact.version,
      os: artifact.os,
      arch: artifact.arch,
    })),
    products: products.map((product) => ({
      id: product.id,
      title: product.title,
      version: product.version,
      target: product.target,
      targets: product.targets,
      source_commit: product.source_commit,
      install_command: product.installCommand,
      url: product.url,
      release_url: product.release_url,
      repository_url: product.repository_url,
      bytes: product.bytes,
      sha256: product.sha256,
      detail_path: product.detailPath,
      runtime_requirements: product.runtime_requirements,
    })),
    verified_files: readFiles.size,
  };
  return summary;
}

function replaceBuildAssets(html, { scriptName, styleName }) {
  const next = html
    .replaceAll('"./assets/', '"/assets/')
    .replaceAll('"/assets/index.js"', `"/assets/${scriptName}"`)
    .replaceAll('"/assets/index.css"', `"/assets/${styleName}"`)
    .replace(/\s*<link rel="icon" href="\/favicon\.ico">/u, "");
  if (next.includes('"/assets/index.js"') || next.includes('"/assets/index.css"')) {
    throw new Error("built Vue shell still references an unbound asset");
  }
  return next;
}

function addSharedAssets(html, { stylesheet, behavior }) {
  if (!html.includes("</head>")) throw new Error("built Vue shell is missing </head>");
  return html.replace(
    "</head>",
    `  <link rel="stylesheet" href="/assets/${stylesheet}">\n    <script type="module" src="/assets/${behavior}"></script>\n  </head>`,
  );
}

function setBodyAttributes(html, attributes) {
  if (!/<body(?:\s[^>]*)?>/u.test(html)) throw new Error("built Vue shell is missing <body>");
  return html.replace(/<body(?:\s[^>]*)?>/u, `<body ${attributes}>`);
}

function setDetailTitle(html, title) {
  if (!html.includes("<title>AutoPacs</title>")) {
    throw new Error("built Vue shell is missing the AutoPacs title");
  }
  return html.replace("<title>AutoPacs</title>", `<title>${escapeHtml(title)} · AutoPacs</title>`);
}

async function swapDirectory(staging, destination) {
  const resolved = resolve(destination);
  let backup = null;
  if (existsSync(resolved)) {
    backup = `${resolved}.previous-${randomUUID()}`;
    await rename(resolved, backup);
  }
  try {
    await rename(staging, resolved);
  } catch (error) {
    if (backup) await rename(backup, resolved);
    throw error;
  }
  if (backup) await rm(backup, { recursive: true, force: true });
}

export async function composeWebsite({ destDir, sites, indexBytes, anchors, previewBytes }) {
  const verified = verifyAndReconcileIndex(indexBytes, anchors);
  const expectedIds = verified.products.map((product) => product.id);
  if (!Array.isArray(sites) || sites.length !== expectedIds.length) {
    throw new Error(`expected site builds for ${expectedIds.length} products, got ${sites?.length ?? 0}`);
  }
  const siteById = new Map();
  for (const site of sites) {
    if (!site || typeof site.id !== "string" || typeof site.distDir !== "string") {
      throw new Error("invalid built site entry");
    }
    if (siteById.has(site.id)) throw new Error(`duplicate built site for ${site.id}`);
    if (!expectedIds.includes(site.id)) throw new Error(`built site ${site.id} is not in the reconciled index`);
    siteById.set(site.id, resolve(site.distDir));
  }
  for (const id of expectedIds) {
    if (!siteById.has(id)) throw new Error(`missing built site for ${id}`);
  }

  const destination = resolve(destDir);
  const staging = `${destination}.staging-${randomUUID()}`;
  const styles = await readFile(new URL("../website/browser/catalog.css", import.meta.url));
  const browser = await readFile(new URL("../website/browser/catalog.js", import.meta.url));
  const suffix = sha256(Buffer.concat([styles, browser])).slice(0, 12);
  const stylesheet = `pacs-site-${suffix}.css`;
  const behavior = `pacs-site-${suffix}.js`;

  try {
    await mkdir(resolve(staging, "assets"), { recursive: true });

    const assetsById = new Map();
    for (const id of expectedIds) {
      const sourceDist = siteById.get(id);
      const sourceHtmlBuffer = await readFile(resolve(sourceDist, "index.html"));
      const sourceHtml = sourceHtmlBuffer.toString("utf8");
      if (!sourceHtml.includes('<div id="app"></div>')) {
        throw new Error(`built site ${id} does not have the AutoUI application shell`);
      }
      if (!sourceHtml.includes("<body>")) {
        throw new Error(`built site ${id} does not have a plain body element`);
      }
      const js = await readFile(resolve(sourceDist, "assets", "index.js"));
      const css = await readFile(resolve(sourceDist, "assets", "index.css"));
      const scriptName = `pacs-package-${id}-${sha256(js).slice(0, 12)}.js`;
      const styleName = `pacs-package-${id}-${sha256(css).slice(0, 12)}.css`;
      await writeFile(resolve(staging, "assets", scriptName), js);
      await writeFile(resolve(staging, "assets", styleName), css);
      assetsById.set(id, { sourceHtml, scriptName, styleName });

      const fontsDir = resolve(sourceDist, "fonts");
      if (!existsSync(resolve(staging, "fonts")) && existsSync(fontsDir)) {
        await cp(fontsDir, resolve(staging, "fonts"), { recursive: true });
      }
    }

    await writeFile(resolve(staging, "assets", stylesheet), styles);
    await writeFile(resolve(staging, "assets", behavior), browser);

    for (const id of expectedIds) {
      const assets = assetsById.get(id);
      let detailHtml = replaceBuildAssets(assets.sourceHtml, assets);
      detailHtml = addSharedAssets(detailHtml, { stylesheet, behavior });
      const product = verified.products.find((entry) => entry.id === id);
      detailHtml = setDetailTitle(detailHtml, product.title);
      detailHtml = setBodyAttributes(detailHtml, `data-pacs-page="detail" data-pacs-package-id="${escapeHtml(id)}"`);
      const detailDir = resolve(staging, "packages", id);
      await mkdir(detailDir, { recursive: true });
      await writeFile(resolve(detailDir, "index.html"), detailHtml);
    }

    const homeId = expectedIds[0];
    const homeAssets = assetsById.get(homeId);
    let homeHtml = replaceBuildAssets(homeAssets.sourceHtml, homeAssets);
    homeHtml = addSharedAssets(homeHtml, { stylesheet, behavior });
    homeHtml = setBodyAttributes(homeHtml, 'data-pacs-page="catalog"');
    await writeFile(resolve(staging, "index.html"), homeHtml);

    await mkdir(resolve(staging, "v1", "stable"), { recursive: true });
    await writeFile(resolve(staging, "v1", "stable", "index.json"), indexBytes);
    if (previewBytes) {
      if (previewBytes.length === 0) throw new Error("empty preview index file");
      JSON.parse(previewBytes.toString("utf8"));
      await mkdir(resolve(staging, "v1", "preview"), { recursive: true });
      await writeFile(resolve(staging, "v1", "preview", "index.json"), previewBytes);
    }

    const reconciliation = await reconcileRenderedDist(staging, indexBytes, anchors);
    if (previewBytes) {
      const written = await readFile(resolve(staging, "v1", "preview", "index.json"));
      if (!written.equals(previewBytes)) throw new Error("preview index was not preserved byte-for-byte");
      reconciliation.preview_envelope_sha256 = sha256(previewBytes);
    }
    await writeFile(
      resolve(staging, "reconciliation.json"),
      `${JSON.stringify(reconciliation, null, 2)}\n`,
    );
    await swapDirectory(staging, destination);
    return { distDir: destination, reconciliation };
  } catch (error) {
    await rm(staging, { recursive: true, force: true });
    throw error;
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      sites: { type: "string" },
      "public-key": { type: "string" },
      trust: { type: "string" },
      candidate: { type: "string" },
    },
  });
  const [distArg, indexFile, previewIndexFile] = positionals;
  if (!distArg || !indexFile) {
    throw new Error(
      "usage: finalize-website <dist> <verified-index.json> [preview-index.json] [--sites <sites.json>] [--public-key <pem>] [--trust <json>] [--candidate <json>]",
    );
  }

  const anchors = await loadDefaultTrust({
    publicKeyPath: values["public-key"],
    trustPath: values.trust,
    candidatePath: values.candidate,
  });
  const indexBytes = await readFile(indexFile);
  const previewBytes = previewIndexFile ? await readFile(previewIndexFile) : undefined;

  let sites;
  if (values.sites) {
    const manifest = JSON.parse(await readFile(values.sites, "utf8"));
    if (!manifest || manifest.schema !== "auto-pacs-build-sites/1" || !Array.isArray(manifest.sites)) {
      throw new Error("invalid sites manifest");
    }
    sites = manifest.sites.map((site) => ({ id: site.id, distDir: site.dist }));
  } else {
    const verified = verifyAndReconcileIndex(indexBytes, anchors);
    if (verified.products.length !== 1) {
      throw new Error("single-site finalize requires exactly one reconciled product; pass a sites manifest");
    }
    sites = [{ id: verified.products[0].id, distDir: distArg }];
  }

  const result = await composeWebsite({ destDir: distArg, sites, indexBytes, anchors, previewBytes });
  console.log(JSON.stringify(result.reconciliation));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
