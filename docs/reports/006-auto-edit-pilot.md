# PLAN-006 交付报告：AutoEdit 首次发行与 AutoScape 共存验收

- 交付日期：2026-12-25
- 状态：已合入、归档并清理；AutoEdit 0.5.1 已通过受权正式发布并已上线
- 关联计划：[006 AutoEdit 发行试点](../plans/archived/006-auto-edit-pilot.md)
- 独立终审：[006 AutoEdit 首次发行与 AutoScape 共存验收 · 独立终审](../reviews/006-auto-edit-pilot.md)（`review_scope: final`，最新有效 r2 `pass`，reviewed candidate `cce98b124c9ef54e7a88001f97b6f84d84d26d97`，代码修复 `80c7e301198936c90ae46c13c3801cbb64a2f598`；首次 `needs_fix` 历史保留）
- 规范增量：无。沿用 001/002/004/005 的索引、CLI、官网与打包合同，新增产品发行数据与集成验收；`supersedes_spec_components: []`、`new_spec_components: []`、`touched_goals: []`
- 相关设计与说明：[多应用发行](../design/official-artifact-distribution.md#multi-app)、[第一阶段路线](../roadmaps/auto-pacs-roadmap.md#phase-1)、[网站部署与双产品回读](../deployment.md)

## 交付范围与真实发布身份

- **AutoEdit 便携产品**：固定 AutoEdit 工作树分支 `codex/plan-006-auto-edit-pilot` 的 `ed7b47844e54f8111a08115c3eebecad3ae11cf8`，包含对 `specs/auto-edit/src/back/fsys.at`、`src/front/editor_store.at` 的最小类型等价修复与 `tools/portable/build_portable.py` 规范产物名。冻结便携 EXE 为 42,833,408 B，SHA-256 `bf6751f5628022628c8d32cac0c127bf78331b21a75a4190d0e337800d960c6d`，无额外运行时需求。
- **首个正式制品 ZIP**：`auto-edit-0.5.1-windows-x86_64-ed7b47844e54.zip`，17,204,564 B，SHA-256 `464b3f690b969524af352bbdc2d3aba65fcecdbf539a505c6c95e951882a0f8c`；只含 `payload/auto-edit.exe` 与 `payload/resources/release-manifest.json`，清单绑定 app auto-edit、version 0.5.1、source_revision `ed7b478…` 和上述 EXE 摘要。005 `package-windows.ps1 -VerifyOnly` 与 005 回归通过。
- **GitHub Release**：`auto-stack/auto-edit` annotated tag `v0.5.1`（tag object `d07260c829070babb3a8a26a8a47f13a73f88bac`）指向 `ed7b478…`；Release id `496385333`，https://github.com/auto-stack/auto-edit/releases/tag/v0.5.1 ，上传 ZIP 与 `.zip.sha256` 均 state=uploaded。匿名回读 ZIP 字节与原包逐字节一致、SHA-256 相同。
- **正式 stable snapshot seq 2**：`catalog/approved-repositories.json` 加入 AutoEdit 官方仓库；`catalog/stable-candidate.json` 从 seq1 升到 seq2，原 AutoScape 0.1.0 记录逐字段保留，加入 AutoEdit 0.5.1。官方 `official-20261223` 私钥签发 `t06/signed/index.json`（2,353 B；sha256 `d24513e96ea58836d28e67a8ad0becf2281670234e6a551af4202fb7507ccef5`；payload sha256 `a7f784b799451a6b96ae20de4ce10b9d2ec0a07ef861daf80739d60ab1c1478d`），assets 为 AutoScape 0.1.0（sha `6cf4b884…`，55,808,897 B）与 AutoEdit 0.5.1。
- **官网与部署**：用官方 seq2 索引、官方公钥/trust/candidate 与冻结预览字节构建（reconciliation seq2、artifact_count2/product_count2、verified_files9）；部署前复验 live baseline 不变后原子切换服务器 active release `c36bf72e23ea54345fc961ffb3b96dfa3c5654a8d79358a84bb2650d8ab77067`。线上 `/v1/stable/index.json` 与签发字节一致、`/v1/preview/index.json` 与部署前预览字节一致，普通浏览器确认首页两产品及两详情页渲染正确。
- **新增自动化与守卫**：`test/auto-edit-pilot.ps1`（`-Mode Local|Baseline|Published`）与 `test/support/auto-edit-pilot-runner.mjs`；`scripts/release-baseline.mjs` 完整旧记录保留检查；`scripts/publish-index.mjs` transition 接入该检查；永久测试 `test/release-baseline.test.mjs`、冻结输入 `test/fixtures/auto-edit-pilot/seq1-auto-scape.candidate.json`，以及更新后的 publish/site 测试。
- **修改但不重定义的既有说明**：`docs/deployment.md` 补双产品回读示例；路线更新 006/第一阶段状态；无索引器规则、网页合同或客户端协议更改。

## 最终验证与实际计数

| 验收 / 范围 | 最终结果 | 证据摘要 |
|---|---|---|
| V-01 / AC-01 便携编辑 | 通过 | dist EXE 在隔离 APPDATA/LOCALAPPDATA/`AUTO_EDIT_STATE_DIR` 打开带 BOM 的中文多标签文件；菜单替换并保存为 40 B（sha `d072fb45…`）；重启重开 loaded_bytes=40；外部修改后保存报 `target_changed`/`conflict_open=true` 且不覆盖；强杀后草稿 `draft: restored … v1` 并保存出编辑后 40 B 内容。旧 `smoke_portable.py` 期望已退役标记，其 FAIL 不替代该真实 MCP 证据 |
| V-02 / AC-01 组包 | 通过 | `package-windows.ps1` 生成 ZIP/摘要/artifact，`VerifyOnly` exit0；18/18 005 payload 回归通过 |
| V-03 / AC-02 同根共存 | 通过 | `-Mode Local`：**PILOT PASS 139/139**；两种安装顺序、真实双包 catalog→plan→install→inventory、安装后两 launcher 启动、重复安装不覆盖、旧 AutoScape 接收 seq91→92 双包索引、损坏 AutoEdit ZIP 时第一包/用户样本/入口/清单/回执不动 |
| V-04 / AC-03 候选与基线 | 通过 | 修复后四文件 Node 回归 **23/23**（exit0，TAP 876.6231ms；独立复审重放 23/23，633.5321ms）；离线/正式 seq1→seq2 `-Mode Baseline` 6/6；两产品实际临时签名候选 reconcile 2 artifacts/2 products；永久反例包含删旧记录、同版换摘要、未审核新增、旧记录所有字段的 meta-only 变异、坏附件、换页链接、替换稳定字节与 compose 失败 |
| V-05 / AC-04 公开真实入口 | 通过 | `-Mode Published` 在纯正式 trust 的新 profile：**PUBLISHED PASS 28/28**；真实 Core 从 live HTTPS 索引下载安装两包，新进程 inventory 双版本，安装后 bin launcher 分别实际启动 AutoEdit/AutoScape；`publish-index.mjs verify` exit0 返回 seq2 与两资产实际 bytes/sha；Playwright headless Edge **BROWSER PASS 20/20** 验证首页两行与详情 title/command/download/sha/version/runtime，无 pageerror |

补充测量：修复候选 `80c7e30` 的 payload 18 项为 18/18 pass，TAP duration 54,605.7032 ms，最慢单例 4,682.475 ms（<10s guard）。执行时 cargo/rustc 已空闲，但其他计划的长期 AutoUI 开发进程仍在；未冒称完全 quiet-idle，正式复审在 Review 中将此记为 NB-R2-1（非阻断限制，所有用例均通过）。完整命令、日志与时间摘要保留在最终 Review 及 Plan §9；交付期证据树外原在 `D:/autostack/plan-artifacts/plan-006/{t01,t03,t04,t05,t06,t07,t08}`，按 delete-at-merge 于 2026-12-25 清理并记录于 retention registry。

## 已关闭的独立复审发现

- **F-01**：首次终审冻结树 14/20、6 失败——测试错误依赖当时已经包含 AutoEdit 的可变 catalog。修复 `80c7e30` 使用冻结真实 seq1-only AutoScape fixture，保留当前官方 seq2 两产品断言；r2 独立重放 23/23 通过，历史失败记录保留。
- **F-02**：首次终审反例显示旧记录的 `entrypoint/url/title` 等可被同时改写而不被保留检查拒绝。修复后 `assertBaselineRetained` 比较完整规范化记录并具名 changed fields；复审独立对 title/summary/entrypoint/url/runtime_requirements 同时变异 probe 均被两个转换入口拒绝，key 顺序变化可接受。**r2 final pass；0 阻断 finding。**

## 剩余限制与运行注意

- `NB-R2-1`：payload 守卫测试的最终证据在 cargo/rustc 空闲、但其他计划长期 AutoUI 进程仍活跃的机器状态下取得；18/18 全过且最慢 4.682s，未获得完全 idle 的独立重跑，正式复审明确记录该限制。
- `smoke_portable.py` 仍期待已移除的 `bench_open_start/done` 与旧 back EXE 名，不是本计划公布的验收入口；实际便携流程用 MCP 状态/磁盘字节证明。
- Published 的 launcher 运行断言以冷启动标记/进程存活为主；完整编辑保存/冲突/草稿在 V-01 用同一便携 EXE 实测，未在 Published 模式重复交互。
- 当前稳定快照有效期至 2027-01-22T06:30:00Z；到期前需按既有续签/发布流程重新读回、签发与对账。本次仅完成授权范围的产品与发布，不改 Store/其他未准入产品。

## 合入与归档

| 检查点 | 身份与结果 |
|---|---|
| reviewed candidate | `cce98b124c9ef54e7a88001f97b6f84d84d26d97`（最终独立复审 `9c587ebc6dd5e41c005ca866a300c64e01d3a81a` 为 docs-only receipt 的父） |
| implementation repair | `80c7e301198936c90ae46c13c3801cbb64a2f598`（F-01/F-02）；原始 work 候选 `f0a3ec6…` 的首轮 needs_fix 历史保留 |
| landing | `main` 以 `--ff-only` 由 `aca3b25…` 快进到 `9c587eb…`；实际交付树含 12 个变化文件、1285 insertions、27 deletions（含评审与测试/代码/catalog） |
| archived | Plan 移至 `docs/plans/archived/006-auto-edit-pilot.md`，状态 `archived`，T-01～T-09 全勾选；本报告与 deployment/roadmap/design 入站链接更新提交在同一 docs-only closeout 链 |
| cleaned | 移除前 7 树 guard clean/tracked clean；移除 4 树：auto-pacs（已合入 main）、auto-edit（远端 branch/tag 精确 `ed7b478…` 保留）、auto-parser、auto-down。本地已合入/已发布两分支删除；auto-lang/auto-ui/auto-web 三个未上游化生成器修复保留为 retention named holds（各自 head 与释放条件见 Plan §9/registry）。plan-006 scratch 先安全删 614 个 pnpm junction、重跑 guard clean 后删除 42,363 文件 / 3,615 目录（含根）/ 18,924,337,371 逻辑字节（`.retention/plan-006-cleanup-counts.json`，0 失败），plan-owned scratch 不再存在。 |

本报告、归档和状态更新为 merge T-09 的文档收尾；真实产品发布、站点切换与 live 回读已在 T-06/T-07 完成并被最终独立复审接受。最终 pass 以 r2 独立 Review 为准。
