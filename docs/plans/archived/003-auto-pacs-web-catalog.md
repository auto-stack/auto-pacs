---
plan_id: PLAN-003
status: archived
feature_name: AutoPacs 官网页面与软件目录
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-23
plan_revision: 2
depends_on: [PLAN-001, PLAN-002]
current_step: 4
total_steps: 4
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-003 AutoPacs 官网页面与软件目录

## 0. 变更摘要

在 `auto-pacs` 工程用 AutoUI 交付面向人的官方软件目录，将 Auto Language 官网入口连到 `pacs.auto-lang.cn`。

## 1. 目标

访问者从官网进入目录，搜索并打开 AutoScape 详情，看到官方版本和目标平台，复制真实可用的安装命令，或打开对应 GitHub Release。

## 2. 架构方案

001 的规范化发布记录 → 静态目录数据 → AutoUI 页面 → HTTPS 子域；同批记录生成的签名索引仍由 002 的 CLI 消费。站点页面与机器入口各有固定路径。官网的导航和样式由官网工程维护，软件列表由发布数据生成。

## 3. 技术栈

AutoUI `.at`、A2Vue 和项目固定的 AutoMan/AutoUI 工具链。部署字节为生成的静态前端及数据，生产通过官网现有静态服务方式接入。

## 4. 需求分析与背景调查

[统一安装设计 §3.1.1](../../design/official-artifact-distribution.md#1-官方索引工程与官网接入) · [目录站点路线](../../roadmaps/auto-pacs-roadmap.md)

Auto Language 官网在 `auto-lang/website` 使用 VitePress，有[静态部署指南](../../../../auto-lang/docs/guides/website-deployment-guide.md)。`auto-pacs` 的代码可独立构建和部署。计划以 001 的发布记录和机器入口为输入，002 的真实 CLI 作为公开命令可用性的证据。网页可在 001 发布格式固定后并行设计，与 001 对独立仓的写入按提交窗口衔接。

## 5. 详细设计

提供可搜索的静态列表、可直接访问的包详情和链接。详情显示名称、版本、目标系统及架构、运行时要求、固定的 Release 链接和安装命令。目录发版绑定 001 的渠道序号与发布记录摘要。构建检查网页的包 ID、版本、平台和链接与机器索引一致。Web 端沿根路径呈现目录，旧版本客户端仍可直接获取 `/v1/stable/index.json`。

主站接入一个指向子域的导航或明确入口，遵循现有官网结构。首版面向官方应用浏览与安装引导。发布账号、公共上传和评论属于后续产品范围。

### 界面参考

| 界面 | 实现参考 |
|---|---|
| 目录首页 | [桌面目录](../../design/ui-reference/catalog-desktop.png) |
| 搜索与筛选 | [搜索结果](../../design/ui-reference/search-results.png) · [无结果](../../design/ui-reference/empty-results.png) |
| 软件详情 | [桌面详情](../../design/ui-reference/package-detail.png) · [移动端详情](../../design/ui-reference/package-detail-mobile.png) |

以 [页面交互与数据约定](../../design/ui-reference/README.md) 统一图间差异。截图中的版本、平台、样例条目、产品图标均为构图参考，发布记录和产品资产提供实际内容。

### 规范增量

| ID | 目标 | 行为变化 | 验收 |
|---|---|---|---|
| SD-01 | 新增 `auto-pacs/docs/specs/web-catalog.md` | 规定静态网页、官网入口及网页与签名索引对账方式。AutoMan 只保留跨仓路线指针。 | AC-01～AC-03 |

## 6. 测试设计

已全部完成并在线复验，详情见 §9 与 [交付报告](../../reports/003-auto-pacs-web-catalog.md)。

| ID | 入口与设置 | 可观察结果 |
|---|---|---|
| V-01 | 从固定 AutoUI `.at` 源构建静态结果，以公开发布记录生成站点后在浏览器打开 | 搜索到 AutoScape，键鼠可进入详情，筛选无结果时可清除条件，直接地址刷新仍可用，命令复制正确，Release 链接可打开。窄屏详情保持单列且无横向溢出。 |
| V-02 | 读取部署候选中的详情数据和签名快照；再输入版本、目标或附件链接不一致的样本 | 正例逐字段对账通过；不一致样本使构建或部署失败。 |
| V-03 | 从官网入口打开子域，在干净 CLI 环境运行页面上给出的命令 | 网页安装命令与 [PLAN-002](002-signed-artifact-cli.md) 已验证结果一致；发布网页前后机器入口仍可验签、公开 Release 仍可下载。 |

## 7. 验收标准

- **AC-01** 使用 AutoUI `.at` 生成并部署的官网目录具备 V-01 的实际浏览能力。
- **AC-02** 网页和机器索引同源，可通过发布序号、提交、ID、版本、目标和下载链接还原。V-02 复验通过。
- **AC-03** 官网入口可达，页面命令经真实 CLI 验证，目录部署后签名入口保持可用。

## 8. 执行步骤

计划在 `D:/autostack/auto-pacs` 的 `main` 登记。页面实现使用 `D:/autostack/.wt/pacs-003/auto-pacs` 和 `codex/plan-003-web-catalog`。官网链接在同组 AutoLang 工作树中处理，预定 `D:/autostack/.wt/pacs-003/auto-lang`，分支 `codex/plan-003-auto-pacs-link`。范围是官网导航及回归验证，部署权限沿官网工作流。

- [x] T-01 `owner_stage: work` 消费 001 的记录格式，验证固定 AutoUI A2Vue 工具链能生成可静态部署的目录及直接详情路径。记录真实命令。对应 AC-01。
- [x] T-02 `owner_stage: work` 依赖 T-01。实现列表、搜索及详情，建立发布输入对账与浏览器用例。对应 V-01、V-02。
- [x] T-03 `owner_stage: work` 依赖 T-02 和 001、002 的真实结果。发布子域目录并接官网链接，核对实际页面、机器索引和 CLI。对应 V-03。
- [x] T-04 `owner_stage: review` 依赖 T-03。独立复查官网入口、真实浏览路径和数据来源，绑定证据与各仓提交。

## 9. 复审记录

2026-12-10 · stage: new · PLAN-011 r1 · outcome: pass · next: 009 T-01 交接后 work T-01。依据官网现有工程与安装设计 §3.1.1；部署与验收待执行。

2026-12-10 · stage: new · PLAN-011 r2 · outcome: pass。计划正文、设计与路线从 AutoMan 迁入 AutoPacs，保留原编号及验收历史。

2026-12-10 · 编号迁移 · AutoMan 原稿 / AutoPacs 旧编号 PLAN-011 → AutoPacs PLAN-003 r2。保留任务、验收与上述历史记录。

2026-12-10 · stage: work · r2 · T-01 完成，T-02/T-03 部分验证。工作树 `D:/autostack/.wt/pacs-003/auto-pacs`，分支 `codex/plan-003-web-catalog`，基线 `ac5c124`，交付代码 `7b0c242`。AutoMan `0fc49c7` 与 AutoUI `3761d5cb` 主检出中的 debug 工具通过 `scripts/build-website.ps1 -ArtifactRoot <证据目录> -IndexFile <固定预览索引>` 调用 `auto build --render vue`，再通过 `scripts/deploy-website.ps1 -DistDir <生成目录>` 部署归档 `3cc5017ab6cd2fed62bdcb5a6511447e12f107f709806d2a0a1385b67c5b8bac`。

Edge 对公开域名核验了目录、搜索、无结果、详情和 390px 单列详情，验证键盘进详情、直接地址刷新、实际下载链接及 SHA-256 复制反馈。公开索引字节与 PLAN-001 Release 快照一致，使用独立公钥验证 Ed25519 签名成功。构建拒绝修改过的快照字节，原官网 HTTPS 返回 200。浏览器脚本、截图与构建日志在 `D:/autostack/plan-artifacts/auto-pacs/plan-003/`。T-02 的安装命令与 T-03 的正式索引、官网导航和 CLI 仍依赖 PLAN-001/002。

2026-12-10 · stage: review · review_scope: phase · `v0.1.0` 目录预览通过，复核源码 `f89ecf1`，发布边界与线上复测见[阶段复核](../../reviews/003-web-catalog-v0.1.0.md)。完整计划继续执行。

2026-12-23 · stage: work · r2 · T-02/T-03 完成。`auto-pacs`（`2b0a1c99f72cc68f5f13b06c5bedb8f8274fc73d`）切换至正式 `/v1/stable/index.json`（`official-20261223`，序号 `1`），新增 `auto install auto-scape` 命令复制块、Ed25519 验签与 16 字段同源对账、SD-01（`docs/specs/web-catalog.md`）与单测（6/6 pass，249.4437 ms）；部署生效发行 `1acb0f0af3547dcd158cbc706e75ed78fab177dabf7a8e3af0c3e900c8ad3c6b`（保留 `/v1/preview/index.json`）。`auto-lang`（`a2b896c303893ff8df992d842e3f00afd3fcd43a`）在 `NAV_TOP_LEAVES` 添加 `AutoPacs` / `软件目录` → `https://pacs.auto-lang.cn/` 并将桌面导航断点调至 `1280px`；经保留别名与缓存资产原子部署为 `20261223-a2b896c303`（`clean_url_aliases: 1208`，`preserved_cached_assets: 4132`）。V-01/V-02/V-03 本地与线上浏览器检查、干净隔离 CLI 安装与 `publish-index.mjs verify` 复验全部通过。

2026-12-23 · stage: review · review_scope: final · T-04 独立终审 `pass`（0 阻塞项，10 项非阻塞备注），见[独立终审记录](../../reviews/003-auto-pacs-web-catalog.md)。

2026-12-23 · stage: merge · `auto-lang` `master` fast-forward 至 `a2b896c303893ff8df992d842e3f00afd3fcd43a`，`auto-pacs` `main` fast-forward 至 `2b0a1c99f72cc68f5f13b06c5bedb8f8274fc73d`；完整记录见[交付报告](../../reports/003-auto-pacs-web-catalog.md)。PLAN-003 归档并清理专用工作树与临时证据。

## 10. 待澄清事项

T-01 确认实际可用的 AutoUI A2Vue 工具链和静态路由方案，T-03 明确并落地主站导航位置与保留别名的原子部署方式。本计划全部事项已闭合。
