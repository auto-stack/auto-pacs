---
plan_id: PLAN-010
status: archived
feature_name: AutoTodo v2.1.0 正式准入与 AutoPacs 发布路线
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-26
plan_revision: 2
depends_on: [PLAN-004, PLAN-005, PLAN-007, PLAN-008]
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-010 · AutoTodo v2.1.0 正式准入与 AutoPacs 发布路线

## 0. 变更摘要

按用户授权启动 `auto-todo` **2.1.0**（Commercial GA）AutoPacs 官方准入路径（参考 [PLAN-007 AutoExplorer 首次发行](007-auto-explorer-release.md) 与 [PLAN-009 Auto Store 上架](../009-auto-store-release.md)）。本机已完成：

1. `auto-todo` v2.1.0 全量交付与双端验收（后端 API 6/6、Linux 原生桌面 ACE 7/7、真实浏览器全 6 视图实测 0 报错、`autoui-style` 审计全绿），已推送至 `main` `ba822f9ab626359a4642eb4db16ee4ab725a2ac1`（核心功能标签 `v2.1.0` 位于 `b3b71f8`）；
2. `auto-todo/pac.at` 补齐符合 [Atom 包元数据规范](../../specs/software/atom-package-metadata.md) 的 `pacs` 块（`id: "auto-todo"`、`category: "productivity"`、`icon: "list-checks"`、`release_notes` 与 `keywords`）；
3. `auto-pacs` 完成官方目录登记与仓库核准：
   - [catalog/products.at](../../../catalog/products.at) 新增 `product "auto-todo"`；
   - [catalog/products.json](../../../catalog/products.json) 同步登记 `auto-todo`（`user-zip`）；
   - [catalog/approved-repositories.json](../../../catalog/approved-repositories.json) 核准 `https://github.com/auto-stack/auto-todo`；
   - [catalog/icons/auto-todo.svg](../../../catalog/icons/auto-todo.svg) 随附统一 24×24 矢量图标；
   - [test/atom-metadata.test.mjs](../../../test/atom-metadata.test.mjs) 新增 `auto-todo` 真仓 `pac.at` 校验用例。

**最终交付**：随后按 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 走 Windows-Spark 双端齐发编排，以 **`2.1.1`**（源码提交 `3819d8f02faee5e63738294f0520ca97c04d2324`）正式发布 `linux/aarch64` 与 `windows/x86_64` 双端制品，并入线上 `stable` **`sequence: 5`**。

## 1. 冻结版本与制品身份

- **官方仓库**：`https://github.com/auto-stack/auto-todo`（已加入 [approved-repositories.json](../../../catalog/approved-repositories.json)）
- **准入基线版本**：`2.1.0`（Commercial GA，提交 `ba822f9ab626359a4642eb4db16ee4ab725a2ac1`，标签 `v2.1.0` 为 `b3b71f8`）
- **正式上线版本**：`2.1.1`（双端齐发，提交 `3819d8f02faee5e63738294f0520ca97c04d2324`，GitHub Release [`v2.1.1`](https://github.com/auto-stack/auto-todo/releases/tag/v2.1.1)，`releaseId: 498497799`，共 8 个附件）
- **包身份与分类**：`id = "auto-todo"`、`title = "AutoTodo"`、`title_zh = "AutoTodo · 专业事务与项目"`、`category = "productivity"`、`icon = "list-checks"`、`delivery = "user-zip"`
- **发布说明（`release_notes`）**：`AutoTodo v2.1.0 Commercial GA：六视图专业工作台、系统级日历双向集成、软删除回收站与一键撤销恢复、实时番茄倒计时、空库场景模板、全局快捷键与多行备注`

## 2. 本机已验证证据

| 检查项 | 结果 |
|---|---|
| `auto-todo` 后端 API 与跨进程 `calendar.fpack/1` 联调（`tests/verify_pro_workbench_api.py`） | 6/6 PASS |
| `auto-todo` Linux 原生桌面 ACE 验收（`tests/ace_acceptance.py`） | 7/7 PASS |
| `auto-todo` `gen-vue` + `vite build` + 真实浏览器实机 QA | 0 错误，5/5 全项通过 |
| `auto-pacs` `scripts/atom-metadata.mjs verify-products` | 7 产品全量校验通过（含 `auto-todo`） |
| `auto-pacs` `scripts/atom-metadata.mjs inspect-pac ../auto-todo/pac.at` | 正确解析 `id/title/title_zh/icon/category/repository_url/release_notes/keywords` |
| `auto-pacs` 6 组核心测试回归（含 A2R `pacs-packager`/`pacs-indexer`） | 全部通过 |

## 3. 剩余外部执行步骤（Runbook）

> 当前主机不具备生产签名私钥 `official-20261223`，未安装 `gh` CLI，且 `auto-todo` 尚需对应目标平台（Windows x64 / Linux x64 / Linux arm64）的独立便携启动器封装。以下 4 步由拥有对应构建/发布权限的发布者按顺序执行：

### 步骤 A · 各平台构建便携包并上传至同一 GitHub Release（零私钥）

在目标平台（`linux/aarch64`、`linux/x86_64`、`windows/x86_64`）检出 `auto-todo` 冻结提交，构建独立便携启动器（`launcher/`）与后端、Vue 静态产物，并调用统一打包脚本 `scripts/package-portable.mjs`（自动生成 `.zip` / `.zip.sha256` / `.zip.filemap.json` / `<zip>.artifact.json` 四件套并执行 `--verify-only`）：

```bash
# 1. 构建便携启动器、后端与静态前端
cargo build --release --manifest-path launcher/Cargo.toml
(cd gen/front/vue && pnpm exec vite build)

# 2. 打包并独立复核（自动输出 4 个平台唯一上传件）
PACS_PACKAGER="$PACS_PACKAGER" bun scripts/package-portable.mjs \
  --output-dir dist/v2.1.0-linux-aarch64 \
  --commit "$(git rev-parse HEAD)" \
  --tag v2.1.0

# 3. 解包自检（零源码、零 Node 独立启动验证）
# ./payload/auto-todo --self-check   # 预期输出 AUTOTODO_SELF_CHECK_OK
```

将各平台生成的四件套上传至同一个 GitHub Release（`v2.1.0`，无需私钥）：

```bash
gh release upload v2.1.0 \
  dist/v2.1.0-*/auto-todo-2.1.0-*.zip \
  dist/v2.1.0-*/auto-todo-2.1.0-*.zip.sha256 \
  dist/v2.1.0-*/auto-todo-2.1.0-*.zip.filemap.json \
  dist/v2.1.0-*/auto-todo-2.1.0-*.zip.artifact.json \
  --repo auto-stack/auto-todo
```

### 步骤 B · Windows 签名机一键汇总、校验、签发与部署（Plan A）

在持有 `D:\autostack\keys\official-20261223.pem` 的 Windows 发布机运行单条汇总命令（自动从 GitHub Release 拉取所有平台的 `*.artifact.json`、合并至线上最新基线 `sequence + 1`、匿名回读校验全部 ZIP 字节与 SHA-256、Ed25519 签发、构建官网并原子部署）：

```powershell
# 1. 先做只读预演确认多平台集合与 sequence 递增
pwsh -NoProfile -File scripts/publish-from-release.ps1 `
  -Product auto-todo -Tag v2.1.0 -DryRun

# 2. 正式签发、更新 catalog/stable-candidate.json、部署官网并公开回读验签
pwsh -NoProfile -File scripts/publish-from-release.ps1 `
  -Product auto-todo -Tag v2.1.0 `
  -Indexer D:\autostack\plan-artifacts\payload-prep\build-indexer\pacs-indexer.exe `
  -PrivateKey D:\autostack\keys\official-20261223.pem `
  -UpdateCatalogCandidate -Deploy
```

### 步骤 C · 真实用户端安装与自检验收

```bash
auto install auto-todo
auto-todo --self-check
auto-todo
```

## 4. 退出与归档结果（2026-12-26 已闭合）

1. `auto-stack/auto-todo` GitHub Release [`v2.1.1`](https://github.com/auto-stack/auto-todo/releases/tag/v2.1.1)（`releaseId: 498497799`）已上传双端完整 8 附件（源码提交 `3819d8f02faee5e63738294f0520ca97c04d2324`）：
   - **`linux/aarch64`**：`auto-todo-2.1.1-linux-aarch64-3819d8f02fae.zip`，`8,723,047 B`，SHA-256 `64f937c05e7c94405119d0dcac1f6b2a6ab626a754226985ddcf57be3ba55e21`
   - **`windows/x86_64`**：`auto-todo-2.1.1-windows-x86_64-3819d8f02fae.zip`，`8,444,824 B`，SHA-256 `7fab8c1434dfe2ca486ed3a8154df6d995bbe72a0856b8a108b16a52139d40b2`
2. 公开 `https://pacs.auto-lang.cn/v1/stable/index.json` 已更新至 **`sequence: 5`**（`key_id: official-20261223`，`expires_at: 2027-01-22T06:30:00Z`，`payload_sha256: d5f45304199cf04c77836ef7c5329b39918c1c869488fa60c1840234d137f9f9`），`publish-index.mjs verify` 全 6 个资产匿名回读验签退出码 `0`；
3. 官网已原子切站至 `5887616bc73cf33bfec7fb2c7b480137e90fbd1e34611b962961a2996011270e`（`verified_files: 18`），`AutoTodo` 展示 `Windows x64 · Linux arm64`；
4. 真实用户端 `auto install` 隔离安装与 `--self-check` 双端通过：
   - **Windows**：`plan_81b9fbc36164ae601a7069111d8c7070` → `state: "succeeded"` → `AUTOTODO_SELF_CHECK_OK version=2.1.1`
   - **Spark（Linux arm64）**：`plan_8525bc4f74ecb35cf8b860c5a74e43ec` → `state: "succeeded"` → `AUTOTODO_SELF_CHECK_OK version=2.1.1`
5. 本计划与 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 合并收口归档至 `docs/plans/archived/`，并回写路线图。
