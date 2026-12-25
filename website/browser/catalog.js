function enableFilters(catalog) {
  const query = catalog.querySelector("#package-search");
  const platform = catalog.querySelector("#package-platform");
  const rows = [...catalog.querySelectorAll(".pacs-catalog-row")];
  const title = catalog.querySelector(".pacs-catalog-title span");
  const count = catalog.querySelector(".pacs-result-count");
  if (!query || !platform || !title || !count || rows.length === 0) return;

  const entries = rows.map((row) => {
    const href = row.querySelector("a").getAttribute("href") ?? "";
    const packageId = href.split("/").filter(Boolean).at(-1) ?? "";
    const targetText = row.querySelector(".pacs-package-platform").textContent.trim();
    const rowTargets = targetText.split(" · ").map((item) => item.trim()).filter(Boolean);
    return { row, targets: rowTargets, text: `${row.textContent} ${packageId}`.toLowerCase() };
  });
  const targets = new Set(entries.flatMap((entry) => entry.targets));
  const currentUrl = new URL(window.location.href);
  query.value = currentUrl.searchParams.get("q") ?? "";
  const requestedPlatform = currentUrl.searchParams.get("platform");
  platform.value = requestedPlatform && targets.has(requestedPlatform) ? requestedPlatform : "";

  function refresh() {
    const term = query.value.trim();
    const words = term.toLowerCase().split(/\s+/u).filter(Boolean);
    let visible = 0;
    for (const entry of entries) {
      const match = words.every((word) => entry.text.includes(word))
        && (!platform.value || entry.targets.includes(platform.value));
      entry.row.hidden = !match;
      if (match) visible += 1;
    }
    const filtered = Boolean(term || platform.value);
    catalog.classList.toggle("pacs-filtered", filtered);
    catalog.classList.toggle("pacs-has-query", query.value.length > 0);
    catalog.classList.toggle("pacs-no-results", visible === 0);
    title.textContent = visible === 0 ? "Catalog" : filtered ? "Search packages" : "Auto software";
    count.textContent = `${visible} package${visible === 1 ? "" : "s"} found`;
    if (term) currentUrl.searchParams.set("q", term);
    else currentUrl.searchParams.delete("q");
    if (platform.value) currentUrl.searchParams.set("platform", platform.value);
    else currentUrl.searchParams.delete("platform");
    if (currentUrl.href !== window.location.href) history.replaceState(null, "", currentUrl);
  }

  function clearQuery() {
    query.value = "";
    refresh();
    query.focus();
  }

  query.addEventListener("input", refresh);
  query.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearQuery();
  });
  platform.addEventListener("change", refresh);
  catalog.querySelector(".pacs-clear-query").addEventListener("click", clearQuery);
  for (const button of catalog.querySelectorAll(".pacs-reset, .pacs-reset-empty")) {
    button.addEventListener("click", () => {
      platform.value = "";
      clearQuery();
    });
  }
  refresh();
}

function bindCopy(detail, { codeSelector, buttonSelector, statusSelector, ariaLabel, copiedMessage, fallbackMessage }) {
  const target = detail.querySelector(codeSelector);
  const copy = detail.querySelector(buttonSelector);
  const status = detail.querySelector(statusSelector);
  if (!target || !copy || !status) return;
  copy.setAttribute("aria-label", ariaLabel);
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(target.textContent.trim());
      status.textContent = copiedMessage;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = fallbackMessage;
    }
  });
}

function enableDetailActions(detail) {
  bindCopy(detail, {
    codeSelector: ".pacs-command code",
    buttonSelector: ".pacs-copy-command",
    statusSelector: ".pacs-command-status",
    ariaLabel: "Copy install command",
    copiedMessage: "Install command copied.",
    fallbackMessage: "Install command selected. Use your browser’s copy command.",
  });
  bindCopy(detail, {
    codeSelector: ".pacs-checksum code",
    buttonSelector: ".pacs-copy-checksum",
    statusSelector: ".pacs-copy-status",
    ariaLabel: "Copy SHA-256",
    copiedMessage: "SHA-256 copied.",
    fallbackMessage: "SHA-256 selected. Use your browser’s copy command.",
  });
  if (window.location.hash === "#install") detail.querySelector("#install").scrollIntoView();
}

const app = document.querySelector("#app");
function attach() {
  const site = app.querySelector(".pacs-site");
  if (!site) return false;
  if (document.body.dataset.pacsPage === "detail") enableDetailActions(site.querySelector(".pacs-detail"));
  else enableFilters(site.querySelector(".pacs-catalog"));
  return true;
}

if (!attach()) {
  const observer = new MutationObserver(() => {
    if (attach()) observer.disconnect();
  });
  observer.observe(app, { childList: true });
}
