---
plan_id: PLAN-004
status: executing
feature_name: AutoPacs 多应用官网与逐包对账
author: [Codex]
created_at: 2026-12-24
updated_at: 2026-12-24
plan_revision: 1
depends_on: [PLAN-001, PLAN-002, PLAN-003]
current_step: 0
total_steps: 7
supersedes_spec_components: [docs/specs/web-catalog.md]
new_spec_components: []
touched_goals: []
---

# PLAN-004 AutoPacs 多应用官网与逐包对账

## 0. 变更摘要

将 AutoScape 单条目录扩展为由同一份签名索引生成的多产品官网。按产品计数、按版本核对、逐页验证。保留现有安装命令和稳定渠道地址。

## 1. 目标

用户在首页找到第二个产品、复制它的命令或下载对应版本。即使同一索引保留历史版本，网页默认版本仍与 Windows x64 上 AutoMan 首装选择一致。仅登记、尚未发行的产品不会提前出现。

## 2. 架构方案

候选记录与验签后的 v1 快照先做完整集合比对，再按产品和平台选择默认制品。使用这份结果生成首页、各详情页和对账文件。每个详情页都能独立刷新。构建结束后核查产物中的路由、页面内容及随附索引，验收时通过浏览器验证真实可见结果。

## 3. 技术栈

AutoUI `.at` 和 A2Vue 静态站点，现有 Node 构建脚本、`node:test`、PowerShell 编排和浏览器。用固定 AutoMan Core CLI 作为版本选择对照。首批目标为 `windows / x86_64`。

## 4. 需求分析与背景调查

依据[多应用设计](../design/official-artifact-distribution.md#multi-app)、[第一阶段路线](../roadmaps/auto-pacs-roadmap.md#phase-1)、[网页规范](../specs/web-catalog.md)、[索引 v1](../specs/software/official-release-index.md)和[界面参考](../design/ui-reference/README.md)。

- [001](archived/001-official-artifact-index.md)、[002](archived/002-signed-artifact-cli.md)、[003](archived/003-auto-pacs-web-catalog.md) 已归档。AutoPacs `bc7910f` 的 [prepare-website.mjs](../../scripts/prepare-website.mjs#L81) 要求一个制品、至少两个运行时，按 ID 只取首条记录。[汇编器](../../scripts/finalize-website.mjs#L31)只生成一个详情并在拼接后的全部脚本中搜索字段。第二个页面错用首包链接时，其他脚本里恰好有正确链接也可能通过。
- [现有模板](../../website/src/front/app.at#L59)写死一行和计数，[浏览器代码](../../website/browser/catalog.js#L4)只选择首行。[AutoMan 的 Index::catalog](../../../auto-man/crates/auto-man-install/src/provider/pacs/index.rs#L511)已按包、系统和架构取 Rust `semver::Version` 最大值。要用相同样本核对网页和 CLI。
- 2026-12-24 用户同意分阶段扩展并要求细化立项。此计划书覆盖 AutoPacs 官网、测试与交付规范，使用外部工具链作只读消费者。与 [005](005-windows-payload-kit.md) 独立并行。真实产品接入和线上发布由 [006](006-auto-edit-pilot.md) 跟踪。此处不改产品准入、正式候选、签名密钥、主站或部署环境。

## 5. 详细设计

### 5.1 从记录到产品

1. `verifyAndReconcileIndex` 保留可信公钥、签名、渠道、正整数序号和 UTC 有效期检查。核对候选和快照的格式、渠道、序号及到期时间。两侧分别建立 `(id, version, os, arch)` 索引，拒绝空集合、重复键、缺项、多项、目标不受支持及无效 ID 或版本。按键逐项比对现有 `RECONCILED_ARTIFACT_FIELDS`，数组换序不改变制品匹配，运行时字段在各自记录内保持一致。错误标明身份和字段。
2. 对账涵盖历史版本，首页仅按产品 ID 计数。按 ID 稳定排列，详情、复制命令、链接和摘要均来自同一条默认记录。版本排序使用与 CLI 相同的语义，覆盖两位数、预发布及构建元数据。规划登记表 `catalog/products.json` 不参与公开页面生成。不得为缺少发行记录的 Auto Store 生成下载或安装入口。
3. `runtime_requirements` 显示全部已声明名称。空数组显示“未声明额外运行时”或省略该区块，不能补上 AutoScape 专属依赖。零至多项属于展示合同，客户端可检测的运行时种类仍由 AutoMan 决定。

### 5.2 页面与产物

- `renderWebsiteApp` 及模板生成所有产品行。`enableFilters` 遍历每行，用名称、摘要、ID 和平台组合筛选，更新可见条数、单复数、无结果和 URL。保留键盘进入、Esc 清除、返回恢复过滤、移动端单列及复制失败时可选中文本。产品文字正确转义。
- 汇编器为每个 ID 写 `packages/<id>/index.html`，绑定唯一 ID、标题及该页记录，支持直接访问。共享资源使用正确的根路径。构建校验首页行与详情路由一一对应，检查每页独有的数据与输出，不能靠公共 JS 内出现过所有字符串判定通过。核对 `v1/stable/index.json` 与输入逐字节相同，传入的 `v1/preview/index.json` 原样保留。
- `reconciliation.json` 记录快照序号、到期、键标识、封装及载荷摘要、核对的全部制品身份和每个默认详情的 ID、版本、目标、源码提交、命令、链接、长度及 SHA-256。明确区分制品数与产品数。若调整单条报告结构，给新结构独立版本并同步核对其消费者，机器索引继续 v1。失败返回非零，隔离失败输出，不交付通过报告，已有可用目录不受影响。

### 规范增量

| ID | 目标文件 | 交付前 → 交付后 | 对应验收 |
|---|---|---|---|
| SD-01 | `docs/specs/web-catalog.md` 的路由与页面 | 单条展示 → 多产品计数、默认选版、完整依赖列表及独立详情 | AC-01、AC-02 |
| SD-02 | `docs/specs/web-catalog.md` 的信任锚点与同源对账 | 产物全局包含字段 → 完整制品集合和逐页对账、报告兼容及失败处理 | AC-01、AC-03 |

合入时同步设计的已交付边界、路线 004 进度和 `docs/deployment.md` 的本地对账说明。正式多包上线状态由 006 更新。

## 6. 测试设计

以下检查均待执行。work 负责建立永久测试并记录命令、工具及提交、测试数、快照摘要和各页观测结果，review 独立复验，merge 负责合入后核查。夹具使用 `test/support/fixture-key.mjs` 和临时候选，不改正式信任入口。

| ID | 入口与输入 | 预期与断言 | 验收 |
|---|---|---|---|
| V-01 | `node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs`。1、2、5、6 个不同 ID，加同包历史版本、乱序、0/1/2/3 项运行时。将同一测试索引交给[隔离用户状态](../../../auto-man/crates/auto/tests/plan002_pacs_cli.rs#L41)下的 `auto install catalog` | 产品数不受历史版本数量影响，ID 和默认版本逐项与 CLI 对照。覆盖 `0.9.0`、`0.10.0-rc.1`、`0.10.0`、仅构建元数据不同的版本。只有 Scape 的快照仍只出一个产品 | AC-01 |
| V-02 | 同一入口分别改变候选或重新签发测试快照，制造第二个包缺失、重复、历史包摘要错、序号不同、过期、错误签名和不支持目标 | 每个错误独立拒绝。用有效签名验证内容错误，确认失败在预期检查位置。恢复样本后通过 | AC-01 |
| V-03 | 拟新增 `node --test test/website-browser.test.mjs`，使用隔离的测试锚点调用相同生成与汇编逻辑，经 `auto build --render vue` 构建，启动本地静态站点。测试桌面和窄屏 | 从第二行进入，检查所有详情直达和刷新、查询/筛选/清空/返回、复制命令、运行时全量、下载链接、哈希。六包用纯测试数据。无真实记录的登记项无页面 | AC-02 |
| V-04 | 在测试输出中互换两页绑定、替换单页下载链接、删除详情、替换 stable 字节，保留公共脚本中的正确文本。复跑 `reconcileRenderedDist` | 分别失败并指明错误，旧输出可重新读取。对照组逐页核对通过，preview 与原文件相同。失败目录无可交付报告 | AC-03 |
| V-05 | 在有效正式单包输入仍可用时，以 `pwsh -File scripts/build-website.ps1 -ArtifactRoot $out -IndexFile $stable -PreviewIndexFile $preview` 本地构建，检查原路由和报告。若正式渠道已变化，对当时匹配的有效正式快照执行，并保留单包夹具 | 正常入口仍走正式锚点，测试钥无法通过。记录实际产品集合和产物摘要。全程无部署 | AC-02、AC-03 |

## 7. 验收标准

- **AC-01** V-01、V-02 证明完整集合及元数据一致，历史记录不漏检，默认版本与真实 CLI 匹配。
- **AC-02** V-03、V-05 证明键鼠、移动布局、筛选和真实详情数据正确，既有单包用户入口兼容。
- **AC-03** V-04、V-05 证明逐页串包可检出，旧输出受保护，两个快照路径和新对账文件可复核。

## 8. 执行步骤

主检出 `docs/plans/` 登记进度。拟用 `D:/autostack/.wt/pacs-004/auto-pacs` 和 `codex/plan-004-multi-app-web-catalog`。按 [AGENTS.md](../../AGENTS.md) 查找工具、记录依赖，work、review、merge 在同一专树依次交接，证据存树外。若使用任务跟踪器，按 T 编号登记负责人、前置、对应 V/AC、结果和证据路径。

- [ ] T-01 `owner_stage: work` 前置 001–003 已归档。锁定实际基线和工具，扩展 `test/website-reconciliation.test.mjs` 夹具，复现双包和零依赖失败，冻结选版对照。V-01、V-02，AC-01。
- [ ] T-02 `owner_stage: work` 依赖 T-01。修改 `scripts/prepare-website.mjs` 的集合核验、选版和生成输入，执行 V-01、V-02，AC-01。
- [ ] T-03 `owner_stage: work` 依赖 T-02。联动 `website/src/front/app.at`、`website/browser/catalog.js`、`catalog.css` 和 `scripts/finalize-website.mjs` 生成所有路由并完成交互。新增浏览器用例，V-03，AC-02。
- [ ] T-04 `owner_stage: work` 依赖 T-03。实现逐页对账、报告和失败隔离。检查 `scripts/build-website.ps1` 与部署入口兼容，执行 V-04、V-05，AC-03。
- [ ] T-05 `owner_stage: work` 依赖 T-04。跑 V-01～V-05，按 AC-01～AC-03 汇总实际构建与回读证据，交接 006 所需的构建参数和报告样例。
- [ ] T-06 `owner_stage: review` 依赖 T-05。独立绑定候选提交复验全部 AC，重点核对页面与 CLI 对照及串页反例。发现问题退回同一专树修复后复验。
- [ ] T-07 `owner_stage: merge` 依赖 T-06 通过。合入并核对 SD-01、SD-02、文档及实际提交，归档后按工作树守卫规则清理并核实计数。AC-01～AC-03。

## 9. 复审记录

2026-12-24 · stage: new · PLAN-004 r1 · outcome: pass · next: work T-01。依据 §4 所列设计、第一阶段路线和 AutoPacs `bc7910f`、AutoMan `ab21959`。立项完成，实施与独立复审待执行。

2026-12-24 · stage: work · PLAN-004 r1 · outcome: in_progress · T-01 开始。任务树 `D:/autostack/.wt/pacs-004/auto-pacs`，分支 `codex/plan-004-multi-app-web-catalog`，基线 `caed96b`。依赖基线：AutoMan `ab21959`、AutoUI `e24eec1c9`。

## 10. 待澄清事项

当前无阻塞立项的产品决策。T-01 由官网实施者核对 CLI 选版样本及当前对账文件的使用者，T-04 在两种输出都可复现后确定报告迁移细节。正式发布时点归 006。
