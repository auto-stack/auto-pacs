---
plan_id: PLAN-014
status: archived
feature_name: AutoJade v0.6.1 正式双端上架（linux/aarch64 + windows/x86_64）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 2
depends_on: [PLAN-011, PLAN-013]
current_step: 5
total_steps: 5
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-014 · AutoJade v0.6.1 正式双端上架

## 0. 背景与目标

`auto-jade` 已在 [catalog/products.at](../../../catalog/products.at) 登记，远端已有源码里程碑标签 `v0.6.0`（`3a63e03`）。本计划核准官方仓库 `https://github.com/auto-stack/auto-jade`，在 `auto-jade` 中补齐跨平台便携启动器（`launcher/`）、统一构建/打包脚本（`scripts/build-portable-inputs.mjs`、`scripts/package-portable.mjs`）及 `pacs.release_notes`，版本号升至 **`0.6.1`**，通过 [PLAN-013](013-atom-release-readiness-tracker.md) Atom 版本就绪跟踪与 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 双端齐发编排，以 **`stable seq 8`** 正式发布 `linux/aarch64` 与 `windows/x86_64` 双端制品。

## 2. 交付与验收结果（2026-12-27 已闭合 · `seq 8`）

1. **源码提交与唯一标签**：`auto-stack/auto-jade@v0.6.1`（`9530a1b1ff488ec3a6dd36301aafd96af8069087`，Release ID `499186990`，共 **8** 个附件）。
   - **说明**：Spark 侧使用匹配 `editorBridge` 契约的 `plan-117/baseline/auto-ui-tool` 生成平台无关 `gen/front/vue/dist` 与 `rust-workspace/auto-jade-f461e189-back/`，并在 Spark 与 Windows 各自编译原生启动器与原生 release 后端（因 Spark 分离 worktree 未自动物化 `shadcn-vue` UI 组件，使用同一提交下主检出构建并自检通过的 Linux 制品完成上传）。
2. **双端冻结制品**：
   - **`linux/aarch64`**：`auto-jade-0.6.1-linux-aarch64-9530a1b1ff48.zip`，`10,581,005 B`，SHA-256 `ce51c82cc6e4edd580b713dfdd27c2a31dded2ed7489069978ffeb9d5d4784d3`，`AUTOJADE_SELF_CHECK_OK version=0.6.1`
   - **`windows/x86_64`**：`auto-jade-0.6.1-windows-x86_64-9530a1b1ff48.zip`，`10,860,496 B`，SHA-256 `c1fc4f4c8036f86c0df178f42add2d932f5128aab085ff2492f5fe8fda68238c`，`AUTOJADE_SELF_CHECK_OK version=0.6.1`
3. **正式签名与官网部署（`seq 7 -> seq 8`）**：
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 通过 `publish-index.mjs verify`（`sequence: 8`，`key_id: official-20261223`，`payload_sha256: 6790745f6b66a6d8d0fa14a65ca252f03500506e08ee8ff0e9a06a1e2cd402bf`，全 **12** 份资产匿名校验通过）；
   - 官网活跃发布：`42f1544bafe56662a032661fbf665aa018ff611fed7f6087dbdf29bf6f5d4fc2`（`verified_files: 27`）。
4. **双端隔离公开 `auto install` 验收**：
   - **Windows**：`plan_104a62ffd3cc22707dd7fe290c687f00` → `state=succeeded` → `auto-jade 0.6.1` / `AUTOJADE_SELF_CHECK_OK version=0.6.1`
   - **Spark (`linux/aarch64`)**：`plan_413fb6c631a47a4be92ccf7335ea211b` → `state=succeeded` → `auto-jade 0.6.1` / `AUTOJADE_SELF_CHECK_OK version=0.6.1`
5. **跟踪与归档**：[catalog/releases/auto-jade.at](../../../catalog/releases/auto-jade.at) 已由编排脚本自动标记 `done: true`，本计划归档至 `docs/plans/archived/014-auto-jade-release.md`。
