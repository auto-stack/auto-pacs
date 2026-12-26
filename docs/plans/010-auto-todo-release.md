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

### 步骤 A · 构建独立便携运行目录并组包

在目标平台检出 `auto-todo` 冻结提交（`ba822f9ab626359a4642eb4db16ee4ab725a2ac1`，建议补打对应 release tag 如 `v2.1.0` 或 `v2.1.1`），生成不依赖源码树与开发环境的独立运行目录（含便携入口可执行文件、合并后端、`vendor/themes`、`vendor/stylekit`、`vendor/calendarfp`、`pac.at`），并调用公共打包器组包与只读复核：

```bash
# Linux x86_64 / aarch64
bun scripts/package-payload.mjs \
  --input-dir "$INPUT_DIR" \
  --pac ../auto-todo/pac.at \
  --output-dir "$OUT_DIR" \
  --emit-filemap \
  --os linux --arch aarch64 \
  --commit ba822f9ab626359a4642eb4db16ee4ab725a2ac1 \
  --tag v2.1.0 \
  --entrypoint auto-todo \
  --products catalog/products.at \
  --approvals catalog/approved-repositories.json \
  --packager "$PACS_PACKAGER"

bun scripts/package-payload.mjs --verify-only \
  --pac ../auto-todo/pac.at \
  --output-dir "$OUT_DIR" \
  --os linux --arch aarch64 \
  --commit ba822f9ab626359a4642eb4db16ee4ab725a2ac1 \
  --tag v2.1.0 \
  --entrypoint auto-todo \
  --products catalog/products.at \
  --approvals catalog/approved-repositories.json \
  --packager "$PACS_PACKAGER"
```

*(Windows x64 同步使用 `scripts/package-windows.ps1` 并执行隔离根冷装与重启持久化验收。)*

### 步骤 B · 上传冻结制品至 GitHub Release

将验证通过的原始 `.zip`、`.zip.sha256` 与 `.zip.filemap.json` 上传至 `auto-stack/auto-todo` 对应 Release（勿修改文件名与字节）：

```bash
gh release create v2.1.0 \
  "$OUT_DIR"/auto-todo-2.1.0-*.zip \
  "$OUT_DIR"/auto-todo-2.1.0-*.zip.sha256 \
  "$OUT_DIR"/auto-todo-2.1.0-*.zip.filemap.json \
  --repo auto-stack/auto-todo \
  --title "AutoTodo v2.1.0 Commercial GA" \
  --notes "AutoTodo v2.1.0 Commercial GA：六视图专业工作台、系统级日历双向集成、软删除回收站与一键撤销恢复、实时番茄倒计时、空库场景模板、全局快捷键与多行备注"
```

### 步骤 C · 合并 `catalog/stable-candidate.json` 与正式签发

1. 读取当前线上最新已验签 `https://pacs.auto-lang.cn/v1/stable/index.json`（保留既有全部历史制品逐字段不变）；
2. 将 `sequence` 递增 +1，并把 `artifact.json` 记录追加至 `catalog/stable-candidate.json`；
3. 在持有 `official-20261223` 私钥的受权环境执行 `scripts/publish-index.mjs publish`（自动匿名回读每个 GitHub Release 附件校验长度与 SHA-256）。

### 步骤 D · 构建官网、原子部署与公开安装验证

```bash
# 1. 构建并部署官网目录（scripts/build-website.ps1 + scripts/deploy-website.ps1）
# 2. 公开回读校验
node scripts/publish-index.mjs verify \
  --url https://pacs.auto-lang.cn/v1/stable/index.json \
  --key-id official-20261223 \
  --public-key catalog/official-public-key.pem

# 3. 真实用户端安装与启动验收
auto install auto-todo
auto-todo
```

## 4. 退出与归档条件

1. `auto-stack/auto-todo` GitHub Release 已上传已复核的目标平台 ZIP、`.sha256` 与 `.filemap.json`；
2. 公开 `https://pacs.auto-lang.cn/v1/stable/index.json` 已包含 `auto-todo@2.1.0` 且 `publish-index.mjs verify` 全绿；
3. 真实用户端通过 `auto install auto-todo` 完成独立安装、启动、创建/重启持久化验收；
4. 补写交付报告 `docs/reports/011-auto-todo-release.md`，将本计划归档至 `docs/plans/archived/` 并回写路线。
