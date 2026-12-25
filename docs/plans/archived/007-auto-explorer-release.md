---
plan_id: PLAN-007
status: archived
feature_name: AutoExplorer 首次发行与 AutoPacs 三应用共存验收
author: [Codex]
created_at: 2026-12-25
updated_at: 2026-12-25
plan_revision: 1
depends_on: [PLAN-004, PLAN-005, PLAN-006]
current_step: 10
total_steps: 10
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-007 · AutoExplorer 首次发行与 AutoPacs 三应用共存验收

## 0. 变更摘要

沿用 [AutoEdit 发行试点](../archived/006-auto-edit-pilot.md) 的便携构建、用户级 ZIP、GitHub Release、签名索引和官网发布流程，让 Windows x64 用户从正式渠道执行 `auto install auto-explorer` 并实际管理文件。当前仅立项，Explorer 尚未进入正式索引。

## 1. 目标

普通用户使用支持 AutoPacs 的 AutoMan Core 和正式信任配置，在新终端从任意工作目录执行下列命令。首次安装允许正常选盘和确认，无需手工指定包地址、版本、provider 或 scope。

```powershell
auto install auto-explorer
# 安装成功后新开终端，以加载更新后的用户 PATH
auto-explorer
```

安装和启动不依赖源码、编译器、AutoOS 桌面或已运行的 AutoGet 服务。已有 AutoScape 和 AutoEdit 的用户可以在原安装根增装 Explorer，原应用、启动入口及用户数据保持可用。

## 2. 架构方案

1. **产品交付**　Explorer 负责人交出可追溯、独立运行的 Windows x64 目录。AutoPacs 用 [005 公共打包器](../archived/005-windows-payload-kit.md)生成唯一 ZIP、摘要和制品记录，在隔离环境完成三应用共存及失败保护演练。
2. **正式发行**　获授权的发布者把同一 ZIP 发到产品仓 Release，回读后合入完整候选，按 [001 索引合同](../../specs/software/official-release-index.md)签发更高序号快照。用 [004 官网流程](../archived/004-multi-app-web-catalog.md)构建并切换同批网站。
3. **用户验收**　用 [002 的真实 Core](../archived/002-signed-artifact-cli.md) 从公开 stable 安装，启动已安装的程序并验证文件操作。公开读回、普通用户安装和独立复审均须有证据。

## 3. 技术栈

Windows x64 用户级 `user-zip`，AutoLang / AutoUI 与实际应用运行时，AutoMan Core，PowerShell、Node 和预构建的 AutoPacs 打包器、索引器。复用现有信任配置、签发工具及部署脚本。此次不改索引协议、安装器、Auto Store 或系统级注册。

## 4. 需求分析与背景调查

- 主计划归 AutoPacs。[产品准入路线](../../roadmaps/auto-pacs-roadmap.md#explorer-release)、[多应用设计](../../design/official-artifact-distribution.md#multi-app)、[006 交付报告](../../reports/006-auto-edit-pilot.md)、[Windows 载荷规范](../../specs/software/windows-payload.md)、[官网合同](../../specs/web-catalog.md)和[部署说明](../../deployment.md)为依据。产品侧见 [Explorer 路线](https://github.com/auto-stack/auto-explorer/blob/main/docs/ROADMAP.md#autopacs-release)。Explorer 自身的 PLAN-007 是已归档的下载集成，与本计划分仓编号。
- 立项基线为 AutoPacs `1b72bc2`、Explorer `00ab09e`、AutoMan `ab21959`。2026-12-25 用仓内公钥及 `scripts/index-signature.mjs` 验签[线上 stable](https://pacs.auto-lang.cn/v1/stable/index.json)，序号 2，2027-01-22 06:30 UTC 到期，和本地候选一致。含 AutoScape 0.1.0 与 AutoEdit 0.5.1。[登记表](../../../catalog/products.json)已有 Explorer，但[批准仓库](../../../catalog/approved-repositories.json)和[正式候选](../../../catalog/stable-candidate.json)尚无该项。执行时重新读回，不能假定下一个序号一定是 3。
- [Explorer 清单](https://github.com/auto-stack/auto-explorer/blob/main/pac.at) 的工程名为 `file-manager`，桌面 ID 为 `027-file-manager`，两者保持不变。清单版本 `0.1.0` 仅供参考。仓内没有和 AutoEdit 等价的便携构建脚本。006 的构建依赖过尚未合入上游的工具修复，T-01 必须证明选定版本可重新构建。
- [Explorer 下载集成报告 §4](https://github.com/auto-stack/auto-explorer/blob/main/docs/reports/plan-007.md) 记录 Windows `test_02` 连续 10 次复制目标错误，且旧版工具无法启动现行代码。[双面板套件预热问题](https://github.com/auto-stack/auto-explorer/blob/main/docs/reports/plan-016.md)及[大目录元数据和性能限制](https://github.com/auto-stack/auto-explorer/blob/main/docs/reports/plan-014.md)须在候选说明中分别列出影响、证据与处置。
- 本次授权限编写、提交和推送计划及跨仓入口、同步 AutoOS 组合指针。**未授权创建产品标签、上传 Release、正式签发或部署。** 官网正式入口、生产候选和批准清单在立项时保持原样。正式发行由产品负责人确认版本、来源和范围后交受权发布者实施。

## 5. 详细设计

### 5.1 固定构建与产品边界

- 从干净固定提交重建。以 AutoEdit 的 `tools/portable/build_portable.py --regen` 为参考，先验证 Explorer 的前端、受管后端、文件系统及系统打开能力在目标产物中均可用。记录生成器、编译器、运行时、源码完整提交、构建命令和输出摘要。若缺可重建入口，由 Explorer 负责人补入产品仓并复审，拟用 `tools/portable/build_portable.py`。若需工具链修复，交对应仓批准和交付，再换固定提交重建。
- 固定 `vendor/themes`、`vendor/stylekit`、AutoGet `src/front/components` 和 Explorer `src/back/api.at`、`api.ts`、`downloads.at`。打包实际需要的后端、资源和配置，验证启动、退出、重开及已有实例下的端口行为。运行目录不携带用户凭据、缓存或本机路径。断开开发目录、桌面和下载服务后，文件管理仍须工作，下载入口须明确显示未配置。
- 用实际操作复现 `EXPLORER-007-WIN-TEST02`，区分脚本的行号或时序错误与产品选错源。存在误复制、误移动、覆盖旧目标或丢失源件时停止发行，由产品负责人修复并回验。若属测试问题，留下原始反例、修正后的路径断言和同一制品的实窗证据。不得靠跳过用例、仅看提示或进程存活判定通过。

### 5.2 组包与隔离安装

- 按 [005 §3.2](../../specs/software/windows-payload.md) 填写外置元数据。固定 `id=auto-explorer`、`title=AutoExplorer`、`repository_url=https://github.com/auto-stack/auto-explorer`、已确认的 SemVer 和 `v<version>`、完整 `source_commit`、简介、`entrypoint=auto-explorer.exe` 及实测运行时要求。输入不加 `payload/` 前缀。输出目录必须全新。
- 封存 `auto-explorer-<version>-windows-x86_64-<前12位提交>.zip`、同名 `.zip.sha256` 和 `artifact.json`。比对 `payload/resources/release-manifest.json`、逐文件字节与摘要、实际入口和 ZIP 长度。后续安装和上传使用已验证的原始字节，重建即重验。
- 006 的 [PowerShell 入口](../../../test/auto-edit-pilot.ps1)与 [Node 驱动](../../../test/support/auto-edit-pilot-runner.mjs)在三个模式中都含 AutoEdit 或双包假设。新增 `test/auto-explorer-release.ps1` 及 `test/support/auto-explorer-release-runner.mjs`，复用通用检查，保留 006 既有断言。隔离测试使用固定的双包历史输入、独立测试签名和新 profile。公开模式仅使用预置的正式 `pacs-trust.json` 和网络下载。

### 5.3 从候选到公开可安装

1. 冻结已验签的上一份 stable 信封、预览快照和完整记录。隔离演练只改副本。对候选和新签名载荷均调用 [assertReviewedReleaseTransition](../../../scripts/release-baseline.mjs)，验证旧记录按 ID、版本、OS、架构逐字段不变。再检查唯一新增项与审核过的 `artifact.json` 全字段一致，候选与新载荷语义一致。历史测试使用固定输入，避免复现 006 首轮复审的可变基线问题。
2. **发布授权后**，确认受权仓库、版本、标签指向的完整构建提交和冻结 ZIP 摘要。在 `auto-stack/auto-explorer` 创建对应标签与 GitHub Release，上传 ZIP 和摘要文件，匿名回下载比对原始字节与哈希。同版已有不同制品时停止，禁止覆盖或移动已发行标签。
3. 在 `catalog/approved-repositories.json` 核准产品仓，把单项记录合入当时完整的 `catalog/stable-candidate.json`。增加序号、设定有效期。按 [发布和读回](../../../README.md#发布和读回)使用 `scripts/publish-index.mjs publish`。输出位置先放入已验签的原信封，保留上一版本比较。正式签发材料由受权发布环境保管，仓库和日志只存公开身份及结果。
4. 以 `scripts/build-website.ps1 -IndexFile $signed -PreviewIndexFile $preview -ArtifactRoot $scratch` 构建同批页面，核对 `reconciliation.json`、首页、全部详情与预览字节。切换前复验线上基线。若已有并发更新，停止并基于新集合重新对账和签发。通过后按部署说明用 `scripts/deploy-website.ps1 -DistDir $dist` 切换。
5. 切换前失败保留旧站和旧索引，记录已公开附件的实际状态。公开后失败停止宣布可用，保留证据，由受权发布者用更高序号签发修正集合并同步重建页面。既有已接受的序号不得回退。没有已验证的公开安装结果时，本计划保持未完成。

### 规范增量

沿用 [v1 索引](../../specs/software/official-release-index.md)、[公共载荷](../../specs/software/windows-payload.md)、[官网](../../specs/web-catalog.md)与 [AutoMan 安装合同](https://github.com/auto-stack/auto-man/blob/ab21959abd065eac597d798bf482007734f76ced/docs/specs/software/install-provider.md)。仅新增产品记录、发行适配和验证证据，本计划无协议或规范增量。需要改变公共合同的发现单独交责任仓评估。

### 设计与路线回写

正式验收通过后，回写 AutoPacs 路线、部署说明与 Explorer 发行入口，注明实际版本、标签、制品摘要、索引序号、支持平台和已知限制。候选阶段只标记计划状态。归档时把计划链接改指 `docs/plans/archived/`。

## 6. 测试设计

以下均待执行。只做本次发行专项。Explorer 011–017 的一次全套回归依 [Explorer 路线](https://github.com/auto-stack/auto-explorer/blob/main/docs/ROADMAP.md#独立全套回归) 独立安排，不在各任务、复审或合并前重复执行。实窗使用隔离桌面或已约定的空闲时段，不抢用户焦点。所有写操作用临时样本。缺少环境的项目记录为未执行。

| 编号 | 输入与操作 | 通过证据和反例 |
|---|---|---|
| V-01 | 从源码树外的中文空格路径启动便携包。移除开发路径、桌面宿主和 AutoGet 服务配置。用固定工具复现 `tests/ace_acceptance.py` 的 test_02，再在真实 EXE 新建目录后导航并右键复制 `note.txt`。 | 临时树逐项验证创建、双面板复制、重命名、移动、重开及系统打开。目标必须是所选文件且逐字节一致，不能多出 `created_dir`。同名拒绝、拒写保源，下载缺服务提示准确，文件功能可继续用。 |
| V-02 | 在仓根执行下方组包与复核命令，另对副本篡改文件、入口或清单版本。 | 原包一致，错误副本明确拒绝。记录 ZIP、摘要、制品记录、运行时及实际入口。 |
| V-03 | 新驱动 `-Mode Local` 在新根先装 Explorer、再装原两包，并在已有原两包的根上增装 Explorer。另测重复安装、损坏 ZIP、解包失败。 | 三个 launcher 分别启动，盘点版本及回执匹配。重复或失败不覆盖用户文件，不改旧应用、启动器或回执，不留下成功假象。 |
| V-04 | 新驱动 `-Mode Baseline` 同时对照可信旧快照、候选、签名快照和审核记录。演练删旧包、同版换入口或 URL、偷偷加包、附件不符、详情串页、签发期间基线变化及更高序号恢复。 | 合法输入只增加 Explorer，负例均能拦截。核对正式与预览字节及逐页报告，重放受影响的 `test/release-baseline.test.mjs` 和官网对账用例。 |
| V-05 | 获授权上线后，用 `publish-index.mjs verify` 验证公开 stable 和所有实际下载项。用普通浏览器检查 `https://pacs.auto-lang.cn/packages/auto-explorer/`、首页、原两款详情和预览。 | 页面命令可复制，版本、平台、下载地址、长度、摘要与实际签名载荷相符。预览入口保留，旧应用仍可安装。 |
| V-06 | 新驱动 `-Mode Published` 使用可信 Core 与官方公开锚点。全新普通用户 profile 和已有两包的 profile 各做一次安装。至少一次从新终端按下方原命令交互安装，另验 `--yes`。 | 真实安装任务成功，独立终端可执行 `auto-explorer`。在安装后的应用复做 V-01 的关键复制、重开与无服务检查。保留命令、版本、进程、落盘和盘点证据。 |

V-02 使用已有工具。输入目录只含发行文件，元数据和输出均在输入之外。

```powershell
pwsh -NoProfile -File scripts/package-windows.ps1 -InputDir $inputDir -Metadata $metadata -OutputDir $out
pwsh -NoProfile -File scripts/package-windows.ps1 -VerifyOnly -Metadata $metadata -OutputDir $out
```

V-06 清除预览、测试源和本地目录覆盖，检查 `Get-Command auto` 与版本，确保命中支持 AutoPacs 的 Core。正式 profile 不得注入本地 ZIP、模拟索引或开发目录。出现本地 `catalog.json` 缺失时先检查 Core 与信任配置，禁止用临时目录记录模拟公开安装。

```powershell
auto install catalog auto-explorer
auto install plan --op install --id auto-explorer
auto install auto-explorer
auto install inventory
# 新开普通终端，切到安装目录之外
auto-explorer
```

核实 provider 为 `auto-pacs`、ownership 为 `managed`。从安装根核对 `apps/auto-explorer/auto-explorer.exe`、`apps/auto-explorer/.auto-install.json`、`apps/auto-explorer/resources/release-manifest.json` 和 `bin/auto-explorer.exe`，确认与发布版本匹配。若 Core 支持该 provider 的原生卸载和更新，另在隔离根验证卸载、重装与保留用户数据。尚无第二个真实版本时不声称已验证跨版本升级。

## 7. 验收标准

- **AC-01 · work**　V-01、V-02 通过。可从确定的源码与工具重建独立产品，错误复制风险有明确结论，制品可复核。
- **AC-02 · work**　V-03 通过。受管三应用可同根共存，失败不损坏旧应用与用户数据。
- **AC-03 · work**　V-04 通过。仅新增已审制品，旧记录无缺失或变更，演练失败能阻止错误发布。
- **AC-04 · work**　V-05 通过。GitHub、签名索引、官网和原有产品入口一致，能回读实际公开字节。
- **AC-05 · work**　V-06 通过。用户原命令 `auto install auto-explorer` 在正式渠道可安装，启动器可管理真实文件，下载服务缺席时核心功能可用。
- **AC-06 · review**　独立复审绑定候选提交，核对 V-01 至 V-06 的原始证据与失败对照。只为证据缺口或修复补测专项用例，记录未测边界。
- **AC-07 · merge**　合入后复核交付提交、发布身份和公开回执，归档计划与报告，核对跨仓链接、工作树和材料留存。

## 8. 执行步骤

按 [AutoPacs 工作约定](../../../AGENTS.md) 在主检出登记进度。实施、复审与合入顺序使用 `D:/autostack/.wt/pacs-007/auto-pacs`，分支 `codex/plan-007-auto-explorer-release`。产品源码改动归独立的 `D:/autostack/auto-explorer`，按其应用流程交付。构建输入用确定提交的干净独立检出，不编辑 AutoOS 子模块。证据放在树外的 `D:/autostack/plan-artifacts/plan-007/auto-pacs/`，与 Explorer 的同号计划隔离。不创建文件系统链接。若有原生任务跟踪器，按 T 编号登记阶段、依赖和证据。

- [x] T-01 `owner_stage: work` 无前置。冻结 §4 的基线、版本选择与工具身份，调查独立构建入口和 test_02，给出可复现步骤与责任仓（V-01 / AC-01）。
- [x] T-02 `owner_stage: work` 依赖 T-01。完成 §5.1 的独立便携构建，解决错误选取源文件的风险并在成品实测（V-01 / AC-01）。
- [x] T-03 `owner_stage: work` 依赖 T-02。用 `scripts/package-windows.ps1` 组包、复核并冻结唯一发行字节（V-02 / AC-01）。
- [x] T-04 `owner_stage: work` 依赖 T-03。新增 §5.2 的 Local 驱动，验证三应用共存与失败隔离（V-03 / AC-02）。
- [x] T-05 `owner_stage: work` 依赖 T-04。完成 Baseline 驱动、固定测试输入、完整差集和官网演练，输出待审发布清单（V-04 / AC-03）。
- [x] T-06 `owner_stage: work` 依赖 T-05 及明确的对外发布授权。受权维护者核对标签、上传产品 Release、匿名比对，更新批准仓库与完整候选（V-04、V-05 / AC-03、04）。
- [x] T-07 `owner_stage: work` 依赖 T-06。正式签发、核对新旧集合、构建同批站点、复验基线后部署并公开回读（V-04、V-05 / AC-03、04）。
- [x] T-08 `owner_stage: work` 依赖 T-07。用 Published 驱动和真正的交互式终端验证 §6 的安装命令、入口、共存和文件操作（V-06 / AC-05）。
- [x] T-09 `owner_stage: review` 依赖 T-08。独立复审，新增 `docs/reviews/007-auto-explorer-release.md`，写明候选版本、结论与残留风险（AC-06）。
- [x] T-10 `owner_stage: merge` 依赖 T-09 通过。核对合入、归档、清理和远端状态，新增 `docs/reports/007-auto-explorer-release.md`，更新 §5 路线与部署说明（AC-07）。

## 9. 复审记录

- 2026-12-25 · stage: new · AutoPacs PLAN-007 r1 · outcome: pass · next: work，T-01。用户确认按 AutoEdit 流程立项，目标命令为 `auto install auto-explorer`。仅核对现行源码、文档与线上 stable 基线。任务尚未启动，未组包、签发或上架。
- 2026-12-25 · stage: work · AutoPacs PLAN-007 r1 · outcome: in_progress · next: T-01。由 AutoPacs 专用工作树 `D:/autostack/.wt/pacs-007/auto-pacs`（分支 `codex/plan-007-auto-explorer-release`，基线 `1a84901`）执行；Explorer 实现位于同组 `D:/autostack/.wt/pacs-007/auto-explorer`（分支 `codex/plan-007-autopacs-release`，基线 `62ed98b`）。先核查冻结基线、构建器与可用工具，再复现 `EXPLORER-007-WIN-TEST02`。尚未组包、签发或上架。
- 2026-12-25 · stage: work · PLAN-007 r1 · outcome: in_progress（T-01 调查有结论，构建仍不可复现）· worktree/branch 如上。原料：AutoExplorer `62ed98b4`；AutoMan `ebd8e242`（本树为解锁 AutoLang 路径依赖提交 `f93f86a` 的 `Cargo.lock` 单行 chrono 解析；无源码改动）；AutoLang `c75c773f` 加本计划分支提交 `2fa7105e`；AutoUI `f0efb690` 加本计划分支提交 `d39749e`；AutoGet `0b49579e`。在同组分别从提交构建了 `auto.exe`（97,384,960 B，SHA-256 `f5aec25f…`，构建于 AutoLang 兼容修复前，只能用于诊断）与 `auto-ui-tool.exe`（180,970,496 B，SHA-256 `ed935bc8…`，含后述 AutoUI/AutoLang 修复）。**尚无 `tools/portable/build_portable.py`，也无成功产物。**
- 2026-12-25 · stage: work · PLAN-007 r1 · outcome: in_progress（T-01 `test_02` 根因与修正）· 以旧 `auto-ui-tool` SHA-256 `cb40a6d4…` 和本次固定工具分别复现：原 `test_02` 失败而磁盘留下 `dst_dir/created_dir`。逐前缀证据 `plan-artifacts/plan-007/auto-pacs/t01/test02-probe.log` 显示：在显式 `NavTo(src)` 之后 8 tick 的 `ItemCtx:0` 仍选中旧根目录的 `created_dir`，`CtxCopy` 因而复制它；当时 `current_path` 已是 `src_dir`，`d_total=4` 仍是根目录快照。事件时间线进一步证明：`CommitNew` 先 `fs_mkdir.wait` 再 `NavTo(root)`，脚本在它 settle 前发出显式 `NavTo(src)`；包会话把后者的重叠状态合并判为 `Conflict`，留下“新路径 + 旧列表”，后续动作据此选错源。这不是选盘或包内容问题，也不是“重命名逻辑选错文件”；脚本在异步复制/改名完成前就发送下一步，放大了产品在重叠过渡时的旧列表暴露。修正：Explorer 提交 `e51e416` 仅把同一脚本的前述等待拉开（NavTo 67、ItemCtx 97、CtxCopy 98、NavTo dst 128、CtxPaste 158、重命名 188–190、NavTo move 220、ItemCtx/CtxCut 250/251、NavTo created 281、CtxPaste 311），源/目标/逐字节与重开断言均不变；实跑 `test_02` **1/1 pass，32.428 s**（`test02-spacing30-actual.log`，使用含修复的固定工具）；未跑完整套件。原始反例、64-tick 对照和修正证据分别在 `test02-*.log`。这还不能替代产品对并发过渡的性能/安全修复结论；T-02 需在正常与受阻导航下复验旧列表不再可被操作。
- 2026-12-25 · stage: work · PLAN-007 r1 · outcome: in_progress（T-01 构建入口阻塞）· 当前 `auto build -r rust --lenient` 首阻在 AutoUI 方言解析：`when: .ts_strs[...]` / 视图条件的索引表达式未经支持。AutoUI 提交 `d39749e` 在 actions/view 两个条件解析器保留 `[` `]`，新增回归用例；`cargo test -p auto-ui-dialect --lib` **90/90 pass**。随后 Rust UI 前端生成成功，后端门拒绝 `downloads.at: type str is not part of this source profile`：Auto 语言源面允许局部 `str` 但漏了返回/字段位；AutoLang 提交 `2fa7105` 在活动 autoparser 与镜像 cst 投影两处一致放行 Auto 的 `str`，新增 web emitter 用例（`accepts_legacy_auto_text_result_with_keyword_safe_json_field`）；`cargo test -p ace-a2x-rust --lib` **19/19 pass**。后端又拒绝 `.task`（保留调度关键字）；Explorer `b842921` 改为 `result["task"]`。重跑后前端和后端源码都生成，自动进入 Rust crate 编译，**仍有 126 个 codegen 编译错误**（E0308 103、E0605 17、E0277 3、E0618 2、E0599 1；主要 `ts_nums` 的整数数组被生成代码当 `serde_json::Value`、字符串当整数强转；`build-rust-parserfix.log`）。因此 T-01 的“选定版本可重建”未成立，不能进入 T-02 组包。另：`auto build` 会在 Explorer 树 `deps/{downloadsfp,stylekit,themes}` 建 junction；已按 guard 指引用无 `/s` 的 `cmd rmdir` 逐链接移除，随后清掉空 `deps/` 与生成 `rust-workspace/`，组内 tracked 树 clean。下次构建必须先在树外/产物准备阶段以真实副本替代，不可在 worktree 留下链接。未创建产品标签、未上传 Release、未正式签发或部署。
- 2026-12-25 · stage: work · PLAN-007 r1 · **outcome: T-01 pass；T-02 in_progress** · T-01 冻结：AutoExplorer 版本 **0.8.0**（`pac.at`，产品源提交 `27f1e3a9`；工程名/桌面 ID 不变），候选源含 `5b09634` 的生成兼容修订；AutoGet `0b49579e`。工具依赖复用 PLAN-006 已复审但未上游的修复：AutoLang 分支 `codex/pacs-007-autolang-compat` 合并 `20c55cce` 后加 `2fa7105e`，最终 `b6373289`；AutoUI 分支 `codex/pacs-007-action-condition-index` 合并 `960dde298` 后加 `d39749e`、`a7b53228`，最终 `a7b532289`；AutoMan `ebd8e242` + `f93f86a`。构建器 `tools/portable/build_portable.py`（`27f1e3a9`）已提交，要求显式 pinned `AUTO_BIN`/`AUTO_UI_TOOL_BIN`、只使用 `deps/` 真实副本并在发现链接时拒绝继续；回写 `dist/build-portable.json`。实测：`auto build -r rust` 生成并编译成功（原先 126→88→19→0 错误，修复点为 __at_num 接受 typed arrays、索引 Value→List 的 as_array、补登记 23 个隐式 handler 消息、dir drives JSON 访问）；随后 `cargo build --release` exit 0，产出 `dist/portable/auto-explorer.exe` **58,618,880 B / SHA-256 `56857769c590382179dee4777a43d218b305d115d08a38c89b40849caebd426f`**，生成工具 `/auto-man/.../auto.exe` SHA `f5aec25f…` 与 `/auto-ui/.../auto-ui-tool.exe` SHA `5be4fe46…`。测试：AutoUI 方言 90/90、a2x-rust web emitter 19/19、新增 list-cast 与 at_num-helper 回归各 1/1。对标 test_02 另一次通过（30.040 s）；一次在机器繁忙时仅因 60 s 等待不足/超时，随后通过，说明固定 tick 时序仍受负载影响，T-02 需复验/收紧。当前下一步 T-02 的 V-01 便携 EXE 隔离运行与文件操作尚未执行；未组包、未打标签、未上传或部署。
- 2026-12-25 · stage: work · PLAN-007 r1 · **outcome: T-02 pass（V-01 核心通过；物理指针右键未独立验证，见下）** · 在 T-01 构建后实测发现便携 EXE 窗口**不会初始化**：AutoUI Rust 生成器只发射 `widget.timers.first()`（`SearchStep`）成为 `tick_msg`，主 `Tick` 从未收到；调查同时发现 Popover `open: .ctx_id == item.id` 被 `ast_expr_to_rust` 写成 `ctx_id.to_string() == item["id"].as_str()`（数字 id 的 `as_str()` 恒空），行菜单永远不显示。修复：AutoUI `618f7354c` 给 `Component` 加 `extra_timers()` 并由 devtools 两条 runner 订阅全部已声明的 timer，生成器同时保留主 `Tick`（250ms）并把 `SearchStep/JobStep` 作为额外的 80ms timer；新增 `timer_block_coexists_with_primary_tick_interval` 1/1 pass（完整工具构建 exit 0，`auto-ui-tool.exe` SHA `bd92d94c…`）。Explorer `5f2760b` 给 JobStep 加 idle 自防护（触发到非活动状态直接 return）；`97f9cfa` 将行菜单放在“匹配项 else 支路”内后直接用 `popover(open: true)`，避免数字 id 的字符串化比较并保留每行开合语义。最终从干净提交 `97f9cfa147ade9a85c947eb44cbeb86151fbd2d7` 重建，`tools/portable/build_portable.py` 无 `--regen` 增量构建 exit 0（前次同一 builder 已 `--regen` 全量验证），最终产物 **`dist/portable/auto-explorer.exe` 58,644,992 B / SHA-256 `f9791f8a510507ebb428ba97e4cbe52d3068a48759898a8b2341ceb5b9b34dd1`**，已复制 `t03/auto-explorer-0.8.0.exe` 与 `t03/build-portable-final-popover.json` 同为证据。工具：auto.exe `f5aec25f…`（版本串带 dirty，来自已提交前的旧 auto-man 构建，仅记录实跑身份）、auto-ui-tool `bd92d94c…`、cargo/rustc 1.98.0。**V-01 实际成品断言**（`t02/v01/v01_final_flow.py`，全部针对最终 SHA 的 `t02/v01/中文 空格路径/便携包/auto-explorer.exe`，树外工作目录、仅 Windows 系统 PATH、无 AutoGet 配置、`AUTOUI_MCP_PORT` 本地控制面；启动环境显式设置 `WGPU_BACKEND=vulkan`，未单独验证默认 backend 是否可用）：中文空格根→新建文件夹 `created_dir`→地址栏导航到 `src_dir`→行菜单“复制” `note.txt`→导航 `dst_dir`→“粘贴到此处”成功且 SHA-256 与源一致（仅 `note.txt`，未多出 `created_dir`）→再次粘贴同名被拒 `error: 已存在同名项目: note.txt` 源/目标字节未变→行菜单“重命名”为 `note_renamed.txt` 字节仍一致→`move_src/mover.txt` 菜单“剪切”后到 `created_dir`“粘贴到此处”成功 `已移动: mover.txt`，`move_src` 空→开双面板、左 `src_dir`/右 `created_dir`、左选 `note.txt`、按“复制到右侧”作业完成 `success 1 failure 0`，`created_dir` 为 `mover.txt,note.txt` 且 `note.txt` SHA 一致→关闭按钮→缺下载服务时打开下载面板显示准确 `未配置下载服务地址`（`downloads_error`、snapshot、状态一致），关闭面板后继续导航 `created_dir` `d_total=2/list_phase=ready`→杀进程后重开同一配置，文件仍在且重开导航可见。另：用已归档旧调试构建先验证了同一行为的预习流程；最终包 flow 全部 OK。逐项断言和快照在 `t02/v01/final-flow-evidence.json`、`final-flow-run-2.log`、`final-snapshot-*.txt`。
   - 补充最终成品验证：系统打开经行菜单“打开”实际 spawn `Notepad` 窗口标题 `...note_renamed.txt`，toast `已请求系统默认程序打开: note_renamed.txt`，随后关闭该 Notepad（`final-system-open-evidence.txt`）；拒写测试为临时 `locked_dir` 仅拒绝 `(WD,AD,WA)`、可读可列但写文件被 OS 拒绝，粘贴显示 `error: 复制失败（权限被拒绝）: note.txt`，`locked_dir` 为空、源 `note.txt` 仍在且 SHA `1E781C94…` 不变，之后已恢复 ACL 并删除临时目录（`final-writedeny-evidence.txt`）。**保留限定**：CUA 对该新 EXE 的授权请求超时，改用生成 EXE 自带本地 MCP 控制面；行菜单由可见“更多操作”按钮触发（同一 `PaneItemCtx` handler；生成的 `on_context_menu` 已桥接到 iced `on_right_press`），物理右键指针注入在本无头会话未产生可观察效果（同一注入左击按钮亦不生效），因此未声称独立验证物理 pointer right-click；仅把同 handler 的菜单内容、真实 EXE 状态/文件系统结果作为 V-01 通过证据。未创建标签、未签名、未上传或部署。
- 2026-12-25 · stage: work · PLAN-007 r1 · **outcome: T-03 pass（本地候选 V-02；未发布/未准入）** · 在树外 `t03` 以 `node scripts/prepare-payload-tools.mjs` 按 receipt 准备 A2R 打包器 `prep/build-packager/pacs-packager.exe` SHA `8da65d09…`（A2R proof 1/0，prepared_at `2026-12-25T05:00:10Z`，repo revision `54325e7`）；input 仅 `auto-explorer.exe`（58,644,992 B，SHA `f9791f8a…`）。元数据 `t03/metadata.json`：`id=auto-explorer,title=AutoExplorer,version=0.8.0,tag=v0.8.0,repository_url=https://github.com/auto-stack/auto-explorer,entrypoint=auto-explorer.exe,source_commit=97f9cfa147ad…,runtime_requirements=[]`；未改 `approved-repositories.json` 以保持未发布状态。从 auto-pacs 仓根运行 `pwsh -NoProfile -File scripts/package-windows.ps1 -InputDir …/t03/input -Metadata …/t03/metadata.json -OutputDir …/t03/candidate-v1 -Packager …/pacs-packager.exe` **exit 0**，输出恰三件：`auto-explorer-0.8.0-windows-x86_64-97f9cfa147ad.zip`（**22,081,493 B / SHA-256 `6562c87621b1d939af62deedbfb9fc8ec40816295971b60c485542e77fdffcca`**，冻结原文）、同名 `.zip.sha256`（65 B）、`artifact.json`（900 B）；随后 `-VerifyOnly` **exit 0** 并回读相同 id/version/sha/bytes。Python zipfile 复核：ZIP 仅两文件条目 `payload/auto-explorer.exe`（58,644,992 B）与 `payload/resources/release-manifest.json`（234 B）；内层 manifest app/version/source/entry 摘要一致，解出 exe SHA 等于输入 `f9791f8a…`。V-02 负证据均在 candidate 副本上：改 artifact version→`outer-verify… version does not match` exit1；改 entrypoint→`entrypoint does not match` exit1；改 ZIP 内 manifest version 并同步更新外层 SHA/bytes/artifact→`inner-verify・release manifest version does not match artifact version` exit1；原始 `candidate-v1` 再跑 `-VerifyOnly` exit0 且哈希未变。日志 `t03/package.stdout.txt`、`t03/verify-only.stdout.txt`、`t03/neg-*-verify.log`、`t03/positive-recheck.log`。**注意**：这是本地未签发的 0.8.0 候选，tag/Release URL 只是预期值，未创建 tag、未上传、未更新正式的 approved repositories 或稳定索引；T-04 起的共存/预演/授权发布/独立复审/合入尚未执行。下一步 T-04 新增 Local 驱动，未开始。
- 2026-12-25 · stage: work · PLAN-007 r1 · **outcome: T-04 pass（V-03 Local：250/250 断言）** · 新增未改旧 006 文件的 `test/auto-explorer-release.ps1` 与 `test/support/auto-explorer-release-runner.mjs`（由 006 模板演化，三应用扩展）。固定输入：从官方 stable 记录下载的 AutoEdit 0.5.1 ZIP（17,204,564 B，SHA `464b3f69…`）与 AutoScape 0.1.0 ZIP（55,808,897 B，SHA `6cf4b884…`），两者实测字节/摘要匹配 `catalog/stable-candidate.json`；候选 AutoExplorer ZIP（22,081,493 B，SHA `6562c876…`）与 `artifact.json`；Core `D:/autostack/auto-man/target/debug/deps/auto.exe` `0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`。新驱动 Local 以同一临时签名钥（fixture-v1）给三包签名索引，在每轮独立 profile/安装根运行真实 Core `install catalog/plan/install --yes/inventory`。实际跑 `pwsh -NoProfile -File test/auto-explorer-release.ps1 -Mode Local -EvidenceDir …/t04/evidence` **exit 0, wall 50.4 s，PILOT PASS checks=250/250**，`result.json` verdict pass，**5** 个 scenarios：`fresh-explorer-first`（先装 Explorer 再 AutoEdit→AutoScape）、`fresh-explorer-first-alt-old-order`（Explorer 再 Scape→Edit）、`existing-both-add-explorer`（旧两包先装的根收到高序号三包索引增装 Explorer）、`corrupt-explorer`（损坏 Explorer ZIP 哈希不匹配）与 `unpack-failure`（校验和匹配但非 ZIP，Core 报 `invalid Zip archive: Could not find EOCD`）。逐项证据：三种场景盘点的 package_id/version 均为 0.5.1/0.1.0/0.8.0，各 receipt.id/version/archive_sha256/entrypoint 与 manifest 相符；三个已安装 `bin/<id>.exe` 启动器分别独立启动成功（Explorer 以环境隔离 profile + WGPU_BACKEND=vulkan 启动，MCP 状态 `booted: true`；AutoEdit cold-start marker；AutoScape 4s alive）。对每个 id 重复安装 exit1 且 `already installed`；两次 fresh 场景的 before/after 应用树（含 user-sample）、launcher 哈希、receipt 逐字相等；增装 Explorer 后旧 AutoEdit/AutoScape 三组快照不变，损坏/解包失败后两旧应用与用户样例/launcher/receipt 不变、无成功 Explorer active dir、无伪 inventory 条目，失败后旧 AutoScape 仍可启动。证据 `t04/local.stdout-3.txt` 与 `t04/evidence/local-2026-12-25T05-10-36-878Z-45608/result.json`（旧失败尝试仅保留在 `local.stdout-2.txt`，系测试期望排序数组未 sort 的断言自身错误，已修）。未发布、未改批准清单/stable-candidate；T-05 Baseline 尚未开始。
- 2026-12-25 · stage: work · PLAN-007 r1 · **outcome: T-05 in_progress（固定输入与部分 Baseline/网站回归通过，完整三包发布预演未完成）** · `t05` 用 fixture-v1 测试钥离线生成固定 `previous.signed.json`（seq2，仅原有 AutoScape/AutoEdit）→`candidate.json`/`next.signed.json`（seq3，新增审核过的 AutoExplorer 0.8.0 artifact），不触碰官方 stable 信任配置。新 `-Mode Baseline` 调用 `assertReviewedReleaseTransition` **exit0**（previous/next signature verify、candidate==new signed payload、reviewed=auto-explorer 0.8.0、旧记录完整保留、仅新增 reviewed、seq 2→3；`t05/baseline.stdout.txt`、`t05/evidence/baseline-2026-12-25T05-13-55-286Z-37656/`）。已有回归 `node --test test/release-baseline.test.mjs` **7/7 pass**（保留、删旧、同版换包、元数据变更、未审新增/摘要变更、候选签名不一致等；针对旧 AutoEdit 记录）；`node --test test/website-reconciliation.test.mjs` **11/11 pass**（含 V-04 删除/串页/页面字节、预览保留、拒绝缺失/重复/签名错误等；针对现有 seq2 历史候选，不是新三包候选）。`t05/pending-review.json` 仅作为待审三包清单/基线身份，未签发、未发布、未授权上架。**缺口**：尚未为 Explorer 新候选运行完整负例矩阵（如同版换入口/URL、偷偷加包、附件不符、签发期基线变化、更高序号恢复）的专项新驱动证据，也未实际用候选三包构建并逐页审计网站字节；故 T-05 保持未完成，后续 T-06–T-08 仍需明确对外发布授权，T-09/T-10 未开始。Goal 保持 active。
- 2026-12-25 · stage: work · PLAN-007 r1 · **outcome: T-05 pass（V-04 固定 fixture 发布预演全部通过；非真实签发/未发布）** · 完成上一记录缺口：新 `-Mode Baseline` 在固定 fixture-v1 签名的 seq2→seq3 输入上 **18/18 checks pass**，`result.negative_checks` **11** 条均拒绝且命中具名原因：删除旧 AutoScape、同版本摘要变形、审核 AutoExplorer 的 entrypoint 在 candidate/snapshot 中被改（各 2）、URL 被改（各2）、偷加 unreviewed-app、审核包 digest 与批准件不符、candidate 与签名载荷不一致、签发期基线漂移、不递增序号；审核通过时额外核对 auto-explorer 记录**全字段**等于 `artifact.json`（补足通用 transition 仅比字节/摘要的边界）。结果在 `t05/baseline-negatives.stdout.txt` 与 `t05/evidence/baseline-2026-12-25T05-16-38-833Z-31204/result.json`。固定旧包来源为官方 Releases 匿名下载（与 stable 摘要一致）；`release-baseline.test.mjs` 7/7、`website-reconciliation.test.mjs` 11/11 已回放通过。实际运行 `scripts/build-website.ps1 -ArtifactRoot …/t05/site-rehearsal -IndexFile next.signed.json -PreviewIndexFile previous.signed.json -AutoExe group/auto.exe -AutoUiTool group/auto-ui-tool.exe -PublicKey test fixture -Trust fixture-trust.json -Candidate candidate.json` **exit0 wall109s**，生成 `dist/index.html`、`packages/auto-explorer/index.html`、`auto-edit/`、`auto-scape/` 与 `dist/reconciliation.json`（artifact_count=3, product_count=3, seq=3, verified_files=12）；三个详情 HTML 的 data-pacs-package-id 正确，JS 资产含 `auto install auto-explorer` 及三产品标识；`dist/v1/stable/index.json` 与 next 固定签名文件逐字节相等，`dist/v1/preview/index.json` 与 previous 逐字节相等（本地 fixture 目录，未部署）。`t05/pending-review.json` 已记录基线/候选/审查物/负例/官网预演；仍是**待审、未签发、未授权对外发布**的三包候选。下一步 T-06 需用户明确授权发布（标签、GitHub Release、正式批准仓库与源），在此之前不执行；T-07–T-10 依赖后续授权与实际发布。
- 2026-12-25 · stage: work · **outcome: 版本号纠错，之前所有采用 0.8.0 的候选/摘要/证据均撤回，不得用于发行** · 用户指出 AutoExplorer 首发应使用 `0.1.x` 序列，而非 0.8.0。核查原始 `pac.at`（基线 `62ed98b`）确为 `version: "0.1.0"`；0.8.0 是 T-01 中 Agent 自行将 manifest 改为 0.8.0 的提交 `2df91a9`（没有产品负责人依据或旧 tag 依据）。已在 Explorer 以提交 **`cd90b282695e5cea5d544540b4aa812414375a75`** 回退 `2df91a9`，`pac.at` 回到 **0.1.0**，后续规则为已发布 0.1.0 后补丁递增 0.1.1、0.1.2 等（不靠 Agent 自增）。纠正后的干净重建：`build_portable.py` exit0 source_commit=cd90b282…，version=0.1.0；exe 字节未改变（58,644,992 B，SHA `f9791f8a…`，与已执行的 V-01 成品字节完全相同）。新元数据 `t03/metadata-0.1.0.json`: `version=0.1.0,tag=v0.1.0,source_commit=cd90b282695e…`；`package-windows.ps1` 与 `VerifyOnly` 均 exit0，输出目录 `t03/candidate-0.1.0`：ZIP `auto-explorer-0.1.0-windows-x86_64-cd90b282695e.zip` **22,081,493 B / SHA-256 `17f48e5b1cc19914de35900cd4350da4a5dbdc256b49b09e763b30ddcd44293e`**、`.sha256`、`artifact.json`（id auto-explorer/version0.1.0/release_tag v0.1.0/entrypoint payload/auto-explorer.exe）。对 0.1.0 新候选复验：`neg-0.1.0-version` 与 `neg-0.1.0-entrypoint` VerifyOnly exit1 具名 `outer-verify ... does not match`，原始 `verify-0.1.0-recheck.stdout.txt` exit0 并回读 `version=0.1.0`。`test/auto-explorer-release.*` 的预期版本与默认输入改为0.1.0/candidate-0.1.0；T-04 Local 重跑 **250/250 PASS**（`t04/local-0.1.0.stdout.txt`、`t04/evidence/local-2026-12-25T06-05-36-900Z-9512/result.json`）；重新生成 seq2→seq3 固定 fixture 后 T-05 Baseline 重跑 **18/18 PASS（11 负例）**（`t05/baseline-0.1.0.stdout-2.txt`、`t05/evidence/baseline-2026-12-25T06-05-29-120Z-15704/result.json`）；新三包官网预演 `t05/site-rehearsal-0.1.0/auto-pacs-678c1ac9-e58d-4bc6-b331-c2a316e6ceff/dist/reconciliation.json`（sha256 `a43defc8…`）exit0，verified_files=12 / artifact_count=3 / products=auto-edit0.5.1, auto-explorer0.1.0, auto-scape0.1.0，stable/preview 文件与 fixture 固定签名逐字节相等；`t05/pending-review.json` 已更新为新候选。**之前的 `t03/candidate-v1`、`auto-explorer-0.8.0-windows-x86_64-97f9cfa147ad.zip`、`metadata.json` 与 t05 基于旧候选的日志仅作为被拒/被取代历史证据保留，不是交付候选，禁止据此建 tag 或上传。** 仍无正式 tag/Release/签名/部署/批准仓库变更；T-06 起的授权阻塞不变。
- 2026-12-25 · stage: work · **outcome: T-06/T-07/T-08 pass（真实发布与公开安装回读）** · 用户明确确认使用 **0.1.0 作为 AutoExplorer 首个正式版本并发布到 AutoPacs**。T-06：Explorer `v0.1.0` annotated tag `70321fad309f545edc3aa2b58b90617cde72f94e` 指 `cd90b282…`，已推送分支/tag；GitHub Release id `497003628`, published_at `2026-12-25T06:15:57Z`, draft=false/prerelease=false；两个资产均 uploaded：ZIP 22,081,493 B/digest `sha256:17f48e5b…`、`.sha256` 65 B。匿名 URL 回读 ZIP/摘要与冻结文件逐字节匹配（`t06/readback`）。正式批准仓库加入 `auto-explorer`，`catalog/stable-candidate.json` seq2→**3** 保持旧两记录不变并追加 review 后的 0.1.0 全字段（`auto-pacs e257351`）；产品 summary 去除“未发布候选”并回写 artifact/metadata（ZIP 字节不变）。`publish-index.mjs publish` 以 `official-20261223` 生产密钥对 real A2R indexer 输出签名写入 `t06/signed/index.json` **3,409 B / SHA-256 `27c804331d595f622937a4e4909d5ee9f307e3f6103f9a46b1e1d017cfd957ef`**，payload `934cd2a67e5a4e83c1492ed7c9ee80376db8a335be36d67fd669df46fa4d6630`；官方 `-Mode Baseline`（live before→signed seq3）**18/18 PASS**（`t06/baseline-official.log`）。T-07：`build-website.ps1` 使用 signed seq3、部署前 live preview、official key/trust/candidate、group auto/auto-ui-tool 构建 exit0（`t06/build-website-official.log`），dist reconciliation sha `5a133b39…` seq3/artifact_count3/product_count3/verified_files12；dist stable/preview 逐字节等于 signed/旧 live preview；部署前重读 live seq2 未变。`deploy-website.ps1` exit0，active release `0663c7409f962e43a4b56ba3922df0989510ca0b293fa898fbb9c5af23d14346`；`publish-index.mjs verify` 公开 HTTPS exit0：seq3，三个资产真实下载 bytes/sha 均匹配（AutoExplorer 22,081,493 /17f48e5b、旧两项不变）；live stable=3409B/sha `27c80433…` 与签名文件相同，live preview=1460B/sha `64d2b4cd…` 与部署前字节相同；HTTP 首页/3详情页200、binding正确。Python Playwright headless Edge live 检查退出0：首页含三产品，三详情标题/版本/命令/摘要正确、pageerrors=[]（`t07/live-browser-result.log`）。T-08：`auto-explorer-release` Published 模式适配三包后，纯 official trust 实装新鲜 profile **PUBLISHED PASS checks=37/37**：live seq3 验签/候选相同、三包安装、inventory/receipt/manifest/launcher 检查、AutoEdit/AutoScape/AutoExplorer launcher 启动，Explorer MCP `booted=true`（`t08/published-driver-2.log`, run `published-2026-12-25T06-34-09-910Z-17376/result.json`）。旧两包 profile 上增装 Explorer：`existing-profile-result.json` verdict pass，before auto-edit@0.5.1,auto-scape@0.1.0→after加auto-explorer@0.1.0，旧 app tree/launcher/receipt 哈希不变，receipt sha17f48e5b、exe f979。安装后的 EXE 复做 V-01：`installed-v01/installed-v01-flow-2.log` 全部 OK（创建/右键菜单复制/改名/移动/双面板/无下载服务），重开 `installed-reopen-evidence.txt` 显示 d_total2 且文件在。真实 **PTY**（pywinpty）交互执行原命令 `auto install auto-explorer`：在 fresh profile 经 `1. Installation drive`→`2. Unified installation root`→`Proceed with this operation? yes` 后 **exit0**，inventory=auto-explorer@0.1.0 auto-pacs/managed，receipt/archive/exe/launcher正确（`t08/interactive-install-result.json`、`interactive-install.log`；先前下载尝试遇 GitHub 连接瞬时失败后重试成功）。尚未做 T-09 独立复审与 T-10 合并归档，因而 goal 未 complete。
- 2026-12-25 · stage: work · **outcome: F-01 修复，待独立复审** · 独立 reviewer-007 首轮最终审（`b0fac0c`，reviewed_commit `2c30889`）verdict **needs_fix**：阻断 F-01 仅因 `test/release-baseline.test.mjs` 与 `test/website-reconciliation.test.mjs` 的 “current official candidate” 断言仍写死 seq2/两产品，T-06 将正式候选升为 seq3/三产品后这两项失败；其余 16 个 Node 用例、公开索引/资产、网站、Published 安装等均被核实，未发现产品/发布集合故障。修复提交 **`70473d7`** 仅改两测试：seq3、3 artifacts/3 products、旧 AutoEdit 深等保留并断言 AutoExplorer0.1.0/sha/bytes，不弱化负例。重跑 Plan 指定命令 `PACS_AUTO_EXE=… node --test --test-reporter=tap test/release-baseline.test.mjs test/website-reconciliation.test.mjs` → **exit0, tests18/pass18/fail0/skipped0, wall/TAP duration691.598ms**（`t09-f01/node-targeted.tap`），无产品源/正式候选/签名/部署变更。已请同一独立 reviewer 对新提交 `70473d7` 重审；T-09/T-10 尚未完成。

## 10. 待澄清事项

- **版本和构建身份**　产品负责人于 T-01 核实独立 Windows 路径、首发版本与候选提交，在 T-03 冻结前确认具体 tag 和运行时。旧标签、工程版本与示例版本都不自动成为发行版本。
- **文件操作风险**　Explorer 负责人在 T-02 完成前给出错误复制的复现、归因和实窗结果。若须改产品或工具链，记录对应交付提交后再冻结制品。
- **对外发布**　发布负责人在 T-06 前核对获批来源、版本、标签、制品摘要及 GitHub、签发和站点发布权限。授权未到时保留已完成的隔离证据，T-06 至 T-10 保持待办。
