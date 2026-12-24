---
plan_id: PLAN-004
status: archived
feature_name: AutoPacs 多应用官网与逐包对账
author: [Codex]
created_at: 2026-12-24
updated_at: 2026-12-24
plan_revision: 1
depends_on: [PLAN-001, PLAN-002, PLAN-003]
current_step: 7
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

依据[多应用设计](../../design/official-artifact-distribution.md#multi-app)、[第一阶段路线](../../roadmaps/auto-pacs-roadmap.md#phase-1)、[网页规范](../../specs/web-catalog.md)、[索引 v1](../../specs/software/official-release-index.md)和[界面参考](../../design/ui-reference/README.md)。

- [001](001-official-artifact-index.md)、[002](002-signed-artifact-cli.md)、[003](003-auto-pacs-web-catalog.md) 已归档。AutoPacs `bc7910f` 的 [prepare-website.mjs](../../../scripts/prepare-website.mjs#L81) 要求一个制品、至少两个运行时，按 ID 只取首条记录。[汇编器](../../../scripts/finalize-website.mjs#L31)只生成一个详情并在拼接后的全部脚本中搜索字段。第二个页面错用首包链接时，其他脚本里恰好有正确链接也可能通过。
- [现有模板](../../../website/src/front/app.at#L59)写死一行和计数，[浏览器代码](../../../website/browser/catalog.js#L4)只选择首行。[AutoMan 的 Index::catalog](../../../../auto-man/crates/auto-man-install/src/provider/pacs/index.rs#L511)已按包、系统和架构取 Rust `semver::Version` 最大值。要用相同样本核对网页和 CLI。
- 2026-12-24 用户同意分阶段扩展并要求细化立项。此计划书覆盖 AutoPacs 官网、测试与交付规范，使用外部工具链作只读消费者。与 [005](../005-windows-payload-kit.md) 独立并行。真实产品接入和线上发布由 [006](../006-auto-edit-pilot.md) 跟踪。此处不改产品准入、正式候选、签名密钥、主站或部署环境。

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
| V-01 | `node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs`。1、2、5、6 个不同 ID，加同包历史版本、乱序、0/1/2/3 项运行时。将同一测试索引交给[隔离用户状态](../../../../auto-man/crates/auto/tests/plan002_pacs_cli.rs#L41)下的 `auto install catalog` | 产品数不受历史版本数量影响，ID 和默认版本逐项与 CLI 对照。覆盖 `0.9.0`、`0.10.0-rc.1`、`0.10.0`、仅构建元数据不同的版本。只有 Scape 的快照仍只出一个产品 | AC-01 |
| V-02 | 同一入口分别改变候选或重新签发测试快照，制造第二个包缺失、重复、历史包摘要错、序号不同、过期、错误签名和不支持目标 | 每个错误独立拒绝。用有效签名验证内容错误，确认失败在预期检查位置。恢复样本后通过 | AC-01 |
| V-03 | 拟新增 `node --test test/website-browser.test.mjs`，使用隔离的测试锚点调用相同生成与汇编逻辑，经 `auto build --render vue` 构建，启动本地静态站点。测试桌面和窄屏 | 从第二行进入，检查所有详情直达和刷新、查询/筛选/清空/返回、复制命令、运行时全量、下载链接、哈希。六包用纯测试数据。无真实记录的登记项无页面 | AC-02 |
| V-04 | 在测试输出中互换两页绑定、替换单页下载链接、删除详情、替换 stable 字节，保留公共脚本中的正确文本。复跑 `reconcileRenderedDist` | 分别失败并指明错误，旧输出可重新读取。对照组逐页核对通过，preview 与原文件相同。失败目录无可交付报告 | AC-03 |
| V-05 | 在有效正式单包输入仍可用时，以 `pwsh -File scripts/build-website.ps1 -ArtifactRoot $out -IndexFile $stable -PreviewIndexFile $preview` 本地构建，检查原路由和报告。若正式渠道已变化，对当时匹配的有效正式快照执行，并保留单包夹具 | 正常入口仍走正式锚点，测试钥无法通过。记录实际产品集合和产物摘要。全程无部署 | AC-02、AC-03 |

## 7. 验收标准

- **AC-01** V-01、V-02 证明完整集合及元数据一致，历史记录不漏检，默认版本与真实 CLI 匹配。
- **AC-02** V-03、V-05 证明键鼠、移动布局、筛选和真实详情数据正确，既有单包用户入口兼容。
- **AC-03** V-04、V-05 证明逐页串包可检出，旧输出受保护，两个快照路径和新对账文件可复核。

## 8. 执行步骤

主检出 `docs/plans/` 登记进度。拟用 `D:/autostack/.wt/pacs-004/auto-pacs` 和 `codex/plan-004-multi-app-web-catalog`。按 [AGENTS.md](../../../AGENTS.md) 查找工具、记录依赖，work、review、merge 在同一专树依次交接，证据存树外。若使用任务跟踪器，按 T 编号登记负责人、前置、对应 V/AC、结果和证据路径。

- [x] T-01 `owner_stage: work` 前置 001–003 已归档。锁定实际基线和工具，扩展 `test/website-reconciliation.test.mjs` 夹具，复现双包和零依赖失败，冻结选版对照。V-01、V-02，AC-01。
- [x] T-02 `owner_stage: work` 依赖 T-01。修改 `scripts/prepare-website.mjs` 的集合核验、选版和生成输入，执行 V-01、V-02，AC-01。
- [x] T-03 `owner_stage: work` 依赖 T-02。联动 `website/src/front/app.at`、`website/browser/catalog.js`、`catalog.css` 和 `scripts/finalize-website.mjs` 生成所有路由并完成交互。新增浏览器用例，V-03，AC-02。
- [x] T-04 `owner_stage: work` 依赖 T-03。实现逐页对账、报告和失败隔离。检查 `scripts/build-website.ps1` 与部署入口兼容，执行 V-04、V-05，AC-03。
- [x] T-05 `owner_stage: work` 依赖 T-04。跑 V-01～V-05，按 AC-01～AC-03 汇总实际构建与回读证据，交接 006 所需的构建参数和报告样例。
- [x] T-06 `owner_stage: review` 依赖 T-05。独立绑定候选提交复验全部 AC，重点核对页面与 CLI 对照及串页反例。发现问题退回同一专树修复后复验。
- [x] T-07 `owner_stage: merge` 依赖 T-06 通过。合入并核对 SD-01、SD-02、文档及实际提交，归档后按工作树守卫规则清理并核实计数。AC-01～AC-03。

## 9. 复审记录

2026-12-24 · stage: new · PLAN-004 r1 · outcome: pass · next: work T-01。依据 §4 所列设计、第一阶段路线和 AutoPacs `bc7910f`、AutoMan `ab21959`。立项完成，实施与独立复审待执行。

2026-12-24 · stage: work · PLAN-004 r1 · outcome: in_progress · T-01 开始。任务树 `D:/autostack/.wt/pacs-004/auto-pacs`，分支 `codex/plan-004-multi-app-web-catalog`，基线 `16a228d31f2a856a1b8ffcb44f53e70f17ba454d`。依赖基线：AutoMan `ab21959`、AutoUI `e24eec1c9`。

2026-12-24 · stage: work · PLAN-004 r1 · outcome: execution_done · next: review T-06。工作树 `D:/autostack/.wt/pacs-004/auto-pacs`，分支 `codex/plan-004-multi-app-web-catalog`，基线 `16a228d31f2a856a1b8ffcb44f53e70f17ba454d`，交付代码 `581816121c0a1782f4ed44a02bca8fcdb5fc322d`（`3296246b0810bb58065474d5dc960338117f662f`、`5818161`）。依赖：AutoMan `ab21959abd065eac597d798bf482007734f76ced`、AutoUI `e24eec1c91ddcc72e5a67e23c05eec11de3b8c01`；实际工具 `auto.exe`（`target/debug/deps`，`auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`，SHA-256 `1939D70350C157E1A786E1B56347061DC2EAB056F1A01EB1B958799A8BE82582`）与 `auto-ui-tool.exe`（`auto-ui-tool 0.1.0`，SHA-256 `CB40A6D4B6237C8EFD2F090A2DB2421FF1C53ED021BE2C9EF2CEC8A95C559F18`），Node `v25.2.1`。
T-01～T-05 完成。V-01/V-02/V-04：`node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs` → **12/12 pass**，0 skipped，Node 报告 `459.9258 ms`（wall `601 ms`，最长用例 `179.1167 ms`）。隔离用户状态下的 `auto install catalog` 对 1/2/5/6 个产品（3/6/10/11 个制品，乱序、0–3 项运行时、`0.9.0`/`0.10.0-rc.1`/`0.10.0`/仅构建元数据版本）及官方单包快照逐项对照 ID 与默认版本；V-02 覆盖缺失/多余/重复/历史包摘要/序号/到期/验签/目标/ID/版本/运行时不匹配及恢复正例。
V-03：预构建 `node test/support/prepare-browser-site.mjs --out D:/autostack/plan-artifacts/plan-004/browser-site` 用测试锚点经 `scripts/build-website.ps1` 实际生成 6 产品×11 制品（`reconciliation.json` SHA-256 `6D6FCC82D536EDC2E2AC933E7714CC580A9380196D89F3AE1CA6404206048BCE`，`artifact_count 11` / `product_count 6`，预览 `e91600d2…`）；`PACS_BROWSER_DIST=<dist> node --test test/website-browser.test.mjs` → **6/6 pass**，`4751.7402 ms`（wall `4906 ms`，最长 `1632.7659 ms`）。覆盖第二行进入、六详情直达/刷新、查询/平台/清空/无结果/返回恢复、键盘 Enter、复制命令与 SHA-256 及失败回退选区、运行时 0/1/2/3 项、HTML 字面转义、390px 单列/无溢出、`auto-store` 无行且详情 404。V-04 覆盖串页绑定、单页下载链接替换、缺详情、替换 stable、preview 逐字节保留、失败隔离/旧输出不受影响及 v2 报告的 artifact/product 计数区分。
V-05：正常入口 `pwsh -NoProfile -File scripts/build-website.ps1 -ArtifactRoot D:/autostack/plan-artifacts/plan-004/build-official-final -IndexFile D:/autostack/plan-artifacts/plan-004/stable-20261224.json -PreviewIndexFile D:/autostack/plan-artifacts/plan-004/preview-20261224.json` 退出 0（`11.7 s`，未部署）；产物 `<...>/dist` 为 1 产品/1 制品，`reconciliation.json` SHA-256 `AC498D6D103ED59A6028344DDC75C9851B30CF52635CBDAEFF1A0CAF024E7859`，stable 字节 `01F873E7…`、preview 字节 `DD1048E0…` 原样保留，`index.html` `4C45B1B4…`、详情页 `287373B9…`。独立 `reconcileRenderedDist` 与 Edge 实际打开官方首页/详情、刷新和 390px 检查通过（0 pageerror）。截图、日志与报告样例在 `D:/autostack/plan-artifacts/plan-004/`（`final-tests-reconciliation.log`、`final-tests-browser.log`、`build-official-final.log`、`browser-site/`、`evidence-20261224/`、`verify-official-v05.out`）。
准备构建前机器被其他代理的 `edit-036` / `auto-explorer` / `auto-lookup` AutoUI 测试与 `cargo/rustc` 占用；按占用规则等待并记录 10 分钟后执行本次单分支准备构建，等待日志 `browser-site-occupancy-wait.log`（等待时间未计入用例耗时）。交接 006：正式构建用默认官方锚点，`-PublicKey`/`-Trust`/`-Candidate` 仅测试传参；报告样例 `D:/autostack/plan-artifacts/plan-004/browser-site/build/auto-pacs-ac2d403e-6b39-4385-8fd3-d9ad20dff8f7/dist/reconciliation.json`（`auto-pacs-reconciliation/2`）；产品页面专属资源为 `pacs-package-<id>-<hash>.js/.css`。待 review T-06 与 merge T-07。

2026-12-24 · stage: review · review_scope: final · PLAN-004 r1 · outcome: pass · reviewed_commit: `581816121c0a1782f4ed44a02bca8fcdb5fc322d` · base: `16a228d31f2a856a1b8ffcb44f53e70f17ba454d` · worktree/branch: `D:/autostack/.wt/pacs-004/auto-pacs` / `codex/plan-004-multi-app-web-catalog` · reviewer: 独立子代理 `plan004-reviewer`（fresh context，同树只读，另写 Review 文档）。独立复跑 scoped Node 用例 12/12 与 6/6（Node 533.4042 ms / 5687.6386 ms，wall 603 ms / 5805.4 ms，最长 257.2762 ms / 1945.031 ms），并从实际 dist 用默认正式锚点重算 `reconcileRenderedDist` 与 Edge 复核官方首页/详情/刷新/390px（1 行、1 列、0 溢出、0 pageerror，wall 6002.5 ms）。AC-01～AC-03 全部通过，0 阻断 finding；非阻断备注：NB-1 V-05 记录未绑定实际 AutoMan 可执行路径（随后产物与正式锚点已独立验证，建议空闲时以 pinned `-AutoExe` 复跑确认），NB-2 runtime requirement 对象成员顺序尚未规范化。正式 Review：[004-multi-app-web-catalog.md](../../reviews/004-multi-app-web-catalog.md)（docs-only 提交 `872d61f78f041cddd37b808cd797fa82b5d4cde9`）。next: merge T-07（合入冻结的 `3296246`、`5818161`、`872d61f`；同步 SD-01/SD-02、design、路线与部署说明后归档清理）。

2026-12-24 · stage: merge · PLAN-004 r1 · outcome: delivered / archived / cleaned。在 `D:/autostack/.wt/pacs-004/auto-pacs` 将已审分支 rebase 到含 Plan 记录的 `main`（日志 `3b3401a`），`git range-diff 16a228d..872d61f 3b3401a..b7977de` 三条均以 `=` 对齐：`3296246→70e2947`、`5818161→e910d95`、`872d61f→b7977de`；跨版本树差只有主检出的 Plan 文档，生产代码、测试、规范树不变。`main` 以 `--ff-only` 从 `3b3401a` 快进至 `b7977de4cdc67a85d61b1017c503c2057c427216`；随后 docs-only 提交 `083a00ae90a44dce06c64bbb91573de2a02501b2` 发布归档 Plan、本报告、SD-01/SD-02/deployment/design 链接与路线 004 进度（已交付并归档，未部署）。
移除前 `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/pacs-004/auto-pacs` 返回 `wt-guard: clean`（无 reparse point）。已确认工作树干净且三条提交均在 `main`，随后移除该工作树、已合入分支 `codex/plan-004-multi-app-web-catalog` 和空群组目录 `D:/autostack/.wt/pacs-004`；`git worktree list` 仅剩 main 与无关的 pacs-005 树。本计划独有的树外 `D:/autostack/plan-artifacts/plan-004/` 在摘要/hash 已折入正式 Review 与本报告后删除：108,413 文件、13,616 目录、4,605 reparse junctions（仅删除链接本身，不跟随）、1,562,884,859 字节；另删 `plan-artifacts/auto-pacs/plan-004-download-*.json` 三个自建探针文件。未保留 holds，更新 `.retention/policy.json` 的 plan/merge_closeout；无部署、无远端变更；AC-01～AC-03 最终交付，T-01～T-07 全完成。

## 10. 待澄清事项

当前无阻塞立项的产品决策。T-01 由官网实施者核对 CLI 选版样本及当前对账文件的使用者，T-04 在两种输出都可复现后确定报告迁移细节。正式发布时点归 006。
