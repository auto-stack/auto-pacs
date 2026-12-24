---
plan_id: PLAN-006
status: executing
feature_name: AutoEdit 首次发行与 AutoScape 共存验收
author: [Codex]
created_at: 2026-12-24
updated_at: 2026-12-24
plan_revision: 1
depends_on: [PLAN-004, PLAN-005]
current_step: 0
total_steps: 9
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-006 · AutoEdit 首次发行与 AutoScape 共存验收

## 0. 变更摘要

以 AutoEdit 作为第二个真实产品，连接 005 的公共打包工具、004 的官网和已有签名索引、AutoMan Core。准备和上线分开验收，只有公开快照与两包实装均有证据时才关闭本计划。

## 1. 目标

普通用户在 Windows x64 从官网进入两款产品的详情，按各自命令安装到同一根目录，分别启动。浏览器加载本地测试页，编辑器保存并重开测试文档。既有 AutoScape 用户增加 AutoEdit 后，原入口、版本和用户数据仍可用。

## 2. 架构方案

固定的 AutoEdit 便携构建 → 005 生成 ZIP、摘要和单项记录 → 隔离环境验证安装 → 对应产品 Release → 审核并更新白名单及完整候选 → 沿用 001 签发 → 004 构建并对账 → 同批站点发布 → 002 的 Core CLI 回读。

## 3. 技术栈

Windows x64 普通用户环境，AutoEdit 的 Python 便携构建脚本、匹配的 AutoLang / AutoUI / AutoMan 与 Rust 工具链。沿用现有 PowerShell、Auto 索引器、Node 发布工具、静态站点部署及测试签名夹具。终端验收机只有可信 Core、公开信任配置和声明的运行时。

## 4. 需求分析与背景调查

- 依据[设计 §3](../design/official-artifact-distribution.md#multi-app)、[第一阶段路线](../roadmaps/auto-pacs-roadmap.md#phase-1)、[签名索引 v1](../specs/software/official-release-index.md)、[官网契约](../specs/web-catalog.md)、[安装提供方](../../../auto-man/docs/specs/software/install-provider.md)和[调研结果](../../../auto-man/docs/reports/2026-12-24-auto-pacs-multi-app.md)。AutoPacs `bc7910f`、AutoMan `ab21959` 为调研基线。既有索引序号 1 和 AutoScape 0.1.0 只作参照，签发前重新读回有效基线。
- AutoEdit `2233dac` 已合入 [034、035](../../../auto-edit/docs/strategy/004-m5-m9-roadmap.md)。[清单](../../../auto-edit/specs/auto-edit/pac.at#L14)为 1.0.0，最近本地标签 v0.5.0。保留两者原义，首个 Pacs 版本由产品维护者确认。[旧脚本](../../../auto-edit/tools/portable/build_portable.py#L239)能选择复用生成物，试点必须独立重新生成。当前 036、037 的源码和构建目录不交叉写入。
- 004、005 的交付结果是最终集成依赖。T-01、T-02 可提前开展。004、005 都切入后冻结整组提交。只在 AutoPacs 维护本计划、集成测试和候选，产品仓使用独立固定检出构建。若需修复产品或生成器，交对应维护者处理并换用修复后的固定提交重新验证。
- 当前授权为设计、产品登记与立项。未包含对外上传、打标签、正式签发或部署授权。工作阶段可构造隔离样本，在获得相应发布授权后由受权发布者执行外部步骤。Store 无远端不影响双包交付。

## 5. 详细设计

### 5.1 产品及制品身份

从固定提交在全新目录运行 `python tools/portable/build_portable.py --regen --ts off`。核对生成来源为本轮构建，禁用旧工作区覆盖，保存工具与依赖版本、构建日志和可执行文件摘要。首选脚本默认的 `ts-off`。若独立 EXE 所需资源或功能缺失，记录缺口并先修正构建，禁止改用开发入口冒充发行物。

将 `dist/portable/auto-edit.exe` 和实际依赖资源放入单独输入目录。按 [005 §5.1](archived/005-windows-payload-kit.md) 准备元数据，含 `auto-edit`、`AutoEdit`、产品摘要、确认的版本、完整提交、核准的 GitHub 仓库、固定 tag、`auto-edit.exe` 和实测运行时。用 `scripts/package-windows.ps1` 组包，再用 `-VerifyOnly` 验证。冻结输出 ZIP 的原始字节。

### 5.2 首装、发布与恢复

1. 在隔离目录用专用测试身份、真实两份 ZIP 和相同 Core 经过目录、计划、安装、启动与盘点全程。测试配置和正式公钥配置分开。验收使用临时文档副本，保存前后记录字节、摘要和程序退出状态。
2. 本地预演只使用独立的白名单、候选、测试钥和站点目录。核对 `catalog/products.json` 的登记不会给 Store、AutoInput 等尚未准入的产品发放安装动作。新增 `test/auto-edit-pilot.ps1` 的基线检查，先验证上一签名快照，按四元组核对其中每项在新候选和新快照中仍存在且内容未变，另有本次审核的 AutoEdit。现有 `assertTransition` 仅检查交集，不能单独证明旧记录完整。模拟多余项、同版本换包、附件不符、解包失败和站点串页。
3. 受权发布者确认最终标签指向实际构建提交，把同一 ZIP 和摘要上传到 AutoEdit Release。匿名回读后以批准的真实仓库 URL 更新 `catalog/approved-repositories.json`，将 `artifact.json` 并入 `catalog/stable-candidate.json`。保留当时线上完整集合和 AutoScape 身份、下载地址、摘要。若基线发生变化，重新合并、复核及签发，不能以空输出绕过旧快照比较。
4. 按[发布流程](../../README.md#发布和读回)生成更高序号的新快照，显式用 `-IndexFile` 构建同批页面，保留原预览入口。切换前重新读回正式基线并执行差集检查，确认其未变化。官网对账与制品复核通过后按[部署说明](../deployment.md)切换。未切换的失败保留旧入口。已被客户端接受的新快照需要撤回时，用更高序号重签纠正后的集合并重建页面。公开失败留在执行中，记录当前真实发布状态。

### 规范增量

本计划复用 001、002、004、005 的合同，新增产品数据、集成证据和发行操作记录，无新增协议或规范增量。归档时补充 [部署说明](../deployment.md) 中的双产品回读示例，在路线登记实际提交、序号和验收范围。

## 6. 测试设计

以下均未执行。V-01–V-05 由 work 执行，review 复核候选与证据，merge 验证实际合入和归档。记录每次使用的源码提交、归档摘要、输出目录、索引修订、测试环境、CLI 版本和真实计数。正式签发材料由发布环境管理，不写入仓库、测试附件或日志。

| 用例 | 入口与输入 | 可核对的结果 |
|---|---|---|
| V-01 | 独立检出执行 §5.1，从无源码和开发工具的用户环境启动最终 EXE。使用多标签、带 BOM 的中文文件、外部修改及草稿恢复样本 | 正确文件被保存，重开内容逐字节一致。外部冲突不静默覆盖，重启能回读草稿。记录资源和运行时，不依赖构建机路径。 |
| V-02 | AutoPacs 仓根运行 `pwsh -NoProfile -File scripts/package-windows.ps1 -InputDir $inputDir -Metadata $metadata -OutputDir $out`，再以 `-VerifyOnly -Metadata $metadata -OutputDir $out` 校验。变更副本中的版本、清单或入口 | 原包与 ZIP 摘要、记录、源码一致，错误副本具名失败。真实包走 Core 校验，样例 EXE 不算通过。 |
| V-03 | 拟新增 `pwsh -NoProfile -File test/auto-edit-pilot.ps1 -Mode Local`。每轮新建 profile 与本地应用根，以两种顺序执行 `auto install catalog`、`auto install plan --op install --id <id>`、`auto install <id> --yes`、`auto install inventory`。另测先装 Scape 再接收双包高序号索引 | 两个独立的 `apps/<id>`、`bin/<id>.exe`、回执及实际版本相符。两款应用均经启动器运行。重复安装不覆盖已有目录。故意损坏第二包时，第一包、用户样本、入口及清单保持不变。 |
| V-04 | 在隔离候选上运行 004 的逐页对账和 005 的真实包复核。替换附件、同版换摘要、同时从新候选和新快照删除旧记录、调换两页链接、制造构建失败 | 正常输入通过。每个反例必须被对应检查发现，失败时旧站和正式签名入口未改动。以已接收原序号的测试 profile 验证高序号恢复可用。 |
| V-05 | 仅在已授权发布后，以 `publish-index.mjs verify`、`test/auto-edit-pilot.ps1 -Mode Published` 和普通浏览器核对真实网址。在新建 profile 使用正式公开锚点和新的用户根，禁用 fixture、预览及源码路径 | 发布附件可匿名回读。官网和 CLI 对应的包、版本、地址、摘要与签名快照一致。两项在同一根安装、启动和重开成功。记录旧预览入口和 AutoScape 详情仍可访问。 |

## 7. 验收标准

- **AC-01** V-01、V-02 通过，可还原 AutoEdit 真实提交、版本、输入及 ZIP，核心文件操作在独立制品中可用。
- **AC-02** V-03 通过，首次双包与既有用户增装均可复核，失败不伤及已安装应用。
- **AC-03** V-04 通过，候选、快照与网站逐包一致，任一关键错误均阻止切换。
- **AC-04** V-05 通过。已有两个可被普通用户实际获取和使用的产品。缺少外部发布授权时仅记录本地通过范围，保留本项待验。

## 8. 执行步骤

拟使用 `D:/autostack/.wt/pacs-006/auto-pacs` 和分支 `codex/plan-006-auto-edit-pilot`。产品、工具链在同组独立的固定检出或明确的版本化工具路径解析，禁止复用活跃开发工作区里的生成目录。依 [工作约定](../../AGENTS.md) 在主检出登记进度，实施、复审和合入依次使用同一专树，证据留树外。若启用任务跟踪器，按 T 编号、阶段、依赖和验收证据登记。

- [ ] T-01 `owner_stage: work` 可先行。核准 AutoEdit 来源和版本，检查 036、037 并行边界，冻结源码组、实际运行时与隔离环境，V-01 / AC-01。**blocked**：版本/标签尚未由产品维护者确认；独立固定检出 fresh `--regen` 被 AutoWeb 生成器 `fsys.at: undefined function: diff_files` 阻断（见 §9）。
- [ ] T-02 `owner_stage: work` 依赖 T-01。在独立产品检出重建便携包并完成文档安全与资源验收，V-01 / AC-01。
- [ ] T-03 `owner_stage: work` 依赖 T-02 和 005。生成并验证唯一 ZIP、摘要、记录，执行 V-02 / AC-01。
- [ ] T-04 `owner_stage: work` 依赖 T-03。新增 `test/auto-edit-pilot.ps1`，以真实两包完成隔离共存、重开和失败保护，V-03 / AC-02。
- [ ] T-05 `owner_stage: work` 依赖 T-04 和 004。冻结已合入 004、005 的候选基线，加入前一受信快照与新集合的差集检查，在隔离目录对账并预演失败处理，V-04 / AC-03。
- [ ] T-06 `owner_stage: work` 依赖 T-05 和实际发布授权。受权发布者上传并核对附件，更新批准仓库及候选，签发新快照并对账，切换前复验线上基线与旧项差集后部署，V-04、V-05 / AC-03、AC-04。
- [ ] T-07 `owner_stage: work` 依赖 T-06。重新从公开入口执行 V-05，记录命令、真实版本、两应用运行结果与失败处理，汇总 AC-01–AC-04。
- [ ] T-08 `owner_stage: review` 依赖 T-07。独立复核候选提交、实际网页、签名快照和双包验收，问题退原专树修复，AC-01–AC-04。
- [ ] T-09 `owner_stage: merge` 依赖 T-08 通过。核实上传与仓内归档身份一致，更新部署说明、路线和报告，按工作树守卫规则清理并记录最终计数。

## 9. 复审记录

2026-12-24 · stage: new · PLAN-006 r1 · outcome: pass · next: work T-01。以 §4 所列基线及 004、005 r1 接口为准。首个可执行任务为核对独立构建环境与版本，正式外发未授权。实施与独立复审未开始。

2026-12-24 · stage: work · PLAN-006 r1 · outcome: in_progress · next: T-01。用户要求接续交付 006（授权范围仍按 §4：未包含对外上传、打标签、正式签发或部署）。005 已交付归档（`e1268fa`；最终归档 `c785385`），工作树 `D:/autostack/.wt/pacs-006/auto-pacs`、分支 `codex/plan-006-auto-edit-pilot`，基线主检出 `c785385b8eae8c9d116bb0579b89594c4531f74a`。T-01 开始：核对 AutoEdit 固定提交 `2233dac`、版本意图、036/037 并行写入边界、工具依赖与隔离环境；仅在独立固定检出中构建，正式上传/签发/部署等待明确授权。

2026-12-24 · stage: work · PLAN-006 r1 · outcome: blocked（T-01 未完成，T-02 未开始） · next: 需要产品/发布负责人决定。已建同组固定检出（零 junction）：AutoEdit `2233dace15bf36981a1d6f65dab835c95793715e`、AutoLang `ad2e9837b4ffb3e471dadea404671924cc8d76f1`、AutoUI `865b8c97b622d6c342ef45e0fa5386b32c2d1970`、AutoParser `62b8d20c26d4d8891afbdc0f1d2365966c1fdb29`、AutoWeb `f5ea2536d59ec9147fb449eab28cabcbab81c5ae`、AutoDown `c4c9e89cad5e355e86bc1f167b612e75b0823872`，全部 detached 且干净（auto-edit 的未跟踪仅 portable 结果日志；生成/临时证据在 `D:/autostack/plan-artifacts/plan-006/`）。**未触碰** 036 活跃树 `D:/autostack/.wt/edit-036/`（`6a6c70e` 等，多个未交付变更）和 037（未建工作树、主仓只有未跟踪计划文档）；只读核对 035 已合入基线。AutoEdit 源码 `specs/auto-edit/pac.at` 声明 `version: "1.0.0"`，最近本地 tag 为 `v0.5.0`（旧提交，`git describe 2233dac` 为 `v0.5.0-47-g2233dac`），无 `v1.0.0` 标签；§4 要求的“首个 Pacs 版本由产品维护者确认”、真实仓库 tag 和发布授权均未取得，故未填写元数据/未组包/未宣称身份。

T-02 构建准备与阻塞证据：固定 AutoUI 在 `865b8c97b` 用 `cargo build --locked -p auto-ui-tools --bin auto-ui-tool --features ape-av`（显式 `CARGO_TARGET_DIR=D:/autostack/plan-artifacts/plan-006/auto-ui-target`，RUSTC_WRAPPER 清空、RUST_MIN_STACK=16MiB）构建成功，exit 0、wall `176,280.814 ms`、占用等待 `206.432 ms`，工具 SHA-256 `85c25366ca4b021ea20571035368fceb497ac5c6b907d6768c670304d5e1db84`；全程日志 `plan-006/t01/build-auto-ui-tool.log`。在 AutoEdit 固定树运行 `python -B tools/portable/build_portable.py --regen --ts off`（`AUTO_BIN=D:/autostack/auto-man/target/debug/auto.exe` 或 `.../deps/auto.exe`；`AUTO_UI_TOOL_BIN` 指上述工具；`AUTO_RUST_WORKSPACE` 指固定树 `specs/auto-edit/rust-workspace`）：首次缺 `auto-ui-tool`；随后在 UI 生成成功后都失败于 `Refreshing Rust backend crate` → `[tool] build rust (Failed)` → `[tool] build error: Failed to generate Rust backend: API assembly rejected back module fsys: fsys.at: undefined function: diff_files`。失败尝试：17:55:41（缺工具）、18:03:13（auto 87）、18:05:03（auto 71）、18:10:38（诊断改用 036 工作树已有 AutoUI 工具，仅定位，不作交付输入），全部 exit 1、未生成 `dist/portable/auto-edit.exe`。`auto build` 自动在固定 AutoEdit 的 `specs/auto-edit/deps/{bps,stylekit}` 生成 junction；已按守卫规则只删链接本身改为真实副本（无 reparse point），并保存 `regen-*` 原始日志于 `plan-006/t01/regen-logs/`、`build-auto-ui-tool.log`、`build-portable*.log`、`build-summary*.json`、占用日志。

静态定位：`auto-ui/crates/auto-ui-tools/src/rust_ui.rs` 的 `build_rust_ui_inner` 调 `auto_web::generate_api(project_dir, "rust")`；`auto-web/crates/auto-web/src/api_gen.rs` 调 `a2x-rust::web_lib`；`auto-lang/crates/a2x-rust/src/web_lib.rs::emit_call` 的 `BUILTIN_CALLABLES` 不含 `diff_files`/`diff_files_window`。AutoEdit 的 `specs/auto-edit/src/back/fsys.at#L245-L274` 以裸名调用这两个 intrinsic（注释说明依赖 codegen），现有主检出预生成的 `rust-workspace` 中可看到它们曾映射为 `auto_lang::a2r_std::diff::...`，但 `--regen` 删除了旧 workspace 后无法由当前固定源码组合重新生成。按 §4 的“若需修复产品或生成器，交对应维护者处理并换用修复后的固定提交重新验证”与 `AGENTS.md`，本计划不擅改 AutoLang/AutoUI 产品源码；也已排除仅工具缺 `auto-ui-tool` 的原因（补建后仍复现）。后续需产品/生成器维护者修复并给出固定提交，或确认其他受支持的固定源码组合；然后重跑 T-01/T-02。AC-01～AC-04 尚无 006 的验收通过证据；T-03～T-09 未开始。

2026-12-24 · 用户答复（AskUserQuestion）：①“AutoEdit 版本/tag 由我来指定”（**未给出具体版本或 tag 值**，仍待填写）；②授权在独立固定树修复 AutoLang/AutoUI 并冻结新提交再回 006 验证；③授权正式发布（上传附件、更新候选、签发、对账、部署），具体目标 tag、线上基线和发布环境权限仍需执行时确认。记录授权但不视作已提供具体版本；T-01 继续 blocked。

2026-12-24 · stage: work · outcome: blocked（T-01 修复尝试 2；仍无执行件）。依用户授权在固定 AutoLang 工作树做最小生成器修复：新分支 `codex/pacs-006-a2r-web-diff-natives`，原 ad2e 基线提交 `443d36d591`（基于 c75 的 rebase 后固定提交 `7450a246cdb1c096c21cfcbe03674e63f4f7cca6`）在 `crates/a2x-rust/src/web_lib.rs` 将 `diff_files`/`diff_files_window`/`diff_dirs`/`diff_snapshots` 裸名调用映射到 `auto_lang::a2r_std::diff::*`，并按参数个数具名拒绝；无 `diff_files` 的 `BUILTIN_CALLABLES` 不再阻断。另将固定 AutoUI 从 `865b8c97b` 更新到之后带有 rust emitter gap 修复的 `f0efb6908`（固定树 detached、干净），在相同 `CARGO_TARGET_DIR` 重跑 `cargo build --locked -p auto-ui-tools --bin auto-ui-tool --features ape-av`：exit 0，wall `149,818.589 ms`、占用等待 `35,925.566 ms`（日志 `plan-006/t01/build-auto-ui-tool.log`）。重跑 AutoEdit `--regen --ts off`（auto 87）：backend API assembly 已通过，随后 Cargo 编译新生成的 `auto-edit-fbbd4515/src/main.rs` 失败（exit 3；regen wall `62,745.841 ms`；`Cargo build failed with status: exit code 101`，200 个 Rust 编译错误，含 `mismatched types` 42、`TreeView.rows` 取值 33、找不到 `list` 类型 26，以及 `code_editor_*` 函数、`FileDialog`/`FileDialogMsg` 未定义等，警告 197）；生成器仍不支持这份 035 之后的 AutoEdit 源码组合。未产出 EXE；构建脚本按 `--regen` 纪律未复用旧 workspace（`rust-workspace` 不存在），失败记录在 `plan-006/t01/regen-logs/regen-20261224-185157.log`、`build-portable-f0ef-typeerrors.log`；`wt-guard` 对固定树 clean，修复仅在上游独立固定树提交、未合入任何上游主线。修复未能解除 T-02 的前置；需维护者继续扩展现有 Rust UI/AutoWeb 生成器或给出可成功 fresh 构建的固定源码组合。T-01/T-02 仍未完成，未组包、未写元数据、未执行 V-01/V-02。

2026-12-24 · 用户答复 2（AskUserQuestion）：AutoEdit 首个 Pacs 版本按现有 tag 线 `v0.5.0` 加一补丁，取 `version: "0.5.1"`、待发布 `tag: "v0.5.1"`（**尚未创建或上传该 tag**）；同时继续授权在独立固定树逐项修复生成器，并延续正式发布授权（上传、更新候选、签发、对账、部署）。版本口径已记录为后续 T-03 元数据输入；发布前仍须重新读回线上基线和确认发布环境。收到该答复后已继续做到尝试 2（AutoLang 修复 + AutoUI f0ef 重编）但 fresh `--regen` 仍 200 个 Rust 编译错误，T-01 保持 blocked；下一步只能继续修生成器或由维护者提供可用固定提交（工作树保留，不清理）。

2026-12-24 · stage: work · outcome: blocked（T-01 诊断轮；未新增代码补丁）。为区分生成器问题与 `build_portable.py` 的失败清理，直接在固定 AutoEdit `specs/auto-edit` 以同一 `auto 87`/`auto-ui-tool` 跑 `auto build -r rust`（不经过 build_portable.py）；生成目录保留在 `D:/autostack/.wt/pacs-006/auto-edit/specs/auto-edit/rust-workspace/auto-edit-fbbd4515/`，日志 `plan-006/t01/regen-logs/regen-20261224-185157.log`（同一轮 `direct-regen-debug.log` 随后被下面 212 错误试验覆盖，另存 `direct-regen-debug-212.log`），wall `31,307.507 ms`，仍 exit 1。解析 200 个编译诊断：`E0425` 71（其中 `List` 26、缺 `FileDialog`/`FileDialogMsg`、`Regex`、`code_editor_search`/`code_editor_draft`/`code_editor_ape_action` 等）、`E0308` 42、`E0615` 33（`TreeView.rows` 方法取值）、`E0609` 21、`E0433` 6；另有 3 处 `<input id>` 被 `a2r codegen PLAN-027` 明确 reject，`TreeView::new` 给 4 个参数但定义需要 7 个，`ScrollControllerBinding` 被当函数调用但实际为结构体。对比 `f0efb6908` 的 `ui_gen/rust.rs`、`f0e` 的 `auto-ui-runtime`、`auto-lang c75/7450a246cd` 的 `a2r_std` 后确认这不是单一导入遗漏：生成器既缺一批类型/别名与内建映射，也有若干构造签名失配，需要逐个在 `auto-ui-compiler`/Web 生成器补臂或由上维护者给出兼容固定组合。固定 AutoEdit 未被编写（只有 `.gitignore` 下生成物与未跟踪的 results JSONL）；`wt-guard.ps1` 返回 clean。T-01 仍未完成、T-02～T-09 未开始，未组包、未发布。**用户已授权继续逐项修复与正式发布；当前阻塞是技术上的生成器兼容缺口，不是等待授权。**

2026-12-24 · stage: work · outcome: blocked（尝试 3：Rust UI prelude 别名失败并撤回）。用户再次确认授权修复生成器后，在固定 AutoUI 工作树临时分支 `codex/pacs-006-autoedit-rust-ui-compat` 的 `ui_gen/rust.rs` 头部为每个生成 widget 加 `type List`/`type list` 别名并重建工具；但 `generate_rust` 被多个 widget 复用，同一文件出现 6 组重复类型定义（新增 `E0428` 12），而嵌套模块里的 `List` 仍未解析，错误从 200 增至 212。随后用 `git reset --hard f0efb6908` 撤回该无效改动（分支状态回到 f0e；工具二进制需按 f0e 重建，源在重试重建时因机器占用尚未完成）。结论：需要按生成模块的作用域和标准库 crate 迁移（`a2r-std` vs `auto_host_runtime::a2r_std`）逐项修，不宜用全局别名/导入补齐。日志见 `plan-006/t01/direct-regen-debug.log`（212 错误轮，末次覆盖前的 200 错误轮保存在 `regen-logs/regen-20261224-185157.log`）。未组包、未发布，T-01 仍 blocked。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器局部修复；有实质下降但仍未编译）。在固定 AutoUI 分支 `codex/pacs-006-autoedit-rust-ui-compat`（基线 `f0efb6908`）上提交：
- `ea663b84a88a4ea4c7073455d67051ae88404b4a`：`auto-ui-tools/src/rust_ui.rs` 为 `generate_merged_api_client` 内嵌的 `fsys`/`db`/companion 模块和 bps `mod` 追加 `use super::*;`（放在转译源码自带 inner attribute 之后，避免 inner-attribute 位置错误）。
- `8fea17da1`：在 `wrap_example` 组装级模板中一次性输出 `type List = Vec<serde_json::Value>; type list = Vec<serde_json::Value>;`，而不是每 widget 输出（先前 `generate_rust` 重复 6 组已撤回）。
重建 `auto-ui-tool`（`run-auto-ui-build.ps1`，增量 9.296 s、等待 0.233 s），重新删除 Rust workspace 并直接 `auto build -r rust`：wall 29,976.668 ms，仍 exit 1，总诊断由 200→**210**；其中 `E0425` 71→45、找不到类型 38→6（剩余只有 3×`FileDialogMsg`、3×`FileDialog`），但被遮蔽的类型错误暴露后 `E0308` 由 42→56、`E0609` 由 21→43。日志 `plan-006/t01/direct-regen-debug-210.log`（本轮）及 `regen-logs/`。剩余未解析函数 39：`code_editor_search`7、`code_editor_draft`6、`code_editor_ape_action`5、`code_editor_document_state`4、`code_editor_*` 列表、`Regex`3、`auto_host_runtime::a2r_std::json::to_value`/`fs::list_dir` 各 1；缺 `FileDialog` 组件生成与 `Spellcheck`。已定位这些宿主动作在 `auto-ui-runtime/.../ace_widget_host.rs` 与 `auto-lang/.../widget_host_ops.rs` 有定义/注册但 Rust UI 生成器未接；`auto_host_runtime::a2r_std` 是旧薄门面，`to_value` 等在独立 `a2r-std` crate。验证：`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 2 轮；错误 210→176）。在固定 AutoUI 同一分支（`codex/pacs-006-autoedit-rust-ui-compat`）提交 `fb699621c`：`ui_gen/rust.rs` 的 `vm_builtin_host_call` 补 12 组 `code_editor_*` 映射——`code_editor_search`→`search_ops::execute`、`code_editor_draft`/`code_editor_document_open`/`close`/`state`/`load`/`save`/`apply_edits`/`disk_stamp`→`m5_ops::*`（与运行时的公开函数对齐），`code_editor_ape_outline`/`state`/`action`→`auto_ui_runtime::ui::code_editor::code_editor_ape_*`（outline 的 `Option` 按 VM 语义 `[]` 兜底）；重建工具后重新生成（wall `33,952.608 ms`，exit 1），总诊断 **210→176**：`E0425` 45→11（`code_editor_*` 34 个全部解析）；剩余未解析为 `FileDialog` 3、`FileDialogMsg` 3、`Regex` 3、`auto_host_runtime::a2r_std::json::to_value` 与 `::fs::list_dir` 各 1。其他未消失的类别：`E0308` 56、`E0609` 43、`E0615` 33（TreeView.rows 等）、`E0277` 7、`E0433` 6、`E0600` 4 等；证据 `plan-006/t01/direct-regen-debug-176.log`（当前 `direct-regen-debug.log` 同）。`wt-guard` clean；未产 EXE、未组包、未发布；T-01 仍 blocked。下一批：`Regex`/旧 `json.to_value`、`fs.list_dir` 的 API 迁移，再处理 `FileDialog` 组件与 TreeView/对象字段访问生成。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 3 轮；错误 176→174）。在固定 AutoLang 提交 `9bc4b17012`：`auto-host-runtime/src/a2r_std.rs` 内为 `json` 补 `to_value(text)->Vec<String>`（复用 `parse_str_list` 旧 list 语义面），`fs` 补 `list_dir(dir)->String` 别名（转发 `walk` 递归扁平 JSON）。固定 AutoUI 提交 `3cc121723`：在 `wrap_example` 根级生成 `pub struct Regex` 静态 facade，`test`/`replace` 经 `AsRef<str>` 接受旧生成器的 owned/borrowed 参数并转发 `auto_host_runtime::a2r_std::re::{test,replace}`。重建工具（23.141 s、等待 0.212 s）后重新生成，wall `36,407.547 ms`，exit 1、**174 previous errors**（176→174）：`E0425` 6 全部只剩 3×`FileDialog`、3×`FileDialogMsg`；`Regex` 3 与旧 `json.to_value`/`fs.list_dir` 2 全消失。其余仍为 `E0308` 56、`E0609` 43、`E0615` 33、`E0277` 7、`E0433` 6、`E0599` 5、`E0600` 4、`E0069` 3、`E0369` 3 等；证据 `plan-006/t01/direct-regen-debug-174.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下一批：官方 FileDialog 包 Rust 组件（相对 import 的文件未并入 `at_files`/未生成）、然后 TreeView 与其他对象字段/构造参数生成。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 4 轮；错误 174→147，`E0615` 清零）。固定 AutoUI `codex/pacs-006-autoedit-rust-ui-compat` 新增 `abe3b301a`、`36c4d82fe`、`ad2ac1740` 三个提交，最终由 `ad2ac1740` 生效：`Expr::Dot` 通用兜底对 `self` 的 computed 属性调用 `field()`（前两个尝试分别在 `Expr::Ident` 的处理分支上加了检查，实测未命中实际 DOT AST，留下作过程记录）；重建工具后重新生成，wall `35,764.403 ms`、exit 1、**147 previous errors**。33 个 `E0615`（attempted to take value of method `rows` on `&mut TreeView`）全部消失，`self.rows()` 已生成；`E0609` 从 43→49（更多可达类型检查暴露字段访问问题，非回退），`E0308` 56 未减少，`E0425` 仍 6（仅 FileDialog/FileDialogMsg），`E0277` 7、`E0433` 6、`E0599` 5、`E0600` 4、`E0069` 3、`E0369` 3、`E0061` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-147.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下一批：`FileDialog` Rust 组件导入生成、`serde_json::Value` 字段访问（`E0609` 49）和类型不匹配（`E0308` 56）。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 5 轮；错误 147→142）。固定 AutoUI 提交 `48283d4de`：把 `computed_value_rets` 纳入 `var rw = .rows[ri]` 的索引结果局部类型判定，以及 `for … in .rows`/Indexed 的循环变量 Value 分类（原先只认 `state_types` 的 `Vec<serde_json::Value>`）。重建工具（14.140 s、等待 0.199 s）并重新生成，wall `36,069.675 ms`、exit 1、**142 previous errors**：`E0609` 49→44，部分 TreeView `rw.id/rw.open` 字段访问转为 Value 方括号访问；`E0308` 仍 56、`E0277` 7、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 5、`E0600` 4、`E0069` 3、`E0369` 3、`E0061` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-142.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下一批：`E0308`（JSON 值字段类型推断、get_str_or 返回类型）和其余 `E0609`（其他来源的 Value 字段直发），再处理 FileDialog 包 Rust 组件。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 6 轮；142→141）。AutoUI 固定提交 `69bf96d79`：`Expr::Dot(Index(...))` 的 `is_vec_value` 判定纳入 `computed_value_rets`（`rows` 计算属性），将索引 computed 集合元素的成员访问转成 Value 方括号；首次测试 142→142（E0609 44→43，但新增 1 个 `E0615`，根部把索引基座写成 `self.rows[...]`）。补提交 `dc65f5216` 对 computed 索引基座生成 `self.rows()[...]`，重建并重新生成（wall `33,319.771 ms`、exit 1）→ **141 errors**：`E0308` 56、`E0609` 43、`E0277` 7、`E0425` 6、`E0433` 6、`E0599` 5、`E0600` 4、`E0069` 3、`E0369` 3、`E0061` 1、`E0423` 1；`E0615` 0。证据 `plan-006/t01/direct-regen-debug-141.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：其它 Value 来源局部（`nd.*`、`r.*`）的类型标记、`E0308` 的 JSON 值访问器返回类型推断与 FileDialog 组件生成。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 7 轮；141→121）。AutoUI 固定分支新增两个提交：`613f40352` 把 `array_locals`/`value_locals`（及 computed）纳入 `Expr::Index` 结果与 Named/Indexed for 循环的 Value 类型判定（`var seed List=[]; var entry=seed[stop]; var nd=entry[0]` 这样的局部列表链），141→129、`E0609` 43→30、`E0277` 7→8；`18cb95e20` 对 `var all = v.rows ?? []` 这类 NullCoalesce 空数组兜底的未标类型局部登记 `array_locals`（其发射是 `get_array_or`），129→121、`E0609` 30→22。重建工具后各轮 wall 34,004.802 / 34,472.537 ms，exit 1。121 errors 分布：`E0308` 56、`E0609` 22（集中在 `tv_derive_rows` 内多态对象/数组形状与 `nd.*`/`r.*` 等）、`E0277` 8、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 5、`E0600` 4、`E0069` 3、`E0369` 3、`E0061` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-121.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：`E0308` 56 的 JSON 值比较/赋值类型推断与 `tv_derive_rows` 剩余 22 个对象字段访问。

2026-12-24 · stage: work · outcome: blocked（T-01 诊断：剩余错误的归属边界）。进一步按生成函数聚类 121 errors：`E0308` 56 中 18 个在无函数名/顶层 handler 体，17 个在 `TreeView::on`，11 个在 `flatten_tree`，其它为零散；`E0609` 22 中约 18 个在 `flatten_tree`(10, line 4567-4654)/`filter_tree`(7, line 4691-4694)/`collect_ids`(4)。这些 `flatten_tree`/`filter_tree`/`collect_ids` 来自 AutoLang 蓝图包 `D:/autostack/.wt/pacs-006/auto-lang/packages/blueprints/navigation/filetree/tree_util.at`，由 `rust_ui.rs::collect_dep_fn_imports` 调 `auto_api_gen::api_gen::transpile_back_module_to_rs`（a2x-rust Web 发射路径）生成，不走 `ui_gen/rust.rs` 的 RustGenerator；因此本轮 `seed_module_fn_params`/`array_locals`/`computed_value_rets` 等 UI 生成器类型判定不覆盖它们。其 `var stack List=[]`、`var nd = stack[top]`、`nd.children`/`nd.id` 在 `__bps...` 模块里仍需 a2x-rust 侧做局部 Value 类型推断。下一步：转向 `a2x-rust` Web 发射器的局部 List 类型处理，并复查顶层 18 个/E0308。本轮未新增源码补丁（仅定位）；`wt-guard` clean，未组包/未发布，T-01 仍 blocked。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 8 轮；121→103，`E0609` 清零）。固定 AutoLang 提交 `ad56823c85`：`crates/a2x-rust/src/web_lib.rs::RType::from_type_ref` 把签名/局部声明里的裸 `List`/`list`（`TypeRef::Record` 与 `TypeVar` 两种载体）识别为 `RType::List(JsonValue)`，不再误当 `RType::User("List")`；这是 `nodes: List`/`stack List` 索引后 `nd.children`、`nd.id` 等仍点访问的根因（`__bps` 蓝图 `tree_util.at` 通过 `transpile_back_module_to_rs` 的 a2x-rust 路径，不受 AutoUI RustGenerator 类型判定覆盖）。重建工具 14.041 s、等待 0.176 s，并重新生成（wall 35,526.307 ms、exit 1）→ **103 previous errors**：`E0609` 22→**0**；`E0308` 56→59（更多原遮蔽的类型检查显露，非回退）、`E0277` 8、`E0425` 6（仍仅 `FileDialog`/`FileDialogMsg`）、`E0433` 6、`E0599` 6、`E0600` 4、`E0069` 3、`E0369` 3、`E0061` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-103.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：`E0308` 59 的 JSON 值字段类型推断及 FileDialog 组件生成。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 9 轮；103→94）。固定 AutoLang 提交 `d9abf2d3c8`：`a2x-rust/src/web_lib.rs::emit_expr_owned` 在期望 `JsonValue`（例如 `List<Value>.push` 的元素期望）而实际类型已知且非 `JsonValue` 时，用 `serde_json::json!(...)` 自动包装标量/嵌套数组（`depths.push(0)`、`gstack.push([])`、`lstack.push("l")` 等不再类型不匹配）。重建工具（13.685 s）并重新生成（wall 33,242.815 ms、exit 1）→ **94 previous errors**：`E0308` 59→50，`E0609` 保持 0，`E0277` 8、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 6、`E0600` 4、`E0069` 3、`E0369` 3、`E0061` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-94.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：`E0308` 50 的 JSON 值返回/比较/赋值类型推断（`get_str_or_with` 收到 int 默认值等）。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 10 轮；94→61）。两个固定提交成对生效：AutoLang `3a7ea3a48c` 在 `auto-host-runtime/src/a2r_std.rs::json` 新增 `get_int_or_with`/`get_bool_or_with`/`get_array_or_with`（惰性计算默认值，语义对齐现有 `get_str_or_with`）；AutoUI `e75f7adcc` 的 `null_coalesce_rust` 在 `??` 右值为非字面量时按 `state_types`/`declared_locals`（及 `get_int_or` 等渲染启发）选择 Typed getter——`v.cursor_col ?? .col`、`r.orig_lo ?? lov`、`.line = v.cursor_line ?? .line`、`v.summary ?? .ape_summary` 等不再一律套 `get_str_or_with`。重建工具 21.382 s、重新生成 wall 39,389.961 ms、exit 1 → **61 previous errors**：`E0308` 50→20、`E0277` 8→7、`E0369` 3→1；`E0609` 保持 0；`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 6、`E0600` 4、`E0069` 3、`E0061` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-61.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：剩余 E0308 20（布尔值视图/整型混合）与 FileDialog 组件。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 11 轮；61→52）。AutoUI 固定分支两个提交：`fc606e4d6` 给 `wrap_example` 的 `Regex` facade `test`/`replace` 加 `&self` 接收者（Rust 的 `Regex.test(...)` 需 method receiver，此前只声明关联函数致 3 个 `E0599` 漏掉）；`d7cbfc298` 在 `value_field_access` 布尔字段名启发式补 `focused`、`disabled`（此前当作字符串，致 `if r["focused"].as_str()...` 的 2 个 `E0308` 与 `!visible[i]["disabled"].as_str()...` 的 4 个 `E0600`）。分别重建并重新生成（首轮 61→58，wall 27,678.764 ms；本轮 13.351 s 构建后 wall 35,897.321 ms、exit 1）→ **52 previous errors**：`E0308` 20→18、`E0600` 4→0、`E0599` 6→3，`E0609` 保持 0；其余 `E0277` 7、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0069` 3、`E0599` 3、`E0061` 1、`E0369` 1、`E0423` 1。证据 `plan-006/t01/direct-regen-debug-52.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：剩余 E0308 18 / E0277 7（整数字符串比较）及 FileDialog/组件 API 适配。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 12 轮；52→37）。按实际验证顺序：AutoUI `9ee448c2b` 从 `value_field_access` 的整数字段名启发式删掉裸 `id`（保留 `*_id`）——TreeView 的字符串 id 不再误发射 `as_i64()`，52→44（`E0277` 7→1、`E0308` 18→16、无新类别；先以 `5d145d842` 试验提交，后 amend 为正式说明）；AutoLang `f392f67d84` 在 `a2x-rust/web_lib.rs` 增加 `List<JsonValue>` 期望时的 `JsonValue → Vec<Value>`（`.as_array().cloned().unwrap_or_default()`）、`&str` 参数处的 `JsonValue → &str` 投影，以及 `Value.contains(...)` 的字符串投影——44→38（`E0308` 16→10、`E0599` 3→2），但 `push([])` 包装 `serde_json::json!(vec![])` 引出 1 个 `E0282`；AutoLang `20c55ccefd` 对空数组特判为 `serde_json::json!([])`——38→37，`E0282` 0。当前 **37 errors**：`E0308` 10、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0069` 3、`E0599` 2、`E0061` 1、`E0277` 1、`E0369` 1、`E0423` 1；`E0609` 0。各轮所有日志已留，最新 `plan-006/t01/direct-regen-debug-37.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：剩余 10 E0308（JSON `vobj`/`v` 仍被当 String 等）及 FileDialog 组件。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 13 轮；37→33）。固定 AutoUI 提交 `520089eef`：`ast_expr_to_rust` 新增 `Expr::To { expr, target_type }` 分支——`.to(Str)`/`to(str)` → `({v}).to_string()`，`.to(int)` → `to_string().trim().parse::<i32>().unwrap_or(0)`（i64/u32/u64 同理）。此前 `return id.to(Str)`、`return nd_icon.to(Str)`、`return id.to(Str)` 落 `/* expr */` 占位致 3 个 `E0069`；重建 13.741 s 并重新生成（wall 34,188.590 ms、exit 1）→ **33 previous errors**：`E0069` 3→0；coded 28 + plain 5（2 个 `native callback binding must name a declared parent message`、3 个 `a2r codegen: prop id not in recognized vocabulary on <input>`）。其余 `E0308` 10、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 2、`E0061`/`E0277`/`E0369`/`E0423` 各 1；`E0609` 0。证据 `plan-006/t01/direct-regen-debug-33.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：plain native callback/`<input id>` codegen rejection 3+2、剩余 JSON v 被当 String 的类型推断、FileDialog 组件。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 14 轮；33→31）。AutoUI 固定分支先提交 `dba357882`：`child_callback_bindings` 可从 `Expr::Call` callee 取回调消息名（针对 `.TreeToggle($event)`；单独未改变结果，AST 实际走 events 分支）；后提交 `07d5c303a`：events 分支接受单一 `$event` 参数，不再把 `on_toggle: .TreeToggle($event)`/`on_select: .TreeSelect($event)` 置 `<invalid callback binding>`。临时调试确认 `handler=".TreeToggle" params=["$event"]`，最终生成 `"on_select" => { ... AppMsg::TreeSelect(serde_json::from_value::<String>(...)) }` 与 `"on_toggle" => { ... AppMsg::TreeToggle(...) }`；删掉调试输出后重建 13.314 s + 重新生成 wall 33,147.020 ms、exit 1 → **31 previous errors**。plain 2 个 `native callback binding...` 清零，剩 3 个 `<input id>` codegen compile_error；coded 28：`E0308` 10、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 2、`E0061`/`E0277`/`E0369`/`E0423` 各 1；`E0609` 0。证据 `plan-006/t01/direct-regen-debug-31.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：3 个 `<input id>` 显式拒绝 gate、FileDialog 组件、剩余 JSON 字段类型推断。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 15 轮；31→28）。AutoUI 固定提交 `9d3199989`：`add_prop_to_builder` 将 `<input id>` 识别为浏览器专用 DOM hint 并同弃（与既有 `key`/`aria-*` 同策略）；AutoEdit 仅三处 `find-query`/`find-replacement`/`goto-input`，源码无任何其他引用，Iced `ViewInputBuilder` 也无 DOM id 面。重建工具 32.086 s、等待 0.334 s，并重新生成（wall 40,544.321 ms、exit 1）→ **28 previous errors**：3 个 `a2r codegen: prop id...` plain error 清零（plain error 0）；全为 coded：`E0308` 10、`E0425` 6（仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 2、`E0061`/`E0277`/`E0369`/`E0423` 各 1；`E0609` 0。证据 `plan-006/t01/direct-regen-debug-28.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：FileDialog 组件（12 errors）与剩余 JSON `v` 被当 String / `*_id` 字段类型等。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 16 轮；28→23）。AutoUI `2b957ad61`（试验提交 `2697af408` 经 amend）：`value_field_access` 的整数启发式再移除 `*_id`（只保留 idx/count/x/y 等）——TreeView 及 APE 的字符串 draft_id/tab_id 等不再被 `as_i64`，28→25（`E0308` 10→8、`E0277` 1→0，无新类别）。AutoUI `228b5b70d`：`ScrollControllerBinding` 从元组构造改 `::new(Arc::from(...))`（E0423 1→0）；`build_sorted_constructor_args_for_element` 对注册了 `WIDGET_PROP_ORDERS` 的 child 按声明序生成全部非回调 props、未提供的默认 props 以 `Default::default()` 占位——`TreeView::new(self.store.tree_nodes.clone(), self.store.tree_expanded.clone(), self.store.tree_sel.clone(), Default::default(), Default::default(), Default::default(), true)`，E0061 1→0。重建 30.657 s、等待 0.297 s，重新生成 wall 39,521.357 ms、exit 1 → **23 previous errors**：`E0308` 8、`E0425` 6（仍仅 FileDialog/FileDialogMsg）、`E0433` 6、`E0599` 2、`E0369` 1；`E0609` 0、plain 0。证据 `plan-006/t01/direct-regen-debug-23.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：FileDialog 组件（12）与剩余 JSON `vobj`/edits 局部类型、sync_copy int bytes、len_bytes/line 类型。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 17 轮；23→48→25→18，且 FileDialog 已并入）。AutoUI 提交：`80b3b0dae` 添加递归 `use { package: ... from "dir" }` 扫描 helper（先落在 legacy 路径），`13a3365ce` 把 `add_package_import_at_files(&mut at_files)` 接到活跃 `compile_rust_ui_app`；重新生成时日志从 Found 9→13 files，新增 Parsing `file_dialog.at`/`pagination_control.at`，`FileDialog`/`FileDialogMsg` 未解析全部清零（但包内新代码暴露 25 个生成器错误，总数 23→48）。`a0b0f3b30` 在 `generate_computed_impl` 增加递归标量 AST 推断 `computed_scalar_kind`（If 尾表达式、算术/布尔运算、state/prop 类型），PaginationControl `current()->i32`、`can_prev/can_next()->bool`，48→25（首次编译因 Stmt::Return Box 分支类型错 1 error，修正后 amend）。`623c04a08`：`try_namespace_call` 的 `ui.focus(selector)`→`auto_host_runtime::host_runtime::ui_focus::request_ui_focus(...)`（2 个 ui 未解析）；`value_field_access` 布尔启发式加 `canAccept`/`showHidden`；`wrap_example` 根级给 `String` 加 `__AutoStringIsNull` 扩展（空串视为 null，3 处 `.is_null()`）→ 25→18。最后重建时一次 `NOT_IDLE` 重试成功：build 25.457 s（等待 11.100 s），重新生成 wall 42,739.460 ms、exit 1 → **18 previous errors**：`E0308` 9、`E0369` 3、`E0277` 2、`E0599` 2、`E0609` 1、`E0615` 1；`E0425`/`E0433` 0、plain 0、`E0609` 剩 1。证据 `plan-006/t01/direct-regen-debug-18.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：剩余 JSON 动态字段/`config_error` computed 比较、sync_copy int bytes、edits 局部遮蔽、Pagination typed List 元素。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 18 轮；18→14）。AutoUI 固定提交 `4b8913577`：`prop_rust_type` 对裸 `List` 且 `default` 为同质标量数组的关联 prop 推断 `Vec<i32>`/`Vec<bool>`/`Vec<f64>`/`Vec<String>`（PaginationControl `pageSizes=[10,25,50]`→`Vec<i32>`）；handler `for` over 该 typed Copy-scalar 列表改 `.iter().copied()` 且不登记 `ref_loop_vars`，循环变量为 i32 可比较并 push 进 `Vec<i32>`。重建 39.916 s（等待 0.223 s）、重新生成 wall 38,959.852 ms、exit 1 → **14 previous errors**：`E0308` 9→8、`E0369` 3→1、`E0277` 2→1、`E0599` 2、`E0609` 1、`E0615` 1；`E0425`/`E0433`/plain 0。证据 `plan-006/t01/direct-regen-debug-14.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：剩余 JSON `vobj`/`edits` 局部、`config_error` 比较调用、`ui_focus` 以外的 FileDialog 字段 type、sync_copy int bytes。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 19 轮；14→12）。AutoUI `7ff3cb70a`：`normalize_eq_neq_compare` 对比较左右值中的 `self.<computed>` 补 `()`（本轮 `config_error` 的 E0615 仍未消失，疑似比较走别的 view 条件路径）；`try_builtin_method_call` 的 String `len_bytes()`→`.as_bytes().len() as i32`（`E0599` 2→1，len_bytes 项清零）；`value_field_access` 整数名启发式加入 `line`（`tl - 1` 的 E0369 清零）。重建 20.076 s、等待 0.193 s，重新生成 wall 36,706.183 ms、exit 1 → **12 previous errors**：`E0308` 8、`E0277` 1、`E0599` 1、`E0609` 1、`E0615` 1；`E0425`/`E0433`/`E0369`/plain 0。证据 `plan-006/t01/direct-regen-debug-12.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：剩余 `edits` 局部遮蔽状态、`v=d.vobj`/cols/rows JSON 被当 String、`json.parse(ev).page`、`config_error` 比较路径、typed int bytes 两处。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 20 轮；12→11）。AutoUI 提交 `3a3fca8ae`：`normalize_eq_neq_compare` 的 self-computed 检查加 `STORE_COMPUTED_NAMES` 回退；`ast_expr_to_rust` 的 `Expr::Dot` 对 `json.parse(...).page` 生成 `get_int_or(...page...) as i32`。重建 13.069 s（等待 15.327 s）后重新生成 wall 36,719.136 ms、exit 1，12→**11**：`E0609` 1→0（json.parse(ev).page 修好），`E0615` config_error 仍 1。再提交 `7ca928bb4` 在 `Expr::Dot` 入口先解析 self/store computed 方法，重建因机器占用两次 NOT_IDLE（等 60.6/62.2s），等待约 1 分钟后成功（build 24.224 s、等待 6.719 s），重新生成 wall 41,200.013 ms、exit 1 → 仍 **11 previous errors**（该入口 hook 未改变 config_error 路径）。当前：`E0308` 8、`E0277` 1、`E0599` 1、`E0615` 1，其余 0。证据 `plan-006/t01/direct-regen-debug-11.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。下批：`edits` 局部遮蔽 state、`v=d.vobj`/cols/rows 动态 JSON、`config_error` 实际条件路径、typed int bytes（2）、tabs key。

2026-12-24 · stage: work · outcome: blocked（T-01 生成器修复第 21 轮；11→10，`E0615` 清零）。先提交 `a51df9011`：`cond_expr_rust` 兜底分支对 computed self 做文本归一，重建 19.601 s 后重新生成 36,687.899 ms、仍 11（未生效，说明该条件不走 cond_expr_rust）。再提交 `ff1d20cc0`：定位 view `Conditional` 实际走 `convert_condition` 字符串管线，对 `self.<computed>` 后接空格/`,`/`)` 的生成串补 `()`（本 widget 与 STORE_COMPUTED_NAMES）；重建 17.341 s（等待 0.265 s）后重新生成 wall 34,548.463 ms、exit 1 → **10 previous errors**：`E0615` 1→0；当前 `E0308` 8、`E0277` 1、`E0599` 1，其余 0。证据 `plan-006/t01/direct-regen-debug-10.log`。`wt-guard` clean；未产 EXE／未组包／未发布；T-01 仍 blocked。剩余集中：tabs key/`__at_str`/`edits` 局部遮蔽/`vobj` 三处/`root != homePath`/typed int bytes 两处。

## 10. 待澄清事项

- T-01 由 AutoEdit 维护者根据已发布标签、清单和固定提交确定真实产品版本与构建变体。不得复用含义不同的旧标签。若当前构建路径失效，提交最小复现与可用替代路径供产品仓修正，再重做 V-01。
- T-06 前由发布负责人确认仓库准入、真实标签、受权发行范围及线上基线。等待发布时可完成本地演练、回读脚本和反例验证。
