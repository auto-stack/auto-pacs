---
plan_id: PLAN-015
status: executing
feature_name: AutoCalendar v0.5.1 正式双端上架（linux/aarch64 + windows/x86_64）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 1
depends_on: [PLAN-011, PLAN-013]
current_step: 1
total_steps: 5
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-015 · AutoCalendar v0.5.1 正式双端上架

## 0. 背景与目标

`auto-calendar` 已有远端标签 `v0.5.0`（`faef196`）。本计划在 `auto-pacs` 完成官方目录登记与仓库核准，在 `auto-calendar` 补齐 `pacs {}` 元数据、跨平台零依赖便携启动器（`launcher/`）与统一构建/打包脚本（`scripts/build-portable-inputs.mjs`、`scripts/package-portable.mjs`），版本号升至 **`0.5.1`**，通过 [PLAN-013](archived/013-atom-release-readiness-tracker.md) Atom 跟踪与 [PLAN-011](archived/011-windows-spark-dual-platform-release-orchestration.md) 双端齐发编排，以 **`stable seq 9`** 正式发布 `linux/aarch64` 与 `windows/x86_64` 双端制品。

## 1. 验收标准

1. `auto-pacs` 登记 `catalog/products.at`、`products.json`、`approved-repositories.json`、`catalog/icons/auto-calendar.svg` 并通过 `atom-metadata.test.mjs`。
2. `auto-calendar v0.5.1` 在 Windows 与 Spark 均通过便携打包与解包 `--self-check`（`AUTOCALENDAR_SELF_CHECK_OK`）。
3. `catalog/releases/auto-calendar.at` 登记双端就绪，统一打唯一标签 `v0.5.1`，8 附件上传至 GitHub Release `auto-stack/auto-calendar@v0.5.1`。
4. 公开 `https://pacs.auto-lang.cn/v1/stable/index.json` 升至 `sequence: 9`（9 产品 / 14 制品）并通过 `publish-index.mjs verify`；官网同步部署。
5. Windows 与 Spark 隔离 `auto install auto-calendar` + `--self-check` 双端验收通过，本计划归档并更新路线与 `seq 9` 测试基线。
