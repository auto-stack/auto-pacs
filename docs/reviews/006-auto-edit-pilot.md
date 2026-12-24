# PLAN-006 AutoEdit 首次发行与 AutoScape 共存验收 · 独立终审（T-08）

> **当前结论（2026-12-25）**：`review_scope: final`，`verdict`: **needs_fix**，`reviewed_commit`: `f0a3ec6ca2915b13ce267c84719836d62b5019bf`。冻结提交上，计划指定的 Node 回归为 6/20 失败（阻断项 F-01）；另有基线记录字段保留检查缺口（阻断项 F-02）。因此 AC-03 / V-04 尚未成立。Plan 保持 `executing`、`current_step: 7`，T-08 不勾选，先退回同一工作树修复并复审，不合入。

- `plan_id`: PLAN-006
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **needs_fix**
- `reviewed_commit`: `f0a3ec6ca2915b13ce267c84719836d62b5019bf`
- 审查日期：2026-12-25
- 审查者：独立子代理 `reviewer-006`，由 lead 委派；未参与 PLAN-006 实现，以独立上下文在同一工作树复核。只写本 Review 和 Plan §9 的 review 回执，未改实现、测试、产品源码或规范，未合入、归档、清理、推送、打标签或部署。
- 范围限制：不是外部审计或安全认证；本机只读检查与树外复测。未读取或打印正式私钥。记录中的 V-01、Local、浏览器和部署证据均检查了实际文件；未重跑的项在正文标明。全部本轮新证据在树外 `D:/autostack/plan-artifacts/plan-006/reviewer-final/`。

## 冻结基线、依赖与文档增量

| 项目 | 身份与核对 |
|---|---|
| 权威 Plan | 本工作树的 [PLAN-006 r1](../plans/006-auto-edit-pilot.md)；批准语义基线是 `aca3b25b693ba21fff40e02cab3ffc4432966e5f` 上的 r1 §1–§7 与规范增量。相对该基线，本分支对 Plan 的改动只有状态/任务勾选、执行回执；§0–§8 的语义与验收文字未改 |
| 工作树 / 分支 | `D:/autostack/.wt/pacs-006/auto-pacs` / `codex/plan-006-auto-edit-pilot` |
| 基线 / 候选提交 | base 与 merge-base 均为 `aca3b25b693ba21fff40e02cab3ffc4432966e5f`；入口和写 Review 前 `git rev-parse HEAD` 均为 `f0a3ec6ca2915b13ce267c84719836d62b5019bf`，tree `450740224542a59ee70c1d781f72c47149fb0dd6`，`git status --porcelain` 为空 |
| 依赖 | `depends_on: [PLAN-004, PLAN-005]`，两项均已交付归档；按 Plan §5 使用其打包、官网与索引契约。产品依赖为 AutoEdit 发布 tag `v0.5.1` / 提交 `ed7b47844e54f8111a08115c3eebecad3ae11cf8` 与已发布的 AutoScape `0.1.0` |
| 本轮工具 | Node `v25.2.1`、PowerShell `7.6.11`；pinned AutoMan Core `D:/autostack/auto-man/target/debug/deps/auto.exe`，SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`；005 预构建索引器 `D:/autostack/plan-artifacts/plan-006/prep-from-005/build-indexer/pacs-indexer.exe`，SHA-256 `28099bbbda3001ceabe9a15108ce978c537943f549d24308ca3969b215bfad82`。公开证据另含该目录内的 packager（`cf050351…`） |
| 受审 Delta | 相对 base：`scripts/release-baseline.mjs`、测试 runner/PS1、基线/发布测试、发布转换接入及 `catalog` 中已授权 AutoEdit 记录/官方仓库，共 9 文件。无 `indexer/` 或 `docs/specs/` 改动 |
| 规范增量 | `supersedes_spec_components: []`、`new_spec_components: []`、`touched_goals: []`。没有新增 SD-* 或 legacy `specs.json`；交付是产品数据和发行证据，不改变 v1 索引、官网或客户端接口。对现有同身份固定摘要/完整集合规则仅增加执行侧拒绝，不是新规范面。Plan 承诺的 deployment 双产品说明与路线/报告更新仍属 merge T-09，不是本轮 work 缺口 |

依赖的正式发布身份本轮只读回读：GitHub Release `v0.5.1` 的 ZIP 资产 state `uploaded`、17,204,564 字节、SHA-256 `464b3f69…`；tag `v0.5.1` 的 peeled commit 为 `ed7b47844e54f8111a08115c3eebecad3ae11cf8`。官网 live stable 为 2,353 字节、SHA-256 `d24513e96ea58836d28e67a8ad0becf2281670234e6a551af4202fb7507ccef5`，用 `catalog/official-public-key.pem` 验签后 key `official-20261223`、sequence 2、payload SHA-256 `a7f784b799451a6b96ae20de4ce10b9d2ec0a07ef861daf80739d60ab1c1478d`、两项为 `auto-scape@0.1.0` 与 `auto-edit@0.5.1`。该回读与 T-06/T-07 记录一致。

## 验收与证据地图

| AC | 检查 | 实现/永久断言与已查证据 | 本轮独立观测 | 判定 |
|---|---|---|---|---|
| AC-01 | V-01、V-02 | [`test/auto-edit-pilot.ps1`](../../test/auto-edit-pilot.ps1) 的 Local/Published 入口、[`test/support/auto-edit-pilot-runner.mjs`](../../test/support/auto-edit-pilot-runner.mjs)；V-01 的 `t01/v01-mcp-probe.log`、`v01-replace-roundtrip.log`、`v01-draft-recovery.log`；V-02 的 `t03/input`、`t03/candidate/artifact.json`、`package.stdout.txt`、`verify-only.stdout.txt` | 检查了真实便携 EXE 的 MCP 流程：3 个标签、带 BOM 中文文件保存为 40 字节/`d072fb45…`、重启重开、外部修改保留磁盘并报 `target_changed`、强杀后草稿恢复并保存。ZIP 记录的 16 项字段与 catalog 逐字段相等，字节 17,204,564、SHA `464b3f69…`，`VerifyOnly` 记录 exit 0；本轮解压读出 `payload/auto-edit.exe` 为 42,833,408 字节、SHA `bf6751f5…`，与本轮 V-01 的便携 EXE 和包内 manifest 相同。另独立运行 `windows-payload.test.mjs`：17 项功能断言通过，1 项仅因本机并发占用触发 10 s 计时守卫（27,087.613 ms），见限制 NB-1；T-05 原记录 18/18 通过 | 证据支持；核心编辑流程来自便携 EXE（产物摘要与 ZIP 载荷相同），不是伪 CLI |
| AC-02 | V-03 | 同一 runner 的 `freshOrder`、`sequenceUpgrade`、`corruptSecond`；`t04/local-runs/local-2026-12-24T16-48-19-866Z-29064/result.json` 与 `t04/local-latest.log` | 阅读了被执行的断言：两套全新 profile 按两种安装顺序覆盖 catalog/plan/install/inventory、两个 launcher 实际运行、用户样本/重复安装不变、sequence 91→92 增装保留旧 AutoScape、损坏第二 ZIP 被拒绝且旧树/入口/回执不变。最终记录为 **PILOT PASS 139/139**；本轮未重跑完整 Local | 记录证据支持；真实运行 |
| AC-03 | V-04 | [`test/release-baseline.test.mjs`](../../test/release-baseline.test.mjs)、[`test/website-reconciliation.test.mjs`](../../test/website-reconciliation.test.mjs)、[`scripts/release-baseline.mjs`](../../scripts/release-baseline.mjs)、[`scripts/publish-index.mjs`](../../scripts/publish-index.mjs) | **指定 Node 回归 exit 1、14/20 通过、6/20 失败**（F-01）。另以 `-Mode Baseline` 对真实 T-06 seq1/seq2 复核得到 **BASELINE PASS** 6/6；该正例不能替代失败的反例测试。F-02 的树外反例显示旧记录字段可被改写而不被基线检查拒绝。 | **未成立，需修复并复审** |
| AC-04 | V-05 | `t06` 签发/构建/部署/部署回读、`t06/signed/index.json`、`t06/live-after/verify-live-index.log`；`t07/published-runs/…/result.json`（28/28）、`t07/browser-live-result.json`（20/20）与截图；本次 live 只读回读 | **在冻结 HEAD 重放 `-Mode Published`：exit 0、PUBLISHED PASS 28/28、wall 26,869.135 ms**。新建 profile 仅 official trust（无 fixture），真实公开索引安装 AutoEdit 0.5.1 与 AutoScape 0.1.0，inventory/回执/manifest/两个 launcher 均通过；live 索引/两详情/旧 preview 均 HTTP 200。浏览器 20/20 为已检查的 T-07 记录，本轮未重跑浏览器 | 公开入口实测支持；实际条目身份见上 |

### 本轮实际执行与测量

1. **目标 Node 套件（在冻结 HEAD）**：`node --test --test-reporter=tap test/release-baseline.test.mjs test/index-signature.test.mjs test/publish-index.test.mjs test/website-reconciliation.test.mjs`。环境 `PACS_INDEXER=…/prep-from-005/build-indexer/pacs-indexer.exe`、`PACS_TEST_ROOT=…/reviewer-final/test-root`。结果 exit **1**，TAP `tests 20 / pass 14 / fail 6 / cancelled 0 / skipped 0 / todo 0`，TAP `duration_ms 951.9084`，PowerShell wall `1,031.703 ms`；日志 `reviewer-final/node-targeted.tap`。具体失败见 F-01。
2. **005 payload 回归（在冻结 HEAD）**：`node --test --test-reporter=tap test/windows-payload.test.mjs`，`PACS_PAYLOAD_PREP`/`PACS_PACKAGER`/`PACS_INDEXER` 指 `prep-from-005`，独立 `PACS_TEST_ROOT` 与 Core 同上。exit **1**，`tests 18 / pass 17 / fail 1`，TAP `duration_ms 87,243.6949`。失败项为 V-03 目录条目用例：本机实际耗时 `27,087.613 ms`，超过测试自身 10 s 断言（子用例上限 20 s）；其余 17 个功能项全通过。运行后观察到其他代理的 `auto-ui-tool`/`auto run` 并发；未在安静占用门禁下执行，故不把这个计时失败当作代码 finding（NB-1）。日志 `reviewer-final/windows-payload.tap`。
3. **Published 真实路径（在冻结 HEAD）**：`pwsh -NoProfile -File test/auto-edit-pilot.ps1 -Mode Published -EvidenceDir …/reviewer-final/published`。exit **0**，`PUBLISHED PASS checks=28/28`，wall `26,869.135 ms`，结果 `…/published/published-2026-12-24T17-18-44-450Z-29536/result.json`。没有写正式候选/站点，只读取公开 URL、在独立根部安装并启动后清理进程。
4. **真实 seq1→seq2 基线检查**：`pwsh -NoProfile -File test/auto-edit-pilot.ps1 -Mode Baseline -Baseline t06/baseline/official-baseline-v1.signed.json -Candidate catalog/stable-candidate.json -SignedSnapshot t06/signed/index.json -PublicKey catalog/official-public-key.pem -KeyId official-20261223 -ReviewedArtifact t03/candidate/artifact.json -EvidenceDir …/reviewer-final/baseline-official`。exit **0**、`BASELINE PASS` **6/6**；结果 `…/baseline-official/baseline-2026-12-24T17-20-23-500Z-32052/result.json`。
5. **公开回读（只读）**：`curl.exe` 取得 live stable 2,353 字节、preview 1,460 字节与 `/packages/auto-edit/` 1,279 字节 HTTP 200；稳定 SHA、payload SHA、key/sequence/两项身份如上；preview SHA-256 `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`。GitHub Release API 与 `git ls-remote` 核对 tag/资产身份同上。
6. **检查了但本轮未重跑**：t01 的便携 MCP 三组实测；t04 Local `139/139`；t06 的官方签发、站点构建、部署与 post-deploy verify；t07 浏览器 `20/20` 与截图；005 组包 `-VerifyOnly`。均给出了文件/路径，属于可复用的记录证据，不冒称本轮新执行。

## 阻断性发现

### F-01（阻断，AC-03 / V-04 / T-05 完成声明）：冻结 HEAD 的计划指定 Node 回归有 6 项失败，T-05 的“20/20”证据早于正式候选更新

- **位置**：[`test/release-baseline.test.mjs#L11-L34`](../../test/release-baseline.test.mjs#L11-L34) 与 [`#L36-L77`](../../test/release-baseline.test.mjs#L36-L77)；[`test/website-reconciliation.test.mjs#L30-L33`](../../test/website-reconciliation.test.mjs#L30-L33)、[`#L109-L128`](../../test/website-reconciliation.test.mjs#L109-L128)、[`#L167-L173`](../../test/website-reconciliation.test.mjs#L167-L173)；[`scripts/release-baseline.mjs#L22-L24`](../../scripts/release-baseline.mjs#L22-L24)。
- **违反的契约**：Plan §7 AC-03 要求 V-04 通过；§8 T-05 以“前一受信快照与新集合的差集检查、对账和失败预演”为完成依据。AC-03 的验证不能只靠汇总数或旧证据，必须在最终提交上成立。T-05 的实现与 20/20 记录提交发生在 AutoEdit 正式候选（提交 `323dea1`）之前，之后未重跑；冻结 HEAD 上当前 `catalog/stable-candidate.json` 已是含 AutoEdit 的 sequence 2。
- **复现输入 / 步骤**：
  1. 用冻结提交 `f0a3ec6…` 的工作树；
  2. 设置 `PACS_INDEXER=…/prep-from-005/build-indexer/pacs-indexer.exe` 与一个存在的树外 `PACS_TEST_ROOT`；
  3. 运行上面的四项 `node --test --test-reporter=tap …`。
- **期望 / 实际**：
  - 期望 exit 0、20/20：现行 seq2 是已审核的正常基线，新增 AutoEdit 的测试应使用明确的旧快照输入，并同时覆盖真实的两产品官方候选。
  - 实际 exit 1、14/20；`scripts/release-baseline.mjs:22-23` 报 `duplicate artifact identity: auto-edit@0.5.1 (windows/x86_64)`。原因是 `baseline` 直接读当前 seq2 候选，其中已有 `auto-edit`；测试又从 `baseline.artifacts[0]` 克隆出同一个 `auto-edit` 并追加，故期望“新增”变成重复身份。受影响的 4 项为：`baseline transition accepts exact preservation plus the reviewed AutoEdit record`、`same-version replacement with a new digest or length is rejected in candidate and snapshot checks`、`an unreviewed extra artifact or a reviewed AutoEdit digest change is rejected`、`candidate and signed snapshot must agree and sequence must advance`。
  - 另两项 `valid signed single official snapshot yields one product and escaped multi-row markup` 与 `V-01 official single-product snapshot still yields exactly AutoScape in the CLI catalog` 断言 `1`，但当前 `officialCandidate` 有 2 个制品，实际 `2 !== 1`（[`#L109-L115`](../../test/website-reconciliation.test.mjs#L109-L115)、[`#L167-L172`](../../test/website-reconciliation.test.mjs#L167-L172)）。它们是仍把旧单产品候选当唯一正式样本的陈旧断言。
- **影响**：这是测试/证据的确定失败，不是签名、线上条目或发布内容失效；但 AC-03 的回归门禁实际为红，不能给 final pass。T-05 “完成：差集/保留检查、真实候选对账及失败预演”在当前提交不能以其旧的 20/20 作为当前通过证据。
- **最小后续检查**：
  1. 将这两个测试对“官方可变 catalog”的依赖与“旧单产品反例”解耦：release-baseline 用冻结且仅含 seq1 AutoScape 的输入；website 单产品断言使用明确的单产品 fixture，并另保留当前官方 seq2 两产品的真实断言。不得削弱旧记录保留或同版本换摘要的拒绝。
  2. 重跑上述四项 Node 命令，期望 exit 0、20/20、0 fail/skip/cancel；再在已确认的安静门禁下重跑 payload 18 项并保存与该修复提交绑定的日志（参见 NB-1）。
  3. 在新的候选提交上重写 T-05/T-06/T-07 受影响证据并交回复审；`reviewed_commit` 仍绑定旧提交，不能用旧 20/20 日志证明修复后的提交。

### F-02（阻断，AC-03 / Plan §5.2.2 “每项…内容未变”与 §5.2.3 “保留…AutoScape 身份、下载地址、摘要”）：基线保留只固定四元组和归档摘要，不固定旧记录的下载地址、入口等字段

- **位置**：[`scripts/release-baseline.mjs#L10-L31`](../../scripts/release-baseline.mjs#L10-L31) 只对 `matches.length` 和 `bytes`/`sha256` 断言；[`scripts/release-baseline.mjs#L64-L76`](../../scripts/release-baseline.mjs#L64-L76) 对基线身份直接 `continue`，只要求候选与签名快照两边一致；[`scripts/publish-index.mjs#L94-L101`](../../scripts/publish-index.mjs#L94-L101) 的生产转换守卫也使用同一较窄保留检查。
- **违反的契约 / 不变量**：Plan §5.2.2 要求按四元组核对上一受信快照每项在新候选和新快照“仍存在且内容未变”；§5.2.3 明确保留 AutoScape 的“身份、下载地址、摘要”，设计 §3 还写明保留原 URL、字节、摘要和主入口。旧记录是已审核记录，不允许仅因候选和签名载荷彼此复制了错误字段就同时通过。实际正式 seq1→seq2 的 AutoScape 记录是完整的：以官方公钥解出的 seq1 记录与当前 catalog 的 AutoScape 字段 `isDeepStrictEqual` 为 true；但代码守卫不会拒绝未来的字段篡改。
- **可复现的反例（树外只读探针，不写仓库/索引）**：
  1. 用官方公钥读取 `t06/baseline/official-baseline-v1.signed.json` 的 seq1 payload，读取当前 seq2 `candidate`；构造 `nextIndex = structuredClone(candidate)` 和当前已审 AutoEdit artifact。
  2. 同时把 `candidate` 与 `nextIndex` 中 `id="auto-scape"` 的记录改成例如 `title="Changed Title"`、`entrypoint="payload/other.exe"`、`url="…/v0.1.0/other.zip"`，其余四元组、`bytes`、`sha256` 不变。
  3. 调用 `assertReviewedReleaseTransition({previousIndex, candidate, nextIndex, reviewedArtifact})`。
- **期望 / 实际**：
  - 期望：具名拒绝基线记录的地址、入口或其它内容被改写，因为旧记录不是本次审核的新增 AutoEdit。
  - 实际：函数**不抛错、接受**（探针输出 `baseline_metadata_mutation=ACCEPTED`）。`candidateSorted`/`nextSorted` 只因两边同时变化仍相等；`baselineIds.has(artifactIdentity(record))` 直接 `continue`，没有比较旧记录的 URL/entrypoint/title/runtime 等字段。这样的记录若同时进入正式候选和签名快照，会把 AutoScape 的下载地址/入口改坏而保留相同身份和摘要；`checkReleaseAsset` 只看身份之外的地址格式并下载旧摘要，无法补上旧记录字段不变的检查。
- **最小后续检查**：
  1. 对上一受信快照的每条记录，在 `assertBaselineRetained`（或共享的完整保留比较）要求整个规范化记录对象相等，至少覆盖 `title`、`summary`、`repository_url`、`release_url`、`url`、`source_commit`、`archive`、`manifest_path`、`entrypoint`、`runtime_requirements`，而不仅是 `bytes`/`sha256`；候选与签名两侧仍要各自校验。
  2. 新增永久反例：只改旧 AutoScape 的 `entrypoint` 或 `url`（可以同时改候选与签名载荷）应被拒绝；保留当前真实 seq1→seq2 正例和“删除旧记录”反例，不削弱既有拒绝。

## 非阻断限制与已接受的证据边界

- **NB-1（本轮计时测量边界，不是第二次代码 finding）**：windows-payload 的唯一红项是 10 s 计时门禁，发生在其他代理多组 `auto-ui-tool`/`auto run` 运行期间；我没有在已确认的机器占用安静窗口启动这次 18 项回归。记录中的 T-05 同提交证据是 18/18、TAP `45,641.6542 ms`，且失败子用例历史为 `2,556 ms` 量级；本轮功能断言 17/17 通过。不得把本轮受争用的 27 s 结果当成证明实现变慢，也不得把旧 18/18 当成修复新提交所需的安静门禁。修复后的复审须检查占用后重跑并记录真实逐例耗时。
- **V-01 的 `smoke_portable.py` 陈旧 FAIL 是已记录的脚本限制**：该脚本期待已删除的 `bench_open_start/done` 与旧后端 EXE 名；它不属于 Plan V-01 的公开验收入口，V-01 以真实便携 EXE 的 MCP 编辑流程完成，上述日志给出保存、重开、冲突、草稿的实际字节/状态。未将旧脚本失败掩盖为通过，也不要求 work 修改产品旧脚本。
- **T-02 的“文档安全与资源”没有单独脚本**：Plan 未把它命名为独立公开命令；V-01 实际使用隔离的便携产物、带 BOM 中文多标签、外部修改和草稿恢复，并用产物/运行时核对记录证明资源。因此这是可接受的证据形式限制，不是缺少独立验收脚本的 finding。
- **Published 模式的运行断言以启动为主**：`runPublished` 对 AutoEdit 只检查 `Running with Iced backend` 与 `BENCH bench_ws_loaded` cold-start，对 AutoScape 只检查进程存活 4 s；没有在该模式直接复做编辑保存、外部冲突或重开。V-01 已对同一便携 EXE 做完整编辑验证，且本轮 Published 28/28 证明实际下载/安装的两包能启动。作为残余覆盖限制记录；不把未再次执行编辑器交互作为额外阻断项，但建议后续增加第二次启动/恢复的可断言检查。
- **未重跑项**：t04 Local 的完整 `139/139`、t01 MCP 三组、t07 浏览器 `20/20`、t06 部署与服务器 active release id `c36bf…` 均来自文件证据；本轮重新验证了公开 HTTP 字节/签名、真实 Published 安装启动路径、GitHub tag/release 身份和官方 Baseline 正例。没有访问/打印 `D:/autostack/keys`。

## 冻结文档增量与下一步

- 文档 delta 与规范增量一致：Plan 只增执行记录与状态，无 SD-*、无 `docs/specs`/legacy `specs.json` 改动；`catalog/approved-repositories.json` 增加官方仓库、`stable-candidate.json` 同步 seq2，是已授权发行数据而非规范新组件。`new_spec_components: []`、`supersedes_spec_components: []`、`touched_goals: []` 不构成误导。merge 时的双产品 deployment 示例、roadmap 和报告仍为 T-09 待办。
- 结论绑定 `reviewed_commit` `f0a3ec6…`，写入本 Review 和 Plan §9 review 回执的提交是**文档专用提交**，不改变实现候选哈希。Plan 保持 `status: executing`、`current_step: 7`；T-08 不勾选，T-09 不开始。
- **下一步（退回 work）**：在 `D:/autostack/.wt/pacs-006/auto-pacs` 修复 F-01、F-02 的测试隔离与完整基线记录保留检查；保留旧记录删除、同版本摘要错误、额外未审核记录等拒绝；提交新候选并以安静占用门禁重跑指定 Node 20 项及 payload 18 项，记录新提交的真实计数和耗时。不得以本 Review 的 docs-only 提交作为实现修复，不得在本轮改代码后直接合入。
- **再复审门**：lead 取得新的冻结提交与修复证据后重新委派 independent reviewer；只有 AC-01–AC-04 在新提交上都有可验证证据才可转 `reviewed`。通过后才由 merge 核实归档身份、同步 deployment/route/report 并按工作树守卫清理；本轮未合并、未归档。
