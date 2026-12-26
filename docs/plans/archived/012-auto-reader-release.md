---
plan_id: PLAN-012
status: done
feature_name: AutoReader v0.1.0 首次发行（Windows x64）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
base_branch: main
base_commit: 4a53604e6bcd603aa5c38c00bc1371b1f0563148
---

# PLAN-012 · AutoReader v0.1.0 首次发行（Windows x64）

## 1. 目标与范围

将 `auto-reader` **v0.1.0**（`windows/x86_64`，`user-zip`）作为新产品正式发布到 AutoPacs（`https://pacs.auto-lang.cn/`，`stable` `sequence 5 -> 6`），保持既有 6 份历史制品不变。

- **平台范围**：本期仅发布 `windows/x86_64`（`src/back/reader_assist/engine.rs` 无条件依赖 WinRT `windows = '=0.58.0'`，且 Spark 尚无 `auto-reader` 检出）。后续跨平台补齐可在同一个 `v0.1.0` Release 上通过 Plan A 增量追加。
- **关联产品侧计划**：`auto-reader` `READER-024`（`docs/plans/archived/024-pacs-v0.1.0-release.md`）。

## 2. 执行步骤

- [x] T-01 · 准入登记：`catalog/icons/auto-reader.svg`、`catalog/products.at`、`catalog/products.json`、`catalog/approved-repositories.json`，并通过 `atom-metadata.mjs verify-products` 与 `test/atom-metadata.test.mjs`；合入 `main` 并推送。
- [x] T-02 · 产品构建与自检：经 `auto-reader` `READER-024` 合入并打附注标签 `v0.1.0`（含便携启动器、`engine-assets/` 打包、`scripts/build-release.ps1` 与预打标 `--self-check`）。
- [x] T-03 · 正式签发上线：执行 `scripts/release-dual-platform.ps1 -Product auto-reader -Tag v0.1.0 -Platforms windows-x86_64 -Deploy` 上传 GitHub Release、签发 `stable seq 6` 并原子部署官网。
- [x] T-04 · 公开回读与实装验证：`publish-index.mjs verify` 回读公开 HTTPS 索引；在隔离沙箱执行真实 `auto install auto-reader` 与安装后 `auto-reader.exe --self-check`。
- [x] T-05 · 测试与文档收口：更新 `test/release-baseline.test.mjs`、`test/website-reconciliation.test.mjs`、`test/atom-metadata.test.mjs`、`docs/roadmaps/auto-pacs-roadmap.md` 与交付报告，跑通全套 `auto-pacs` 测试。
- [x] T-06 · 独立终审（`PASS`）、归档、合入 `main`、清理工作树并推送。

## 3. 复审记录

2026-12-27 · stage: new | plan_id: PLAN-012 | outcome: approved | next: T-01 准入登记。
2026-12-27 · stage: final | plan_id: PLAN-012 | reviewed_commit: `abe0e36` | outcome: **`PASS`**（0 BLOCKER / 0 MAJOR / 4 non-blocking MINOR）| report: [012-auto-reader-release.md](../reviews/012-auto-reader-release.md)。
