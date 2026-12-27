---
plan_id: PLAN-020
status: archived
feature_name: AutoScape v0.1.1 双端发布（linux/aarch64 + windows/x86_64，seq 13 -> seq 14）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 1
depends_on: [PLAN-001, PLAN-011, PLAN-013, PLAN-018, PLAN-019]
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-020 · AutoScape v0.1.1 双端发布（`linux/aarch64` + `windows/x86_64`）

## 0. 背景与目标

`auto-scape` 原仅上线 `windows/x86_64` `v0.1.0`（`0169b30b9444`，`55,808,897 B`，SHA-256 `6cf4b884065cadc5914fb1fae8d1d9fe67866936af72e1da36471eb01c08033e`，见 [PLAN-001](001-official-artifact-index.md)）。

本计划：
1. 在 `auto-pacs/scripts/publish-index.mjs` 为 `pacs-indexer` 默认设置 `A2X_RT_BUDGET = process.env.A2X_RT_BUDGET || "134217728"` 并将超时从 `15s` 提升至 `120s`（实测 22 份资产耗时 `16.1s`）；
2. 在 Spark 干净兄弟工作树 `/home/zpm/autostack/.wt/pacs-020/` 基于 `origin/main`（`8723d13049bb89535830f4048eed033a14e93b65`，含 PLAN-074..079）完成最小 Linux 跨平台修复、升级版本至 **`0.1.1`**、新增跨平台 `scripts/package-portable.mjs`；
3. 同步至 Windows 干净工作树校验并统一打唯一标签 `v0.1.1`，完成双端原生 Release 构建、烟测与打包；
4. 推进稳定索引至 **`seq 14`**（完整保留 `v0.1.0` 及全部历史 20 份资产，共 **22 份资产 / 10 产品**，其中 **9 款产品**已覆盖 `windows/x86_64` + `linux/aarch64`），完成双端隔离公网 `auto install auto-scape` 验收并清理临时工作树。

## 1. 交付与验收结果（2026-12-27 已闭合 · `seq 14`）

1. **索引器兼容性修复**：[scripts/publish-index.mjs](../../../scripts/publish-index.mjs) 默认注入 `A2X_RT_BUDGET=134217728` 并放宽超时至 `120_000 ms`（22 份资产实测 `16,134 ms`，`value:0`）。
2. **源码提交与唯一标签**：`auto-stack/auto-scape@v0.1.1`（`fe3c2df264d7e95488e4ffb8aae5769e9107746b`，Release ID `499693190`，共 **8** 个附件，资产 ID `952930594`/`952932169`/`952932230`/`952932298`/`952932364`/`952933189`/`952933255`/`952933311`）。
   - `src/browser_shell.rs`：`pending_webview_commands_for_test` 增加 `#[cfg(windows)]`；
   - `src/install_layout.rs`：2 处单测路径断言改为跨平台 `Path::join`（`install_layout` **3/3 PASS**）；
   - `Cargo.toml` / `pac.at`：升级至 `0.1.1`，补充 `[profile.release] strip = true` 与 `pacs.release_notes`；
   - 新增跨平台 `scripts/package-portable.mjs`（确认 `ensure_ui980_provider` 已为进程内 `inproc://ui980_native`，仅打包 268 KB `ase-m0/fixtures` 与 `ui/013-todo` 资源）。
3. **双端冻结制品**：
   - **`linux/aarch64`**：`auto-scape-0.1.1-linux-aarch64-fe3c2df264d7.zip`，**`35,208,215 B`**，SHA-256 `913dafc0bba6bea18a64fb2743c63be348d5ecea16bb699c2dc6039c0c94acfd`，filemap SHA-256 `26561e4d193d5abbabc0ded17aa5db04fe1899b2e78c325d77e6a98448411e04`；可执行文件 `82,600,992 B`（`f028c0c1…`），`ldd` 仅依赖标准 Linux 系统库，`xvfb-run -a -s "-screen 0 1280x800x24" timeout 5` 存活（`RC=124`）。
   - **`windows/x86_64`**：`auto-scape-0.1.1-windows-x86_64-fe3c2df264d7.zip`，**`39,996,352 B`**，SHA-256 `84cbbaf7da686adeb25f986c6766266ec3988b27100de337c826807d1d463d5a`，filemap SHA-256 `dde8de63f48557980a649cfdfd637f83c271ad673daf600132f7acaded968fa7`；可执行文件 `110,441,984 B`（`b126fb50…`），独立目录 3s 启动存活（`PID=34360`）。
4. **正式签名与官网部署（`seq 13 -> seq 14`）**：
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 通过 `publish-index.mjs verify`（`sequence: 14`，`key_id: official-20261223`，`payload_sha256: 0dd3547bab67118a92e7e3c46a94e6c7810c3b2ad276bef375dc13ae8a26c2c3`，全 **22** 份资产 / **10** 产品，完整保留 `auto-scape@0.1.0`）；
   - 官网活跃发布：`f4ea7426145423e4849e9249ea0cbdadaa84c6e5af3e13bf1ec8743221275e7e`（`verified_files: 33`）。
5. **双端隔离公网 `auto install auto-scape` 验收**：
   - **Windows (`windows/x86_64`)**：`plan_fea6261a27a6e0762627befb781ee546` / `job_49ef910f738d144e27de2bbf6435fe9e` → `target_version: "0.1.1"` → `state=succeeded` → `auto-scape.exe`（`110,441,984 B`）独立启动 3s 存活（`PID=42896`）。
   - **Spark (`linux/aarch64`)**：`plan_144ef71106b9625122a816f5de393de1` / `job_b246faed9d55136df92b4bf1932486bd` → `target_version: "0.1.1"` → `state=succeeded` → `--version` 输出 `auto-scape 0.1.1 (fe3c2df264d7e95488e4ffb8aae5769e9107746b)`，`xvfb-run -a -s "-screen 0 1280x800x24" timeout 5` 存活（`RC=124`）。
6. **回归与归档**：
   - `auto-pacs` 7 文件回归套件 **40/40 PASS**（`3.56s`）；
   - [catalog/releases/auto-scape.at](../../../catalog/releases/auto-scape.at) 已标记双端就绪且 `done: true`，本计划归档至 `docs/plans/archived/020-auto-scape-v0.1.1-dual-platform-release.md`。
