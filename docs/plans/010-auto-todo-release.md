---
plan_id: PLAN-010
status: executing
feature_name: AutoTodo v2.1.0 正式准入与 AutoPacs 发布路线
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-26
plan_revision: 1
depends_on: [PLAN-004, PLAN-005, PLAN-007, PLAN-008]
current_step: 2
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-010 · AutoTodo v2.1.0 正式准入与 AutoPacs 发布路线

## 0. 变更摘要

按用户授权启动 `auto-todo` **2.1.0**（Commercial GA）AutoPacs 官方准入路径（参考 [PLAN-007 AutoExplorer 首次发行](archived/007-auto-explorer-release.md) 与 [PLAN-009 Auto Store 上架](009-auto-store-release.md)）。本机已完成：

1. `auto-todo` v2.1.0 全量交付与双端验收（后端 API 6/6、Linux 原生桌面 ACE 7/7、真实浏览器全 6 视图实测 0 报错、`autoui-style` 审计全绿），已推送至 `main` `ba822f9ab626359a4642eb4db16ee4ab725a2ac1`（核心功能标签 `v2.1.0` 位于 `b3b71f8`）；
2. `auto-todo/pac.at` 补齐符合 [Atom 包元数据规范](../specs/software/atom-package-metadata.md) 的 `pacs` 块（`id: "auto-todo"`、`category: "productivity"`、`icon: "list-checks"`、`release_notes` 与 `keywords`）；
3. `auto-pacs` 完成官方目录登记与仓库核准：
   - [catalog/products.at](../../catalog/products.at) 新增 `product "auto-todo"`；
   - [catalog/products.json](../../catalog/products.json) 同步登记 `auto-todo`（`user-zip`）；
   - [catalog/approved-repositories.json](../../catalog/approved-repositories.json) 核准 `https://github.com/auto-stack/auto-todo`；
   - [catalog/icons/auto-todo.svg](../../catalog/icons/auto-todo.svg) 随附统一 24×24 矢量图标；
   - [test/atom-metadata.test.mjs](../../test/atom-metadata.test.mjs) 新增 `auto-todo` 真仓 `pac.at` 校验用例。

**当前未改动** `catalog/stable-candidate.json`、`catalog/stable-trust.json`、`catalog/official-public-key.pem` 及线上 `pacs.auto-lang.cn`（须待独立便携运行包上传至 GitHub Release 且由签名密钥持有者正式签发后并入）。

## 1. 冻结版本与制品身份

- **官方仓库**：`https://github.com/auto-stack/auto-todo`（已加入 [approved-repositories.json](../../catalog/approved-repositories.json)）
- **版本**：`2.1.0`（Commercial GA）
- **源码提交（含 `pacs` 元数据）**：`ba822f9ab626359a4642eb4db16ee4ab725a2ac1`（功能冻结标签 `v2.1.0` 为 `b3b71f8`）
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

## 4. 退出与归档条件

1. `auto-stack/auto-todo` GitHub Release 已上传已复核的目标平台 ZIP、`.sha256` 与 `.filemap.json`；
2. 公开 `https://pacs.auto-lang.cn/v1/stable/index.json` 已包含 `auto-todo@2.1.0` 且 `publish-index.mjs verify` 全绿；
3. 真实用户端通过 `auto install auto-todo` 完成独立安装、启动、创建/重启持久化验收；
4. 补写交付报告 `docs/reports/011-auto-todo-release.md`，将本计划归档至 `docs/plans/archived/` 并回写路线。
