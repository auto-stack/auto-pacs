function enableFilters(catalog) {
  const query = catalog.querySelector("#package-search");
  const platform = catalog.querySelector("#package-platform");
  const row = catalog.querySelector(".pacs-catalog-row");
  const title = catalog.querySelector(".pacs-catalog-title span");
  const count = catalog.querySelector(".pacs-result-count");
  const packageId = row.querySelector("a").pathname.split("/").filter(Boolean).at(-1);
  const packageText = `${row.textContent} ${packageId}`.toLowerCase();
  const target = row.querySelector(".pacs-package-platform").textContent.trim();
  const currentUrl = new URL(window.location.href);
  query.value = currentUrl.searchParams.get("q") ?? "";
  platform.value = currentUrl.searchParams.get("platform") === target ? target : "";

  function refresh() {
    const term = query.value.trim();
    const filtered = Boolean(term || platform.value);
    const match = term.toLowerCase().split(/\s+/u).every(word => packageText.includes(word))
      && (!platform.value || platform.value === target);
    catalog.classList.toggle("pacs-filtered", filtered);
    catalog.classList.toggle("pacs-has-query", query.value.length > 0);
    catalog.classList.toggle("pacs-no-results", !match);
    title.textContent = !match ? "Catalog" : filtered ? "Search packages" : "Auto software";
    count.textContent = match ? "1 package found" : "0 packages found";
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
  query.addEventListener("keydown", event => {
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

function enableChecksumCopy(detail) {
  const checksum = detail.querySelector(".pacs-checksum code");
  const copy = detail.querySelector(".pacs-copy");
  const status = detail.querySelector(".pacs-copy-status");
  copy.setAttribute("aria-label", "Copy SHA-256");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(checksum.textContent.trim());
      status.textContent = "SHA-256 copied.";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(checksum);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      status.textContent = "SHA-256 selected. Use your browser’s copy command.";
    }
  });
  if (window.location.hash === "#install") detail.querySelector("#install").scrollIntoView();
}

const app = document.querySelector("#app");
function attach() {
  const site = app.querySelector(".pacs-site");
  if (!site) return false;
  if (document.body.dataset.pacsPage === "detail") enableChecksumCopy(site.querySelector(".pacs-detail"));
  else enableFilters(site.querySelector(".pacs-catalog"));
  return true;
}

if (!attach()) {
  const observer = new MutationObserver(() => {
    if (attach()) observer.disconnect();
  });
  observer.observe(app, { childList: true });
}
