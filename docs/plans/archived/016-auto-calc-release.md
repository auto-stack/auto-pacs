---
plan_id: PLAN-016
status: archived
feature_name: AutoCalc v2.1.0 正式双端上架（linux/aarch64 + windows/x86_64）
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

# PLAN-016 · AutoCalc v2.1.0 正式双端上架

## 0. 背景与目标

`auto-calc` 为纯 Auto 前端应用（7 个 `.at` 模块，零 Rust 后端、零 daemon、零外部网络依赖），此前无 git tag，最新功能提交为 `98f1233`（`feat(v2.1)`）。本计划在 `auto-pacs` 完成官方目录登记与仓库核准，在 `auto-calc` 补齐 `pacs {}` 元数据、跨平台零依赖便携启动器（`launcher/`）与统一构建/打包脚本（`scripts/build-portable-inputs.mjs`、`scripts/package-portable.mjs`），版本号升至 **`2.1.0`**，并修复 `src/front/app.at` 中触发 `auto-ui-tool` 误生成 `useMemStore` 导入的 `MemStore` → `MemSave` 消息命名问题，通过 [PLAN-013](013-atom-release-readiness-tracker.md) Atom 跟踪与 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 双端齐发编排，以 **`stable seq 10`** 正式发布 `linux/aarch64` 与 `windows/x86_64` 双端制品。

## 1. 交付与验收结果（2026-12-27 已闭合 · `seq 10`）

1. **官方目录与仓库核准**：已在 [catalog/products.at](../../../catalog/products.at)、`catalog/products.json`、`catalog/approved-repositories.json` 及 `catalog/icons/auto-calc.svg` 登记并通过 `atom-metadata.test.mjs`。
2. **源码提交与唯一标签**：`auto-stack/auto-calc@v2.1.0`（`827de0997b5b349c7d216663746f4cde046662d5`，Release ID `499250235`，共 **8** 个附件）。
   - **测试与构建**：Spark 上 `tests/test_m1_core.py` / `test_m2_core.py` / `test_m3_prog64.py` / `test_m4_release_checks.py` / `test_v2_perfection.py` **10/10 PASS**（`28.5s`）；使用 Spark `auto-ui-tool gen-vue` + `vite build`（`1.42s`）生成平台无关静态前端 `gen/front/vue/dist`，Spark 与 Windows 分离工作树各自编译零依赖原生 `auto-calc` 启动器。
3. **双端冻结制品**：
   - **`linux/aarch64`**：`auto-calc-2.1.0-linux-aarch64-827de0997b5b.zip`，`894,326 B`，SHA-256 `fbb150c5e5ee4a9b06ee4d01c5be44b82e80492efc2575575acf731dcfb59aba`，filemap SHA-256 `f81f48ba923a5fe6cd4b255d495b09d254f902994101a11a926ac667160ec966`，`AUTOCALC_SELF_CHECK_OK version=2.1.0`
   - **`windows/x86_64`**：`auto-calc-2.1.0-windows-x86_64-827de0997b5b.zip`，`825,465 B`，SHA-256 `ed58f71a87885cf69355d69376e176dd1531b044cc3504cc472597f4a775ade2`，filemap SHA-256 `ac5331b97d48bd23108f518f5d3e6766cf2bdf5f705e119366ce7c3c1c822a59`，`AUTOCALC_SELF_CHECK_OK version=2.1.0`
4. **正式签名与官网部署（`seq 9 -> seq 10`）**：
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 通过 `publish-index.mjs verify`（`sequence: 10`，`key_id: official-20261223`，`payload_sha256: 94e790aeb011e7517588edf878ebd5145f12ec27caaf8a2bd71beed8f0eeb323`，全 **16** 份资产 / **10** 产品匿名校验通过）；
   - 官网活跃发布：`c7b8ecb2c490705f1ba5ba9533c7d74fb59844ec15d253d8b9c563ba509edcd7`（`verified_files: 33`）。
5. **双端隔离公开 `auto install` 验收**：
   - **Windows**：`plan_7ec9d2e72c9b376e5b894be2666942be` / `job_860dd836ea25455a3310f365cdf9a7aa` → `state=succeeded` → `auto-calc 2.1.0` / `AUTOCALC_SELF_CHECK_OK version=2.1.0`
   - **Spark (`linux/aarch64`)**：`plan_1829f902c3e50d02a2f7861b71f5c412` / `job_2de47281fcacfe5dc4fd394a14ab342d` → `state=succeeded` → `auto-calc 2.1.0` / `AUTOCALC_SELF_CHECK_OK version=2.1.0`
6. **跟踪与归档**：[catalog/releases/auto-calc.at](../../../catalog/releases/auto-calc.at) 已由编排脚本自动标记 `done: true`，本计划归档至 `docs/plans/archived/016-auto-calc-release.md`。
