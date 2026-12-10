import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const [dist, indexFile] = process.argv.slice(2);
if (!dist || !indexFile) throw new Error("usage: finalize-website <dist> <verified-index.json>");

const envelope = JSON.parse(await readFile(indexFile));
const [artifact] = JSON.parse(Buffer.from(envelope.payload_b64, "base64")).artifacts;
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(artifact.id)) throw new Error("invalid package path");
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
await mkdir(resolve(dist, "v1", "preview"), { recursive: true });
const detailTitle = artifact.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
await Promise.all([
  writeFile(indexPath, html.replace("<body>", '<body data-pacs-page="catalog">')),
  writeFile(resolve(detailPath, "index.html"), html
    .replace("<body>", '<body data-pacs-page="detail">')
    .replace("<title>AutoPacs</title>", `<title>${detailTitle} · AutoPacs</title>`)),
  writeFile(resolve(dist, "assets", stylesheet), styles),
  writeFile(resolve(dist, "assets", behavior), browser),
  copyFile(indexFile, resolve(dist, "v1", "preview", "index.json")),
]);
