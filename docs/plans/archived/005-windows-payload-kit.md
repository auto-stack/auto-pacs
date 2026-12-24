---
plan_id: PLAN-005
status: archived
feature_name: Windows x64 用户级应用公共打包工具
author: [Codex]
created_at: 2026-12-24
updated_at: 2026-12-24
plan_revision: 1
depends_on: [PLAN-001, PLAN-002]
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: [docs/specs/software/windows-payload.md]
touched_goals: []
---

# PLAN-005 Windows x64 用户级应用公共打包工具

## 0. 变更摘要

把多个产品重复需要的文件清单、ZIP、摘要和 v1 单项发布记录生成收敛到 AutoPacs。产品仓提供已构建的程序及资源，负责功能验收。先用隔离样本把结果交给真实索引器和安装客户端，再由 [006](../006-auto-edit-pilot.md) 接入 AutoEdit。

## 1. 目标

产品维护者在干净的 Windows x64 构建环境中用同一入口为两个不同产品打包。复核者仅持产品元数据和输出目录就能检查归档内容、入口及候选记录是否一致。打包本身不授予正式发布资格。

## 2. 架构方案

产品仓构建独立运行目录并提供元数据 → AutoPacs 核对产品登记和输入 → 暂存文件、生成包内清单和 ZIP → 回读归档、生成单项记录 → 验证后交付全新候选目录。正式流程继续由 001 的仓库准入、附件核验和受控签发负责。AutoMan 消费既有 v1 合同。

## 3. 技术栈

Auto `.at` 实现规则校验和清单、记录生成，沿用[索引器的包级 A2R 准备方式](../../../README.md#准备索引生成器)。PowerShell 负责文件操作和进程编排，归档与 SHA-256 用现成系统库或工具。测试使用已有 Node 测试框架、专用测试钥和 Windows x64 的 AutoMan Core。终端用户无构建工具依赖。

## 4. 需求分析与背景调查

依据[多应用设计](../../design/official-artifact-distribution.md#multi-app)、[第一阶段路线](../../roadmaps/auto-pacs-roadmap.md#phase-1)、[索引 v1](../../specs/software/official-release-index.md)及已交付的 [001](001-official-artifact-index.md)、[002](002-signed-artifact-cli.md)。

- [AutoScape 打包脚本](../../../../auto-scape/scripts/package-preview.ps1#L178)已有逐文件清单和 ZIP 样板。其 UI 缓存、示例资源、开发构建配置和 Inno 安装器归该产品。既有已发行包及构建脚本不迁移。
- AutoPacs `bc7910f` 的 [生成器](../../../indexer/release_index.at#L18)验证仓库准入与目标，[发布脚本](../../../scripts/publish-index.mjs#L15)绑定 Release 和附件地址、核验下载数据。包内校验在 AutoMan `ab21959` 的 [extract_zip](../../../../auto-man/crates/auto-man-install/src/provider/pacs/archive.rs#L178)、[入口解析](../../../../auto-man/crates/auto-man-install/launcher/target.rs)和[运行时检查](../../../../auto-man/crates/auto-man-install/src/provider/pacs/windows.rs#L191)。打包阶段也检查这些约束，可提前发现安装端无法使用的制品。
- 2026-12-24 用户要求细化第一阶段和登记独立的 Auto Store。拟实施范围仅在 AutoPacs，独立于 [004](004-multi-app-web-catalog.md)。使用产品和客户端仓作只读参考。此次立项不执行打包、上传、签发或部署。产品专属编译、外部系统安装器、客户端升级与 Store 自更新均在本计划之外。

## 5. 详细设计

### 5.1 拟新增的产品接口

从 AutoPacs 仓根调用。`$inputDir` 为仅含预定发行文件的目录，元数据文件在该目录外，`$out` 为与输入分离的全新目录。

```powershell
pwsh -NoProfile -File scripts/package-windows.ps1 -InputDir $inputDir -Metadata $metadata -OutputDir $out
pwsh -NoProfile -File scripts/package-windows.ps1 -VerifyOnly -Metadata $metadata -OutputDir $out
```

| 输入 | 规则 |
|---|---|
| 产品登记 | 生产入口读 `catalog/products.json`，校验 `schema = auto-pacs-products/1`、`products` 数组、唯一有效 ID、标题和分发方式。仅登记为 `user-zip` 的 ID 可走此入口，标题须与登记一致。未知 ID、重复项、未知方式和 `system-installer` 请求均明确拒绝。隔离测试可在独立目录提供测试登记表。 |
| `id / title / summary / version / source_commit` | 采用登记的 ID 和标题，非空摘要，兼容 AutoMan 的语义版本与 40 位小写十六进制完整提交。产品负责冻结实际构建来源、工具及依赖版本，保留可追溯构建收据。 |
| `repository_url / tag` | 产品明确提供 GitHub 仓库地址与固定 tag，遵循 `checkedAssetUrl` 的命名和 URL 规则。缺少远端或 tag 时不生成候选。输出为将来上传的预期地址，未经公开回读不得宣称可下载。 |
| `entrypoint / runtime_requirements` | 入口为相对 `InputDir` 的现有 EXE，用正斜线，不带 `payload/`。运行时为 `{id,name}` 数组，可为空。首批与客户端对齐，仅声明实际需要且可检查的 `windows-webview2`、`windows-vc-runtime-x64`。后续扩展与客户端同步。 |

产品登记与官方准入独立。已批准的 ID 与仓库地址冲突时立即拒绝。新产品可以先生成本地候选，仍须通过 `catalog/approved-repositories.json` 与 001 的生成器才能进入正式渠道。AutoInput 的系统安装器不得装成普通用户包。无远端的 Auto Store 只登记产品，不能推断或填造发布 URL。

### 5.2 文件和记录

- 新建 `packager/` Auto 工程。检查实际枚举到的全部输入文件，包含隐藏资源。禁止目录跳转、设备名、大小写冲突、重解析点和覆盖生成清单。遵守客户端 `valid_path` 及保留名 `.auto-install.json`、`.auto-launch-target`。归档以 `payload/` 为唯一根。沿用客户端上限，ZIP 2 GiB、展开 4 GiB、清单 4 MiB、归档条目 10,000 个。
- 在 `payload/resources/release-manifest.json` 写入 `app = id`、`version`、`source_revision = source_commit` 和按相对路径稳定排序的 `files`。逐文件记录相对 `payload/` 的 `path`、`bytes` 和小写 `sha256`，含入口及全部非清单文件。禁止清单自引用。归档完成后从 ZIP 内的数据复核，确保声明的版本、实际资源和入口一致。
- 交付 `<id>-<version>-windows-x86_64-<提交前12位>.zip`、同名 `.zip.sha256` 和 `artifact.json`。后者是 [候选记录](../../../catalog/stable-candidate.json)中 `artifacts` 的一个对象，含全部 v1 字段，`archive=zip`，`manifest_path` 和 `entrypoint` 均带 `payload/`。由仓库、tag 和实际文件名生成 `release_url` 与 `url`。按最终 ZIP 字节计算长度和摘要。首次核验后该 ZIP 整体移交，上传不重新压缩。
- 同卷独立暂存，全部核验通过才提交到新目录。拒绝覆盖旧结果或在输入目录内输出。出错返回非零并指出阶段与具体字段或路径，清理本次拥有的临时数据，清理失败时报告遗留位置。`-VerifyOnly` 只读复核元数据、登记、ZIP、外层摘要、记录和包内清单，拒绝缺项或不一致，不执行包内程序。它能证明本地一致性，正式来源仍依赖准入和签名。

### 规范增量

| ID | 目标文件 | 交付前 → 交付后 | 验收 |
|---|---|---|---|
| SD-01 | 新增 `docs/specs/software/windows-payload.md` | 产品各自组包 → 公共输入、产品登记与准入边界、载荷布局、单项记录及两种命令的成功与失败语义 | AC-01～AC-04 |

保留索引 v1 和既有客户端。合入时更新打包工具使用说明、设计的交付状态及路线 005 的证据链接，006 承接真实产品发布。

## 6. 测试设计

全表待执行。work 在 Windows x64 普通用户环境记录构建工具、输入、候选和 CLI 摘要以及每次退出码。拟新增 `node --test test/windows-payload.test.mjs`，调用 §5.1 真实命令。准备 `PACS_INDEXER` 后执行 `node --test test/index-signature.test.mjs test/publish-index.test.mjs`，并加入以下跨组件用例。review 在冻结提交独立复核，merge 核对交付文档和合入状态。

| ID | 控制与入口 | 观察和证据 | 验收 |
|---|---|---|---|
| V-01 | 为两个测试产品分别组包，使用零依赖、双运行时、嵌套入口、不同名 EXE、中文和空格资源，目录中含隐藏文件。两次执行只读复核 | 两套输出各自完整，独立枚举归档与输入逐文件核对，入口、清单、URL、字节数和摘要一致。复核前后文件摘要不变 | AC-01 |
| V-02 | 合法样本每次仅改变登记 ID、重复 ID、分发方式、已批准仓库、运行时、入口、tag、版本或提交之一。新登记但未准入的样本交给实际索引器 | 单项错误具名拒绝，零正式文件改动。合法未准入包能产本地候选，真实索引器在下载前拒绝，加入隔离测试白名单后才接受 | AC-02 |
| V-03 | 修改 ZIP 数据、单项记录、摘要文件。构造外层摘要同步更新但内部文件缺失、多出、清单错值、入口遗漏、路径冲突或保留名占用的测试 ZIP | `-VerifyOnly` 返回非零并区分外层与内层失败。校验前确认反例确实已写入，不被无关的外层错误掩盖。恢复对照包后通过 | AC-01、AC-03 |
| V-04 | 预先放置有效候选后再次指定同一输出，另模拟压缩进程失败、最终目录被占用及暂存清理失败。所有输入放在树外临时目录 | 旧结果逐字节不变，复核仍通过，源目录未写入。失败无半套成功结果，可定位清理残留。重试新输出成功 | AC-03 |
| V-05 | 借用 [发布测试](../../../test/publish-index.test.mjs) 的本地附件响应，返回本次真实 ZIP 字节，用实际 A2R 索引器和测试钥生成双包快照。照 [CLI 隔离测试](../../../../auto-man/crates/auto/tests/plan002_pacs_cli.rs#L41) 设置临时 `AUTO_INSTALL_STATE_DIR`、`LOCALAPPDATA` 与 `AUTO_INSTALL_WINGET_ARP_FILE`，仅在临时 `pacs-trust.json` 提供测试公钥、`fixture_index` 与 `fixture_archives` 的绝对路径。用无额外运行时且可返回可辨标记的两个样本运行 `auto install catalog`、`auto install <id> --yes`、`auto install inventory` 和两个启动器 | 一份快照、两份独立回执，分别从非安装目录启动，验证各自资源或输出标记。重新打开 CLI 仍回读两个版本。更换第二个 ZIP 为损坏副本后，在新的隔离环境复验拒绝并确认第一个应用仍可用。无真实网络发布或用户 PATH 改动 | AC-04 |

## 7. 验收标准

- **AC-01** V-01、V-03 证明交付集合与 v1 字段完整，能够从独立输入重建、对传递的具体 ZIP 只读复核。
- **AC-02** V-02 证明登记、候选与正式准入界限可观察，系统安装器和无远端产品不会混入用户级发行。
- **AC-03** V-03、V-04 证明内容错误及各失败阶段可定位，已有制品和原始输入保持可用。
- **AC-04** V-05 证明现有索引器、CLI、安装目录、回执和启动器可消费同一批真实测试 ZIP。真实 Edit 的业务功能验收归 006。

## 8. 执行步骤

进度登记在主检出 `docs/plans/`。拟用 `D:/autostack/.wt/pacs-005/auto-pacs`，分支 `codex/plan-005-windows-payload-kit`，依照 [AGENTS.md](../../../AGENTS.md) 解析依赖，实施、复审、合入顺序使用同一专树。证据留树外。若使用任务跟踪器，按 T 编号登记前置、验证入口、责任阶段和结果。

- [x] T-01 `owner_stage: work` 前置 001、002 已交付。冻结 §5.1 接口，核对产品登记与真实 CLI 限制，建立测试输入和拟新增 `packager/` 的最小 A2R 构建，向 006 交接输入示例。V-01、V-02，AC-01、AC-02。
- [x] T-02 `owner_stage: work` 依赖 T-01。实现 Auto 产品校验、清单与记录生成，新增 `test/windows-payload.test.mjs`，验证登记和准入分离。V-01、V-02，AC-01、AC-02。**F-4 修复**：输入与内层复核均由 Auto `str.lower()` 计算 Unicode 完整小写键，与客户端对齐。
- [x] T-03 `owner_stage: work` 依赖 T-02。实现 `scripts/package-windows.ps1`、清单和 ZIP 暂存、校验及提交，覆盖保留路径与旧输出保护。V-01、V-04，AC-01、AC-03。**F-4 修复**：不再由 PowerShell 传入 `lower_path`。
- [x] T-04 `owner_stage: work` 依赖 T-03。完成 `-VerifyOnly` 和失败控制，执行 V-01～V-04，保留代表性输出和复验收据。AC-01～AC-03。**F-4 修复**：增加 U+0130 展开的文件/目录/输入冲突永久回归及中文目录正例。
- [x] T-05 `owner_stage: work` 依赖 T-04。联调实际生成器和 Core，执行 V-05 与原发布测试，输出交接说明、依赖版本和复现命令。AC-02、AC-04。**F-4 修复**：`prep-f4b` 重新预构建，统一测试 23/23 pass。
- [x] T-06 `owner_stage: review` 依赖 T-05。独立绑定提交复核 AC-01～AC-04，复验生产者到客户端及反例，问题退回同一专树修复。**F-4 通过**：r3 以 reviewed_commit `43ca357`、review 提交 `625165e` 给出 final pass。
- [x] T-07 `owner_stage: merge` 依赖 T-06 通过。合入，核对 SD-01、路线与工具版本，向 006 交接已验提交，归档并按守卫规则核实清理及计数。AC-01～AC-04。**已交付并归档清理**：`e1268fa` 快进合入，`b8f2182` 发布归档与报告，工作树/分支/scratch 清理，`plan-006` 接手 51 个交接文件。

## 9. 复审记录

2026-12-24 · stage: new · PLAN-005 r1 · outcome: pass · next: work T-01。依据 §4 设计和第一阶段路线、AutoPacs `bc7910f`、AutoMan `ab21959`、AutoScape `d2b3236`。尚未执行构建、实装和独立复审。

2026-12-24 · stage: work · PLAN-005 r1 · outcome: in_progress · T-01 开始，T-01～T-05 执行中。任务树 `D:/autostack/.wt/pacs-005/auto-pacs`，分支 `codex/plan-005-windows-payload-kit`，基线 `083a00a`（004 已归档合入，001、002 已交付）。依赖工具：AutoMan `auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7-dirty`（`target/debug/auto.exe`），A2R `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0` 已验证。

2026-12-24 · stage: work · PLAN-005 r1 · outcome: execution_done · next: review T-06。工作树 `D:/autostack/.wt/pacs-005/auto-pacs`，分支 `codex/plan-005-windows-payload-kit`，分支基线 `083a00a`，冻结交付提交 `572424d0f8f5d7b099389123e3fbe670866ab8b1`（代码提交 `b1571fe`、`e3126df`、`234ff62`，规范与 README 提交 `572424d`）。T-01～T-05 完成并勾选，T-06、T-07 未执行。

依赖与工具身份（只读参考仓未改动）：AutoMan `ab21959abd065eac597d798bf482007734f76ced`，AutoScape `d2b3236`；A2R 编译器 `auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7-dirty`（`D:/autostack/auto-man/target/debug/auto.exe`），`rustc 1.98.0 (88d9e12ae 2026-08-18)`，Node `v25.2.1`，PowerShell `7.6.11`。实际客户端 Core 二进制为 `D:/autostack/auto-man/target/debug/deps/auto.exe`（`auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`，SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`；注意同目录上级 `target/debug/auto.exe` 是 12-21 早于 002 的旧文件，不含 `catalog_for` Pacs 合并，已避免误用）。A2R 收据打包器与索引器均为 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`；预构建打包器 SHA-256 `00cd83e91d4b6e1527f319faaaa44c27d663bf779e60358cf4075f47be925c33`，索引器 SHA-256 `7332c39b81440c75a84a6a4423d83a783c84f58dd4336c109df010a9315d5898`（位于 `D:/autostack/plan-artifacts/plan-005/prep-final/`，`receipt.json` 绑定提交 `572424d`）。

构建与客户端限制核对结论：A2R `main` 返回非零时进程退出码仍为 `0`，stdout 末尾打印 `value:1`（`publish-index.mjs` 同样按 `value:0` 判定），因此 PowerShell 只接受精确 `value:0` 并把其余诊断转为非零退出；Windows MSVC 默认 PE 主线程栈保留 1 MiB，多记录索引 `render` 返回/释放阶段与多文件打包在 debug A2R 下溢出主栈，显式使用 `-C link-args=/STACK:16777216`（16 MiB 按页提交）后 2 记录索引与两产品打包稳定通过（README 索引器命令同步注明）。样本 EXE 为预构建阶段 `rustc`（默认 debug 配置，无 Cargo/release）编译的原生小程序，运行时仅读取自身目录资源并打印唯一标记，不依赖额外运行时。

AC 与用例证据（全部在 `572424d` 真实执行，测试体零编译/零 Cargo/rustc/auto trans）：
- **AC-01（V-01、V-03）**：`auto-edit`（零运行时、嵌套中文空格入口、隐藏文件/目录）与 `auto-explorer`（双运行时、`.EXE` 入口）两套输出各自完整；测试用独立 JS ZIP 解析器逐文件核对输入字节、清单排序/哈希/版本/入口、16 字段与顺序、URL 与 `.zip.sha256`；`-VerifyOnly` 前后输入/输出/元数据 SHA-256 不变。外层 4 类篡改（ZIP 字节、记录 version、记录 bytes、`.zip.sha256`）均报 `outer-verify` 而非 `inner-verify`，每次篡改前确认写入且恢复后 `-VerifyOnly` 通过；外层摘要/长度与 `artifact.json` 同步更新后的内层反例（缺文件、多文件、清单错哈希、清单错版本、入口从包与清单遗漏、大小写路径冲突、`.auto-install.json` / `.auto-launch-target` 占用、清单自引用）全部报 `inner-verify` 且未被外层掩盖。
- **AC-02（V-02）**：未知登记 ID、重复 ID、未知 delivery、坏 `products.schema`、真实 `auto-input`（`system-installer`）、`auto-store` 缺 `repository_url`、缺 `tag`、非法 semver（`1.2`、`01.2.3`、`1.2.3-01`）、大写/坏 commit、空摘要、标题不符、入口反斜杠/`payload/` 前缀/不存在/非 EXE、未知或重复运行时、非 GitHub/HTTP URL、非法 tag、已批准仓库 URL 冲突均退出 1、指名字段且 `$out` 不生成；真实 `products.json`/`approved-repositories.json`/`stable-candidate.json`/`stable-trust.json` 前后摘要不变。未准入合法本地候选可生成；真实 A2R 索引器输出 `unapproved package: alpha-app` 与 `value:1` 且不写 payload，`publishIndex` 在下载前拒绝（`downloads == 0`）；加入隔离测试白名单后 `publishIndex` 成功（`downloads == 1`）并通过测试公钥验签。
- **AC-03（V-03、V-04）**：重复指定已存在 `$out`、`OutputDir` 落入 `InputDir`、元数据位于 `InputDir` 内均拒绝，旧结果逐字节不变、源目录未写入、复核仍通过；注入 `compress` 失败与 `commit` 目标占用失败均无半套输出且无 `.pacs-stage-*` 残留，注入 `cleanup` 失败报出树外可定位残留路径且不创建 `$out`（测试确认残留存在后清理）；故障后新输出重试成功并通过 `-VerifyOnly`。代表性候选、元数据与复验收据保存在 `D:/autostack/plan-artifacts/plan-005/handoff-006/`。
- **AC-04（V-05）**：用 `scripts/package-windows.ps1` 实际打出 `alpha-app`（AuroraNote.exe）与 `beta-reader`（QuartzPad.exe）两个无额外运行时样本 ZIP，借 `publishIndex` 本地附件响应（核对请求 URL 并返回真实 ZIP 字节）与测试钥、真实 A2R 索引器生成双包签名快照。隔离临时 `AUTO_INSTALL_STATE_DIR`、`LOCALAPPDATA`、`AUTO_INSTALL_WINGET_ARP_FILE` 和临时 `pacs-trust.json`（测试公钥、`fixture_index`、`fixture_archives` 绝对路径）下，真实 Core `install catalog`、`install <id> --yes`、`install inventory` 成功；两个启动器从非安装目录 cwd 启动分别输出 `AURORA_RUN_MARKER|...` 与 `QUARTZ_RUN_MARKER|...` 并读到各自安装资源；两份 `.auto-install.json` 回执的 id/version/`archive_sha256`/entrypoint 匹配；新进程重开 `inventory` 仍回读两版本。第二个全新隔离环境换入损坏的第二 ZIP 后安装 B 退出 1 拒绝，A 仍安装、目录树哈希与回执不变、启动器仍输出标记。无真实网络发布或用户 PATH 改动。

| 测试模块 / 实际范围 | 结果与执行/排除计数 | 准备/构建 | 发现 | 测试执行 | 清理 | 总 wall time |
|---|---|---|---|---|---|---|
| 显式预构建 `node scripts/prepare-payload-tools.mjs --out .../prep-final` | 成功；打包器/索引器 A2R proof 合规，2 样本 EXE + Core 哈希入收据 | `auto trans` ×2 + debug `rustc` ×4（脚本内合计，103.124 s wall，含于本阶段） | 不适用（构建脚本） | 不适用 | 输入/输出均在树外 | `103124 ms`（103.124 s） |
| `node --test test/index-signature.test.mjs test/publish-index.test.mjs` | 5/5 pass（0 fail/skip，5 执行 0 排除；既有用例非新增义务） | 0 s 测试内构建（索引器为上述预构建产物） | Node runner 内部未单列 | Node runner `396.2778 ms` | 用例内 `t.after` 清理未单列 | `434.262 ms` |
| `node --test test/windows-payload.test.mjs` | 13/13 pass（全部新增，0 fail/skip/cancel，13 执行 0 排除） | 0 s 测试内构建（工具与样本均为上述预构建产物） | Node runner 内部未单列 | Node runner `34939.404 ms` | 用例内 `t.after` 清理未单列 | `34978.336 ms` |

统一合并复跑 `node --test test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs`（`--test-reporter=tap`）：18/18 pass，0 fail/skip，TAP `duration_ms 37769.9632`。统一运行前检查机器进程占用：无 `rustc`/`cargo` 活跃任务（仅无关后台 node 常驻服务），无等待（0 s 占用等待）。各新用例 Node 报告精确 `duration_ms`（均在用例内计入子进程与断言，`t.after` 临时目录清理另由 runner 计入总时长）：

| 新用例 | 行为 / oracle 摘要 | Profile / 配置 | 实际 elapsed | 结果（≤10s 门槛） |
|---|---|---|---|---|
| V-01 two products package with hidden/unicode resources and VerifyOnly is read-only | 两产品独立组包、独立枚举归档逐字节/清单/记录核对，只读复核哈希不变 | Node `node:test` + pwsh 7.6.11 + A2R debug | `3132.4940 ms`（模块复跑 `2524.6605 ms`） | pass |
| V-02 registry IDs, duplicate IDs, delivery and system-installer rejections name fields | 登记 ID/重复/delivery/schema/真实 system-installer 与 Store 缺远端拒绝、正式目录零改动 | 同上 | `3775.3439 ms`（`3326.5735 ms`） | pass |
| V-02 metadata version, commit, summary and title mutations are named | 6 类元数据身份字段反例具名拒绝且零输出目录 | 同上 | `3383.9013 ms`（`2632.6735 ms`） | pass |
| V-02 entrypoint, runtime, URL, tag and approved-repository conflicts are named | 10 类入口/运行时/URL/tag 反例具名拒绝且零输出目录 | 同上 | `5459.6314 ms`（`4545.7888 ms`） | pass |
| V-02 approved repository conflict uses default approvals and is rejected before staging | 默认白名单下已批准 ID 仓库冲突在暂存前拒绝 | 同上 | `459.2092 ms`（`471.6395 ms`） | pass |
| V-02 unapproved local candidate passes indexer gate only after test whitelist, before any download | 真实 A2R 索引器与 `publishIndex` 白名单门控、`downloads==0` 证明下载前拒绝、白名单后接受 | 同上 | `776.5720 ms`（`715.906 ms`） | pass |
| V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly | ZIP/记录 version 外层篡改报 outer-verify、确认写入、恢复通过 | 同上 | `3151.6564 ms`（`3067.2245 ms`） | pass |
| V-03 outer tampering of artifact bytes and .zip.sha256 is outer-verify and restores cleanly | 记录 bytes/摘要文件外层篡改报 outer-verify、确认写入、恢复通过 | 同上 | `3407.1555 ms`（`3129.9409 ms`） | pass |
| V-03 inner missing, extra, wrong hash and wrong manifest identity fail inner-verify with synced outer | 同步外层后的缺/多/错哈希/错身份 4 类内层反例均报 inner-verify | 同上 | `3275.3654 ms`（`3367.2475 ms`） | pass |
| V-03 inner entrypoint omission, case collision, reserved names and self-reference fail inner-verify | 入口遗漏/大小写冲突/两类保留名/自引用 5 类内层反例具名 inner-verify | 同上 | `2985.8548 ms`（`3069.1336 ms`） | pass |
| V-04 repeat output and overlapping InputDir/metadata are rejected without touching existing data | 重复输出/目录重叠/输入内元数据拒绝，旧输出与输入逐字节保护 | 同上 | `2074.8712 ms`（`2102.3906 ms`） | pass |
| V-04 injected compress, cleanup and commit-occupancy failures leave no partial candidate | 三类阶段故障隔离、清理残留定位与故障后新输出重试通过 | 同上 | `2592.8578 ms`（`2609.4095 ms`） | pass |
| V-05 real A2R indexer, signed snapshot and AutoMan Core install, launch, receipt and corrupt-zip isolation | 双真实 ZIP 签名快照经 Core 目录/安装/盘点/双启动器外部 cwd/资源/回执/重开及损坏 B 不影响 A | 同上，Core `ab21959` debug exe | `3202.0002 ms`（`3313.2001 ms`） | pass |

SD 与规范核对：SD-01 已准备于工作树 `docs/specs/software/windows-payload.md`，与实现和本计划 §5 一致；`new_spec_components` 保持 `[docs/specs/software/windows-payload.md]`，`supersedes_spec_components: []`、`touched_goals: []` 与实际相符；索引 v1 与 `indexer/` 源码未改动（仅 README 构建参数注明主栈保留）。使用说明与 006 交接输入示例见 `README.md`「Windows x64 公共打包」及 `D:/autostack/plan-artifacts/plan-005/handoff-006/auto-edit-metadata.example.json`。待 review T-06 独立复核及 merge T-07 合入、design/路线状态更新与归档清理。

2026-12-24 · stage: review · PLAN-005 r1 · outcome: needs_fix · next: work 修复 F-1～F-3 后复审 T-06。终审基于 `572424d0f8f5d7b099389123e3fbe670866ab8b1`，独立复审记录提交 `a9f0ce2b5b9ef5aaf387a615ffdf43f1676388bb`（documentation-only，见 [Review](../../reviews/005-windows-payload-kit.md)）。复审发现：F-1 `check_inner` 目录循环漏递增导致合法目录条目报 `trap:Budget`；F-2 `-VerifyOnly` 未校验 ZIP CRC32；F-3 非 ASCII 大小写冲突漏检。F-1～F-3 阻断 AC-01、AC-03；NB-1～NB-3 为边界与诊断项。按 non-pass 重开受影响的 T-02～T-05，T-01 及其余既有证据保留。本次 review 不做代码修复与合入。

2026-12-24 · stage: work · PLAN-005 r1 · outcome: execution_done · next: review T-06（聚焦复核 F-1～F-3 与 NB-1～NB-3）。同一工作树 `D:/autostack/.wt/pacs-005/auto-pacs`、分支 `codex/plan-005-windows-payload-kit`，修复提交 `aaac2cc1e6af513b6577f645251d169ceb11cbdd`（`5d71ee6` 修复、`7cd936a` 永久回归、`aaac2cc` SD-01 同步，位于首轮 Review 提交 `a9f0ce2` 之上），工作树干净、wt-guard clean。T-02～T-05 重新完成并勾选（`current_step: 5`）。

首轮修复摘要（F-4 复核已撤回其中 `lower_path`/`.NET ToLowerInvariant()` 方案，当前实现见后文 F-4 work 回执）：F-1 `payload_rules.at` `dirs` 循环补 `i = i + 1` 并加目录路径规则与 `lower_path` 冲突检查（脚本审计全部 35 处 `for` 循环递增，仅此一处遗漏）；F-2 `package-windows.ps1` 通过 .NET 内置 `Crc32Helper.UpdateCrc32` 反射计算每个文件条目解压流 CRC-32 并与 `ZipArchiveEntry.Crc32` 头字段比对（零编译、无 C# Add-Type，1 MiB 实测约 2 ms），不符报 `inner-verify` 及路径；F-3 由 PowerShell 以 `.ToLowerInvariant()` 提供 `lower_path`（目录与文件均按客户端 `seen` 键口径），Auto 用 `lower_path` 做冲突排序比较并对纯 ASCII 键校验 `lower_ascii` 一致性。NB-1 `repository_url` 拒绝 `.`/`..` 分段；NB-2 semver 主版本与数字预发布标识符限 `u64`（≤18446744073709551615，字符串比较无需 u64 溢出转换）；NB-3 空 `-Metadata`/`-OutputDir` 具名报错，输入枚举与文件检查统一包入 `input-files:` 错误前缀。SD-01 `docs/specs/software/windows-payload.md` 已同步上述规则。

显式预构建：在 `aaac2cc` 上运行 `node scripts/prepare-payload-tools.mjs --out D:/autostack/plan-artifacts/plan-005/prep-repair`，构建前 `cargo/rustc` 活跃进程计数 0、占用等待 0 s。A2R proof 打包器/索引器均 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`；新打包器 SHA-256 `bb50a98a2be3e6b9393ef205a23bfbf06568207c1f0afb141e318cf12275737b`，索引器 SHA-256 `8be4f6260938de7ad416f552aef140f89bd371b207a6f45500ff2a1a1a4de9eb`，Core 仍为 `1939d703...`（`ab21959`）。代表性输出与复验收据已用该预构建刷新到 `D:/autostack/plan-artifacts/plan-005/handoff-006/`。

验证（冻结提交 `aaac2cc`，测试体零编译；pre-test 统一运行前 `cargo/rustc` 计数 0，占用等待 0 s）：统一命令 `node --test test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs` → **22/22 pass**（17 新增 + 5 既有），0 fail/skip/cancel，TAP `duration_ms 50203.568 ms`，外部 wall `50260.86 ms`。

| 测试模块 / 实际范围 | 结果与执行/排除计数 | 准备/构建 | 发现 | 测试执行 | 清理 | 总 wall time |
|---|---|---|---|---|---|---|
| 显式预构建到 `prep-repair` | 成功，proof 与收据合规 | A2R `auto trans` ×2 + debug `rustc` ×4（shell wall `117.704 s` 含占用检查命令开销） | 不适用 | 不适用 | 树外目录 | `117.704 s`（shell 合计） |
| `node --test test/index-signature.test.mjs test/publish-index.test.mjs` | 5/5 pass（0 fail/skip，既有非新增义务） | 测试内 0 s（索引器预构建） | Node runner 未单列 | Node runner `422.9108 ms` | 用例内 after 未单列 | `468.541 ms` |
| `node --test test/windows-payload.test.mjs` | 17/17 pass（全部新增，0 fail/skip/cancel，0 排除） | 测试内 0 s（工具与样本均预构建） | Node runner 未单列 | Node runner `48759.4947 ms` | 用例内 after 未单列 | `48809.522 ms` |

| 新用例（17 项） | 行为 / oracle 摘要 | 模块运行 elapsed（含子进程断言） | 统一 TAP duration_ms（含 after 清理） | ≤10s 结果 |
|---|---|---|---|---|
| V-01 two products package with hidden/unicode resources and VerifyOnly is read-only | AC-01 两产品组包/独立枚举核对/只读复核哈希不变 | 2950.7527 ms | 2957.5763 ms | pass |
| V-02 registry IDs, duplicate IDs, delivery and system-installer rejections name fields | AC-02 登记 ID/重复/delivery/系统安装器与无远端拒绝 | 3693.0657 ms | 3532.8814 ms | pass |
| V-02 metadata version, commit, summary and title mutations are named | AC-02 版本 u64/semver/提交/摘要/标题反例 | 4279.8751 ms | 3982.8234 ms | pass |
| V-02 entrypoint and runtime mutations are rejected with named fields | AC-02 入口与运行时反例 | 3057.3660 ms | 2886.7217 ms | pass |
| V-02 URL and tag mutations and non-GitHub URLs are rejected with named fields | AC-02 URL/tag 含 `.`/`..` 分段反例 | 2893.8736 ms | 3021.0667 ms | pass |
| V-02 approved repository conflict uses default approvals and is rejected before staging | AC-02 已批准仓库冲突暂存前拒绝 | 471.4527 ms | 466.8681 ms | pass |
| V-02 unapproved local candidate passes indexer gate only after test whitelist, before any download | AC-02 未准入候选下载前被真实索引器拒绝、白名单后接受 | 767.9817 ms | 977.3981 ms | pass |
| V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly | AC-01/03 ZIP 与记录版本外层篡改区分及恢复 | 3717.9135 ms | 4206.4663 ms | pass |
| V-03 outer tampering of artifact bytes and .zip.sha256 is outer-verify and restores cleanly | AC-01/03 记录字节/摘要文件外层篡改区分及恢复 | 3466.4892 ms | 3308.4232 ms | pass |
| V-03 inner missing, extra, wrong hash and wrong manifest identity fail inner-verify with synced outer | AC-01/03 同步外层缺/多/错哈希/错身份内层反例 | 3349.5166 ms | 3638.6827 ms | pass |
| V-03 inner entrypoint omission, case collision, reserved names and self-reference fail inner-verify | AC-01/03 入口遗漏/大小写冲突/保留名/自引用内层反例 | 3358.1709 ms | 4000.5173 ms | pass |
| V-03 inner directory entries terminate with named rules and do not trap budget | AC-01/03 目录条目正例通过、非法目录具名拒绝且无 Budget 陷阱（F-1 回归） | 2736.3914 ms | 2952.6924 ms | pass |
| V-03 inner CRC32 header mismatch with unchanged data and synced outer fails inner-verify | AC-01/03 数据不变仅 CRC 头损坏同步外层仍 inner-verify 拒绝（F-2 回归） | 2277.0556 ms | 2256.6206 ms | pass |
| V-03 inner non-ASCII and dir-vs-file case collisions fail inner-verify with synced outer | AC-01/03 非 ASCII 大小写冲突与目录/文件冲突 inner-verify 拒绝（F-3 回归） | 2237.4964 ms | 2305.6568 ms | pass |
| V-04 repeat output and overlapping InputDir/metadata are rejected without touching existing data | AC-03 旧输出与输入保护、目录重叠与空元数据诊断 | 3100.2307 ms | 2779.9753 ms | pass |
| V-04 injected compress, cleanup and commit-occupancy failures leave no partial candidate | AC-03 压缩/清理/提交占用三阶段故障隔离与重试 | 2940.9911 ms | 3145.7022 ms | pass |
| V-05 real A2R indexer, signed snapshot and AutoMan Core install, launch, receipt and corrupt-zip isolation | AC-04 真实索引器+签名+Core 双包安装启动回执与坏包隔离 | 3388.2285 ms | 3675.6263 ms | pass |

pending gates：T-06 聚焦终审复核上述修复与新提交（受影响 AC-01～AC-04 及测试纪律）；T-07 merge 合入、design/路线状态更新、报告与归档清理。首轮 F-1～F-3 复现输入与 Review 证据保留在 `docs/reviews/005-windows-payload-kit.md` 和 `D:/autostack/plan-artifacts/plan-005/review/`。

2026-12-24 · stage: review · review_scope: final · PLAN-005 r1 · outcome: pass · next: merge T-07。终审复核基于 `aaac2cc1e6af513b6577f645251d169ceb11cbdd`（base `083a00a`），独立终审者 `plan005-reviewer`（fresh context 独立子代理，未参与实现，同树只读、只写 Review 文档）。首轮 F-1～F-3 及非阻断项 NB-1～NB-3 全部确认关闭（含与 pinned Core `deps/auto.exe` 的正反例对照）；聚焦复核统一测试 22/22 pass（17 新增 + 5 既有，TAP `44549.405 ms`、wall `44588.988 ms`，占用等待 `157.918 s` 单列），全 17 个新用例在两次运行中的最大 TAP `duration_ms` 为 `5127.1872 ms`（≤10 s 门槛）。SD-01 与 `new_spec_components`/`supersedes_spec_components`/`touched_goals` 核对一致，0 阻断 finding。正式 Review：`docs/reviews/005-windows-payload-kit.md`（首次 `a9f0ce2`，聚焦复核 docs-only 提交 `a3af6698936f42cd30cc9d5d788a85bf37148d93`）。非阻断备注 NB-R2-1（仅包内手工构造 `payload/.auto-install.json/` 目录条目时本地复核与 Core 后续回执写入阶段的差异，打包器从不产目录条目）留档于 Review/Report。T-06 勾选，冻结代码供 merge T-07 合入。

2026-12-24 · stage: review · review_scope: final · PLAN-005 r1 · outcome: needs_fix（撤回前次 pass；F-4） · next: work 修复后复审 T-06。独立复审者随后按约定复测完整 Unicode 小写折叠（`review-r2/plan005-review-r2-20261224-164523/probe-unicode.mjs`, `probe-result.json`）：对同步外层摘要和清单的 ZIP 同时加入 `payload/İ.txt`（U+0130）与 `payload/i̇.txt`（`i`+U+0307），`-VerifyOnly` **exit 0** 返回 `verified:true`，而真实 A2R 索引器 + `publishIndex` 签发后 pinned Core `install alpha-app --yes` **exit 1**（`provider_failed: unsafe or duplicate ZIP path: payload/i̇.txt`）。.NET `ToLowerInvariant()` 对 U+0130 保留原字符（1 code unit），客户端 Rust `to_lowercase()` 完整折叠为 `i`+U+0307（2 code units），因此 `lower_path` 由 PowerShell 传入的方案不能保证与客户端一致。该反例违反 Plan §5.2 的“大小写冲突”与 AC-01/AC-03 的客户端一致性，阻断交付。按 non-pass 再次重开 T-02～T-06 并重算完成计数；T-01 与既有首轮/修复证据保留。并发合入到 `5e40d98` 的源代码与 plan 前次 `reviewed` 勾选被本次新证据撤回，不能宣称交付完成；合入后修复需在相同工作树继续、复审通过后重新验证并更新交付记录。复审者另报告其 r2 统一测试曾因未预建 `PACS_TEST_ROOT` 出现 3 个旧用例 ENOENT，预建后一次 21/22（V-03 outer 测试缺 `lower_path`），需由复审/修复方在空闲门禁后按真实提交重放并如实记录，不得引用前次 22/22 为新提交的证据。NB-R2-1 交易目录条目保留名边界仍按非阻断记录。

2026-12-24 · stage: work · PLAN-005 r1 · outcome: execution_done · next: review T-06（F-4 聚焦复核）。同一工作树 `D:/autostack/.wt/pacs-005/auto-pacs`、分支 `codex/plan-005-windows-payload-kit`，当前 HEAD `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`（整体基线 `083a00a`，经并发合入和 rebase 后的 reviewed 基线 `5e40d98`，再经 F-4 复审记录 `20861b5`）。F-4 修复提交 `d126d4b4bc7ee3bda8ba81ea958796285029ed3e` + 编译修正 `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`（第一次 `d126d4b` 的目录 `lowerPaths.push(name.clone().lower())` 被 A2R move-required 拒绝，改为先赋局部再克隆后通过），永久回归 `428fd2aa0319aa24cdbc1cd443c5a2c069d9286d`，规范 `25c97d38684247821f9510662cb248abd01d79ae`。T-02～T-05 重新完成并勾选，T-06、T-07 待 review/merge。工作树 `git status --porcelain` 为空，`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/pacs-005/auto-pacs` 返回 clean（0 reparse point；本次 `bash D:/autostack/wt-guard.sh` 因 bash 路径解析报找不到该脚本，使用同仓 PowerShell guard 并如实记录）。

实现修正：删除 PowerShell 计算并传入的 `lower_path`（输入、ZIP 目录、ZIP 文件三处）及 Auto 的 `check_lower_path`；`prepare_bundle` 与 `check_inner` 共用的路径折叠键改为在 Auto 内调用 `Str.lower()`（A2R Rust 运行时 `a2x_str_lower` → Rust `str::to_lowercase()`），不再信任外部输入，包含逐字符映射与长度展开（如 U+0130 → `i`+U+0307）。SD-01 §3.3 同步改为 Rust 完整小写语义。永久回归扩展 V-03：`İ.txt` + `i\u0307.txt` 文件对、`İdir/` + `i\u0307dir/` 目录对均 `inner-verify` 具名拒绝；新增 `V-03 Unicode full lowercase input collision is rejected before staging` 校验实际 InputDir 的两个冲突文件在 prepare 阶段被拒且不产生输出；目录正例加入 `payload/中文 目录/`。

显式预构建：在 `43ca357` 上运行 `node scripts/prepare-payload-tools.mjs --out D:/autostack/plan-artifacts/plan-005/prep-f4b`（`prep-f4` 的失败构建保留为编译失败证据，不用于测试），通过 residency 门禁等待后成功；外层 build wall `99,765.287 ms`，占用等待 `18,346.816 ms`（分别记录，不含在测试内），A2R proof 打包器/索引器均 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`；新打包器 SHA-256 `cf0503519f71c02173a61c464d6ab7713802bccfeeb4ee6c7d3e28ef35e529a8`，收据 SHA-256 `7fbd34c55650e381336c6e70609d07f76aa98b3b732843ff156f25f92b1d7a57`，Core 仍 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`。收据 `git_revision=43ca357…`。

验证（`43ca357`，测试体零编译）：统一命令 `node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs` → **23/23 pass**（18 新增 + 5 既有；0 fail/skip/cancel，TAP `duration_ms 56972.7767 ms`；外层 wall `57046.136 ms`，占用门禁等待 `1918.387 ms` 单列，`PACS_TEST_ROOT` 在树外预建）。18 个新增用例均有 `elapsed_ms`，最大 `7023.132 ms`（V-02 registry IDs），对应 TAP `duration_ms 7029.8127 ms`，全部 ≤10.000 s；F-4 相关：`V-03 inner non-ASCII and dir-vs-file...` elapsed `3401.371 ms` / TAP `3402.8161 ms`，新增 `V-03 Unicode full lowercase input collision...` elapsed `506.982 ms` / TAP `508.5349 ms`。逐例耗时与原始 TAP 在 `D:/autostack/plan-artifacts/plan-005/f4-tests/timings.jsonl`、`unified.tap`、`summary.json`；本轮此前复核者报告的 `V-03 outer` `missing lower_path` 失败在该次稳定工作树上重跑通过（当前实现已不使用该中间字段）。清理由各用例 `t.after` 内计入，不另虚构分项。

独立 F-4 反例重放：在修复后的 `prep-f4b` 上重跑复核者 `probe-unicode.mjs`（新 scratch `.../f4-tests/probe-unicode-f4`）→ `-VerifyOnly` **exit 1** `inner-verify: check-inner failed: duplicate or case-conflicting archive path: payload/i̇.txt`；真实 A2R 索引器 + `publishIndex` + Core `install catalog` exit 0，`install alpha-app --yes` 仍 exit 1 `provider_failed: unsafe or duplicate ZIP path: payload/i̇.txt`。两侧一致拒绝，F-4 关闭；本轮探针 wall `1512.9411 ms`，原始结果在 `.../f4-tests/probe-unicode-f4/probe-result.json`。历史 `prep-repair`、旧统一测试与旧评审计时不用于本提交。

2026-12-24 · stage: review · review_scope: final · PLAN-005 r1 · outcome: pass · next: merge T-07。独立终审者 `plan005-review-r3`（fresh context 独立子代理，未参与实现）绑定 `reviewed_commit` `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`、主计划 `dff5789` 给出 final pass；复审文档单独提交 `625165e73bf8e158e5a8a72ff47297e0e88f772b`（documentation-only，见 [Review](../../reviews/005-windows-payload-kit.md) 文首最新横幅与 r3 章节；旧 needs_fix/pass 历史保留但不生效）。独立证据：统一 `node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs` exit 0、**23/23 pass**（18 新增 + 5 既有；0 fail/cancel/skip；wall 52,648.553 ms，TAP 52,424.025 ms，占用等待 3,579.2 ms 单列；准备/构建 0 s，`prep-f4b` 哈希/proof 与 `43ca357` 收据一致化核验），18 个新用例最大 TAP 4,177.9951 ms（≤10.000 s，含 `t.after`）。F-4 独立重放（`review-r3/.../probe-unicode-f4/probe-result.json`）：修复后 `-VerifyOnly` exit 1 `inner-verify ... duplicate or case-conflicting archive path: payload/i̇.txt`，真实 signed index 的 Core `install catalog` exit 0 而 `install alpha-app --yes` exit 1 `provider_failed: unsafe or duplicate ZIP path: payload/i̇.txt`，两侧一致拒绝；单个 `İ.txt` 合法包打包/复核/真实 Core 安装 exit 0，伪造 `lower_path` 直接 `check-inner` 仍 `value:1` 拒绝。旧 V-03 outer `missing lower_path` 不再出现；NB-R2-1（仅手工目录条目占用保留名，非本工具产物）经复核仍为非阻断、未发现新阻断。SD-01 与 `new_spec_components`/`supersedes_spec_components`/`touched_goals` 一致，无 legacy `specs.json`；在此之前被错误合入到 `5e40d98` 的状态已因 F-4 撤回，仅在本轮 final pass 后进入 T-07 merge；同一工作树仍为 `D:/autostack/.wt/pacs-005/auto-pacs`、分支 `codex/plan-005-windows-payload-kit`。

2026-12-24 · stage: merge · PLAN-005 r1 · outcome: delivered / archived / cleaned · next: none（真实 AutoEdit 发行由 006 跟踪）。主检出 `main` 从 `34544bb` 将已审分支 `codex/plan-005-windows-payload-kit`（reviewed `43ca357`，回执 docs `625165e`）rebase 并 `--ff-only` 快进至 `e1268fa765e202a104d481542508bbad51726b99`；`git range-diff 5e40d98..625165e 34544bb..e1268fa` 六条均 `=`：`20861b5→a51ae45`、`d126d4b→ef048eb`、`428fd2a→91cd272`、`25c97d3→648064f`、`43ca357→22baa22`、`625165e→e1268fa`，代码/测试/规范树与 reviewed 提交零差异（跨版本树差仅 Plan/Review 文档）。归档/设计/路线/006 入站链接与本报告由 docs-only 提交 `b8f21820b997e3c7712769446e2552d75350f00d` 发布；评审结论仍以 `43ca357` 的 r3 final pass 为准，合并后的归档 Plan 位于 `docs/plans/archived/005-windows-payload-kit.md`，状态 `archived`，T-01～T-07 全完成。

清理（`cleaned`）：移除前 `wt-guard.ps1` 对工作树与 scratch 均 clean（0 reparse point），`git status --porcelain` 为空且 reviewed 提交已在 `main`。已移除工作树 `D:/autostack/.wt/pacs-005/auto-pacs`、已合入分支 `codex/plan-005-windows-payload-kit`、空群组目录 `D:/autostack/.wt/pacs-005`（`git worktree list` 仅剩 main）。树外 `D:/autostack/plan-artifacts/plan-005/` 在把 `handoff-006`（22 文件、517,556 字节）、`prep-f4b`（25 文件、23,229,761 字节）与 4 个 F-4 证据副本（range-diff、probe-result、unified.tap、timings.jsonl）移交到 `D:/autostack/plan-artifacts/plan-006/` 后删除（共 51 个文件，供 006 诊断/复用；scope 原样 1,166 文件、567 包括根的目录、200,014,635 逻辑字节被删，0 reparse point）；`plan-006` 所收副本不作 005 验收输入。无远端变更、无发布/签名/部署、无产品仓写入；真实 AutoEdit 仍由 [006](../006-auto-edit-pilot.md) 授权推进。保留历史 `needs_fix`、r2 `pass`、F-4 `needs_fix` 记录，最新有效结论 r3 `pass`。

## 10. 待澄清事项

T-01 由工具维护者确认 A2R 准备命令、现有归档工具在 Unicode 与隐藏资源上的行为，记录可复现组合后交 T-02。产品版本、远端和 tag 由产品维护者确认，006 在真实候选阶段提供。Auto Store 远端未就绪不阻塞本计划的隔离样本。
