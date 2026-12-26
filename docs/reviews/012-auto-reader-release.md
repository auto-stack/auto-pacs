# Independent Review · AutoPacs `PLAN-012` (`AutoReader v0.1.0 首次发行（Windows x64）`)

- **Verdict**: **`PASS`**
- **Base / Candidate**: `09201c6` → `abe0e369646ca7e99359de6505237c0881e67d0a` (`feat/plan-012-auto-reader-release`)
- **Worktree**: `D:/autostack/.wt/pacs-012/auto-pacs` (clean, zero untracked files, zero whitespace errors via `git diff --check`)

## Findings

- **BLOCKER**: None.
- **MAJOR**: None.
- **MINOR** (non-blocking):
  1. `docs/roadmaps/auto-pacs-roadmap.md` (lines 29, 48) already links to `../plans/archived/012-auto-reader-release.md`, which is currently absent (`Test-Path` = `False`) because `docs/plans/012-auto-reader-release.md` is intentionally unarchived until T-06 closes. Ensure the T-06 archive move uses that exact filename.
  2. `test/release-baseline.test.mjs` asserts `version`, `os`, `arch`, `bytes`, and `sha256` for `auto-reader` (matching existing convention for `auto-explorer`, `ash`, and `auto-todo`), without explicitly pinning `source_commit`, `entrypoint`, or `filemap_sha256`. No prior assertions were loosened.
  3. `test/publish-index.test.mjs` requires `PACS_INDEXER` in the environment (not set in this review shell, so that 1 file errored at line 12 during re-run). Ensure `PACS_INDEXER` / `PACS_PACKAGER` are supplied for the post-merge run alongside `test/atom-metadata.test.mjs` and `test/collect-release.test.mjs`.
  4. `docs/plans/012-auto-reader-release.md` retains `base_commit: 4a53604e6bcd603aa5c38c00bc1371b1f0563148` (pre-T-01 merge `09201c6`), `status: approved`, and `T-06 [ ]`, consistent with the handoff note.

## Evidence Checked

1. **Diff & Hygiene (`git diff 09201c6..abe0e36`)**:
   - Exactly 7 files changed (`+114 / -17`): `catalog/stable-candidate.json`, `docs/plans/012-auto-reader-release.md`, `docs/reports/012-auto-reader-release.md`, `docs/roadmaps/auto-pacs-roadmap.md`, `test/atom-metadata.test.mjs`, `test/release-baseline.test.mjs`, `test/website-reconciliation.test.mjs`.
   - `git status --short --branch` clean; `git ls-files --others --exclude-standard` empty; `git diff --check` clean.
   - Regex scan of diff for `BEGIN.*PRIVATE|private_key|secret|token|password|api_key|keypair|seed_hex` returned zero hits.

2. **`catalog/stable-candidate.json`**:
   - `schema`: `auto-pacs-index/1`, `channel`: `stable`, `sequence`: `5` → `6`, `expires_at`: `2027-01-22T06:30:00Z` (unchanged).
   - All 6 prior `seq 5` artifacts (`auto-scape@0.1.0`, `auto-edit@0.5.1`, `auto-explorer@0.1.0`, `ash@0.5.2`, `auto-todo@2.1.1` `linux/aarch64` & `windows/x86_64`) verified `JSON.stringify`-identical (`PRIOR_6_BYTE_IDENTICAL_JSON: true`).
   - Only `auto-reader@0.1.0` (`windows/x86_64`) added; all 12 fields cross-checked against `D:/autostack/release-staging/auto-reader/v0.1.0/release-receipt.json` (`ALL_TRUE: true`), `windows-x86_64/artifact.json`, `D:/autostack/auto-reader/pac.at`, and `catalog/products.at` (`icon: "book-open-text"`, `category: "reading"`, `title_zh: "AutoReader · 电子书与古籍阅读器"`, `entrypoint: "payload/auto-reader.exe"`, `runtime_requirements: []`).
   - Staging file hashes independently recomputed:
     - ZIP `auto-reader-0.1.0-windows-x86_64-5a455d7587d0.zip`: `33317641` bytes, SHA-256 `abace4d08680e088eae6edc1410d452ac93c8ac84053168616ee56847b21bce9` (matches `.sha256`, receipt, candidate).
     - Filemap `*.zip.filemap.json`: SHA-256 `5604b344bcde8b0939f5143e3d1df43fb849b1554501d3fedc1ad840be5868a2` (matches candidate).
     - `auto-reader` annotated tag `v0.1.0` resolves to commit `5a455d7587d0b172779a1c7555be709de3073d0e`.
   - `atom-metadata.mjs verify-products catalog/products.at` → `{"schema":"auto-pacs-products/2","count":9,...}` including `auto-reader`; `catalog/approved-repositories.json` maps `auto-reader` → `https://github.com/auto-stack/auto-reader`; `catalog/icons/auto-reader.svg` exists (445 bytes).

3. **Signed Snapshot & Website Reconciliation (`publish-scratch`)**:
   - Decoded `signed-index.json` `payload_b64` SHA-256 = `f5cf3a292ced8133695daa821032c586b301146c904575cc0872090788d04c66`, `key_id` = `official-20261223`, and equals committed `abe0e36:catalog/stable-candidate.json` (`true`).
   - `live-preview.json` SHA-256 = `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`.
   - `dist/reconciliation.json`: `sequence: 6`, `artifact_count: 7`, `product_count: 6`, `verified_files: 21`, matching `payload_sha256` and `preview_envelope_sha256`.
   - Verified `dist/index.html` references `pacs-package-ash-8561156aaa7f.js` (contains `"auto-reader"` and `"0.1.0"`) and `dist/packages/auto-reader/index.html` references `pacs-package-auto-reader-20f0af3bef77.js` (contains `"auto-reader"` and `abace4d08680e088eae6edc1410d452ac93c8ac84053168616ee56847b21bce9`).

4. **Tests**:
   - `node --test test/index-signature.test.mjs test/release-baseline.test.mjs test/website-reconciliation.test.mjs`: **22/22 pass** (`index-signature` 2, `release-baseline` 7, `website-reconciliation` 13).
   - `test/release-baseline.test.mjs`, `test/website-reconciliation.test.mjs`, `test/atom-metadata.test.mjs` accurately updated to `seq 6`, 7 artifacts, 6 products, and `auto-reader` metadata/bytes/sha256.
   - `test/publish-index.test.mjs` needs `PACS_INDEXER` env var (not set here).

5. **Docs (`docs/roadmaps/auto-pacs-roadmap.md`, `docs/reports/012-auto-reader-release.md`)**:
   - Current state consistently reports `九个产品（八个用户级应用与一项系统安装器）`, `seq 6`, `6 个产品、7 份制品`.
   - Only references to `seq 5` / `序列 5` are historical transition context (`5 → 6`, `序列 5 新增 AutoTodo`, `序列 1～5 历史制品均完整保留`, and AutoTodo's archived `PLAN-010` row).
   - Referenced product-side files `auto-reader/docs/plans/archived/024-pacs-v0.1.0-release.md` and `auto-reader/docs/reviews/reader-024-r1.md` both exist.
   - Note: remote HTTPS readback, deployed active release hash `f5ab1496…`, and isolated install `--self-check` were not re-executed over the network in this read-only local review.

**Recommendation**: Ready for T-06 (`PASS`): archive `docs/plans/012-auto-reader-release.md` to `docs/plans/archived/012-auto-reader-release.md`, update status/T-06, merge to `main`, run `test/atom-metadata.test.mjs`, `test/collect-release.test.mjs`, and `test/publish-index.test.mjs` (with `PACS_INDEXER`/`PACS_PACKAGER`) from `D:/autostack/auto-pacs`, then clean up the worktree and push.
