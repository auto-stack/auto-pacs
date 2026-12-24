import { deepEqual, equal, ok } from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join, resolve, sep } from "node:path";
import { after, before, test } from "node:test";
import { verifyAndReconcileIndex } from "../scripts/prepare-website.mjs";
import { testPublicKey } from "./support/fixture-key.mjs";
import { autoUiRoot } from "./support/tooling.mjs";
import { fixtureCandidate, fixtureNow, fixtureTrust, signCandidate } from "./support/website-catalog-fixture.mjs";

const dist = process.env.PACS_BROWSER_DIST;
if (!dist || !existsSync(join(dist, "index.html"))) {
  throw new Error(
    "PREPARATION_REQUIRED: run `node test/support/prepare-browser-site.mjs --out <scratch-dir>`, then set PACS_BROWSER_DIST to the reported dist directory",
  );
}

const candidate = fixtureCandidate({ count: 6, sequence: 7 });
const raw = signCandidate(candidate);
const verified = verifyAndReconcileIndex(raw, {
  publicKeyPem: testPublicKey,
  trust: fixtureTrust,
  candidate,
  now: fixtureNow,
});
const products = verified.products;
const ids = products.map((product) => product.id);
const byId = new Map(products.map((product) => [product.id, product]));

const uiRoot = autoUiRoot();
if (!uiRoot) throw new Error("PREPARATION_REQUIRED: set AUTO_UI_ROOT to the AutoUI dependency checkout");
const requireAutoUi = createRequire(join(uiRoot, "package.json"));
const { chromium } = requireAutoUi("playwright");

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".ttf", "font/ttf"],
  [".txt", "text/plain; charset=utf-8"],
]);

let server;
let baseUrl;
let browser;

before(async () => {
  const root = resolve(dist);
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.endsWith("/")) pathname += "index.html";
      const file = resolve(root, `.${pathname}`);
      if (file !== root && !file.startsWith(`${root}${sep}`)) {
        response.writeHead(400);
        response.end("bad path");
        return;
      }
      const bytes = await readFile(file);
      const extension = /\.[^./]+$/u.exec(pathname)?.[0] ?? "";
      response.writeHead(200, { "content-type": mimeTypes.get(extension) ?? "application/octet-stream" });
      response.end(bytes);
    } catch {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("not found");
    }
  });
  await new Promise((resolveListen) => server.listen(0, "127.0.0.1", resolveListen));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  const launchOptions = { headless: true };
  if (process.env.PACS_BROWSER_EXECUTABLE) {
    launchOptions.executablePath = process.env.PACS_BROWSER_EXECUTABLE;
  } else {
    launchOptions.channel = process.env.PACS_BROWSER_CHANNEL || "msedge";
  }
  browser = await chromium.launch(launchOptions);
});

after(async () => {
  await browser?.close();
  await new Promise((resolveClose) => server?.close(resolveClose));
});

async function openPage(context, pathname) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(`${baseUrl}${pathname}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".pacs-site");
  return { page, response, errors };
}

async function newContext(options = {}) {
  return browser.newContext({ viewport: { width: 1280, height: 900 }, ...options });
}

async function expectDetail(page, product) {
  equal(await page.title(), `${product.title} · AutoPacs`);
  equal(await page.locator("body").getAttribute("data-pacs-page"), "detail");
  equal(await page.locator("body").getAttribute("data-pacs-package-id"), product.id);
  equal((await page.locator(".pacs-package-hero h1").textContent()).trim(), product.title);
  equal((await page.locator(".pacs-package-hero p").textContent()).trim(), product.summary);
  equal((await page.locator(".pacs-command code").textContent()).trim(), product.installCommand);
  equal((await page.locator(".pacs-checksum code").textContent()).trim(), product.sha256);
  equal(await page.locator(".pacs-download a").getAttribute("href"), product.url);
  equal(await page.locator(".pacs-releases tbody td:nth-child(1)").textContent(), `v${product.version}`);
  equal(await page.locator(".pacs-releases tbody td:nth-child(2)").textContent(), product.target);
  equal(await page.locator(".pacs-releases tbody a").getAttribute("href"), product.release_url);
  equal(await page.locator(".pacs-metadata > a").getAttribute("href"), product.repository_url);
  equal((await page.locator(".pacs-metadata dd code").first().textContent()).trim(), product.id);
  equal(await page.locator(".pacs-breadcrumb").textContent().then((text) => text.replace(/\s+/gu, " ").trim()), `Catalog/${product.title}`);

  const runtimeNames = product.runtime_requirements.map((requirement) => requirement.name);
  if (runtimeNames.length === 0) {
    equal(await page.locator(".pacs-metadata ul").count(), 0);
    equal(
      (await page.locator(".pacs-metadata dl p").textContent()).trim(),
      "No additional runtime requirements declared.",
    );
  } else {
    equal(await page.locator(".pacs-metadata ul li").count(), runtimeNames.length);
    deepEqual(await page.locator(".pacs-metadata ul li").allTextContents().then((items) => items.map((text) => text.trim())), runtimeNames);
  }
}

test("V-03 desktop catalog lists all products, filters name/summary/id/platform and enters the second row", async () => {
  const context = await newContext();
  try {
    const { page, response, errors } = await openPage(context, "/");
    equal(response.status(), 200);
    equal(await page.locator(".pacs-catalog-row").count(), 6);
    deepEqual(await page.locator(".pacs-catalog-row h2").allTextContents().then((values) => values.map((text) => text.trim())), ids.map((id) => byId.get(id).title));
    deepEqual(await page.locator(".pacs-catalog-row > a").evaluateAll((links) => links.map((link) => link.getAttribute("href"))), ids.map((id) => `/packages/${id}/`));
    equal(await page.locator(".pacs-result-count").textContent(), "6 packages found");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 6);

    const search = page.locator("#package-search");
    await search.fill("alpha");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 1);
    equal(await page.locator(".pacs-catalog-row:visible h2").textContent(), "Alpha App");
    equal(await page.locator(".pacs-result-count").textContent(), "1 package found");
    ok(new URL(page.url()).searchParams.get("q") === "alpha");
    equal(await page.locator(".pacs-catalog-title span").textContent(), "Search packages");

    await search.fill("preview safely");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 1);
    equal(await page.locator(".pacs-catalog-row:visible h2").textContent(), byId.get("charlie-app").title);

    await search.fill("sample application");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 3);
    equal(await page.locator(".pacs-result-count").textContent(), "3 packages found");
    deepEqual(
      await page.locator(".pacs-catalog-row:visible h2").allTextContents().then((values) => values.map((text) => text.trim())),
      ["Alpha App", "Bravo App", "Foxtrot App"],
    );

    await page.locator("#package-platform").selectOption("Windows x64");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 3);
    ok(new URL(page.url()).searchParams.get("platform") === "Windows x64");
    ok(new URL(page.url()).searchParams.get("q") === "sample application");

    await search.fill("echo-app");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 1);
    equal(await page.locator(".pacs-catalog-row:visible h2").textContent(), byId.get("echo-app").title);

    await search.fill("");
    await page.locator("#package-platform").selectOption("");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 6);
    equal(new URL(page.url()).search, "");
    equal(await page.locator(".pacs-catalog-title span").textContent(), "Auto software");

    await page.locator(".pacs-catalog-row > a").nth(1).click();
    await page.waitForURL(/\/packages\/bravo-app\/$/u);
    await page.waitForSelector(".pacs-package-hero h1");
    await expectDetail(page, byId.get("bravo-app"));
    equal(errors.length, 0, `page errors: ${errors.join("; ")}`);
  } finally {
    await context.close();
  }
});

test("V-03 query escaping, no-result clear, keyboard entry and back restore filtering", async () => {
  const context = await newContext();
  try {
    const { page, errors } = await openPage(context, "/");
    const search = page.locator("#package-search");

    await search.fill("no-such-package");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 0);
    equal(await page.locator(".pacs-result-count").textContent(), "0 packages found");
    ok(await page.locator(".pacs-catalog").evaluate((element) => element.classList.contains("pacs-no-results")));
    ok(await page.locator(".pacs-empty").isVisible());
    equal(await page.locator(".pacs-empty").getAttribute("hidden"), null);
    await page.locator(".pacs-reset-empty").click();
    equal(await search.inputValue(), "");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 6);
    equal(new URL(page.url()).search, "");

    await search.fill("charlie");
    await search.press("Escape");
    equal(await search.inputValue(), "");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 6);

    await search.fill("charlie");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 1);
    await page.locator(".pacs-catalog-row:visible > a").click();
    await page.waitForURL(/\/packages\/charlie-app\/$/u);
    await page.waitForSelector(".pacs-package-hero h1");

    await page.goBack();
    await page.waitForURL(/\/\?q=charlie$/u);
    await page.waitForSelector(".pacs-site");
    await page.waitForFunction(() => document.querySelectorAll(".pacs-catalog-row:not([hidden])").length === 1);
    equal(await page.locator("#package-search").inputValue(), "charlie");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 1);
    equal(await page.locator(".pacs-catalog-row:visible h2").textContent(), byId.get("charlie-app").title);

    // Keyboard access: tab into the visible row's link and activate it with Enter.
    await page.locator(".pacs-catalog-row:visible a").focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/packages\/charlie-app\/$/u);
    await page.waitForSelector(".pacs-package-hero h1");
    await expectDetail(page, byId.get("charlie-app"));
    equal(errors.length, 0, `page errors: ${errors.join("; ")}`);
  } finally {
    await context.close();
  }
});

test("V-03 all six detail routes load directly, refresh, and show their own mixed runtime data", async () => {
  const context = await newContext();
  try {
    for (const product of products) {
      const { page, response, errors } = await openPage(context, product.detailPath);
      equal(response.status(), 200, `status for ${product.detailPath}`);
      await expectDetail(page, product);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector(".pacs-site");
      await expectDetail(page, product);
      equal(page.url(), `${baseUrl}${product.detailPath}`.replace(/\/$/u, "/"));
      equal(errors.length, 0, `page errors for ${product.id}: ${errors.join("; ")}`);
      await page.close();
    }
    equal(products.find((product) => product.id === "delta-app").runtime_requirements.length, 0);
    equal(products.find((product) => product.id === "alpha-app").runtime_requirements.length, 3);
  } finally {
    await context.close();
  }
});

test("V-03 copy install command and SHA-256, then keep selected text when clipboard access fails", async () => {
  const context = await newContext({ permissions: ["clipboard-read", "clipboard-write"] });
  try {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseUrl).origin });
    const { page, errors } = await openPage(context, "/packages/charlie-app/");
    const product = byId.get("charlie-app");
    const waitStatus = (selector, expected) =>
      page.waitForFunction(
        ({ selector, expected }) => document.querySelector(selector)?.textContent.trim() === expected,
        { selector, expected },
        { timeout: 5000 },
      );
    await page.locator(".pacs-copy-command").click();
    await waitStatus(".pacs-command-status", "Install command copied.");
    equal((await page.locator(".pacs-command-status").textContent()).trim(), "Install command copied.");
    equal(await page.evaluate(() => navigator.clipboard.readText()), product.installCommand);
    await page.locator(".pacs-copy-checksum").click();
    await waitStatus(".pacs-copy-status", "SHA-256 copied.");
    equal((await page.locator(".pacs-copy-status").textContent()).trim(), "SHA-256 copied.");
    equal(await page.evaluate(() => navigator.clipboard.readText()), product.sha256);

    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: { writeText: () => Promise.reject(new Error("clipboard denied")) },
      });
    });
    await page.locator(".pacs-copy-command").click();
    await waitStatus(".pacs-command-status", "Install command selected. Use your browser’s copy command.");
    equal((await page.locator(".pacs-command-status").textContent()).trim(), "Install command selected. Use your browser’s copy command.");
    equal(await page.evaluate(() => window.getSelection().toString().trim()), product.installCommand);
    await page.locator(".pacs-copy-checksum").click();
    await waitStatus(".pacs-copy-status", "SHA-256 selected. Use your browser’s copy command.");
    equal((await page.locator(".pacs-copy-status").textContent()).trim(), "SHA-256 selected. Use your browser’s copy command.");
    equal(await page.evaluate(() => window.getSelection().toString().trim()), product.sha256);
    equal(errors.length, 0, `page errors: ${errors.join("; ")}`);
  } finally {
    await context.close();
  }
});

test("V-03 390px layout is single-column without horizontal overflow and keeps the second row reachable", async () => {
  const context = await newContext({ viewport: { width: 390, height: 844 } });
  try {
    const { page, errors } = await openPage(context, "/");
    equal(await page.locator(".pacs-catalog-row:visible").count(), 6);
    const catalogOverflow = await page.evaluate(() => ({
      document: document.documentElement.scrollWidth - window.innerWidth,
      body: document.body.scrollWidth - window.innerWidth,
      rows: [...document.querySelectorAll(".pacs-catalog-row")].filter((row) => !row.hidden).map((row) => Math.max(0, row.getBoundingClientRect().right - window.innerWidth)),
    }));
    ok(catalogOverflow.document <= 1, `catalog document overflow ${catalogOverflow.document}px`);
    ok(catalogOverflow.body <= 1, `catalog body overflow ${catalogOverflow.body}px`);
    ok(catalogOverflow.rows.every((value) => value <= 1), `catalog row overflow ${catalogOverflow.rows}`);

    await page.locator(".pacs-catalog-row > a").nth(1).click();
    await page.waitForURL(/\/packages\/bravo-app\/$/u);
    await page.waitForSelector(".pacs-package-hero h1");
    const layout = await page.evaluate(() => {
      const element = document.querySelector(".pacs-detail-layout");
      const columns = getComputedStyle(element).gridTemplateColumns.split(/\s+/u).filter(Boolean);
      const footer = document.querySelector(".pacs-detail-footer");
      return {
        columns: columns.length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        footerRight: Math.max(0, footer.getBoundingClientRect().right - window.innerWidth),
        copyWidth: document.querySelector(".pacs-copy-command").getBoundingClientRect().width,
      };
    });
    equal(layout.columns, 1);
    ok(layout.overflow <= 1, `detail document overflow ${layout.overflow}px`);
    ok(layout.footerRight <= 1, `detail footer overflow ${layout.footerRight}px`);
    ok(layout.copyWidth > 0);
    await expectDetail(page, byId.get("bravo-app"));
    equal(errors.length, 0, `page errors: ${errors.join("; ")}`);
  } finally {
    await context.close();
  }
});

test("V-03 registry entries without release records have no catalog row or detail page", async () => {
  const registry = JSON.parse(await readFile(new URL("../catalog/products.json", import.meta.url), "utf8"));
  ok(registry.products.some((entry) => entry.id === "auto-store"), "registry contains auto-store");
  ok(!ids.includes("auto-store"), "six-product test fixture has no auto-store record");

  const response = await fetch(`${baseUrl}/packages/auto-store/`);
  equal(response.status, 404);
  const context = await newContext();
  try {
    const { page } = await openPage(context, "/");
    equal(await page.locator('a[href="/packages/auto-store/"]').count(), 0);
    deepEqual(await page.locator(".pacs-catalog-row h2").allTextContents().then((values) => values.map((text) => text.trim())), ids.map((id) => byId.get(id).title));
  } finally {
    await context.close();
  }
});
