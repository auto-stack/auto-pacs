---
plan_id: PLAN-015
status: archived
feature_name: AutoCalendar v0.5.1 正式双端上架（linux/aarch64 + windows/x86_64）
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

# PLAN-015 · AutoCalendar v0.5.1 正式双端上架

## 0. 背景与目标

`auto-calendar` 已有远端标签 `v0.5.0`（`faef196`）。本计划在 `auto-pacs` 完成官方目录登记与仓库核准，在 `auto-calendar` 补齐 `pacs {}` 元数据、跨平台零依赖便携启动器（`launcher/`）与统一构建/打包脚本（`scripts/build-portable-inputs.mjs`、`scripts/package-portable.mjs`），版本号升至 **`0.5.1`**，通过 [PLAN-013](013-atom-release-readiness-tracker.md) Atom 跟踪与 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 双端齐发编排，以 **`stable seq 9`** 正式发布 `linux/aarch64` 与 `windows/x86_64` 双端制品。

## 1. 交付与验收结果（2026-12-27 已闭合 · `seq 9`）

1. **官方目录与仓库核准**：已在 [catalog/products.at](../../../catalog/products.at)、`catalog/products.json`、`catalog/approved-repositories.json` 及 `catalog/icons/auto-calendar.svg` 登记并通过 `atom-metadata.test.mjs`。
2. **源码提交与唯一标签**：`auto-stack/auto-calendar@v0.5.1`（`41d087e092ca45268ed72668ea2414a84e1ecce0`，Release ID `499226501`，共 **8** 个附件）。
   - **构建说明**：因 Windows `plan-011/bin/auto-ui-tool.exe` 严格 ACE Vue 通道暂不兼容 `auto-calendar` 的 `source.age.text-type`，采用 Spark `plan-117/baseline/auto-ui-tool` 生成平台无关 `gen/front/vue/dist` 与 `rust-workspace/auto-calendar-66889319-back/`（并从 Spark `auto-jade` 补齐缺失的 `reka-ui` 版 `button` / `scroll-area` shadcn-vue 组件到 gitignored `gen/front/vue/src/components/ui/`），再在 Spark 与 Windows 分离工作树各自编译原生启动器与原生 release 后端。
3. **双端冻结制品**：
   - **`linux/aarch64`**：`auto-calendar-0.5.1-linux-aarch64-41d087e092ca.zip`，`7,543,928 B`，SHA-256 `95a7b7a5e7fb62b713c160d0c824cc3d8dd741363251e48bacdc6bf9e431248d`，filemap SHA-256 `c77af36e44669a96f4f16d0a6439371e8cc73788e0ac57a0dd675e39364f69ea`，`AUTOCALENDAR_SELF_CHECK_OK version=0.5.1`
   - **`windows/x86_64`**：`auto-calendar-0.5.1-windows-x86_64-41d087e092ca.zip`，`7,694,027 B`，SHA-256 `d295ef4f495ceae4a2529d4e1b3e4a0e7cc034505faf944c4d18e888b692f30a`，filemap SHA-256 `3e803d04a5a2daf543bfbb6367124d961d1f1df82e8ffbfc9162692dee033218`，`AUTOCALENDAR_SELF_CHECK_OK version=0.5.1`
4. **正式签名与官网部署（`seq 8 -> seq 9`）**：
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 通过 `publish-index.mjs verify`（`sequence: 9`，`key_id: official-20261223`，`payload_sha256: 87de917f42822bae03eece6a9f6d15e58728a61fb461d3c04652abb8b5113b60`，全 **14** 份资产 / **9** 产品匿名校验通过）；
   - 官网活跃发布：`b3356b4d57dc932fbdbd3a53e57e310a609877edc2a04c5d2987ba495b3e83e1`（`verified_files: 30`）。
5. **双端隔离公开 `auto install` 验收**：
   - **Windows**：`plan_aa6adcd165023a4201add83de2df0f12` / `job_fac46d22eb2249d24053551cf6ca6ae2` → `state=succeeded` → `auto-calendar 0.5.1` / `AUTOCALENDAR_SELF_CHECK_OK version=0.5.1`
   - **Spark (`linux/aarch64`)**：`plan_66c2888f635e13b828c83bb8f825a688` / `job_7406012eec94cbaa8826238e17df5afa` → `state=succeeded` → `auto-calendar 0.5.1` / `AUTOCALENDAR_SELF_CHECK_OK version=0.5.1`
6. **跟踪与归档**：[catalog/releases/auto-calendar.at](../../../catalog/releases/auto-calendar.at) 已由编排脚本自动标记 `done: true`，本计划归档至 `docs/plans/archived/015-auto-calendar-release.md`。
