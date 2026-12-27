---
plan_id: PLAN-019
status: archived
feature_name: AutoEdit v0.5.1 增补 Linux arm64 制品（seq 12 -> seq 13）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 2
depends_on: [PLAN-006, PLAN-011, PLAN-013, PLAN-018]
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-019 · AutoEdit v0.5.1 增补 Linux arm64 制品

## 0. 背景与修订说明

`auto-edit` 原仅上线 `windows/x86_64` `v0.5.1`（`ed7b47844e54f8111a08115c3eebecad3ae11cf8`，GitHub Release ID `496385333`，`17,204,564 B`，SHA-256 `464b3f690b969524af352bbdc2d3aba65fcecdbf539a505c6c95e951882a0f8c`，见 [PLAN-006](006-auto-edit-pilot.md)）。

实测探针（r1）确认：`auto-edit origin/main`（`28befde`）因将 `var tabs list = [{...}]` 改为 `var tabs list = []` 并引入 `command-palette`，在 `auto-ui-compiler`（`77f281a191`）Rust 生成阶段触发 164 处编译错误（含 65 `E0308`、37 `cast cannot be followed by a method call`、13 `!String`、8 `json` 作用域缺失等）。而既有 `v0.5.1` 标签已含 `d36ef12` 且保留 `tabs` 样本字面量，其构建基线 `auto-ui 960dde298` 已完整合入 `origin/master`（`77f281a191`）。

因此修订为与 [PLAN-017](017-ash-linux-arm64-release.md)（`ash v0.5.2`）一致的增补方案：不改动 `auto-edit` 源码及既有 `windows/x86_64` 冻结制品，在 Spark 从干净 detached `refs/tags/v0.5.1` 原生构建 `linux/aarch64` 制品，增补上传至既有 Release `v0.5.1`，经 Plan A（`publish-from-release.ps1`）将稳定索引由 **`seq 12`（19 份制品）升至 `seq 13`（20 份制品 / 10 产品）**。

## 1. 交付与验收结果（2026-12-27 已闭合 · `seq 13`）

1. **源码与既有 Release**：`auto-stack/auto-edit@v0.5.1`（`ed7b47844e54f8111a08115c3eebecad3ae11cf8`，Release ID `496385333`）；增补上传 4 份 Linux 资产（资产 ID `952371002` / `952372357` / `952372436` / `952372501`），原 Windows 资产字节级完整保留。
2. **Linux arm64 冻结制品**：
   - 压缩包：`auto-edit-0.5.1-linux-aarch64-ed7b47844e54.zip`，**`15,946,663 B`**，SHA-256 `45eda6ccc83edebd0d32136444d5a35114dbf973187e16e1832538bfbb4a24ad`，filemap SHA-256 `5fa890f10465f374f11d2353c55f79d281aa2b441f2dd4dffeeed4ccab101f27`；
   - 原生可执行文件：`33,083,840 B`（SHA-256 `ff5a94ee922ac8de2b6d40084116bec6bbc8144f97321f883a0d1c8ef218676c`），复用 `plan-018/bin/auto-ui-tool`（`77f281a191`）经 `auto build -r rust` 生成后以 `cargo build --release -j 2 -p auto-edit-612afc1b` 构建（`lto = "fat"`、`codegen-units = 1`、`strip = true`）；
   - `ldd` 仅依赖标准 Linux 系统库（`libssl.so.3`、`libcrypto.so.3`、`libgcc_s.so.1`、`libm.so.6`、`libc.so.6`、`ld-linux-aarch64.so.1`）；
   - `xvfb-run -a -s "-screen 0 1280x800x24" timeout 5` 独立烟测存活（`RC=124`，`ICED_BACKEND=tiny-skia` 及 `WGPU_BACKEND=vulkan` 同样 `RC=124`）。注：默认 `xvfb-run -a` 的 8-bit 色深无有效 EGL surface 导致 `Surface::configure` panic。
3. **正式签名与官网部署（`seq 12 -> seq 13`）**：
   - 注：20 份资产触及 `pacs-indexer` 默认步数上限（`DEFAULT_BUDGET = 16,777,216`，`trap:Budget`），本次签发显式设置 `A2X_RT_BUDGET=134217728` 后通过。后续新增资产时应将 `A2X_RT_BUDGET` 纳入签发脚本默认值或提升 `pacs-indexer` 默认值。
   - `https://pacs.auto-lang.cn/v1/stable/index.json`：`sequence: 13`，`key_id: official-20261223`，`payload_sha256: 0217728138ecfd41e083ae7b2566985d0e377054cb27463c88daf92165d9519a`，全 **20** 份资产 / **10** 产品；
   - 官网活跃发布：`593ca31e70437eff289509e38ef0b7c0122fa817bb5a8581ba0a341d57bb24b1`（`verified_files: 33`）。
4. **公网安装与回归验收**：
   - **Spark (`linux/aarch64`)**：`plan_3a2bc556601e06d6da6731aeb038db66` / `job_70d0a79782eb8f74ab5aad462aae6d84` → `target_version: "0.5.1"` → `state=succeeded` → `xvfb-run -a -s "-screen 0 1280x800x24" timeout 5` 烟测存活（`RC=124`，Iced + MCP `127.0.0.1:9247`）；
   - **Windows**：隔离 `auto install catalog` 解析 `auto-edit 0.5.1 (windows/x86_64)` `availability: "supported"`；
   - **回归与跟踪**：7 文件回归套件 **40/40 PASS**（`6.81s`），[catalog/releases/auto-edit.at](../../../catalog/releases/auto-edit.at) 已标记双端就绪且 `done: true`，本计划归档至 `docs/plans/archived/019-auto-edit-linux-arm64-release.md`。
