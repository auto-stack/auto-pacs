---
plan_id: PLAN-014
status: executing
feature_name: AutoJade v0.6.1 正式双端上架（linux/aarch64 + windows/x86_64）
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

# PLAN-014 · AutoJade v0.6.1 正式双端上架

## 0. 背景与目标

`auto-jade` 已在 [catalog/products.at](../../catalog/products.at) 登记，远端已有源码里程碑标签 `v0.6.0`（`3a63e03`）。本计划核准官方仓库 `https://github.com/auto-stack/auto-jade`，在 `auto-jade` 中补齐跨平台便携启动器（`launcher/`）、统一构建/打包脚本（`scripts/build-portable-inputs.mjs`、`scripts/package-portable.mjs`）及 `pacs.release_notes`，版本号升至 **`0.6.1`**，通过 [PLAN-013](archived/013-atom-release-readiness-tracker.md) Atom 版本就绪跟踪与 [PLAN-011](archived/011-windows-spark-dual-platform-release-orchestration.md) 双端齐发编排，以 **`stable seq 8`** 正式发布 `linux/aarch64` 与 `windows/x86_64` 双端制品。

## 1. 验收标准

1. `catalog/approved-repositories.json` 核准 `auto-jade` 并通过 `atom-metadata.test.mjs`。
2. `auto-jade v0.6.1` 在 Windows 与 Spark 均通过便携打包与解包 `--self-check`（`AUTOJADE_SELF_CHECK_OK`）。
3. `catalog/releases/auto-jade.at` 登记双端就绪，统一打唯一不可变标签 `v0.6.1`，8 附件上传至 GitHub Release `auto-stack/auto-jade@v0.6.1`。
4. 公开 `https://pacs.auto-lang.cn/v1/stable/index.json` 升至 `sequence: 8`（8 产品 / 12 制品）并通过 `publish-index.mjs verify`；官网同步部署。
5. Windows 与 Spark 隔离 `auto install auto-jade` + `--self-check` 双端验收通过，本计划归档并更新路线与 `seq 8` 测试基线。
