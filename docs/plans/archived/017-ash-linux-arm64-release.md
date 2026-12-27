---
plan_id: PLAN-017
status: archived
feature_name: AutoShell (ash) v0.5.2 增补 Linux arm64 制品（seq 10 -> seq 11）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 2
depends_on: [PLAN-008, PLAN-011, PLAN-013]
current_step: 4
total_steps: 4
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-017 · AutoShell (`ash`) v0.5.2 增补 Linux arm64 制品

## 0. 背景与目标

`ash`（AutoShell `v0.5.2`，`ca3371537ba5268bad018f6e09a81a66a7d8ff50`）已上线 `windows/x86_64`（见 [PLAN-008](008-ash-release.md)），GitHub Release ID 为 `498402308`。本计划在不改动 `auto-shell` 源码与既有 `windows/x86_64` 冻结制品的前提下，在 Spark 构建并增补 **`linux/aarch64`** 制品至既有 Release `v0.5.2`，通过 Plan A 将稳定索引由 **`seq 10` 升至 `seq 11`**（10 产品 / 17 制品）。

## 1. 交付与验收结果（2026-12-27 已闭合 · `seq 11`）

1. **源码与既有 Release**：`auto-stack/auto-shell@v0.5.2`（`ca3371537ba5268bad018f6e09a81a66a7d8ff50`，Release ID `498402308`）；新增 4 个 Linux 资产（资产 ID `950854673`/`950854993`/`950855041`/`950855086`），原 Windows 资产字节级完整保留。
2. **Linux arm64 冻结制品**：
   - `ash-0.5.2-linux-aarch64-ca3371537ba5.zip`，`12,519,305 B`，SHA-256 `6a65be2e35a4896a5971fac1281c737437d8155d49c62fd6016d489418fdb645`，filemap SHA-256 `910e517b389b3bda03823734a892b99a2ac313e87838b19beefe0718bfe46a2d`；
   - Spark `cargo build --release -p ash --bin ash`（`1m 19s`），`ldd` 仅依赖标准 Linux 系统库（`libc.so.6`、`libm.so.6`、`libgcc_s.so.1`、`libssl.so.3`、`libcrypto.so.3`、`liblzma.so.5`、`ld-linux-aarch64.so.1`）；
   - 解包独立路径烟测：`ash (AutoShell) v0.5.2` / `ash -c "1 + 2"` → `3`。
3. **正式签名与官网部署（`seq 10 -> seq 11`）**：
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 通过 `publish-index.mjs verify`（`sequence: 11`，`key_id: official-20261223`，`payload_sha256: ab5dbef3471004098a23447544bb4eefddf9a6912a52f518f23b4b4936b757d1`，全 **17** 份资产 / **10** 产品匿名校验通过）；
   - 官网活跃发布：`7a62826894decd7891e72131994bf8629b94ac5530282b0f7973155be577fd7a`（`verified_files: 33`）。
4. **公网安装与回归验收**：
   - **Spark (`linux/aarch64`)**：`plan_769022caa687789688ab419fb5477626` / `job_6992d5e18fc950a81607d293a17e3038` → `state=succeeded` → `ash (AutoShell) v0.5.2` / `3`；
   - **Windows**：`auto install catalog` 正常解析 `ash 0.5.2 (windows/x86_64)` `availability: "supported"`；
   - **跟踪与归档**：[catalog/releases/ash.at](../../../catalog/releases/ash.at) 已标记双端就绪且 `done: true`，本计划归档至 `docs/plans/archived/017-ash-linux-arm64-release.md`。
