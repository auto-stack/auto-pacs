# PLAN-007 AutoExplorer 首次发行与 AutoPacs 三应用共存验收 · 独立终审（T-09）

> **当前有效结论（F-01 修复后再审 r2，2026-12-25）**：`review_scope: final` · `verdict: pass` · `reviewed_commit: 59abcdfef664202aa56198863ab988591c1aefd1`。F-01 已关闭，AC-01～AC-06 通过，T-10 可进入 merge；详见文末「修复后再审（r2，当前有效结论）」。
>
> **首次终审历史结论（已被上列 r2 pass 取代）**：`review_scope: final` · `verdict: needs_fix` · `reviewed_commit: 2c308894cb0938ec4629fdf10baa17d2be003eb3`。当时 F-01 阻断 AC-03 / V-04 / T-05。以下至文末「修复后再审」前为首轮历史正文。

首次终审历史元数据（不适用于 r2）：

- `plan_id`: PLAN-007；`plan_revision`: 1；审查日期：2026-12-25。
- 审查者：独立子代理 `reviewer-007`，由 lead 委派；未参与本计划实现，以独立上下文在同一工作树复审。未使用、签发或打印正式私钥；未打标签、上传 Release、更新产品/目录数据、部署或修改任何树外证据。
- 范围：按 Plan §6–§7 核对 T-01～T-08 的验收证据与最终发行状态，并补办冻结提交上的定向 Node 回归和公开读回。只新增本 Review；没有修改实现、测试、产品源码或规范。本轮不是外部审计或安全认证。

## 冻结基线与依赖

| 项目 | 身份与核对 |
|---|---|
| 工作树 / 分支 | `D:/autostack/.wt/pacs-007/auto-pacs` / `codex/plan-007-auto-explorer-release` |
| 基线 / 候选 | 与 `origin/main` 的 merge-base 为 `1a849017be88a4b765ac1044baff3f43ff9cc5bc`；写入前 `HEAD` 和 `git rev-parse HEAD` 均为 `2c308894cb0938ec4629fdf10baa17d2be003eb3`（tree `fa0af844ae1f3db325f9cb7ce249c8be6d7a49c7`），其父为 `e257351f05b9cdf3f3f564219400babd5354c4cd`；写入前 `git status --porcelain` 为空 |
| Plan 与规范 | [PLAN-007 r1](../plans/archived/007-auto-explorer-release.md)。相对立项提交仅变更状态/勾选和 §9 执行记录（另含候选提交对 `current_step` 的更新）；§1–§7 的验收语义未变。`supersedes_spec_components: []`、`new_spec_components: []`、`touched_goals: []`；无 `docs/specs` 或 legacy `specs.json` 改动 |
| 受审差异 | `1a84901..2c30889` 共 5 个文件：两份 catalog 数据、`test/auto-explorer-release.ps1`、`test/support/auto-explorer-release-runner.mjs`、本 Plan。`e257351..2c30889` 只改 Plan §9/勾选与 Published 模式 runner |
| 依赖与工具 | 本轮 Node `v25.2.1`、PowerShell `7.6.11`；Core `D:/autostack/auto-man/target/debug/deps/auto.exe`，SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`。索引器在 `D:/autostack/plan-artifacts/plan-007/auto-pacs/t03/prep/build-indexer/pacs-indexer.exe` |
| 最终产品身份 | 产品工作树 `D:/autostack/.wt/pacs-007/auto-explorer` 的 `HEAD` 为 `cd90b282695e5cea5d544540b4aa812414375a75`，clean；`pac.at` 版本 `0.1.0`。远端 annotated tag `v0.1.0` 对象 `70321fad309f545edc3aa2b58b90617cde72f94e`，peeled commit 正是 `cd90b282…`；GitHub Release `497003628` 已发布（非 draft/prerelease），两个资产 uploaded：ZIP 22,081,493 B / `sha256:17f48e5b1cc19914de35900cd4350da4a5dbdc256b49b09e763b30ddcd44293e`，`.zip.sha256` 65 B |

## 验收与证据矩阵

| 任务 / 验收 | 已查记录与独立观测 | 判定 |
|---|---|---|
| T-01 / AC-01 基线、可重建入口 | 产品提交 `cd90b282…` 的 `tools/portable/build_portable.py` 存在并绑定显式 `AUTO_BIN`/`AUTO_UI_TOOL_BIN`、拒绝链接；`t03/build-portable-0.1.0.json` 记录 `source_dirty:false`、源提交 `cd90b282…`、版本 `0.1.0`、生成/编译命令、工具哈希与最终 EXE SHA-256 `f9791f8a510507ebb428ba97e4cbe52d3068a48759898a8b2341ceb5b9b34dd1`。历史 0.8.0 目标由 §9 纠错记录明确撤回；最终源核对一致 | 支持最终基线；历史 0.8.0 不得作为发行证据 |
| T-02 / V-01、AC-01 便携成品文件操作 | `t02/v01/final-flow-evidence.json`、`final-flow-run-2.log` 全部 35 项 OK；最终 EXE 与 `t03/auto-explorer-0.1.0.exe` 同为 58,644,992 B / `f979…`，ZIP 内 EXE 也为同一摘要。中文空格路径、真实 EXE 的创建、导航、复制、同名拒绝、改名、移动、双面板复制、无下载服务、重开后文件和读状态均有磁盘摘要或 MCP 状态；另有系统打开 Notepad 和 ACL 拒写保源证据。0.1.0 重建字节与已做实窗的旧构建相同，纠正只回退 `pac.at` 版本 | V-01 核心通过；物理右键为已披露边界，见下 |
| T-03 / V-02、AC-01 冻结制品 | `t03/candidate-0.1.0` 三件输出仍在；独立重算 ZIP SHA-256 为 `17f48e5b…`，22,081,493 B；ZIP 仅两文件条目，内层 `release-manifest.json` 为 app `auto-explorer` / version `0.1.0` / `source_revision cd90b282…` / EXE `f979…`。`VerifyOnly` 复验 exit 0；0.1.0 副本改 version/entrypoint 的具名拒绝记录可查；原 0.8.0 候选的入口/清单版本负例仍保留为历史证据 | 支持 |
| T-04 / V-03、AC-02 本地三应用共存 | 纠正后 `t04/evidence/local-2026-12-25T06-05-36-900Z-9512/result.json` 为 **PILOT PASS 250/250**、5 个场景、9 次 launcher 启动：两种全新顺序、seq 91→92 已有两包增装、损坏 Explorer ZIP、校验和有效但非 ZIP。记录含旧应用树/用户样例/launcher/回执不变、失败后无伪 inventory/active dir 和旧 launcher 仍可启动；本轮审阅断言源码与记录，未重跑整个 Local 驱动 | 支持（检查记录，非本轮重跑） |
| T-05 / V-04、AC-03 固定 fixture 与官网演练 | 0.1.0 纠正后的 `-Mode Baseline` 为 **18/18 PASS、11 个具名负例**；11 项官网对账回归与三包 fixture 复演（`reconciliation.json` SHA-256 `a43defc8…`，seq3、3 制品/3 产品、12 文件、stable/preview 字节相符）记录存在。**但冻结 HEAD 重放 Plan 指定的现行 Node 回归不是全绿：16/18，2 失败（F-01）** | **当前验证门禁未成立；阻断** |
| T-06 / AC-03–04 产品 Release、批准与签发 | 独立只读核对远端 tag/peeled commit 与 GitHub Release API，身份恰为 `v0.1.0` / `cd90b282…` / release `497003628`，ZIP 资产 size/digest 与冻结包一致；`catalog/approved-repositories.json` 含该仓库，`catalog/stable-candidate.json` 为 seq3，旧两条记录不变并新增 Explorer。以官方公钥独立验证 `t06/signed/index.json` 为 `official-20261223` 签名、seq3，payload SHA-256 `934cd2a6…`、文件 SHA-256 `27c80433…`；`assertReviewedReleaseTransition` 通过，旧记录逐字段相等，candidate 与签名载荷全等，Explorer 记录与 `artifact.json` 全字段相等。计划中 T-05 当时 11/11 的旧记录与当前失败不矛盾，但不能替代当前门禁 | 已发布集合支持；T-05 当前门禁见 F-01 |
| T-07 / V-05、AC-04 公开站点与读回 | 本轮 `publish-index.mjs verify` 公开 HTTPS exit 0，返回 seq3、payload `934cd2a6…` 及三个资产实际字节/摘要匹配（Explorer 22,081,493 B / `17f48e5b…`；旧两项不变）。独立 HTTP 读回 stable 3,409 B / SHA-256 `27c80433…`、preview 1,460 B / `64d2b4cd…`、首页与三个详情页均 200。重放 `t07/live-browser-check.py` exit 0：四页标题/绑定/命令/版本/摘要无缺失，`pageerrors: []`。`t06/deploy-website.log` 记录 active release `0663c740…`；服务器内部状态未独立登录复核，公开行为与日志一致 | 支持 |
| T-08 / V-06、AC-05 正式渠道安装与启动 | 快速通道 Published 驱动 `t08/published/published-2026-12-25T06-34-09-910Z-17376/result.json`：**PUBLISHED PASS 37/37**；仅有官方 trust 的新 profile，catalog/plan/install/inventory/receipt/manifest 三包全查，启动 AutoEdit（冷启动标记）、AutoScape（存活 4s）与 AutoExplorer（MCP `booted=true`）。已有两包 profile 增装 Explorer 的结果 pass，旧应用树/launcher/回执哈希不变。`t08/installed-v01` 为目标安装 EXE 副本（`f979…`）复做 35 项 V-01，并重开验证；`interactive-install-result.json` 记录真实 Windows PTY、原始命令参数、输入 drive/root/y，`exitstatus:0`，本轮只读执行 inventory 得 `auto-pacs` / `managed` / `0.1.0`。本轮未重跑整个 Published 驱动 | 支持（Published 为记录 + 本轮 inventory/落盘核对） |

### 本轮实际执行

1. 冻结 HEAD 的 Plan 指定回归：
   `PACS_AUTO_EXE=D:/autostack/auto-man/target/debug/deps/auto.exe node --test --test-reporter=tap test/release-baseline.test.mjs test/website-reconciliation.test.mjs`
   — **exit 1，tests 18 / pass 16 / fail 2 / skipped 0**，TAP `duration_ms 654.0519`。两项失败见 F-01。
2. `node scripts/publish-index.mjs verify --url https://pacs.auto-lang.cn/v1/stable/index.json --key-id official-20261223 --public-key catalog/official-public-key.pem` — exit 0，seq3，三个公开资产字节/摘要匹配。
3. 树外只读内存探针验证 `t06/live-before.json`（seq2）→ `t06/signed/index.json`（seq3）的官方签名与完整转换：旧记录 `deepStrictEqual`、candidate 等于签名载荷、Explorer 等于批准制品。
4. HTTP 读回 live stable/preview 与四页；重放 `t07/live-browser-check.py` — exit 0、无缺失、无 page error。
5. 独立查看 ZIP 两文件及内层 manifest、重算 exe/ZIP 哈希；核对 `git ls-remote`、GitHub Release API 与产品工作树；对 PY 交互安装 profile 只读核对 inventory 和 `.auto-install.json`。
6. 本轮未重跑：T-02 的 native GUI 流程、整个 T-04 Local 250 项、`t05` 的三包官网构建、完整 T-08 Published 驱动、部署或任何签发/上传；这些按上表记录和本轮公开/落盘检查判断。

## 阻断性发现

### F-01（阻断，严重度：高；AC-03 / V-04 / T-05 / AC-06）：冻结候选的 Plan 指定 Node 门禁仍有 2 项失败，测试期望仍锁定已过时的 seq2 两产品集合

- **位置**：[`test/release-baseline.test.mjs:105-111`](../../test/release-baseline.test.mjs#L105-L111) 直接读可变的 `catalog/stable-candidate.json`，断言 `current.sequence === baseline.sequence + 1`（在 `baseline` 是冻结 seq1 fixture 时即期望 2），并只接受新增 AutoEdit；[`test/website-reconciliation.test.mjs:178-186`](../../test/website-reconciliation.test.mjs#L178-L186) 同样读当前 catalog，却断言 seq2、2 个制品/产品且只有 AutoEdit 0.5.1 与 AutoScape 0.1.0。
- **违反的契约/不变量**：Plan §6 V-04 要求重放 `test/release-baseline.test.mjs` 与官网对账回归，AC-03 要求 V-04 通过，AC-06 的最终结论必须绑定候选提交并成立。T-05 的证据记录（`t05-release-baseline-test.log` 7/7、`t05/website-reconciliation-test.log` 11/11）在 T-06 更新正式候选之前取得；在冻结提交上，当前正式 catalog 已是 seq3 三产品，这两项“current official candidate”断言不再成立，且没有记录显示更新后重跑。
- **复现输入、期望/实际**：见上节命令。期望 exit 0、18/18、0 fail/skip；实际 exit 1、16/18、2 fail。具体是 `release-baseline.test.mjs:107` 期望 `2`、实际 `3`，以及 `website-reconciliation.test.mjs:181` 期望 `2`、实际 `3`。其余 16 项（包括完整保留旧记录、拒绝元数据修改、拒绝删旧/换摘要/偷加包/签发期漂移/不递增、按页 reconciliation 与 V-04 负例）通过。
- **影响**：最终发行集合和线上 seq3 不是本项所指的故障；但当前提交的 Plan 指定回归门禁为红，不能把 T-05 的历史 11/11 或 §9 的 `T-01～T-08 pass` 作为冻结提交的充分最终验收证据。故 AC-03 / AC-06 尚未满足，T-09 不能 pass、T-10 不能开始。
- **最小后续修复与重验**：
  1. 把“历史 seq2”断言与可变的正式 catalog 解耦：为旧的两产品场景使用冻结 seq2 fixture（例如已留存的 `t06/live-before.json` 的 payload 转为仓库 fixture）；把“current official candidate”测试更新为当前 seq3、3 个制品/3 个产品、含 AutoExplorer 0.1.0，并保留旧记录逐字段保留检查。不得削弱既有负例。
  2. 在新的候选提交重跑上述两条 Node 命令，要求 exit 0、无 fail/skip/cancel（当前集合为 18 项），保留与提交绑定的日志；无需更改产品源码、正式 catalog、Release 标签、签名或已部署站点。随后由独立复审绑定新提交重新签发结论。
  3. 如更新 §9，只追加新的 work/复审回执；不得把本 docs-only Review 提交当作实现修复。

## 非阻断边界、残余风险与未测项

- **物理右键未独立验证**：V-01 的行菜单通过可见的“更多操作”按钮打开，证据与脚本明确说明它派发同一个 `PaneItemCtx` handler；生成的 `on_context_menu` 到 iced `on_right_press` 桥接仅检查了代码，未在运行中注入物理右键并观察到菜单。真实菜单动作、MCP 状态和文件系统字节已成立；将“实际物理右键手势”保留为未测边界，建议在真实桌面补一次人工点击后再宣称已覆盖该手势。
- **原生启动强制 Vulkan**：T-02 及 T-08 的 Explorer 启动都显式设置 `WGPU_BACKEND=vulkan`（记录已声明未单独验证默认 backend）。Vulkan 下能启动并 `booted=true` 已证实；普通用户不设置该环境变量时默认后端的选择/启动仍是残余风险，留待 release report 注明和真实桌面抽查；本轮未把它当作额外阻断错误，也不声称默认后端已验收。
- **旧 0.8.0 候选已取代**：`t03/candidate-v1/auto-explorer-0.8.0-windows-x86_64-97f9cfa147ad.zip`（22,081,493 B / SHA-256 `6562c876…`）与其日志仍保留，但 §9 纠错记录已撤回；公开仓库没有 v0.8.0 tag，GitHub 仅 v0.1.0 Release，正式 catalog 只含 0.1.0，不得据旧候选建标签、上传或复核。
- **其他未测项**：没有第二个真实发行版本，因此未声称跨版本升级；T-04 Local、T-05 官网构建、完整 T-08 Published 驱动本轮仅审阅已记录输出，未重跑；本轮新增运行是定向 Node 回归、公开读回/浏览器、ZIP/哈希与只读 inventory。无外网部署服务器登录，active release 内部 ID 来自原日志而非本轮独立验证。

## 文档增量与下一步

- 文档增量仅有本 Review；Plan 保持 `status: executing`，不因本次复审修改 Plan、任务勾选、实现或证据。本 Review 将单独 docs-only 提交到同一分支，`reviewed_commit` 仍固定为 `2c308894cb0938ec4629fdf10baa17d2be003eb3`。
- **结论**：Verification outcome **needs_fix**。已发布 `v0.1.0` 的版本/源提交/tag/Release/ZIP 摘要、旧记录保留、seq3 签名与公开站点/安装证据均成立；但 F-01 的冻结提交回归失败阻断 final pass。预期下一步：修复测试隔离/期望、在新提交重跑并取得新证据，退回独立复审；在 AC-03/AC-06 闭合前不进入 merge T-10。

---

## 修复后再审（r2，当前有效结论）

### 结论与冻结基线

- `plan_id`: PLAN-007；`plan_revision`: 1；`review_scope`: **final**；`verdict`: **pass**；`reviewed_commit`: **`59abcdfef664202aa56198863ab988591c1aefd1`**（tree `f341e6351cd2dfb6097d090f11d24b044f84786b`）；审查日期：2026-12-25。
- 审查者：同一独立子代理 `reviewer-007`，由 lead 委派；未参与本计划实现，第二轮只读复核 F-01 修复并更新本 Review。未使用、签发或打印正式私钥；未修改实现、测试、产品/目录数据、Plan 或树外证据，未部署、打标签或上传 Release。
- 工作树 / 分支：`D:/autostack/.wt/pacs-007/auto-pacs` / `codex/plan-007-auto-explorer-release`，写入前 clean。新候选 `59abcdf…` 的父为修复提交 `70473d7c958ca5047e28a876449a01106debbbfa`，后者位于首轮 docs-only Review `b0fac0c…` 之上；被首轮审查的 `2c308894cb0938ec4629fdf10baa17d2be003eb3` 已确认是其祖先。
- 增量仅含：`70473d7` 修改 `test/release-baseline.test.mjs` 和 `test/website-reconciliation.test.mjs`（14 insertions / 6 deletions）；`59abcdf` 在 [PLAN-007 §9](../plans/archived/007-auto-explorer-release.md) 追加一条 F-01 修复/待复审记录；本 Review 文件在 `b0fac0c` 首次加入。`2c30889..HEAD` 对 `catalog`、`indexer`、`scripts`、`website` 无改动，且无产品源码/正式签发/Release/deployment 改动。Plan r1 的 §1–§7 语义及规范增量（空）不变。
- 首轮对最终发行身份和公开状态的独立结论继续有效且未被修复触碰：产品源 `cd90b282…`、annotated tag `v0.1.0`、公开 Release `497003628`、ZIP 22,081,493 B / SHA-256 `17f48e5b…`、seq3 签名索引/payload、旧两项逐字段保留、三包站点及已安装验收记录。本轮没有再下载全部资产、重跑 native GUI 或重新部署；这是测试修复复审，首轮已完成的公开读回和记录检查仍是本轮证据的一部分。

### F-01 关闭与独立重验

| 项目 | 本轮核对 |
|---|---|
| 旧失败点 | [`test/release-baseline.test.mjs:105-118`](../../test/release-baseline.test.mjs#L105-L118) 现在断言当前官方候选为 seq3，并新增 AutoExplorer 0.1.0、windows/x86_64、22,081,493 B 和 SHA-256 `17f48e5b…` 断言；同时保留冻结 seq1 baseline 保留检查、AutoEdit 逐字段深等和 3 个制品断言。[`test/website-reconciliation.test.mjs:178-186`](../../test/website-reconciliation.test.mjs#L178-L186) 现在断言 seq3、3 artifacts、3 products，并分别核对 AutoEdit 0.5.1、AutoExplorer 0.1.0、AutoScape 0.1.0 |
| 是否弱化既有检查 | 检查 `70473d7` 的实际 diff：仅更新这两项 “current official” 正例的期望并增加 AutoExplorer 身份断言，原有冻结旧快照、旧记录保留、删旧/改元数据/换摘要/偷加包/基线漂移/不递增等负例和其他回归全部保留，无跳过或删除 |
| 独立重跑 | 在冻结 HEAD 执行 `PACS_AUTO_EXE=D:/autostack/auto-man/target/debug/deps/auto.exe node --test --test-reporter=tap test/release-baseline.test.mjs test/website-reconciliation.test.mjs`：**exit 0，tests 18 / pass 18 / fail 0 / cancelled 0 / skipped 0 / todo 0**，TAP `duration_ms 898.3976`。此前两个 `3 !== 2` 失败均消失，其余 16 项仍通过 |
| 提交方记录 | 树外 `D:/autostack/plan-artifacts/plan-007/auto-pacs/t09-f01/node-targeted.tap` 存在，尾部同样为 18/18、0 fail/skip、`duration_ms 691.598`，与本次运行一致（耗时差异不改变结果） |
| 任务/验收 | **F-01 关闭**；AC-03 / V-04 / T-05 的当前门禁恢复成立，AC-06 可通过。无新增阻断 finding。Plan §9 的新 work 回执仅说明待独立复审，未替审查者宣称 pass |

### 残余风险与未测边界（非阻断）

- **R-01（低，维护性）**：两项 “current official candidate” 测试仍直接读取可变的 `catalog/stable-candidate.json` 并写死当前 seq3/三产品；以后新增下一正式序号时须同步更新，否则会再次变红。这是后续发行维护风险，不改变本轮冻结 seq3 上的 18/18 结果；首轮“可另建冻结的 seq2 fixture 以保留历史两产品场景”的改进可作为后续防回归加固，不要求重开 F-01 或重做已发布候选。
- **物理右键仍未独立验证**：T-02/T-08 的行菜单由可见“更多操作”按钮触发同一 `PaneItemCtx` handler；实际 `on_context_menu` 到 iced `on_right_press` 的桥接只做了代码检查，真实物理右键手势仍是未测边界，真实菜单动作与文件结果成立。
- **默认图形后端仍未验证**：原生 smoke 显式使用 `WGPU_BACKEND=vulkan`（T-02/T-08 均已披露），Vulkan 下已实起动并观察 MCP `booted=true`；普通用户不设环境变量时的默认 backend 启动留待真实桌面抽查和 release report 记录，本轮不宣称已覆盖。
- **旧 0.8.0 候选仍被排除**：`t03/candidate-v1` 的 0.8.0 文件保留作历史证据，但公开没有 v0.8.0 tag/Release，正式 catalog 只有 0.1.0；不得使用旧候选。未创建第二个真实发行版本，未声称跨版本升级；本轮未重跑 T-04 Local、官网构建或完整 T-08 Published 驱动、未登录部署服务器。

### 最终处置

- **修复后再审结论：`pass`。** 已发布 0.1.0 的身份、旧记录保留、seq3 签名/站点/安装证据保持有效；F-01 已在 `70473d7` 实证修复，并在冻结候选 `59abcdf…` 上独立重跑至 18/18。无未关闭阻断项，可进入 merge T-10；其归档、Plan 状态和报告由 merge 责任人按 AC-07 执行。
- 本次是 docs-only Review 更新，仅改变本文件；`reviewed_commit` 固定为 `59abcdfef664202aa56198863ab988591c1aefd1`，不应把本提交当作实现修复。
