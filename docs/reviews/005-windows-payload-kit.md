# PLAN-005 Windows x64 用户级应用公共打包工具 · 独立终审（T-06）

> **最新有效结论（F-4 修复后终审 r3，2026-12-24）**：`review_scope: final`，`verdict`: **pass**，`reviewed_commit`: `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`。F-4 已关闭：输入与 ZIP 内层冲突键均由 Auto `Str.lower()`（打包器生成 Rust 的 `str::to_lowercase()`）计算，不再接收或需要 PowerShell 的 `ToLowerInvariant()`/`lower_path`。独立重放原 F-4 反例时，`-VerifyOnly` exit 1 报 `inner-verify` 且真实 Core `install` exit 1（两侧一致拒绝）；单个 `İ` 正例包通过复核并由真实 Core 正常安装，伪造 `lower_path` 不可绕过冲突检查。绑定 `43ca357…` 的统一测试 exit 0，23/23 pass（0 fail/cancel/skip/todo；TAP 52,424.025 ms，外层 wall 52,648.553 ms，门禁等待 3,579.2 ms 单列）；18 个新用例最大 TAP 4,177.9951 ms（≤10.000 s，含 `t.after`）。首轮 `needs_fix`、r2 `pass` 及 F-4 补充复核 `needs_fix` 均按历史保留、不再有效；本节为当前唯一有效结论，尚未合入，merge T-07 仍待执行。详见文末「F-4 修复后终审（r3）」。

- `plan_id`: PLAN-005
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **pass**
- `reviewed_commit`: `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`
- 审查日期：2026-12-24
- 审查者：独立子代理 `plan005-review-r3`（由 lead 委派，fresh context，未参与本计划实现或此前 r2/F-4 复核）。在同一个冻结实现树上只读检查代码、测试、规范并独立执行用例和树外反例探针；本复核限于本机源码、预构建工具与客户端 Core 行为，不是外部审计或安全认证。
- 边界遵守：按调用方明确约束，本复核只创建并单独提交本 Review 文件（documentation-only commit），未修改任何实现、测试、规范、AGENTS.md 或 Plan 文件，未合入、变基或归档，未触碰 `D:/autostack/auto-man`（仅只读引用）及其他仓源码。主检出 Plan 的 `status`/`stage: review` 回执由编排方在收到本结论后写入（与技能默认由 reviewer 改 §9 的做法不同，按 lead 冻结边界执行）。

## 冻结基线

| 项目 | 身份与核对结果 |
|---|---|
| 权威 Plan | 主检出 `D:/autostack/auto-pacs`（分支 `main`，HEAD `9e797ebbafcefd8ddc5566b455c63a38d1f6ea5d`），`docs/plans/005-windows-payload-kit.md`，文件 SHA-256 `6f36be5dcf0baad93683f21431a1928fb0aa13f708325c740449565a57476be0`，Git blob `0f2177f94313e4cbdc2b9c65b7352c357bfa1afd`；入口与退出核对均未变化 |
| 批准语义基线 | PLAN-005 r1，`status: execution_done`，`depends_on: [PLAN-001, PLAN-002]`（001、002 已归档于 `docs/plans/archived/001-...` 与 `002-...`）。已读 §5（含 5.1、5.2、规范增量表 SD-01）至 §10，含 §9 完整 `work` `execution_done` 交接回执 |
| 实现工作树 / 分支 | `D:/autostack/.wt/pacs-005/auto-pacs` / `codex/plan-005-windows-payload-kit` |
| 分支基线 / 实现提交 | 基线 `083a00ae90a44dce06c64bbb91573de2a02501b2`（merge-base 同为 `083a00a…`）；提交 `b1571fe5515b9f5cfc78e9ed6c8a4676c2c60c98`、`e3126df6af5f31149f0b1206497a5dea7801b980`、`234ff62b25810fb646fa1556d33d6b23a2ac872e`、`572424d0f8f5d7b099389123e3fbe670866ab8b1` |
| `reviewed_commit` 与冻结 | 入口 `git rev-parse HEAD` = `572424d0f8f5d7b099389123e3fbe670866ab8b1`；`git status --porcelain` 为空；`bash D:/autostack/wt-guard.sh D:/autostack/.wt/pacs-005/auto-pacs` 报告 clean（0 个 reparse point）。记录 verdict 前再次复核，三者结果完全一致 |
| 树内 Plan 副本说明 | 工作树内 `docs/plans/005-windows-payload-kit.md` 仍是基线 `status: drafting`、`current_step: 0` 的旧副本；按 AGENTS.md 进度登记在主检出的约定，本复核以主检出 r1 `execution_done` 文本为权威，未改动任何一处 Plan 文件 |
| 基线改动面 | 相对 `083a00a` 仅改动 9 个文件：新增 `packager/{pac,main,payload_rules}.at`、`scripts/package-windows.ps1`、`scripts/prepare-payload-tools.mjs`、`test/windows-payload.test.mjs`、`test/support/zip-codec.mjs`、`docs/specs/software/windows-payload.md`，以及更新 `README.md`。`indexer/`、`catalog/`、`docs/specs/software/official-release-index.md` 零改动 |

## 依赖与工具身份

- 只读参考仓：AutoMan `D:/autostack/auto-man` 当前 HEAD `ab21959abd065eac597d798bf482007734f76ced`（复核中只读引用其 Rust 源码）。
- 客户端 Core 可执行文件：`D:/autostack/auto-man/target/debug/deps/auto.exe`，版本 `auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`，SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`（本轮实测核对，与 Plan §9 及 `receipt.json` 一致）。
- A2R 编译器 `auto`（PATH 中）：`D:/autostack/auto-man/target/debug/auto.exe`，版本 `auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7-dirty`。它是 12-21 旧二进制，不能作为 Core 运行 Pacs 安装，但 `auto trans` 构建路径已实际产出 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0` 的证明。
- 工具链版本：`rustc 1.98.0 (88d9e12ae 2026-08-18)`，Node `v25.2.1`，PowerShell `7.6.11`。
- 本轮复用的显式预构建目录 `D:/autostack/plan-artifacts/plan-005/prep-final/`：`receipt.json` 的 `git_revision` 为 `572424d0f8f5d7b099389123e3fbe670866ab8b1`，`repo_root` 为权威工作树。本轮实测 SHA-256 与收据逐一相符：
  - `build-packager/pacs-packager.exe`：`00cd83e91d4b6e1527f319faaaa44c27d663bf779e60358cf4075f47be925c33`；`build-packager/a2r-proof.json` 为 `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`。
  - `build-indexer/pacs-indexer.exe`：`7332c39b81440c75a84a6a4423d83a783c84f58dd4336c109df010a9315d5898`；`build-indexer/a2r-proof.json` 同上。
  - 样本 `samples/AuroraNote.exe`：`0c86a039c645b6fe8e5ceb50735cb7a7a2553286ab9425860140a43dadc430c6`；`samples/QuartzPad.exe`：`f9e6603397ab053498e808649a79136986332aea4cb6a393955b7b760f4c2e0c`。
  - 本轮未重跑 `prepare-payload-tools.mjs`（按任务允许在核验哈希与收据绑定后复用既有预构建），也从未把它或其产物放进任何检出目录内。所有探针脚本、日志、ZIP 反例与临时输入均在 `D:/autostack/plan-artifacts/plan-005/review/` 树外目录；结束后对该目录运行 `wt-guard.sh` 也确认 0 个 reparse point（测试用 junction 已用 `[System.IO.Directory]::Delete($link, $false)` 仅删除链接本身并验证目标完好）。

## 验收与证据地图

| AC | 对应检查 | 实现与永久断言位置 | 本轮独立核验与观测 | 本轮判定 |
|---|---|---|---|---|
| AC-01 | V-01、V-03 | `scripts/package-windows.ps1#L101-L210`、`#L299-L328`；`packager/payload_rules.at#L574-L663`、`#L714-L914`；`test/windows-payload.test.mjs#L106-L163`、`#L200-L249`、`#L428-L582` | 统一测试 18/18 通过（含 V-01、V-03 全部用例）；独立 JS 解析器逐文件核对哈希/字节/16 字段顺序/URL/入口/只读哈希。但独立反例发现 `dirs` 循环死循环 `trap:Budget`（F-1）、CRC32 损坏与 `Ä`/`ä` 大小写冲突在同步外层后返回 `verified: true` 却被真实 Core 拒绝（F-2、F-3） | 部分通过，未满足 AC-01 完整复核目标（见 F-1、F-2、F-3） |
| AC-02 | V-02 | `packager/payload_rules.at#L134-L265`、`#L412-L550`；`scripts/package-windows.ps1#L213-L262`；`test/windows-payload.test.mjs#L252-L425` | V-02 6 个用例全部通过；另独立探测 semver `1.0.0-0`/`1.0.0+build.1`/`1.0.0-alpha-beta` 及构建元数据前导零正例、9 类非法 semver/tag 反例、非对象 approvals（数组/null/字符串/数字）、缺 `name`/空 `name`/运行时大小写错误均按预期接受或退出 1 拒绝且不留 `$out`。系统安装器 AutoInput、无远端 Auto Store、白名单下载前拒绝均已证明。边界注记见 NB-1、NB-2 | 通过（正常及常规反例范围；附非阻断边界项） |
| AC-03 | V-03、V-04 | `scripts/package-windows.ps1#L260-L375`；`test/windows-payload.test.mjs#L443-L486`、`#L585-L670` | V-04 全部通过；独立复验重名输出保护、`-VerifyOnly` 拒绝多余文件/隐藏文件/空子目录/缺失 `.sha256`。但 F-1 使合法目录条目报无字段/路径的 `trap:Budget`（不符 §5.2 指明具体字段或路径及 SD-01 §6 目录条目检查）；F-2/F-3 使部分包内不一致未被 `-VerifyOnly` 拒绝 | 部分通过（失败清理/旧件保护达标；F-1 诊断与 F-2/F-3 漏检待修） |
| AC-04 | V-05（并扩测） | `test/windows-payload.test.mjs#L673-L833`；`packager/payload_rules.at#L552-L571`、`#L665-L704` | V-05 通过：真实 A2R 索引器 + `publishIndex` + 测试钥签名 + pinned Core `deps/auto.exe` 双包安装/启动器/回执/重开/坏 B 不伤 A 全部实测成功。本轮另扩展真实索引器+签名+Core 链路验证 `1.0.0+build.1`、`1.0.0-0`、含 `+` 的 tag 与 emoji 摘要（E1 全部 exit 0）。工具自身对 `catalog/` 和 `approved-repositories.json` 无写入、无网络调用 | V-05 范围通过（F-1～F-3 属本地复核层与客户端差异，不影响 V-05 既有结论） |

### AC-01 / AC-03 代码与断言核对要点

- 公开命令与参数：`scripts/package-windows.ps1#L1-L10` 定义 `-InputDir`（可选，仅打包必填）、`-Metadata`、`-OutputDir`（Mandatory）、`-VerifyOnly`、`-ProductsFile`、`-ApprovalsFile`、`-Packager`。默认读取 `$repoRoot/catalog/products.json` 和 `approved-repositories.json`，`-Packager` 缺省取 `$env:PACS_PACKAGER`，缺失时在第 213–215 行以 `preparation: prepared A2R pacs-packager.exe is required...` 退出 1（本轮实测一致）。`-VerifyOnly` 路径（第 225–244 行）把元数据/登记/白名单复制到系统临时目录 `pacs-verify-<guid>` 工作目录中再调 `Assert-BundleValid`，不读取 `InputDir`、不改 `$OutputDir`/元数据，finally 清理临时目录后 `exit 0`。本轮用预构建 `AuroraNote.exe` 作入口（旁边放触发标记资源），`-VerifyOnly` 在不传 `-InputDir` 和传不存在 `-InputDir` 时均 exit 0，stdout 仅有 `{"verified":true,...}`，不含 `AURORA_RUN_MARKER` 或资源标记，输出/输入哈希和 ZIP mtime 不变，外部 cwd 无新文件，系统临时目录无 `pacs-verify-*` 泄漏。
- 输入文件与路径：`Get-InputFiles`（第 78–99 行）用 `EnumerateFileSystemEntries` 栈遍历全部目录项（含隐藏项，独立探测把文件设为 Windows `Hidden` 属性也进入清单和 ZIP），对文件/目录 ReparsePoint 直接拒绝且不跟随，对 `InputDir` 根重解析点也在第 249–252 行拒绝。本轮在树外 scratch 创建 junction 指向另一 scratch 目录：打包 exit 1，报错 `input-files: reparse point is not allowed in input: ...`，未生成 `$out`，目标文件哈希不变；`InputDir` 本身为 junction 时也以 `input: InputDir must not be a reparse point: ...` 拒绝。链接本身安全移除后目标仍完好。
- Auto 校验层（`payload_rules.at`）：`is_id`（第 49–71 行，1–100 字符、小写字母数字非空短横线分段）与客户端 `index.rs#L293-L302` 的 `is_id` 一致；`valid_segment`/`valid_rel_path`（第 73–127 行）拒绝空段、末尾 `.`/空格、C0/C1/DEL 控制字符、`\ : " < > | ? * /` 和设备名（含 `¹²³`），与客户端 `index.rs#L310-L329` `valid_path` 一致。保留名仅限制 `payload/` 根下的 `.auto-install.json`/`.auto-launch-target`（第 129–132 行），与客户端 `archive.rs#L214-L219` 行为及 SD-01 §3.3 一致。`entrypoint` 拒绝 `\`、前导 `/`、`payload/` 前缀、非 `.exe` 基名（长度 ≤4 拒绝，亦与 Rust `Path::extension()` 对 `.exe` 无扩展名的处理一致）和清单路径冲突，并在 `prepare_bundle` 第 615 行要求精确大小写匹配枚举文件。
- 清单与记录：`prepare_bundle` 生成 `{"app","version","source_revision","files":[...]}`，文件按 `std.text.compare` 路径升序稳定排序，不含清单自身，限制输入文件数 +1 ≤ 10,000、展开含清单 ≤4 GiB、清单 ≤4 MiB；`build_record` 输出固定顺序 16 字段 v1 对象，`zip`/`windows`/`x86_64` 与 `payload/` 前缀齐全，`bytes`/`sha256` 取最终 ZIP 实际字节（ZIP 生成后不再重压缩，直接 `Directory.Move` 同卷移交）。
- 永久测试 oracle 强度：V-01 的 `assertCandidateMatchesInput`（`test/windows-payload.test.mjs#L106-L163`）使用独立 JS ZIP 解析器 `readZipEntries` 解压条目，核对目录恰 3 文件、16 字段及顺序、URL 公式、清单与全部非清单条目双向集合/字节/SHA-256、清单排序、与 InputDir 逐字节一致、`.zip.sha256` 格式，并对输出/输入/元数据做复核前后哈希快照。V-03 外层 4 类篡改确认写入后断言 `outer-verify` 且 `notMatch(/inner-verify/)`、恢复后通过；内层 9 类反例通过 `replaceBundleZip` 同步外层摘要（首组还逐次断言 `artifact.sha256 == sha256(实际ZIP)` 和 `.zip.sha256`），断言 `inner-verify` 及具体原因。V-04 验证旧输出与输入哈希不变、故障后无半套输出、清理残留路径可定位并清理、新输出重试通过。未发现用汇总断言掩盖缺项的弱 oracle；下列 F-1～F-3 属于永久用例未覆盖的输入类别（目录条目、CRC 头字段、非 ASCII 大小写折叠）漏检，而非测试假阳性。

### AC-02 额外独立探测结果（均调用真实 `package-windows.ps1`）

- semver 正例：`1.0.0-0`、`1.0.0+build.1`、`1.0.0-alpha-beta`、`1.0.0+01`（构建标识前导零按 semver 允许）、`1.0.0-alpha.1+build.2-3`、`0.0.0` 全部打包并 `-VerifyOnly` 通过；上述 `1.0.0+build.1` 与 `1.0.0-0` 还进一步通过真实 A2R 索引器、`publishIndex` 签名下载和 Core `install catalog`/`install --yes`/`inventory`（exit 均 0）。
- semver 反例：`1.0.0-`、`1.0.0+`、`1.0.0-alpha..1`、`1.0.0+build..1`、`1.0.0-01`、`1.0.0+build+2`、`1.0.0.0`、`v1.0.0`、`1.0.0-α` 均 exit 1，`prepare failed: version is not a valid semantic version: <值>`，不创建 `$out`。
- tag：合法 `v1.0.0-rc.1+meta_2` 通过；`""`、`.`、`..`、`a/b`、`a b`、`tag~1`、`tag^1`、`tag:1`、`tag\1` 均 exit 1 报 `invalid release tag`（与 `publish-index.mjs#L13,#L20` `safeComponent` 规则一致）。`repository_url` 尾斜杠拒绝；`.git` 后缀与 `checkedAssetUrl` 正则同样兼容（接受）。
- 运行时：`id` 限 `windows-webview2`/`windows-vc-runtime-x64` 且大小写敏感，`name` 非空（中文自定义 name 可用），缺 `name`、重复 `id`、非数组 `runtime_requirements` 均具名拒绝；客户端 `windows.rs#L191-L206` 只按 `id` 检查运行时存在性、按 `name` 打印提示，因此非空 `name` 与客户端兼容。
- approvals / 元数据形状：approvals 为数组、`null`、字符串、数字时均 exit 1（`metadata, products, and approvals must be JSON objects`）；`{"alpha-app": 123}` 报 `field must be a string: alpha-app`；匹配的字符串白名单值接受。元数据为 JSON 数组或非法 JSON 语法均 exit 1、不生成输出目录。
- 直接调用打包器子命令 `prepare`（SD-01 §7 公开接口）传入 `CON.txt`、`foo.`、`foo `、`sub/aux`、`a:b.txt`、`.auto-install.json`、`RESOURCES/release-manifest.json` 均输出对应 `invalid relative file path` / `reserved file name` / `collides with generated release manifest` 诊断和 `value:1`（A2R 进程退出码为 0，PowerShell `Invoke-Packager` 正确拒绝非 `value:0` 输出并转为 exit 1）。另用 `\\?\` 扩展长度路径在磁盘上真实造出尾点文件 `traildot.` 时，打包以 exit 1 失败、无输出目录（诊断细节见 NB-3）。

### AC-04 之外的记录兼容与零副作用核对

- `artifact.json` 的 16 字段、字段顺序和类型与 `catalog/stable-candidate.json` 及索引 v1 规范一致；`url` 文件名仅含 `[a-z0-9-]`、`+`/`-`/`.` 等 semver 字符与 hex，均落在 `publish-index.mjs` `safeComponent` 允许集内。`package-windows.ps1` 源码全文检索无 `Invoke-WebRequest`/`Invoke-RestMethod`/`HttpClient`/`WebClient`/`curl` 或 socket 调用，只做本地文件、哈希流与 `System.IO.Compression` ZIP 操作和调用本地 `pacs-packager.exe`。
- 本轮所有打包、复核、反例和统一测试执行前后，工作树 4 个正式目录文件哈希均保持不变：`products.json` `42bd0642…`、`approved-repositories.json` `19130586…`、`stable-candidate.json` `b0b81d62…`、`stable-trust.json` `bbade848…`；工作树 `git status` 在写入本 Review 前始终为空。
- 路径特殊字符：在含 `sp ace & 'quote' (括号) 中文` 的目录下用带 `'`/`&`/空格/中文的文件名作为 `-Metadata`，并把 `pacs-packager.exe` 复制到含空格与 `'`/`&` 的子目录用 `-Packager` 指定，摘要含单双引号、emoji 与非 ASCII：打包与 `-VerifyOnly` 均 exit 0，`artifact.json.summary` 与输入逐字相等。PowerShell 全程使用 `-LiteralPath`、`Join-Path` 和 `@Arguments` 数组调用，无字符串 `Invoke-Expression` 拼接风险。

## 本轮实测计时

### 机器占用检查与有界等待（不计入测试执行时长）

按 `test-discipline.md` 在统一测试前检查全机编译/测试进程（`Get-CimInstance Win32_Process` 过滤 `rustc`/`cargo`/`cargo-nextest`/`nextest`/`link.exe` 及 `auto.exe` 构建/trans 子进程）：

- 本轮探针阶段无重型构建（只运行已构建的 `.exe` 和 pwsh 子进程）。
- 16:12:13 准备启动统一测试时，检测到其他代理活跃任务：`D:\autostack\auto-lang` 的 `cargo.exe t all`（PID 15104/8692）、`cargo nextest list -p auto-api-gen`（PID 22048/33808/22772）及 `rustc --crate-name auto_api_gen`（PID 4844，父 PID 39356 `cargo test --no-run`），16:13:16 峰值 16 个相关进程；随后又有 `D:\autostack\.worktree-plan-067` 的 `cargo test --lib`（PID 31828/21200，编译 `auto_scape`）和 `cargo test --test autoscape_windows_browser_mvp`、`auto.exe rust src/main.at` 等交错出现。
- 全程以 ≤60 s 的间隔有界采样（45 s、30 s、20 s 间隔并记录时间戳和进程列表到 `D:/autostack/plan-artifacts/plan-005/review/occupancy-wait.log` 与 `occupancy-gate.log`），未启动任何 `cargo`/`rustc`/`auto trans` 构建，未干预其他代理进程。16:18:54.293Z 采样 `count=0`，立即二次复核 08:18:55.409Z `count=0` 后才启动统一测试。
- 占用等待跨度（16:12:13 首次检出占用 → 16:18:54 首次确认空闲）约 **401 s**（含进程查询开销），与测试 wall time 分开记录。统一运行结束后，额外尝试为可选单模块复跑等待空闲（16:19:31–16:23:54），但其他代理持续执行 `cargo build --release --bin auto-scape`（PID 31804/33252，非本轮启动）和 `rustc auto_scape` 而始终未获空闲窗口，因此**主动取消了这两个可选的独立模块复跑，未在繁忙机器上强跑**；模块计时表中对应行如实标注 `NOT_RUN`，并单列实现阶段同提交模块计时作为“复用既有证据”。

### 统一测试命令、环境、结果与模块计时

实际执行命令（工作目录 `D:/autostack/.wt/pacs-005/auto-pacs`）：

```text
node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs
```

环境变量（Windows 风格正斜线路径）：

```text
PACS_PAYLOAD_PREP=D:/autostack/plan-artifacts/plan-005/prep-final
PACS_INDEXER=D:/autostack/plan-artifacts/plan-005/prep-final/build-indexer/pacs-indexer.exe
PACS_PACKAGER=D:/autostack/plan-artifacts/plan-005/prep-final/build-packager/pacs-packager.exe
PACS_CORE_BIN=D:/autostack/auto-man/target/debug/deps/auto.exe
PACS_TEST_ROOT=D:/autostack/plan-artifacts/plan-005/review/test-tmp
PACS_TIMINGS_FILE=D:/autostack/plan-artifacts/plan-005/review/timings-unified.jsonl
```

- 结果：**exit code 0**；TAP 汇总 `tests 18`、`pass 18`、`fail 0`、`cancelled 0`、`skipped 0`、`todo 0`，18 个执行、0 个排除（其中 5 个为既有用例，13 个为本计划新增用例）。开始 `2026-12-24T08:18:55.443Z`、结束 `08:19:31.497Z`，外层进程 wall `36,051.929 ms`（`36.051929 s`），Node TAP 汇总 `duration_ms 36000.4007`。日志保存在树外 `D:/autostack/plan-artifacts/plan-005/review/unified.tap`。

| 测试模块 / 实际范围 | 结果与执行/排除计数 | 准备/构建 | 发现 | 测试执行 | 清理 | 总 wall time |
|---|---|---|---|---|---|---|
| 显式预构建 `node scripts/prepare-payload-tools.mjs --out .../prep-final`（既有预构建复用） | 本轮未重跑；复用产物 SHA-256 与 `receipt.json`、A2R proof、`git_revision=572424d` 全部核对一致 | 本轮 `0 s`（未执行构建；工具链为 debug `rustc` + `/STACK:16777216`） | 不适用 | 不适用 | 不适用（树外目录） | 本轮 `0 s`；实现阶段原构建 wall 103.124 s 属复用既有记录，非本轮实测 |
| 统一合并运行：`index-signature.test.mjs` + `publish-index.test.mjs` + `windows-payload.test.mjs`（本轮新跑） | 18/18 pass（18 执行 0 排除、0 fail/skip/cancel/todo） | `0 s`（测试内零构建） | 未单列（Node runner 内部合并且 3 个测试文件并行） | Node TAP `duration_ms 36000.4007 ms`（含并行子进程总窗口） | 各用例 `t.after` 清理在子用例 `duration_ms` 内完成，未按模块单列 | 外层 wall `36,051.929 ms`（TAP `36000.4007 ms`） |
| 可选独立模块复跑：`index-signature.test.mjs` + `publish-index.test.mjs`（`node --test ...` 未启动） | `NOT_RUN`（0 执行；其他代理持续 release 构建，未在繁忙时强跑） | — | 未观测（未启动） | 未观测（未启动） | 未观测（未启动） | 未执行；等待约 4 m 23 s 后取消。复用实现阶段既有证据：5/5 pass，Node `396.2778 ms`，wall `434.262 ms`（PLAN-005 §9，`572424d`） |
| 可选独立模块复跑：`windows-payload.test.mjs`（未启动） | `NOT_RUN`（0 执行；同上） | — | 未观测（未启动） | 未观测（未启动） | 未观测（未启动） | 未执行。复用实现阶段既有证据：13/13 pass，Node `34,939.404 ms`，wall `34,978.336 ms`（PLAN-005 §9，`572424d`） |

注：统一运行中 3 个文件并行执行，各用例 `duration_ms` 相互重叠，故不对单用例求和充当模块时长；也不把统一总时长拆成虚构的各模块时长。辅助探针运行开销（树外脚本，非永久测试用例）：`probes-1.mjs` 完整 A/B/C 段多次运行，其中一次含全部 A/B/C 并进入 D 的完整日志运行 Bash wall 为 `60.277 s`（含约 50 个 pwsh 子进程调用），`probes-2.mjs` 最后一次完整成功运行 wall 为 `14.956 s`（含 D 组 14 项与 E 组 5 项端到端 Core/索引器检查）。

### 逐用例耗时与 ≤10.000 s 门槛（统一运行实测）

说明：Node TAP 的每个子用例 `duration_ms` 覆盖用例入口到子测试结束（含 setup、子进程、断言和 `t.after` 清理）；表内另列 `testCase` 包装器内部 `performance.now()` 差值（仅到断言结束、不含 `t.after` 临时目录清理，见 `test/windows-payload.test.mjs#L46-L55`），两者之差实测为 `2.323` 至 `9.370 ms`，即 `t.after` 清理开销量级为几毫秒。两项数值均精确列出，未用均值或四舍五入隐藏超时；13 个新增用例全部远低于 `10.000 s`（`10,000 ms`）门槛。

| 用例名称（统一 TAP `ok 1`～`ok 18`） | 类别 | TAP `duration_ms`（含 `t.after` 清理） | 用例体内部 `elapsed_ms`（不含 `t.after`） | 结果 / ≤10 s 判定 |
|---|---|---|---|---|
| signing reproduces the golden envelope and verifies the exact payload bytes | 既有 | 6.4142 ms | 未另测（非 `testCase` 包装） | pass（非新增义务） |
| payload changes, unknown keys, and noncanonical encodings are rejected | 既有 | 0.9560 ms | 未另测（非 `testCase` 包装） | pass（非新增义务） |
| A2R creates a reproducible signed snapshot and the reader verifies its artifact | 既有 | 114.6248 ms | 未另测（非 `testCase` 包装） | pass（非新增义务） |
| the Auto generator rejects duplicate and unapproved records before network access | 既有 | 61.6236 ms | 未另测（非 `testCase` 包装） | pass（非新增义务） |
| failed download and conflicting sequence retain the last signed snapshot | 既有 | 157.1253 ms | 未另测（非 `testCase` 包装） | pass（非新增义务） |
| V-01 two products package with hidden/unicode resources and VerifyOnly is read-only | V-01（新增） | 2868.7320 ms | 2864.619 ms | pass（≤10 s） |
| V-02 registry IDs, duplicate IDs, delivery and system-installer rejections name fields | V-02（新增） | 3049.3575 ms | 3044.654 ms | pass（≤10 s） |
| V-02 metadata version, commit, summary and title mutations are named | V-02（新增） | 2697.4674 ms | 2695.653 ms | pass（≤10 s） |
| V-02 entrypoint, runtime, URL, tag and approved-repository conflicts are named | V-02（新增） | 4463.0523 ms | 4460.727 ms | pass（≤10 s） |
| V-02 approved repository conflict uses default approvals and is rejected before staging | V-02（新增） | 420.6471 ms | 419.677 ms | pass（≤10 s） |
| V-02 unapproved local candidate passes indexer gate only after test whitelist, before any download | V-02（新增） | 703.0827 ms | 700.835 ms | pass（≤10 s） |
| V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly | V-03（新增） | 3558.7893 ms | 3556.449 ms | pass（≤10 s） |
| V-03 outer tampering of artifact bytes and .zip.sha256 is outer-verify and restores cleanly | V-03（新增） | 2985.2216 ms | 2983.213 ms | pass（≤10 s） |
| V-03 inner missing, extra, wrong hash and wrong manifest identity fail inner-verify with synced outer | V-03（新增） | 3283.8921 ms | 3282.142 ms | pass（≤10 s） |
| V-03 inner entrypoint omission, case collision, reserved names and self-reference fail inner-verify | V-03（新增） | 3281.8147 ms | 3279.749 ms | pass（≤10 s） |
| V-04 repeat output and overlapping InputDir/metadata are rejected without touching existing data | V-04（新增） | 2569.6721 ms | 2567.722 ms | pass（≤10 s） |
| V-04 injected compress, cleanup and commit-occupancy failures leave no partial candidate | V-04（新增） | 2850.5983 ms | 2849.100 ms | pass（≤10 s） |
| V-05 real A2R indexer, signed snapshot and AutoMan Core install, launch, receipt and corrupt-zip isolation | V-05（新增） | 3173.2617 ms | 3163.892 ms | pass（≤10 s） |

### 测试纪律（构建隔离与 profile）核对

- 可达调用链无按需构建：追踪 `test/windows-payload.test.mjs` → `package-windows.ps1` → `Invoke-Packager`（仅调用预构建 `pacs-packager.exe`）/ .NET `ZipArchive` / `SHA256`，错误与重试分支（`PACS_PACKAGE_FAULT` 的 `compress`/`cleanup`/`commit`、outer catch 清理重抛）均无 `cargo`、`rustc`、`auto trans` 或任何编译命令。`publishIndex` 的可达分支（`scripts/publish-index.mjs#L109-L183`）只 `execFile(indexer, ...)` 调用预构建索引器并做本地 `fetchAsset` mock；`runCore` 仅运行预编译 Core `auto.exe` 的 `install catalog` / `install <id> --yes` / `install inventory` 子命令（零额外运行时声明，不触发运行时安装构建）。两个既有测试文件（`index-signature`、`publish-index`）同样只用预编译索引器和纯 JS 加密。
- 缺前置件行为：测试模块加载时检查预构建 packager/indexer/Core/样本 EXE 存在性，缺失即抛具名 `preparation failure`；`package-windows.ps1` 缺打包器时返回 `preparation:` 阶段错误，无 ensure-built 回退。
- Profile：`scripts/prepare-payload-tools.mjs#L33,#L39` 用 `rustc --edition=2021 -Awarnings -C link-args=/STACK:16777216` 构建 A2R 打包器/索引器、用 `rustc --edition=2021` 构建样本 EXE，无 `--release`、无 `-O`、无 Cargo release profile，属于 debug 构建；16 MiB 仅为主线程栈保留参数，已在 README 与 SD-01 中说明。测试体完全消费 `PACS_PAYLOAD_PREP`/`PACS_PACKAGER`/`PACS_INDEXER` 指定的预构建产物。
- 小观察（不构成独立 finding）：测试只按环境路径和 `existsSync` 校验工具存在性，运行时未自动核对 `receipt.json` 的 SHA-256（哈希与收据绑定本轮由 reviewer 手工核实一致）；`PACS_CORE_BIN` 默认值硬编码指向本机 `D:/autostack/auto-man/target/debug/deps/auto.exe`，README 已注明可用环境变量覆盖，符合本仓本机集成测试现状。

## 冻结规范增量与文档核对

- **SD-01**（[`docs/specs/software/windows-payload.md`](../specs/software/windows-payload.md)）：
  - 与实现一致的方面：职责/登记与准入分离（§1）、两条公开命令与参数默认路径（§2）、登记表 `schema`/`delivery`/唯一 ID/标题规则（§3.1）、9 个元数据字段的常规 semver/URL/tag/entrypoint/运行时规则（§3.2，除 NB-2 的 `u64` 上界外）、输入枚举与客户端 `valid_path` 一致的字符/设备名/尾点空格/保留名根规则（§3.3）、`payload/` 唯一根与清单结构、上限表和 16 字段 `artifact.json` 顺序与 URL 公式（§4）、同卷暂存/清理失败报告残留/`Directory.Move` 原子移交及 `PACS_PACKAGE_FAULT` 故障口（§5）、外层先于内层及 `outer-verify:`/`inner-verify:` 标记与 `value:0` 协议（§6 前半、§7）、A2R proof 和 16 MiB 栈保留构建命令（§7）。
  - 与实现存在出入、已列入发现的部分：
    - §6 声称内层核对“所有文件/目录条目路径合法且位于 `payload/` 下、无保留路径占用、无大小写冲突”，但任何合法目录条目都会因 F-1 死循环而报 `trap:Budget`；且同步外层后 CRC32 损坏 ZIP（F-2）和非 ASCII 大小写冲突 ZIP（F-3）返回 `verified: true`。
    - §3.2 声称 `version` 与 AutoMan `semver::Version::parse` 兼容，但 `u64` 上界未检查（NB-2）；§5 声称任何失败“指出阶段与具体字段或路径”，而 `trap:Budget` 无字段/路径、`-Metadata` 省略时报裸 `GetFullPath` 错误（F-1、NB-3）。
- `new_spec_components: [docs/specs/software/windows-payload.md]` 与实际新增规范文件一致；`supersedes_spec_components: []` 与实际未改 `official-release-index.md`、`indexer/` 相符；`touched_goals: []` 与仓内无对应 goal frontmatter/目标变更的现状一致。未写入 legacy `specs.json`。
- README 核对：新增「Windows x64 公共打包」命令、预构建脚本路径、`PACS_PACKAGER`/`PACS_INDEXER`/`PACS_PAYLOAD_PREP`/`PACS_TEST_ROOT`/`PACS_CORE_BIN` 环境变量与默认 Core 路径均与代码一致；「准备索引生成器」增加 `-C link-args=/STACK:16777216` 与 16 MiB 栈说明，与 `prepare-payload-tools.mjs` 和 SD-01 §7 一致；「同名 `.zip.sha256`（`<完整zip名>.sha256`）」与实际文件名相符。
- 链接检查（按 `docs/specs/software/` 与仓根相对解析实测）：SD-01 的 `official-release-index.md`、`../../../README.md#准备索引生成器`（目标文件存在且含 `## 准备索引生成器` 标题）均有效；README 新增链接 `docs/specs/software/windows-payload.md` 有效，其余改动链接均存在。README 顶部原有的 `../auto-store/README.md`、`../auto-man/README.md`、`../auto-lang/README.md` 指向主仓同层兄弟检出（本工作树组目录下只有 `auto-pacs`），属于基线既有链接，非本计划新增或破坏。
- Plan §5 写明“合入时更新打包工具使用说明、设计的交付状态及路线 005 的证据链接”：README 使用说明已在分支完成，设计/路线交付状态更新属于 merge 阶段登记，当前未改不构成 work 阶段缺口；SD-01 自身的上述不一致随 F-1～F-3 / NB 修复处理。

## 发现

### 阻断性 finding

#### F-1（阻断，AC-01 / AC-03，Plan §5.2，SD-01 §6）：`check_inner` 目录条目循环漏写 `i = i + 1`，任何合法目录条目导致死循环并触发 `trap:Budget`

- **代码位置**：[`packager/payload_rules.at#L784-L793`](../../packager/payload_rules.at#L784-L793)（`for i < dirs.len()` 循环体内没有任何 `i` 递增；对比同文件其余循环均在末尾显式 `i = i + 1`）；外层调用链在 [`scripts/package-windows.ps1#L170-L173`](../../scripts/package-windows.ps1#L170-L173) 收集目录条目、[`#L204-L209`](../../scripts/package-windows.ps1#L204-L209) 调用 `check-inner` 并把异常包装为 `inner-verify:`。
- **违反的不变量**：SD-01 §6 规定 `-VerifyOnly` 内层核对目录条目路径并检查冲突；Plan §5.2 规定出错返回非零并指出阶段与具体字段或路径；客户端 `extract_zip`（`D:/autostack/auto-man/crates/auto-man-install/src/provider/pacs/archive.rs#L193-L213`）明确允许合法的 `payload`/`payload/...` 目录条目。
- **复现输入与步骤**（已在树外脚本实际执行，非推测）：
  1. 用真实 `package-windows.ps1` 打出正常包（`alpha-app-1.0.0-windows-x86_64-0123456789ab.zip`）。
  2. 用独立 ZIP writer 在归档中加入目录条目 `payload/` 与 `payload/res/`（文件内容和清单不变），并同步更新外层 `artifact.json.bytes`、`artifact.sha256` 与 `.zip.sha256`。
  3. 运行 `pwsh -NoProfile -File scripts/package-windows.ps1 -VerifyOnly -Metadata <meta> -OutputDir <out> -ProductsFile <test-products>`。
  4. 或直接调用打包器子命令：`pacs-packager.exe check-inner art.json manifest.json zip-entries.json`，其中 `zip-entries.json` 的 `dirs` 为 `["payload/res/"]`、`files` 为与清单一致的合法文件项。
- **期望与实际**：
  - 期望：合法目录条目按 SD-01 §6 正常通过路径校验（或若决定禁止目录条目，以明确指出目录路径的规则错误拒绝，例如 `invalid directory path in archive: ...`）；重复目录或目录冲突时指出具体冲突路径。
  - 实际：`dirs` 中首个元素一旦通过第 790 行的合法性检查，`i` 永远保持 `0`，循环空转直至耗尽 A2X 工作预算（默认 `2^24` WU；即使手动设 `A2X_RT_BUDGET=100000000` 仍在循环后耗尽）。`pacs-packager.exe` 自身进程退出码为 `0`，stdout 只打印 `trap:Budget`（无 `value:` 行，绕过 `main.at` 的 `catch`），PowerShell 约 **1.288 s** 后返回 exit 1，stderr 为 `package-windows failed: inner-verify: check-inner failed: trap:Budget`——诊断不含任何字段名或具体路径。
  - 真实 Core 对照：同一个带 `payload/`、`payload/res/` 目录条目的 ZIP，经真实 A2R 索引器 + `publishIndex` 签名后，pinned Core `install catalog` exit `0`、`install alpha-app --yes` exit `0`（客户端正常安装，目录条目被客户端接受）。因此 `-VerifyOnly` 拒绝了客户端可安装的标准 ZIP，同时用 runtime trap 名称代替了字段/路径诊断。
  - 受影响探测样本：合法目录 `payload/`、`payload/.auto-install.json/`、重复 `payload/res/` 两次（第一个元素合法）均报 `trap:Budget`；而首个目录为非法路径（如 `other-dir/`）时因第 791 行提前 `fail` 才正常报路径错误。这也说明当前测试从未让 `dirs` 非空且合法地进入循环。
- **最小后续检查**：在 `dirs` 循环末尾补上 `i = i + 1`；重新执行显式预构建生成新 packager。用上述带 `payload/`、`payload/res/` 目录条目的 ZIP 验证不再出现 `trap:Budget`、报具体规则结果或按约定接受，并测试非法目录（根外、`..`、尾点/空格、设备名）及（若 SD-01 §6 保留目录“无大小写冲突”声明）重复/冲突目录路径的具名 `inner-verify` 拒绝，错误包含具体路径且 pwsh exit 1。新增/扩展回归用例须满足 ≤10.000 s。

#### F-2（阻断，AC-01 / AC-03，Plan §5.2 `-VerifyOnly` 复核 ZIP，V-03 篡改目标）：`-VerifyOnly` 不校验 ZIP 条目 CRC32，CRC 损坏的 ZIP 在同步外层后返回 `verified: true`，但 Core 安装报 `Invalid checksum` 拒绝

- **代码位置**：[`scripts/package-windows.ps1#L48-L65`](../../scripts/package-windows.ps1#L48-L65)（`Get-StreamDigest` 只累计字节数并计算 SHA-256，不计算 CRC32）与 [`scripts/package-windows.ps1#L175-L179`](../../scripts/package-windows.ps1#L175-L179)（只检查流读取字节数等于 `$entry.Length` 并累加 `files` 哈希，从不读取或比对 ZIP 头中的 CRC32）。.NET `ZipArchiveEntry.Open()` 在读取解压流时不强制校验 CRC32。
- **违反的不变量**：Plan §5.2 `-VerifyOnly`“只读复核元数据、登记、ZIP、外层摘要、记录和包内清单，拒绝缺项或不一致”；Plan §1“复核者仅持产品元数据和输出目录就能检查归档内容、入口及候选记录是否一致”；V-03 用“修改 ZIP 数据且同步外层”检验包内/归档损坏能被 `-VerifyOnly` 检出。ZIP 条目的 CRC32 与数据不匹配是明确的 ZIP 归档不一致。
- **复现输入与步骤**：
  1. 正常打包后用 store（method 0，或 deflate 亦可）重打包原有 `payload/app.exe`、`payload/res/data.txt` 和 `payload/resources/release-manifest.json`（内容与原始 manifest 完全一致）。
  2. 把第一个条目 local file header（偏移 +14）和 central directory header（对应 +16）中的 32 位 CRC32 值各自异或 `0xFFFFFFFF`（解压后的字节不变，故 manifest 里的 `bytes`/`sha256` 仍匹配），仅把 ZIP 内 CRC 字段改坏。
  3. 同步重写 `.zip.sha256` 及 `artifact.json.bytes`/`artifact.json.sha256` 为新 ZIP 实际值，运行 `-VerifyOnly`。
  4. 把该 ZIP 的 `artifact.json` 放入候选，用真实 A2R 索引器和测试钥 `publishIndex`（隔离 `fetchAsset` 返回该 ZIP 字节）签发，交给 pinned Core 在隔离 `pacs-trust.json`（`fixture_index`/`fixture_archives`）环境中执行 `auto install alpha-app --yes`。
- **期望与实际**：
  - 期望：`-VerifyOnly` 拒绝 CRC 不一致的 ZIP，报 `inner-verify`（外层摘要已同步故不应是外层错误）并非零退出；至少不应返回 `verified: true`。
  - 实际：`-VerifyOnly` **exit 0**，stdout `{"verified":true,"id":"alpha-app","version":"1.0.0","sha256":"f2e00ee2...","bytes":780}`。同一 ZIP 在同一批已同步的 `artifact.json`/签名索引下，真实 Core `install catalog` exit 0，但 `install alpha-app --yes` **exit 1**，任务 JSON 的 `failure` 为 `{"code":"provider_failed","message":"...\\payload/app.exe: Invalid checksum","retryable":true}`（客户端 Rust `zip` crate 校验 CRC 失败）。说明 `-VerifyOnly` 会漏报一类客户端必然拒绝的 ZIP 损坏。
  - 对照：破坏 deflate 压缩数据本身时，本轮探针确认 `-VerifyOnly` 会在流读取阶段报 `inner-verify`（异常转为 exit 1）；缺口特定在 CRC32 字段不一致未被读取和比较。
- **最小后续检查**：在 `-VerifyOnly` 流式读取每个非目录条目时同时计算 CRC32，并与该条目 central directory（或 local header）中的 CRC32 字段比对（不一致即抛 `inner-verify` 并指明条目路径）。重跑上述 CRC 异或反例（期望 exit 1 `inner-verify`）和未改坏的对照包（期望通过），并加入永久 V-03 反例，确认用例 ≤10.000 s。

#### F-3（阻断，AC-01 / AC-03，Plan §5.2“禁止…大小写冲突”，SD-01 §3.3/§6“大小写不敏感不得冲突 / 无大小写冲突”）：`lower_ascii` 只做 ASCII 小写折叠，非 ASCII 大小写冲突在 `-VerifyOnly` 漏检，Core 安装报 `unsafe or duplicate ZIP path` 拒绝

- **代码位置**：[`packager/payload_rules.at#L17-L32`](../../packager/payload_rules.at#L17-L32)（`lower_ascii` 只处理 `A-Z`）、[`#L596-L607`](../../packager/payload_rules.at#L596-L607)（`prepare_bundle` 输入路径冲突检查）、[`#L824-L853`](../../packager/payload_rules.at#L824-L853)（`check_inner` 归档路径冲突检查 `lowerPaths`）。对照客户端 `D:/autostack/auto-man/crates/auto-man-install/src/provider/pacs/archive.rs#L205` 使用 `path.to_lowercase()`（完整 Unicode 小写化）检测重复/大小写冲突，且目标文件系统 Windows NTFS 本身按 Unicode 大小写不敏感处理文件名。
- **复现输入与步骤**：
  1. 正常打包 `alpha-app` 后，在原非清单条目外追加两个 ZIP 文件条目：`payload/Ä.txt`（内容 `umlaut A data 1`）和 `payload/ä.txt`（内容 `umlaut A data 2`）。
  2. 在包内清单 `files` 中加入对应两项 `{path:"Ä.txt",bytes,sha256}` 和 `{path:"ä.txt",bytes,sha256}`（其余清单字段不变），同步外层 `.zip.sha256` 和 `artifact.json.bytes`/`sha256`。
  3. 运行 `-VerifyOnly`；再用真实索引器、`publishIndex` 签名和 pinned Core 在隔离环境执行 `install alpha-app --yes`。
- **期望与实际**：
  - 期望：按 Plan §5.2 / SD-01 §3.3、§6 的大小写不敏感冲突约束，`-VerifyOnly` 报 `inner-verify` 拒绝两个仅在大小写上不同的条目路径。
  - 实际：`-VerifyOnly` **exit 0** 输出 `verified: true`。真实 Core `install catalog` exit 0（索引记录本身合法），`install alpha-app --yes` **exit 1**，`failure` 为 `{"code":"provider_failed","message":"unsafe or duplicate ZIP path: payload/ä.txt"}`（客户端 `to_lowercase()` 把 `Ä` 折叠成 `ä` 后 `seen` 集合冲突）。
- **最小后续检查**：统一大小写冲突比较的口径，使其与 Windows/客户端的非 ASCII 大小写折叠一致（例如在 PowerShell 侧用不变文化 Unicode 小写/忽略大小写比较器校验 `dirs`+`files` 全路径集合冲突，或在 `check_inner` 入参/规则中一致处理），或如契约坚持仅 ASCII 折叠则需在 SD-01/Plan 明确修订契约（后者需走 revision，不能单方缩窄）。修复后用 `Ä.txt`/`ä.txt`（同步清单和外层）验证 `inner-verify` 拒绝，并用纯 ASCII 大小写冲突反例和正常中文/emoji 大小写混合正例确认不误伤，用例 ≤10.000 s。

### 非阻断 finding

#### NB-1（非阻断，`repository_url` 段允许 `.` / `..`，与 Core URL 段数校验不一致）

- **位置**：[`packager/payload_rules.at#L134-L161`](../../packager/payload_rules.at#L134-L161) `valid_repo_url`；对照 [`scripts/publish-index.mjs#L12-L26`](../../scripts/publish-index.mjs#L12-L26) `githubRepository` 正则与客户端 `D:/autostack/auto-man/crates/auto-man-install/src/provider/pacs/index.rs#L376-L407`（要求 URL 路径段数恰为 6 且第 2–3 段为 `releases/download`）。
- **复现与结果**：元数据 `repository_url = "https://github.com/../b"` 通过打包（exit 0），生成 `url` 为 `https://github.com/../b/releases/download/...`。`reqwest`/`new URL` 规范化 `..` 后路径段减少，真实 Core `install catalog` 对该签名快照（`publishIndex` 本地 `fetchAsset` 亦接受该 URL 字符串）**exit 1**，报 `invalid_schema: invalid or duplicate artifact in AutoPacs index: alpha-app`（整个索引被拒绝）。同理纯 `.` 段存在同类规范化风险。
- **为何非阻断**：Plan §5.1 明确把 `repository_url` 规则指向 `checkedAssetUrl` 的命名和 URL 规则，而 `publish-index.mjs` 的 `checkedAssetUrl` 正则同样接受这两个段；且真实 GitHub 仓库 owner/repo 不可能为 `.`/`..`，正式准入与远端回读不会允许这种仓库。
- **最小后续检查**：建议后续硬化时在 `valid_repo_url` 拒绝 `.`/`..` 段（并可同步收紧 `publish-index.mjs` 的 `githubRepository` 检查，使发布侧与客户端一致），用一个 `https://github.com/../b` 反例确认打包器与 `publishIndex` 均在早期具名拒绝，而不拖垮整份索引的 Core `catalog` 解析。

#### NB-2（非阻断，semver 数值分量未检查 `u64` 上界，与 `semver::Version::parse` 的兼容性边界）

- **位置**：[`packager/payload_rules.at#L179-L195`](../../packager/payload_rules.at#L179-L195) `valid_core_num`（只检查纯数字与非零前导零，不限制十进制数值大小）；SD-01 §3.2 声明与 `semver::Version::parse` 兼容。
- **复现与结果**：`version = "18446744073709551616.0.0"`（`u64::MAX + 1`）及 `"999999999999999999999999.0.0"` 打包均 exit 0；`18446744073709551616.0.0` 生成 `artifact.json` 经真实索引器与 `publishIndex` 签发后，Core `install catalog` **exit 1**，报 `invalid or duplicate artifact in AutoPacs index: alpha-app`（Rust `semver` 的 major/minor/patch 为 `u64`，解析溢出即拒绝）。边界正例 `18446744073709551615.0.0` 打包 exit 0。
- **最小后续检查**：在 `valid_core_num`（或 semver core 校验处）增加不超过 `18446744073709551615` 的比较（按长度与字典序比较十进制串即可，无需大数运算），用上述上界正例和 `+1` 反例验证打包器行为与客户端一致；并同步修正 SD-01 表述或保持契约一致。

#### NB-3（非阻断，少数参数/路径错误的阶段或字段标签不完整）

- **位置**：[`scripts/package-windows.ps1#L221`](../../scripts/package-windows.ps1#L221)（在任何参数存在性判断前调用 `[System.IO.Path]::GetFullPath($Metadata)`）；[`#L92-L94`](../../scripts/package-windows.ps1#L92-L94)（`Get-InputFiles` 中文件 `Get-Item`/摘要读取未包 `input-files:` 上下文）。
- **复现与结果**：
  - `-VerifyOnly` 省略 `-Metadata` 或传 `-Metadata ""` 时，进程 exit 1，stderr 为 `package-windows failed: 调用“GetFullPath”并传入“1”个参数时发生异常：“The path is empty. (Parameter 'path')”`——有 `Parameter 'path'`，但没有 `metadata` 字段名或明确阶段前缀。省略 `-Metadata` 的正常打包同样在此行提前报该错误。
  - 磁盘上真实存在尾点文件（用 `\\?\` 前缀创建 `traildot.`）时，`Get-InputFiles` 枚举到后读取失败，进程 exit 1（安全失败、不留 `$out`），但 stderr 为系统原始中文错误 `package-windows failed: 找不到路径“...\\traildot.”，因为该路径不存在。`，包含具体路径但缺少 `input-files:` 阶段标签。
- **最小后续检查**：在计算 `$metadataFull` 前显式检查 `[string]::IsNullOrWhiteSpace($Metadata)` 并抛带 `metadata:`/`input:` 阶段的错误；在 `Get-InputFiles` 的条目读取处加 try/catch 统一前缀 `input-files:` 与文件路径。后续用省略/空 `-Metadata` 和 `traildot.` 输入各确认一次 exit 1 且消息含字段/路径和阶段名即可。

## 复用证据与残留限制汇总

- 本轮直接新执行：统一合并测试 1 次（18/18 pass，逐用例与总 wall 时间均为本轮实测）；上述 A/B/C/D/E 全部独立探针（含真实 junction、ZIP 头 CRC 篡改、目录条目、非 ASCII 冲突、真实索引器/`publishIndex`/Core 链路）。
- 本轮复用未重跑：预构建目录 `prep-final`（已核对 `git_revision=572424d` 和全部 SHA-256/A2R proof）及 PLAN-005 §9 中实现阶段的预构建 wall `103.124 s`、两个独立模块 wall（`434.262 ms`、`34978.336 ms`）。复用数据均标明非本轮新跑。
- 可选独立模块复跑因持续机器占用未执行（`NOT_RUN`），不影响已完成的统一运行证据有效性；统一运行时已确认机器无活跃编译/测试任务。
- `reviewed_commit` 固定为 `572424d0f8f5d7b099389123e3fbe670866ab8b1`；本 Review 自身的 docs-only 提交哈希将在提交后单独汇报给编排方（不修改 `reviewed_commit`）。

## 下一步门（交回 work，暂不进入 merge）

1. **状态与 T-06 处理**：按 `needs_fix` 结论，主检出 Plan 的 `status`/`current_step`/`T-06` 与 §9 `stage: review` 回执由编排方更新为退回 `work` 的状态（本复核按边界未改 Plan 文件）。
2. **work 修复**：在原工作树 `D:/autostack/.wt/pacs-005/auto-pacs`、分支 `codex/plan-005-windows-payload-kit` 修复 F-1、F-2、F-3（建议同批处理低成本的 NB-1～NB-3 或明确说明暂不处理的边界），并补充对应永久回归用例；保持每个新增用例 ≤10.000 s，且测试体零构建。
3. **重新验证与复审**：修复后重新执行显式预构建（`node scripts/prepare-payload-tools.mjs --out <新的检出外目录>`，核验 A2R proof 与收据），并在机器占用检查空闲后重跑 `node --test test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs`，保留新冻结提交与逐用例耗时供下一轮 focused/final review 复验。
4. **merge（T-07）**：须待后续 review 对修复后的新提交给出 `pass` 后再执行；合入时按 Plan §5 核对/更新设计交付状态与路线 005 证据链接、归档并执行 `wt-guard` 检查清理。

---

## 聚焦终审复核（r2，修复后最终结论）

- `plan_id`: PLAN-005
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **pass**
- `reviewed_commit`: `aaac2cc1e6af513b6577f645251d169ceb11cbdd`
- 审查日期：2026-12-24
- 审查者：`plan005-reviewer`（由 lead 委派的独立 fresh-context 子代理，延续首轮 reviewer 身份；未参与首轮或修复轮任何实现代码编写）。本轮为 `needs_fix` 后的第 1 次聚焦复核（cycle 1 of 3），依据共同合同 `auto-plan:review` 与 `test-discipline.md` 执行；结论限于本机源码、预构建工具和 pinned Core 客户端实测，不是外部安全认证。
- 写入边界：本轮未修改任何实现、测试、规范、AGENTS.md 或 Plan 文件，未合入、变基或触碰主检出 `D:/autostack/auto-pacs` 的任何文件（主检出查询均带只读/`GIT_OPTIONAL_LOCKS=0`）。本 Review 文件在原首轮 `needs_fix` 全文之后追加本节，并以文首横幅标注最新有效结论；单独提交为 documentation-only commit。主检出 Plan 的 `status: reviewed`、`T-06` 勾选与 §9 `stage: review` 回执由编排方在本结论后写入。

### 1. 冻结基线与依赖工具身份（r2）

| 项目 | 身份与复核结果 |
|---|---|
| 权威 Plan | 主检出 `D:/autostack/auto-pacs/docs/plans/005-windows-payload-kit.md`；进入与退出时主检出 HEAD 均为 `f23ae07847b48bc7a63aabfbddda4fbf4aa29960`（`f23ae07`），Plan 文件 SHA-256 均为 `f267aca9ba5428782cf085dc72901d660ef32f743e7e2597ae78e6237adafc06`（未变）；`status: execution_done`、`current_step: 5`、`plan_revision: 1`，§9 已含首轮 `stage: review` `needs_fix` 回执与修复后 `stage: work` `execution_done` 回执。工作树内 Plan 旧副本 SHA-256 `9c9ca771…` 未改动 |
| 实现工作树 / 分支 | `D:/autostack/.wt/pacs-005/auto-pacs` / `codex/plan-005-windows-payload-kit` |
| 候选 `reviewed_commit` | `aaac2cc1e6af513b6577f645251d169ceb11cbdd`，提交链为 `5d71ee68ef68166f3582e54b4bcd689c7dc59341`（修复）→ `7cd936a52b62273c7ab0f0b87db5dd8fd12c5886`（测试）→ `aaac2cc…`（SD-01），位于首轮 Review 提交 `a9f0ce2…` 与 `572424d…` 之上 |
| 冻结检查 | 入口与记录 verdict 前两次核对：`git rev-parse HEAD` 均等于 `aaac2cc1e6af513b6577f645251d169ceb11cbdd`，`git status --porcelain` 均为空，`bash D:/autostack/wt-guard.sh D:/autostack/.wt/pacs-005/auto-pacs` 均为 clean（0 reparse point） |
| 修复差异面 | `git diff 572424d..aaac2cc` 相对首轮：除首轮 Review 文档外，仅改 `packager/payload_rules.at`、`scripts/package-windows.ps1`、`test/support/zip-codec.mjs`、`test/windows-payload.test.mjs`、`docs/specs/software/windows-payload.md`（README、`indexer/`、`catalog/`、`official-release-index.md` 均未变） |
| 预构建产物 | 本轮复用显式预构建目录 `D:/autostack/plan-artifacts/plan-005/prep-repair/`（本轮构建耗时 `0 s`）：`receipt.json` `git_revision` = `aaac2cc…`、`repo_root` 为权威工作树；实测 `pacs-packager.exe` SHA-256 `bb50a98a2be3e6b9393ef205a23bfbf06568207c1f0afb141e318cf12275737b`、`pacs-indexer.exe` SHA-256 `8be4f6260938de7ad416f552aef140f89bd371b207a6f45500ff2a1a1a4de9eb`（均与收据一致），两 `a2r-proof.json` 均为 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`；样本 `AuroraNote.exe` `7cdbd44869c3a2c4395e5be87fff790ccf83c231b34b9002e645fc49e1a81264`、`QuartzPad.exe` `40159c1b368e468434719513218165bedc16696c558ce3da7978e64ad665d0de` |
| 客户端 Core 与工具链 | Core `D:/autostack/auto-man/target/debug/deps/auto.exe`（AutoMan `ab21959abd065eac597d798bf482007734f76ced`），SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`（本轮实测不变），版本 `auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`。Node `v25.2.1`、PowerShell `7.6.11`、`rustc 1.98.0 (88d9e12ae 2026-08-18)`（本轮未调用编译器）；`auto` PATH 编译器仍为 `-71-ge70dca7-dirty`（仅用于预构建 `auto trans`，未当 Core 用） |

### 2. 逐 AC 证据地图（r2 复核）

| AC | 本轮复核范围与证据 | 本轮实测结果 | 结论 |
|---|---|---|---|
| AC-01 | V-01、V-03 永久回归（含 3 个新内层反例用例）在 `aaac2cc` 统一与独立模块各跑一遍；树外独立重放 F-1 合法/非法目录 ZIP、F-2 CRC32 篡改（store 与 deflate、普通文件与清单）、F-3 五组非 ASCII 大小写对；`handoff-006` 新刷新候选只读复核 | 22/22（统一）与 17/17（payload 模块）全部通过；F-1 合法目录 ZIP `-VerifyOnly` exit 0 且 Core `install` exit 0，各类非法/重复/冲突目录 exit 1 `inner-verify` 无 `Budget`；CRC 反例全部 `inner-verify` 且与 Core 同拒；Unicode 冲突全部被两侧拒绝；`handoff-006` 两个候选 `-VerifyOnly` exit 0 且字节不变 | 通过（首轮 F-1/F-2/F-3 阻断全部关闭） |
| AC-02 | V-02 全部永久用例（拆分后的字段批次 + u64/仓库 `.`/`..` 新反例）+ 独立元数据/URL/semver 边界复验 | V-02 7 个用例全部通过；NB-1 `.`/`..` 分段、NB-2 core 与数字预发布 `u64` 溢出均退出 1 且指名字段、不留 `$out`；`u64` 最大值 core/预发布及无界构建元数据正例通过打包与 Core `install catalog` | 通过 |
| AC-03 | V-03 外层/内层区分与恢复、V-04 覆盖/重叠/三阶段故障/空元数据保护 + 独立 NB-3 与 junction 复验 | 外层篡改均 `outer-verify`、恢复通过；内层错误均 `inner-verify`；`-Metadata ""`/省略报 `metadata: -Metadata must be a non-empty file path` 不含 `GetFullPath`；真实尾点文件与 junction 均带 `input-files:` 前缀和完整路径退出 1，旧输出/输入不变 | 通过 |
| AC-04 | V-05 真实 A2R 索引器 + `publishIndex` + pinned Core 双包安装/启动器/回执/重开/坏包隔离；本轮反例链路的 Core `install catalog`/`install` 对照 | V-05 在统一运行和独立模块运行中均通过（模块运行最长 `5127.1872 ms`）；各对照 Core 退出码与客户端预期一致；打包工具无网络调用、`catalog/` 正式四文件哈希保持不变 | 通过（正式交付物无构建依赖、不触正式目录与网络） |

### 3. 首轮 F-1～F-3 与 NB-1～NB-3 复验记录

全部树外探针脚本与日志位于 `D:/autostack/plan-artifacts/plan-005/review-r2/`（`probes-r2.mjs`、`probes-r2.log`、`probes-r2-results.json`），调用真实公开入口 `package-windows.ps1` 以及 `pacs-packager.exe` 子命令和真实 A2R 索引器/`publishIndex`/pinned Core。机器核对共 **35/35 探针断言通过**（另附下述 NB-R2-1 的独立探针）。测试用 junction 在 `review-r2` 树外 scratch 中创建并已用 PowerShell `[System.IO.Directory]::Delete($link, $false)` 仅删除链接本身；目标目录完好，结束后对 `review-r2` 运行 `wt-guard.sh` 确认 0 个 reparse point。

#### F-1（目录条目循环与规则）——已关闭

- 原复现 ZIP（加入 `payload/`、`payload/res/` 目录条目，文件与清单不变，外层 `bytes`/`sha256` 与 `.zip.sha256` 同步）：
  - 修复后 `-VerifyOnly` **exit 0**（耗时约 709 ms，含 pwsh 子进程启动与流式校验），无 `trap:Budget`、无 `Budget` 字样。
  - 同一 ZIP 经真实 A2R 索引器 + `publishIndex`（测试钥签名、本地 `fetchAsset` 返回真实字节）后，pinned Core `install catalog` **exit 0**、`install alpha-app --yes` **exit 0**（`catStatus:0, instStatus:0`）。两侧一致接受。
- 非法/冲突目录条目反例（全部外层摘要同步后走公开 `-VerifyOnly`）：根外目录 `outside-dir/`、`payload/sub/../../evil/` 与 `../evil/` 跳转、尾点目录 `payload/baddir./`、设备名目录 `payload/CON/`、完全重复目录 `payload/res/` 两次、大小写冲突目录 `payload/Res/` + `payload/res/`、目录与现有文件冲突 `payload/app.exe/`、目录与新文件大小写冲突 `payload/res/` vs `payload/RES`（后者已入清单）：全部 **exit 1、`inner-verify`、错误信息包含具体目录路径与规则、0 个 `Budget`**。具体错误如 `invalid directory path in archive: outside-dir/`、`duplicate or case-conflicting archive path: payload/res`。
- 直接调用 `pacs-packager.exe check-inner`：`dirs` 中给非斜杠路径 `{"path":"payload","lower_path":"payload"}` 被拒（`archive directory path missing trailing slash: payload`，`value:1`）；PowerShell 侧非斜杠条目进入文件路径检查也会被拒绝。
- 代码与循环审计：`payload_rules.at` `dirs` 循环已补 `i = i + 1`；目录与文件统一把折叠后的完整路径键（目录为去尾 `/` 后的 `trimFull.ToLowerInvariant()`，与客户端 `archive.rs#L195-L205` 的 `seen` 键口径一致）放入同一个 `lowerPaths` 排序查重列表。独立脚本审计 `packager/payload_rules.at` 与 `packager/main.at` 全部 **37 个 `for` 循环**，`missingIncrement=0`。

#### F-2（ZIP 条目 CRC-32 校验）——已关闭

- 原复现 ZIP（store 条目数据不变，仅将 local header 与 central directory 的 CRC32 各异或 `0xFFFFFFFF`，外层摘要与长度同步）：
  - `-VerifyOnly` **exit 1**，报 `package-windows failed: inner-verify: ZIP entry CRC32 checksum mismatch for payload/app.exe: computed 5568ba55, header aa9745aa`（无 `outer-verify`）。
  - 同一 ZIP 经签名索引交给 pinned Core，`install catalog` exit 0，`install alpha-app --yes` **exit 1**（`Invalid checksum`）。两侧一致拒绝。
- 扩展复验（本轮独立构造 deflate method 8 压缩流）：未改 CRC 的 deflate 对照包 `-VerifyOnly` exit 0；非清单条目 `payload/res/data.txt` CRC 篡改与包内清单 `payload/resources/release-manifest.json` 自身 CRC 篡改均在数据可读的情况下报 `inner-verify` 和具体路径的 `CRC32 checksum mismatch`（证明 CRC 覆盖全部文件条目含清单，且对压缩流同样生效）。
- 实现检查：`package-windows.ps1` 使用内置 .NET `ZipArchive` 程序集中的 `System.IO.Compression.Crc32Helper.UpdateCrc32` 反射方法对解压流增量计算 CRC-32，并读取 `ZipArchiveEntry` 的 `Crc32` 属性（中央目录头字段）比对；若反射原语在运行时缺失，会在入口以 `preparation: .NET CRC32 primitives are unavailable...` 退出 1（fail closed）。全文检索 `scripts/`、`test/`、`packager/` 确认仅有原有的 `Add-Type -AssemblyName System.IO.Compression(.FileSystem)`，**无 `Add-Type -TypeDefinition`**，无 C# 编译或任何其他编译子进程。

#### F-3（Unicode 大小写冲突与 `lower_path` 防伪造）——已关闭

- 原 `payload/Ä.txt` + `payload/ä.txt`（清单同时列出、外层同步）复现：`-VerifyOnly` **exit 1** `inner-verify: check-inner failed: duplicate or case-conflicting archive path: payload/ä.txt`；同 ZIP 经真实签名索引交 Core `install` **exit 1**（`unsafe or duplicate ZIP path: payload/ä.txt`）。
- 额外四组非 ASCII 对全部 `-VerifyOnly` exit 1 `inner-verify`（含 `case-conflicting` 与具体路径）且 Core `install` exit 1： accented 拉丁 `É.txt`/`é.txt`、希腊 `Β.txt`/`β.txt`、西里尔 `Я.txt`/`я.txt`、西里尔 `Ё.txt`/`ё.txt`。正向对照 `Ä.txt` 与 `Σ.txt`（非冲突对）在 `-VerifyOnly` 与 Core 安装中均通过（exit 0）。
- `lower_path` 防伪造（直接喂给 `pacs-packager.exe check-inner`）：目录 `path="payload/Sub"` 配 `lower_path="payload/sub-wrong"`、文件 `path="payload/app.exe"` 配 `lower_path="payload/fake.exe"` 均报 `lowercase path key mismatch for: <key>`（`value:1`）；空 `lower_path` 报 `lowercase path key must not be empty for: ...`。公开 `package-windows.ps1` 路径下 `lower_path` 完全由脚本内部用 `$rel.ToLowerInvariant()` / `$fullName.ToLowerInvariant()` 计算，外部调用者无法注入。清单 JSON `files` 项键集合经核对仍严格为 `["bytes","path","sha256"]`，`lower_path` 只作中间输入不泄漏进包内清单。

#### NB-1～NB-3 —— 均已按原最小检查关闭

- **NB-1**：`repository_url` 为 `https://github.com/../b`、`https://github.com/a/..`、`https://github.com/./b` 时，公开打包均 **exit 1**，报 `prepare failed: repository_url must be a GitHub repository URL: <url>`，不创建 `$out`。SD-01 §3.2 已同步写明 owner/repo 分段不得为 `.`/`..`。（附带观察：`scripts/publish-index.mjs` 自身的 `githubRepository` 正则未改，手工绕过打包器写候选记录时 `checkedAssetUrl` 仍只查正则；这是发布工具既有边界而非打包器入口漏洞，不影响本计划打包产物，可在后续发布工具加固时一并收紧。）
- **NB-2**：
  - 反例 `18446744073709551616.0.0` 与数字预发布溢出 `1.0.0-18446744073709551616`：打包均 exit 1，报 `version is not a valid semantic version: <值>`，无输出目录。
  - 正例边界 `18446744073709551615.0.0` 与 `1.0.0-18446744073709551615`（均 `u64::MAX`）：打包 exit 0，且经真实索引器 + `publishIndex` 后 Core `install catalog` **exit 0**（`catStatus:0`，与 Core 一致接受）。构建元数据 `1.0.0+18446744073709551616` 打包与 Core `install catalog` 也均 exit 0（符合 semver 构建段无 `u64` 数值上限及 SD-01 新表述）。SD-01 §3.2 已同步写明 `u64` 上限。
- **NB-3**：
  - `-VerifyOnly -Metadata ""` 与普通打包省略 `-Metadata` 均 **exit 1**，stderr 精确为 `package-windows failed: metadata: -Metadata must be a non-empty file path`（含 `metadata` 标签，无 `GetFullPath`）。
  - 磁盘真实尾点文件（`\\?\` 创建 `traildot.`）输入：打包 **exit 1**，报 `package-windows failed: input-files: failed to inspect <完整路径\traildot.> : ...`，无 `$out`。`Get-InputFiles` 枚举目录失败也包为 `input-files: cannot enumerate directory ...`。
  - 重解析点 junction 回归：仍 **exit 1** 且报 `input-files: failed to inspect <链接路径> : reparse point is not allowed in input`（同时含 `input-files:`、`reparse` 和具体路径）。

#### 新观察的非阻断边界项（NB-R2-1，不阻塞本轮 pass）

- **NB-R2-1（非阻断，目录条目占用根级保留文件名时的极端第三方 ZIP）**：
  - 位置：[`packager/payload_rules.at#L806-L827`](../../packager/payload_rules.at#L806-L827) `dirs` 循环未对去尾 `/` 后的目录名调用 `is_reserved_rel`（`is_reserved_rel` 仅在文件循环检查）；SD-01 §6 总起句写了“无保留路径占用”。
  - 复现：在正常包 ZIP 中仅追加目录条目 `payload/.auto-install.json/`（文件、清单不变，外层摘要同步），`-VerifyOnly` **exit 0** 返回 `verified: true`；同一 ZIP 经真实索引器/`publishIndex` 交 pinned Core 时，`install catalog` exit 0 但 `install alpha-app --yes` **exit 1**，`failure.message` 为创建回执文件 `...\\payload\\.auto-install.json` 时 `拒绝访问。 (os error 5)`（目录占住了回执文件路径，与客户端 `archive.rs#L210-L219` 只在非目录分支查保留名、后续写回执失败的顺序一致）。
  - 影响与定性理由：本打包器自身生成的 ZIP 明确不含任何目录条目（SD-01 §4），该情形仅出现在手工构造第三方目录条目且把目录命名为 `.auto-install.json/`（或同理 `.auto-launch-target/`）时，不改变正常打包/复核/安装路径；客户端自身 `extract_zip` 目录循环也未在前置检查中拒绝它。故按非阻断边界项记录，不要求本轮返工。
  - 最小后续加固建议（可留作后续小改进或 merge 时评估）：在 `dirs` 校验中对去掉 `payload/` 前缀的目录名同步拒绝 `is_reserved_rel`，或在 SD-01 §6 将“无保留路径占用”明确限定为文件条目并注明目录名碰撞客户端行为。

### 4. SD-01 与 Plan 契约一致性（r2）

- SD-01 三处增量（§3.2 `u64` 与 `repository_url` 分段、§3.3 `.ToLowerInvariant()` Unicode 折叠口径、§6 目录条目尾斜杠与 `seen` 集合冲突及中央目录 CRC-32 比对）与当前 `payload_rules.at`、`package-windows.ps1` 的实际行为逐项一致（唯一未完全对齐措辞为上述非阻断 NB-R2-1 的目录保留名边界）。
- 未改动 Plan §5 公开接口形状、16 字段 `artifact.json` 顺序/内容、索引 v1、`indexer/` 或 `catalog/`；`plan_revision` 仍为 `1`，`new_spec_components: [docs/specs/software/windows-payload.md]`、`supersedes_spec_components: []`、`touched_goals: []` 与实际一致。SD-01 内 `official-release-index.md` 与 `../../../README.md`（含 `#准备索引生成器` 锚点标题）链接本轮重新解析确认存在；未写 `specs.json`。
- `handoff-006` 代表性候选已刷新：本轮用新打包器对 `handoff-006/alpha-app/candidate` 和 `beta-reader/candidate` 分别执行 `-VerifyOnly`（带其 `products.json`/`approvals.json`/`metadata.json`），均 exit 0（`alpha-app` sha256 `0ffdfcf2…`、`beta-reader` sha256 `417c4fed…`），复核前后文件哈希逐一不变。

### 5. 本轮测试计时与占用检查（冻结提交 `aaac2cc`）

#### 机器占用检查与独立等待时间

- 16:39:47 首次手工进程检查：全机有 **9** 个相关编译/测试进程，包括 `D:\autostack\auto-lang` 的 `cargo.exe test --lib`（PID 38296/32848）、`rustc --crate-name ace_core`（PID 40020）/ `naga`（19056）/ `cranelift_assembler_x64`（32852）/ `ring`（38112）/ `toml_edit`（34084），以及 `auto.exe rust src/main.at`（PID 34756、39392）。该时段用于运行轻量独立探针（只启动预编译 `.exe` 与 pwsh 子进程，零构建）。
- 统一运行门禁脚本 `review-r2/gate-r2.mjs` 从 16:43:50.5 开始检查：日志首条 08:43:52.046Z 采样即 `count=0`，08:43:54.617Z 立即二次复核 `count=0` 后启动统一测试。统一运行前门禁内部占用等待实测 **`waitedMs = 3,979 ms`（3.979 s）**（含 1.5 s 二次确认与进程查询开销），与测试执行时间分开。
- 可选独立模块复跑门禁：统一结束后其他代理开始连续 `cargo test`（`autoscape_plan048_live_web_page_loops`、`autoscape_webview_probe`、`autoscape_windows_browser_mvp` 等）和 `rustc` 编译，脚本按 15 s 间隔有界采样（每周期远低于 60 s）等待并记录到 `occupancy-gate-r2.log`：
  - `module-existing` 占用等待 **`150,181 ms`（150.181 s）**，于 08:47:09.430Z 立即复核 `count=0` 后启动（08:47:09.471Z 开始执行）；
  - `module-windows` 占用等待 **`3,758 ms`（3.758 s）**，于 08:47:13.676Z 立即复核 `count=0` 后启动（08:47:13.711Z 开始执行）。
  - 三次测试运行前的立即占用复核全部 `count=0`。三次测试前累计门禁内占用等待为 `3.979 + 150.181 + 3.758 = 157.918 s`，单独记录，未并入任何测试 wall time。

#### 本轮执行命令、环境与模块计时表

三次运行工作目录均为 `D:/autostack/.wt/pacs-005/auto-pacs`，命令分别为：

```text
node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs
node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs
node --test --test-reporter=tap test/windows-payload.test.mjs
```

环境变量（Windows 路径）：

```text
PACS_PAYLOAD_PREP=D:/autostack/plan-artifacts/plan-005/prep-repair
PACS_INDEXER=D:/autostack/plan-artifacts/plan-005/prep-repair/build-indexer/pacs-indexer.exe
PACS_PACKAGER=D:/autostack/plan-artifacts/plan-005/prep-repair/build-packager/pacs-packager.exe
PACS_CORE_BIN=D:/autostack/auto-man/target/debug/deps/auto.exe
PACS_TEST_ROOT=D:/autostack/plan-artifacts/plan-005/review-r2/test-tmp
PACS_TIMINGS_FILE=D:/autostack/plan-artifacts/plan-005/review-r2/timings-<label>.jsonl
```

| 测试模块 / 实际范围 | 结果与执行/排除计数 | 准备/构建 | 发现 | 测试执行 | 清理 | 总 wall time |
|---|---|---|---|---|---|---|
| 显式预构建 `prep-repair`（复用编排方预构建，本轮核对收据/哈希/proof） | 本轮未重跑，产物全部匹配 `aaac2cc` 与 A2R proof | 本轮 `0 s`（未执行编译；修复方预构建为 debug `rustc` + `/STACK:16777216`，§9 记录 shell wall `117.704 s` 为复用既有记录） | 不适用 | 不适用 | 不适用 | 本轮 `0 s` |
| 统一合并运行（本轮新跑，空闲门禁通过） | **22/22 pass**（22 执行：17 新增 + 5 既有；0 排除、0 fail/skip/cancel/todo），exit 0 | `0 s`（测试内零构建） | 未单列（Node runner 内部，3 个测试文件并行） | Node TAP `duration_ms 44,549.405 ms` | 未单列（各用例 `t.after` 在子用例 `duration_ms` 内） | 外层实测 **`44,588.988 ms`**（`08:43:54.649Z`–`08:44:39.239Z`） |
| 独立模块 `index-signature` + `publish-index`（本轮新跑，空闲门禁通过） | **5/5 pass**（5 既有非新增义务，0 排除），exit 0 | `0 s` | 未单列（Node runner 内部） | Node TAP `duration_ms 391.7357 ms`（5 子用例 TAP：`2.4575`、`1.2269`、`89.5174`、`65.0612`、`155.3584 ms`） | 未单列（在各子用例内） | 外层实测 **`435.200 ms`**（`08:47:09.471Z`–`08:47:09.907Z`） |
| 独立模块 `windows-payload`（本轮新跑，空闲门禁通过） | **17/17 pass**（17 新增全执行，0 排除、0 fail/skip/cancel），exit 0 | `0 s` | 未单列（Node runner 内部） | Node TAP `duration_ms 54,259.3319 ms`（单文件内 17 子用例串行，TAP 子用例之和为 `54,176.2071 ms`，逐例精确值见下表） | 未单列（各子用例 `t.after` 在子用例 `duration_ms` 内） | 外层实测 **`54,314.926 ms`**（`08:47:13.711Z`–`08:48:08.027Z`） |

补充计时口径：统一运行中 3 个文件并行，单用例耗时不求和充当模块时长。内部 `elapsed_ms` 来自 `testCase` 包装器（含 setup、子进程和断言，不含 `t.after`），TAP `duration_ms` 含 `t.after`；统一运行两者差为 `0.9293`–`9.7185 ms`，独立 payload 模块运行差为 `0.988`–`15.4062 ms`，表明清理开销为毫秒级，两个口径全部列出、不做平均或舍入隐藏。

#### 逐用例精确耗时（17 新增 + 5 既有；每例均 ≤10.000 s）

| 用例名称 | 类别 | 统一 TAP `duration_ms` | 统一内部 `elapsed_ms` | 独立模块 TAP `duration_ms` | 独立模块内部 `elapsed_ms` | 结果 / ≤10 s 门槛 |
|---|---|---|---|---|---|---|
| signing reproduces the golden envelope and verifies the exact payload bytes | 既有 | 2.0496 ms | —（非包装） | 2.4575 ms | —（非包装） | pass（非新增义务） |
| payload changes, unknown keys, and noncanonical encodings are rejected | 既有 | 0.5706 ms | —（非包装） | 1.2269 ms | —（非包装） | pass（非新增义务） |
| A2R creates a reproducible signed snapshot and the reader verifies its artifact | 既有 | 80.7886 ms | —（非包装） | 89.5174 ms | —（非包装） | pass（非新增义务） |
| the Auto generator rejects duplicate and unapproved records before network access | 既有 | 59.0478 ms | —（非包装） | 65.0612 ms | —（非包装） | pass（非新增义务） |
| failed download and conflicting sequence retain the last signed snapshot | 既有 | 143.3683 ms | —（非包装） | 155.3584 ms | —（非包装） | pass（非新增义务） |
| V-01 two products package with hidden/unicode resources and VerifyOnly is read-only | V-01 新增 | 2483.2083 ms | 2479.487 ms | 2600.1403 ms | 2595.468 ms | pass |
| V-02 registry IDs, duplicate IDs, delivery and system-installer rejections name fields | V-02 新增 | 3106.9035 ms | 3102.679 ms | 3577.6237 ms | 3572.421 ms | pass |
| V-02 metadata version, commit, summary and title mutations are named | V-02 新增 | 3556.1442 ms | 3554.084 ms | 4440.5513 ms | 4437.681 ms | pass |
| V-02 entrypoint and runtime mutations are rejected with named fields | V-02 新增（由原组合用例拆分，全新文件义务） | 2721.8405 ms | 2719.697 ms | 2979.7619 ms | 2977.701 ms | pass |
| V-02 URL and tag mutations and non-GitHub URLs are rejected with named fields | V-02 新增（拆分） | 2683.3023 ms | 2680.987 ms | 2941.4507 ms | 2939.450 ms | pass |
| V-02 approved repository conflict uses default approvals and is rejected before staging | V-02 新增 | 470.4253 ms | 469.496 ms | 556.0280 ms | 555.040 ms | pass |
| V-02 unapproved local candidate passes indexer gate only after test whitelist, before any download | V-02 新增 | 754.9016 ms | 752.711 ms | 801.9628 ms | 799.784 ms | pass |
| V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly | V-03 新增 | 2937.7433 ms | 2935.782 ms | 3847.2008 ms | 3845.119 ms | pass |
| V-03 outer tampering of artifact bytes and .zip.sha256 is outer-verify and restores cleanly | V-03 新增 | 3560.9140 ms | 3559.209 ms | 3589.0748 ms | 3587.218 ms | pass |
| V-03 inner missing, extra, wrong hash and wrong manifest identity fail inner-verify with synced outer | V-03 新增 | 3323.2476 ms | 3321.448 ms | 3535.2162 ms | 3533.025 ms | pass |
| V-03 inner entrypoint omission, case collision, reserved names and self-reference fail inner-verify | V-03 新增 | 3047.2645 ms | 3045.205 ms | 3505.0835 ms | 3502.890 ms | pass |
| V-03 inner directory entries terminate with named rules and do not trap budget | V-03 新增（F-1 回归） | 2661.5415 ms | 2659.830 ms | 3638.5181 ms | 3636.695 ms | pass |
| V-03 inner CRC32 header mismatch with unchanged data and synced outer fails inner-verify | V-03 新增（F-2 回归） | 2155.0781 ms | 2153.435 ms | 2574.4613 ms | 2572.559 ms | pass |
| V-03 inner non-ASCII and dir-vs-file case collisions fail inner-verify with synced outer | V-03 新增（F-3 回归） | 2163.1865 ms | 2161.546 ms | 2732.1553 ms | 2730.171 ms | pass |
| V-04 repeat output and overlapping InputDir/metadata are rejected without touching existing data | V-04 新增 | 2544.8804 ms | 2543.274 ms | 2914.0997 ms | 2912.251 ms | pass |
| V-04 injected compress, cleanup and commit-occupancy failures leave no partial candidate | V-04 新增 | 3059.6116 ms | 3058.304 ms | 4815.6915 ms | 4814.151 ms | pass |
| V-05 real A2R indexer, signed snapshot and AutoMan Core install, launch, receipt and corrupt-zip isolation | V-05 新增 | 3246.4355 ms | 3236.717 ms | 5127.1872 ms | 5111.781 ms | pass |

- **新增用例数量与门槛核对**：相对分支基线 `083a00a`（当时不存在 `test/windows-payload.test.mjs`）共 17 个新增用例义务；本轮在统一运行与独立模块运行两种模式下各执行一遍。全部新用例最大 TAP `duration_ms` 为 **`5127.1872 ms`**（独立模块 V-05），最大内部 `elapsed_ms` 为 **`5111.781 ms`**；统一运行内最大 TAP 为 `3560.9140 ms`。无任何一例超过 `10.000 s`（`10,000 ms`），无慢例被移到特殊 lane 或舍入。
- 永久新增回归测试 oracle 核对：F-1 回归验证合法目录通过、非法目录 `inner-verify` 且不含 `Budget`/`outer-verify` 并恢复通过；F-2 回归通过独立 JS `readZipEntries` 先确认篡改 ZIP 解压字节与原字节逐一相等、外层已同步，再断言 `inner-verify` + `CRC32` 且非 `outer-verify`；F-3 回归同时覆盖 `Ä/ä` 与目录 `APP.EXE/` 对文件 `app.exe` 的冲突；V-04 增加 `-Metadata ""` 拒绝且输出哈希不变断言。未发现弱 oracle 或用签名/外层错误掩盖内容反例。
- 正式文件零改动：本轮所有操作后工作树 `catalog/products.json`（`42bd0642…`）、`approved-repositories.json`（`19130586…`）、`stable-candidate.json`（`b0b81d62…`）、`stable-trust.json`（`bbade848…`）SHA-256 与首轮记录完全相同；写入本 Review 前工作树 `git status --porcelain` 为空，`wt-guard.sh` clean。

### 6. 最终结论与剩余关闭门（merge T-07）

- 首轮 3 个阻断项（F-1、F-2、F-3）和 3 个非阻断边界项（NB-1、NB-2、NB-3）的打包工具入口验收全部通过独立复验；没有发现新的阻断缺陷。新观察的目录保留名极端第三方 ZIP 差异记录为非阻断 NB-R2-1。故本轮给出 **`pass`**（`review_scope: final`，`reviewed_commit: aaac2cc1e6af513b6577f645251d169ceb11cbdd`）。
- 剩余关闭门（仅由编排方 / merge 角色执行，本复核不执行）：
  1. **编排方登记 Plan（主检出）**：在主检出 `docs/plans/005-windows-payload-kit.md` 写入本轮 `stage: review` `outcome: pass` 回执（记录 `reviewed_commit: aaac2cc…` 与本 Review 的 docs-only 提交哈希）、`T-06` 勾选、`status: reviewed`（按 `auto-plan:review` 最终 pass 状态表）。首轮 Review 与本节一并保留在分支历史中。
  2. **merge（T-07）**：将分支合入主检出，保持历史中的 `reviewed_commit` 为 `aaac2cc1e6af513b6577f645251d169ceb11cbdd`（本 Review 提交哈希单独记录为 docs-only）。按 Plan §5 合入时核对 SD-01 已发布、更新设计的交付状态与路线 `005` 证据链接，生成/核对交付报告并归档 Plan。
3. **归档与工作树清理**：按 `AGENTS.md` 先运行 `bash D:/autostack/wt-guard.sh <路径>` 确认无 reparse point 后清理专用工作树与组目录，核实主检出最终提交、Plan 归档计数与工作树状态；向 006 交接已验提交和已用本轮新打包器验证通过的 `handoff-006` 示例。NB-R2-1 与 `publish-index.mjs` 仓库正则的 `.`/`..` 收紧可作为后续非阻断改进项跟踪，不阻塞 T-07。

---

## F-4 补充复核（新证据推翻 r2 pass；当前最终 verdict：needs_fix）

- `plan_id`: PLAN-005
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **needs_fix**
- 原冻结实现 `reviewed_commit`: `aaac2cc1e6af513b6577f645251d169ceb11cbdd`
- 本次写入绑定：`D:/autostack/.wt/pacs-005/auto-pacs`，分支 `codex/plan-005-windows-payload-kit`，HEAD `5e40d98578eb0422657834018d3798f166155132`；本次合并后的 range-diff 将原修复提交 `5d71ee6`、`7cd936a`、`aaac2cc` 映射为 `edb8f87`、`fee12e7`、`d5cdd28`。`git diff --quiet aaac2cc..HEAD -- packager scripts test docs/specs/software/windows-payload.md README.md` 返回 0，即 F-4 所针对的实现树未因合并而改变。
- 审查日期：2026-12-24
- 审查者：独立 fresh-context 子代理 `plan005-review-r2`（由 lead 委派，未参与本计划实现或上一轮 r2 复核）。
- 写入边界：仅在本文件末尾追加本节并更新文首“最新有效结论”横幅；未修改任何实现、测试、规范、Plan、AGENTS 或其他文件，未合入、变基、归档或清理。先前首轮 `needs_fix` 与既有 r2 `pass` 的正文原样保留。

### 1. 冻结基线、恢复状态与工具身份

- 入口（16:43:20 +08:00）：工作树/主检出 HEAD `f23ae078…`、主检出 Plan 为 `status: execution_done` / `current_step: 5`（Plan 文件 SHA-256 `f267aca9…`）、工作树 HEAD `aaac2cc…` 且 `git status --short` 为空；首轮 Review 文件 SHA-256 `ae5f6f16…`。
- 复核期间编排方并发将计划合入到 `5e40d98…`，故按 lead 的恢复协调，本补充章节最终写入目标改为当时工作树/分支 HEAD `5e40d98578eb0422657834018d3798f166155132`（`reviewed_commit` 原对象 `aaac2cc…` 仍存在且其实现文件与 `5e40d98` 零差异）。写入前工作树干净，Review 文件 SHA-256 为 `28ff49a4…`；主检出随后由编排方在 `7fc97fa13d3187e217e1ece7f06d17ff829584e0`（`docs(plan-005): reopen work for Unicode lowercase parity finding F-4`）重开工作，Plan 已恢复 `status: executing`、`current_step: 1`、`plan_revision: 1`（SHA-256 `a36b1178…`）。本复核未改 Plan 或主检出。
- 依赖工具（本轮实测核对，未重建）：`D:/autostack/plan-artifacts/plan-005/prep-repair/receipt.json` 的 `git_revision` = `aaac2cc1e6af513b6577f645251d169ceb11cbdd`、`repo_root` 为工作树，收据 SHA-256 `9414cb6a1814dd74d6614dca7cb86e0c8b07be62c65dc94b80236ee81c431ba6`。打包器 SHA-256 `bb50a98a2be3e6b9393ef205a23bfbf06568207c1f0afb141e318cf12275737b`，索引器 `8be4f6260938de7ad416f552aef140f89bd371b207a6f45500ff2a1a1a4de9eb`；两者 `a2r-proof.json` 均为 `schema=auto.plan982.rust.proof/1`、`engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`。样本 `AuroraNote.exe` `7cdbd44869c3a2c4395e5be87fff790ccf83c231b34b9002e645fc49e1a81264`、`QuartzPad.exe` `40159c1b368e468434719513218165bedc16696c558ce3da7978e64ad665d0de`。Core `D:/autostack/auto-man/target/debug/deps/auto.exe` SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`（`ab21959…`）。合并和复核后重算打包器/索引器哈希仍相同。工具链：Node `v25.2.1`、PowerShell `7.6.11`、`rustc 1.98.0 (88d9e12ae 2026-08-18)`。本轮无预构建/重建，准备耗时 0 s；消费的均为上述明确绑定 `aaac2cc` 的 `prep-repair` 预构建产物。

### 2. F-4（阻断，AC-01 / AC-03，Plan §5.2，SD-01 §3.3、§6，V-03）：PowerShell `ToLowerInvariant()` 与客户端 Rust `to_lowercase()` 不等价，ZIP 大小写冲突被 `-VerifyOnly` 放行而 Core 拒绝

- **违反的规则/不变量**：Plan §5.2 禁止大小写冲突；SD-01 §3.3 和 §6 声称 `.NET ToLowerInvariant()` / `lower_path` 的 Unicode 折叠“与客户端 `to_lowercase()` 对齐”，并承诺 `-VerifyOnly` 对目录与文件合集中的大小写冲突报 `inner-verify:` 拒绝；V-03 要求在同步外层后仍能检出包内不一致。实际两种小写映射语义不等价，契约的前提不成立。
- **代码位置**：[`scripts/package-windows.ps1#L105`](../../scripts/package-windows.ps1#L105)（输入 `lower_path = $rel.ToLowerInvariant()`）、[`#L187`](../../scripts/package-windows.ps1#L187)（目录 `trimFull.ToLowerInvariant()`）、[`#L213`](../../scripts/package-windows.ps1#L213)（ZIP 文件 `$fullName.ToLowerInvariant()`）；[`packager/payload_rules.at#L203-L217`](../../packager/payload_rules.at#L203-L217) 的 `check_lower_path` 只对纯 ASCII 键复核一致性，[`#L822-L825`](../../packager/payload_rules.at#L822-L825) / [`#L856-L857`](../../packager/payload_rules.at#L856-L857) 直接信任传入的非 ASCII `lower_path`，最后仅在 [`#L880-L887`](../../packager/payload_rules.at#L880-L887) 对 `lowerPaths` 去重比较。客户端对照为 `D:/autostack/auto-man/crates/auto-man-install/src/provider/pacs/archive.rs#L187-L207`：`seen.insert(path.to_lowercase())`，冲突即 `unsafe or duplicate ZIP path`。
- **小写实测**（树外 `dotnet-lowercake.txt`）：.NET `String.ToLowerInvariant()` 在 U+0130 上不展开：`U+0130 => U+0130 (len=1)`，而 `i` + U+0307 保持 `U+0069 U+0307 (len=2)`。Rust/Python/JavaScript 的 Unicode full lowercase 都把 `İ` 展成 `i` + U+0307；证据中 `nodeLowerIns`、`zipLowerIns`、`zipLowerDecomposed` 均为 `U+0069 U+0307`，所以 ZIP 路径 `payload/İ.txt` 与 `payload/i̇.txt` 在客户端冲突。这是有效 Unicode 字符，不是非法路径/控制字符的特例。（注意不能用 JS/Python 的 context-sensitive 最终 sigma 规则直接代替 Rust；正确修复须采用与 Rust 同源的逐字符 full lowercase 映射并包含展开。）
- **可复现输入与步骤**（树外脚本实际执行，非推测）：
  1. 用 `package-windows.ps1` + `prep-repair` 打出正常 `alpha-app 1.0.0` ZIP（`AuroraNote.exe`、`res.txt`、清单）。
  2. 解包后原文件字节不变，在 ZIP 追加两个常规文件条目 `payload/İ.txt`（31 字节）与 `payload/i̇.txt`（`i`+U+0307，36 字节），并在包内 `files` 清单加入这两项（按 UTF-8 路径排序、SHA-256 与字节数正确），同步更新 `.zip.sha256`、`artifact.json.bytes` 与 `artifact.json.sha256` 为修改后 ZIP 的 `170711` 字节、SHA-256 `049f1fbabf47f805e4d57e274f3956136a86a0be75e7c7d7240ca8976ec30e25`。
  3. 运行公开 `pwsh -NoProfile -File scripts/package-windows.ps1 -VerifyOnly -Metadata <meta> -OutputDir <out> -ProductsFile <products> -ApprovalsFile <approvals>`（环境 `PACS_PACKAGER`/`PACS_PAYLOAD_PREP`/`PACS_INDEXER`/`PACS_CORE_BIN` 指向上述已核哈希的 `prep-repair` 与 Core）。
  4. 对同一 ZIP 放入 `artifact.json` 候选，用真实 A2R 索引器 + `publishIndex`（测试钥签名、本地 `fetchAsset` 返回修改后真实字节）签发，再把签名索引、信任和 ZIP 放入树外隔离 Core 沙箱执行 `install catalog`、`install alpha-app --yes`。
- **期望与实际**：
  - 期望：`-VerifyOnly` 对仅在 Unicode 小写后相等的两个文件报非零 `inner-verify:`（含冲突路径），与客户端一致；不应返回 `verified: true`。
  - 实际：`-VerifyOnly` **exit 0**，stdout `{"verified":true,"id":"alpha-app","version":"1.0.0","sha256":"049f1fba…","bytes":170711}`，stderr 为空。真实 Core `install catalog` **exit 0**；`install alpha-app --yes` **exit 1**，输出 `state:"failed"`、`failure.code:"provider_failed"`、`failure.message:"unsafe or duplicate ZIP path: payload/i̇.txt"`。即复核工具放行了客户端必然拒绝的候选，直接违反 AC-01 的“可对传递 ZIP 只读复核”、AC-03 的“内容错误可定位且 `-VerifyOnly` 不应通过”；这是 F-2/F-3 同类漏检的未修复语义根因。
- **证据（树外，均在本次新目录）**：`D:/autostack/plan-artifacts/plan-005/review-r2/plan005-review-r2-20261224-164523/probe-unicode.mjs`、同目录 `probe.log`、`probe-result.json`（SHA-256 `5f33e838831dd86ba9e94e2655b556bff59cd49bea7710c19072521499d372dc`）、`dotnet-lowercake.txt`。探针驱动 exit 0、wall `1881.952 ms`；结果文件保留修改后 ZIP、候选、签名索引、隔离 `state/pacs-trust.json`、Core catalog/install 的原始摘要与失败详情。
- **最小修复/复核建议**：
  1. 把打包器输入和 `check-inner` 对目录/文件两处使用的 `.NET ToLowerInvariant()` 统一改为与客户端 Rust `char::to_lowercase`/`str::to_lowercase()` 逐字符等价、含 expansion 的 Unicode 小写键实现（至少覆盖 U+0130 → U+0069 U+0307；`check_lower_path` 宜对非 ASCII 也复核或仅由受信实现生成）。`prepare_bundle` 与 `check_inner` 必须共用此口径，不能只修其中一处。
  2. 新增永久 V-03 回归：同步外层后加入 `payload/İ.txt` 与 `payload/i̇.txt`（并覆盖目录键）必须 `exit 1`、`inner-verify`、含冲突路径、无 `outer-verify`；加入纯中文/中文空格目录条目和非冲突希腊/拉丁 Unicode 正例，确认不误伤。正常包在改动后仍需通过；测试体不得编译，每例须 ≤10.000 s。
  3. 回归修复后须重新显式预构建（树外新 `prep-*`、核验新收据/A2R proof/哈希），再从已确认空闲的机器重新跑统一测试；现有 r2 `pass`、合入 `5e40d98` 和已勾选 T-06/T-07 不得作为新结论的验收依据。重新给出绑定新冻结提交的独立 final `pass` 后，merge 才可重新进入关闭门。

### 3. 首轮 F-1～F-3、NB 项及新增目录保留名观察

- **F-1**：`dirs` 循环已补 `i = i + 1`（`payload_rules.at#L809-L825`）；本轮两次统一运行中 `V-03 inner directory entries terminate with named rules and do not trap budget` 均通过，未见 `trap:Budget`，合法目录正例与非法目录 `inner-verify` 断言保留。故原 F-1 的无限循环已关闭。
- **F-2**：`scripts/package-windows.ps1#L53-L68,#L195-L200` 实际流式计算并与 ZIP 头 CRC 比较；`V-03 inner CRC32 header mismatch with unchanged data and synced outer fails inner-verify` 在两次运行中均通过，符合 `inner-verify`/CRC 断言。原 F-2 已关闭。
- **F-3**：`Ä.txt`/`ä.txt` 与目录 `APP.EXE/` 对文件 `app.exe` 的永久回归在两次运行中均通过；原示例 `Ä/ä` 已能拒绝，但 `.NET` 与 Rust 小写语义不等价这一更一般的不变量由 F-4 直接驳回，不能据此宣布整个 Unicode 冲突义务关闭。
- **NB-1/NB-2/NB-3**：按当前树核对，`valid_repo_url` 拒绝 owner/repo 的 `.`、`..` 段；`valid_core_num` 对 20 位串比较 `18446744073709551615` 且预发布数字段复用该检查，构建标识仍不设数值上限；入口新增空 `Metadata`/`OutputDir` 的具名检查，`Get-InputFiles` 的枚举/inspect 均加 `input-files:` 上下文。本轮两次统一运行内相应 V-02 URL/tag、u64 溢出、V-04 空元数据用例通过；尾点文件/NB-3 完整探针未在本补充轮新跑，相关历史实测保持在前述 r2 章节，未据此抬高本轮结论。
- **既有 NB-R2-1（保留名目录条目）**：当前代码仍仅在文件循环查 `is_reserved_rel`，目录循环没有同名检查；此前 r2 已实测并在含有该观察的情况下给出 pass，将 `payload/.auto-install.json/` 作为极端第三方目录条目记非阻断。本补充轮未重新执行该探针，保留其原非阻断记录、不新增/升级该 finding；F-4 本身已足以阻断。

### 4. 本轮实测测试、占用、失败与未完成项（不宣称完整通过）

统一命令均为（工作目录 `D:/autostack/.wt/pacs-005/auto-pacs`）：

```text
node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs
```

环境：`PACS_PAYLOAD_PREP=D:/autostack/plan-artifacts/plan-005/prep-repair`、`PACS_INDEXER=.../prep-repair/build-indexer/pacs-indexer.exe`、`PACS_PACKAGER=.../prep-repair/build-packager/pacs-packager.exe`、`PACS_CORE_BIN=D:/autostack/auto-man/target/debug/deps/auto.exe`、`PACS_TEST_ROOT=D:/autostack/plan-artifacts/plan-005/review-r2/plan005-review-r2-20261224-164523/test-tmp`、`PACS_TIMINGS_FILE=<同目录>/timings-unified*.jsonl`；无编译环境变量，未设置 `PACS_PACKAGE_FAULT`，测试内零构建。准备/执行/清理：每轮启动前由树外门禁检查 `rustc`/`cargo`/test/`auto trans` 等活跃进程，空闲须间隔 3 s 两次 `count=0`；以下占用等待与 Node wall 分开，构建准备 0 s，cleanup 在各用例 `t.after` 内、未另单列。日志、TAP、内部耗时、门禁日志均在上述树外同目录。

| 运行 | 机器占用（独立） | 实际结果、exit 与耗时 | 说明 |
|---|---|---|---|
| 第 1 次（`gate-run.mjs`） | 首检 16:47:19 +08:00 见其他代理 `node --test windows-payload.test.mjs` 与 `cargo build --release --bin auto-scape`；`unified-gate.log` 有界采样至 08:49:25Z，等待 `127398 ms`，两次空闲后启动 | `08:49:25.862Z–08:50:18.061Z`，exit **1**，外层 wall `52199 ms`；TAP `tests 22 / pass 19 / fail 3 / skipped 0`，`duration_ms 52148.6801` | 3 个**既有** index-signature/publish-index 用例因 `mkdtemp ENOENT`（评审调用未预建 `PACS_TEST_ROOT`）失败；17 个新增用例在该次全过，内部最大 `elapsed_ms=4236.133`（V-03 inner entrypoint）。列为评审准备错误，不当作产品 finding 或有效通过 |
| 第 2 次（预建树外 `test-tmp` 后重跑，`gate-run.mjs` 改写） | `unified-pass-gate.log`：16:51:00 首采样空闲，`occupancy_wait_ms=4320`（含 3 s 二次确认）后启动 | `08:51:04.398Z–08:51:49.438Z`，exit **1**，外层 wall `45039 ms`；TAP `tests 22 / pass 21 / fail 1 / skipped 0`，`duration_ms 44993.4775` | 失败为新增 `V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly`：`VerifyOnly failed: package-windows failed: inner-verify: check-inner failed: missing required field: lower_path`（TAP 该例 `duration_ms 2054.1717 ms`）。恢复原包后的复核出现该错误；具体根因/是否与同机并发有关未定位 |

- 第 1 次 17 个新增用例均有内部 `elapsed_ms`（`timings-unified.jsonl`），第 2 次成功完成函数体的 16 个新增用例有内部耗时（`timings-unified-pass.jsonl`），最大 `3799.99 ms`；失败例在断言前退出故没有内部 `elapsed_ms` 行。两次可观测的新用例耗时均 `<10.000 s`，但**这些不是“完整通过”的计时**：完整通过仍未取得。3 个既有用例第一次 ENOENT 的 TAP 耗时仅早失败值，也不作为通过证据。
- 第 2 次失败后的定向重放**未执行/未完成**：仅写好树外候选脚本 `gate-replay.mjs`（计划空闲后重跑失败用例 5 次），未在占用检查满足后启动，故没有重放结果，不能声称复现为偶发并已关闭。本轮最终统一测试状态为**失败，待完成复核项**；`reviewed_commit` 未获有效 `pass`，不写通过计时，也不把前次 r2 的 22/22 当成本轮实测。
- 本轮独立无永久化探针：F-4 的 `probe-unicode.mjs` 驱动 exit 0、实测 wall `1881.952 ms`；内部结果不是 pass：`verifyExit=0` 而 `coreInstall.status=1`，见 §2 和 `probe-result.json`。除该探针、两次统一运行及进程门禁外，本轮没有可宣称的新通过套件；没有重建任何工具。

### 5. 当前最终 verdict 与待关闭门

- **当前有效结论：`needs_fix`**（`review_scope: final`；实现树 `5e40d98…` / 原冻结 `aaac2cc…`，绑定关系见文首与 §1）。新增阻断 **F-4** 违反 Plan §5.2、SD-01 §3.3/§6 与 V-03，影响 **AC-01、AC-03**；已有 r2 `pass` 不再有效，并入的 `5e40d98…` 不能作为最终验收依据。当前编排方已在主检出 `7fc97fa…` 重开工作（Plan `executing` / `current_step: 1`），本补充复核与该恢复方向一致。
- **待关闭门**：修复 F-4 的小写等价根因（打包输入与内层复核两处）；补永久正/反例回归（`İ`/`i̇`、目录/文件冲突、中文正例）；重新显式预构建并校验收据、A2R proof 与 SHA-256；在空闲门禁下重跑统一测试并解决/说明 V-03 `missing lower_path` 的失败（含必要定向重放），使 22/22 真正 exit 0 且逐例 ≤10 s；交回独立 final review，通过后方可再次 merge。先前 merge/T-07 文档、Plan `reviewed` 与路线/归档结论须由编排方按恢复流程处理，不由本 reviewer 修改或清理。

---

## F-4 修复后终审（r3，当前有效结论）

- `plan_id`: PLAN-005
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **pass**
- `reviewed_commit`: `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`
- 审查日期：2026-12-24
- 审查者：独立 fresh-context 子代理 `plan005-review-r3`，由 lead 委派，未参与本计划实现或此前 r2/F-4 复核。本终审按 `auto-plan-review` 与 `test-discipline.md` 独立运行公开入口、统一测试和树外探针；结论限于本机源码、固定预构建产物与 pinned Core，不是外部安全认证。
- 写入边界：仅在本文件末尾追加本节并更新文首横幅与当前结论字段；未修改实现、测试、规范、Plan、AGENTS 或主检出，未合入、变基、归档或清理。本节由本 Review 文件的单独 docs-only 提交交付；该提交哈希随移交回报，不改 `reviewed_commit`。

### 1. 冻结基线、修复链与工具身份

| 项目 | 身份与核对结果 |
|---|---|
| 权威 Plan | 主检出 `D:/autostack/auto-pacs`（`main`，HEAD `dff57897f6daa8095ec5147153f4fa7aeb3643c5`）的 `docs/plans/005-windows-payload-kit.md`；Plan 文件 SHA-256 `097bf87f47151747a63a81bc897783ec3259102d15f0d19028b325db2595a920`、Git blob `6e6ba8d5f71d65cf83d5dcc7bbd380e7080584b2`。进入和写入前均未变化；工作树内旧 Plan 副本不作为依据，未修改任何 Plan。 |
| 批准语义基线 | PLAN-005 r1，`status: execution_done`、`current_step: 5`，§5.1/§5.2 打包接口、§6 的 V-01～V-05、§7 的 AC-01～AC-04 和 §9 的 F-4 修复回执均已完整读取。`new_spec_components: [docs/specs/software/windows-payload.md]`、`supersedes_spec_components: []`、`touched_goals: []`。 |
| 实现树 / 分支 | `D:/autostack/.wt/pacs-005/auto-pacs` / `codex/plan-005-windows-payload-kit`；入口 `reviewed_commit` = `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`，分支与主检出 merge-base `5e40d98578eb0422657834018d3798f166155132`。 |
| 修复链与差异面 | `5e40d98..20861b5` 只改本 Review；`20861b5..43ca357` 只改 `docs/specs/software/windows-payload.md`、`packager/payload_rules.at`、`scripts/package-windows.ps1`、`test/windows-payload.test.mjs`。`d126d4b…` 为规则与调用方修复，`43ca357…` 为编译修正，`428fd2a…` 为永久回归，`25c97d3…` 为 SD-01 同步；无其他代码/规范文件或既有 F-1/F-2 修复回退。 |
| 冻结检查 | 入口 `git status --porcelain` 为空；`pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/pacs-005/auto-pacs` 返回 `clean — ... 无任何 reparse point`（exit 0）。测试后、写入前工作树除本 Review 外无改动，最终冻结提交前再次核对仅本文件被修改。 |
| 复用预构建 | `D:/autostack/plan-artifacts/plan-005/prep-f4b`，未重建（本轮准备/构建 `0 s`）。收据 SHA-256 `7fbd34c55650e381336c6e70609d07f76aa98b3b732843ff156f25f92b1d7a57`，`git_revision` 全程绑定 `43ca357…`、`repo_root` 为该工作树；打包器 SHA-256 `cf0503519f71c02173a61c464d6ab7713802bccfeeb4ee6c7d3e28ef35e529a8`，索引器 `28099bbbda3001ceabe9a15108ce978c537943f549d24308ca3969b215bfad82`；两 `a2r-proof.json` 均为 `schema=auto.plan982.rust.proof/1`、`engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`。样本 AuroraNote `d3855507…`、QuartzPad `367a6439…`。历史 `prep-f4` 编译失败目录未用于本轮。 |
| 依赖与工具 | AutoMan checkout HEAD `ab21959abd065eac597d798bf482007734f76ced`；客户端 Core `D:/autostack/auto-man/target/debug/deps/auto.exe`，版本 `auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`，SHA-256 `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`。A2R 编译器 `auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7-dirty`，`rustc 1.98.0 (88d9e12ae 2026-08-18)`、`cargo 1.98.0`、Node `v25.2.1`、PowerShell `7.6.11`；本轮未调用编译器。 |

### 2. F-4 修复的根因闭合并核对同源语义

- **修复前根因**：`scripts/package-windows.ps1` 在输入、ZIP 目录与 ZIP 文件三处用 `.NET ToLowerInvariant()` 生成 `lower_path`；Auto 的 `check_lower_path` 对非 ASCII 调用者提供的键不作校验，直接放入冲突表。Rust `str::to_lowercase()` 将 U+0130 展开为 `i`+U+0307，.NET 不展开，故 F-4。
- **修复后数据流**：`scripts/package-windows.ps1` 的输入枚举只写 `path/bytes/sha256`（[`#L85-L112`](../../scripts/package-windows.ps1#L85-L112)），ZIP 目录只写 `path`，ZIP 文件只写 `path/bytes/sha256`（[`#L166-L226`](../../scripts/package-windows.ps1#L166-L226)）；没有生成或传递 `lower_path` 的路径。
- **Auto 自己计算并共用口径**：`check_lower_path` 已删除。`prepare_bundle` 用 `let low = p.clone().lower()`，将同一冲突键送入排序查重并同时检查生成清单碰撞（[`payload_rules.at#L596-L637`](../../packager/payload_rules.at#L596-L637)）；`check_inner` 对目录去尾 `/` 后取 `name.clone().lower()`，对文件取 `fullPath.clone().lower()` 与 `rel.clone().lower()`，目录和文件键进入同一 `lowerPaths` 后排序查重（[`#L791-L866`](../../packager/payload_rules.at#L791-L866)）。`prepare_bundle` 与 `check_inner` 都不再读取调用者的折叠键。
- **与 Rust 同源（实查编译产物）**：`prep-f4b/build-packager/rust/src/a2x_runtime.rs#L1121` 的实际生成源码是 `pub fn a2x_str_lower(s: &str) -> A2xResult<A2xStr> { a2x_str_clone(&s.to_lowercase()) }`；同目录 `generated.rs` 在四个修复点均调用 `a2x_str_lower`。客户端 `archive.rs#L187-L207` 在目录去尾 `/` 后将 `path.to_lowercase()` 插入 `seen` 并拒绝重复；其 `path` 分别为原始文件全路径或去尾 `/` 的目录路径。两侧都是 Rust 整串 `to_lowercase()`（本轮工具链为 `rustc 1.98.0`），包含长度展开和 Rust 的上下文小写（如 Final Sigma），不是 JS/Python 代替实现。输入侧相对键与内层 `payload/` 全路径只相差固定前缀；清单碰撞仍按相对键判断，因此同一冲突不变量在两个入口一致。
- **旧路径清理**：源码、测试和 SD-01 检索不到 `lower_path`、`check_lower_path`；`package-windows.ps1#L67` 的 `ToLowerInvariant()` 只用于 SHA-256 十六进制串的格式归一，不参与路径键。仍有 `lower_ascii` 用于设备名/保留名/扩展名等 ASCII 常量规则及清单自引用检查，不进入冲突键集合，未用于本次 Unicode 冲突比较。
- **SD-01 同步**：该修复只将 §3.3 第 2 项改为统一完整 Unicode 小写、保留长度展开、与客户端 `path.to_lowercase()` 同义，并明确输入与 ZIP 内层共用 Auto 规则、不从调用者折叠键推断。与生成 Rust/Core 行为实测一致；其余契约未改。

### 3. 本轮实测：统一验证、定时口径、F-4 反例与正面对照

工作目录 `D:/autostack/.wt/pacs-005/auto-pacs`，独立运行（工作树只读，环境与临时目录在树外）：

```text
node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs
```

```text
PACS_PAYLOAD_PREP=D:/autostack/plan-artifacts/plan-005/prep-f4b
PACS_INDEXER=D:/autostack/plan-artifacts/plan-005/prep-f4b/build-indexer/pacs-indexer.exe
PACS_PACKAGER=D:/autostack/plan-artifacts/plan-005/prep-f4b/build-packager/pacs-packager.exe
PACS_CORE_BIN=D:/autostack/auto-man/target/debug/deps/auto.exe
PACS_TEST_ROOT=D:/autostack/plan-artifacts/plan-005/review-r3/plan005-review-r3-20261224-1723/test-tmp
PACS_TIMINGS_FILE=D:/autostack/plan-artifacts/plan-005/review-r3/plan005-review-r3-20261224-1723/timings-unified.jsonl
```

`PACS_TEST_ROOT` 预先创建为空目录，`PACS_TIMINGS_FILE` 为本轮新文件，未设置 `PACS_PACKAGE_FAULT`；未把之前 `f4-tests` 的实现者运行当作本轮通过证据。实现者日志已读并与本轮独立结果核对（关键计数和 F-4 反例哈希一致），但下述计时均来自本轮新执行。

| 检查 | 本轮实测（时间与退出码分开） | 结果 |
|---|---|---|
| 预构建准备 | 复用上述已核哈希/proof 的 `prep-f4b`，本轮准备/构建 `0 s`；未启动 `cargo`、`rustc`、`auto trans` | 通过（复用，非重建） |
| 统一测试门禁 | 09:23:15.564Z 手工抽查仍有其他任务 `rustc` 清理配置和 `auto run`；门禁日志在 09:23:49.149Z 首次 `count=0`，09:23:52.509Z 立即二次确认 `count=0`；**占用等待 3,579.2 ms**（每 5 s 有界采样，本次窗口 3.579 s <60 s，未被并入测试） | 空闲后启动 |
| 统一测试执行 | 09:24:16.046Z–09:25:08.698Z，`exit 0`，外层 wall `52,648.553 ms`；TAP `tests 23 / pass 23 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 52,424.025 ms`；stderr 0 字节。5 个既有 + 18 个新增全部执行，0 排除 | **23/23 pass** |
| 统一测试清理 | Node TAP 子用例 `duration_ms` 包含 `t.after` 清理与包装收尾；本轮 18 个新用例的 `TAP - 体内 elapsed` 差为 1.3214～10.5012 ms、合计 51.4751 ms（这是可观测差值，不冒充 Node 单列的总清理时长；外层与 TAP 总窗还含 Node 启动/退出）。运行后 `test-tmp` 为空，未留子目录；各例未报 cleanup 失败 | 清理完成 |
| 独立 F-4 原反例重放 | 复制原 r2 探针脚本到本轮新 scratch 后，用当前公开 `package-windows.ps1 -VerifyOnly`、prep-f4b 及真实 A2R 索引器/`publishIndex`/pinned Core 重跑；驱动 exit 0、wall `1,667.422 ms`。修改后 ZIP 170711 字节、SHA-256 `b34abc17…`，`-VerifyOnly` **exit 1**：`inner-verify: check-inner failed: duplicate or case-conflicting archive path: payload/i̇.txt`；签名索引 `install catalog` exit 0，`install alpha-app --yes` **exit 1**，`provider_failed: unsafe or duplicate ZIP path: payload/i̇.txt` | F-4 两侧一致拒绝，关闭 |
| 独立正面对照（单个 `İ`） | 打包器公开入口打包仅含 `İ.txt`（无 `i̇.txt`）的 `gamma-app`：打包 exit 0、`-VerifyOnly` exit 0 `verified:true`、真实 `publishIndex` 本地返回该 ZIP、Core `install catalog` exit 0 且 `install gamma-app --yes` exit 0；驱动 exit 0、wall `1,565.646 ms` | 不误杀合法 U+0130 路径 |
| 不受信 `lower_path` 防绕过 | 直接调用 `pacs-packager.exe check-inner`，给原冲突 ZIP 的 5 个条目都加伪造的不同 `lower_path`（目录/文件键均由调用者虚构）：stdout 仍为 `duplicate or case-conflicting archive path: payload/i̇.txt` 与 `value:1`；A2R 进程 exit 0 是语言约定，`value:1` 是失败结果 | 伪造键不参与判定，原冲突仍拒 |

本轮统一测试中 5 个既有用例的 TAP `duration_ms` 分别为 3.5815、0.6475、118.6249、69.6617、157.841 ms，均通过。18 个新用例逐例实测如下（“体内”是 `testCase` 包装器 `performance.now()` 差值，含 setup、子进程、断言但不含 `t.after`；TAP 值含 `t.after` 清理与包装收尾；差值不是纯清理剖析）：

| TAP 序号 | 新用例 | 体内 elapsed ms | TAP duration_ms | TAP−体内 ms |
|---:|---|---:|---:|---:|
| 6 | V-01 two products package with hidden/unicode resources and VerifyOnly is read-only | 2989.559 | 2996.3047 | 6.7457 |
| 7 | V-02 registry IDs, duplicate IDs, delivery and system-installer rejections name fields | 3430.634 | 3435.6958 | 5.0618 |
| 8 | V-02 metadata version, commit, summary and title mutations are named | 4000.122 | 4002.6399 | 2.5179 |
| 9 | V-02 entrypoint and runtime mutations are rejected with named fields | 3089.701 | 3091.9238 | 2.2228 |
| 10 | V-02 URL and tag mutations and non-GitHub URLs are rejected with named fields | 3374.082 | 3376.4316 | 2.3496 |
| 11 | V-02 approved repository conflict uses default approvals and is rejected before staging | 504.632 | 505.9534 | 1.3214 |
| 12 | V-02 unapproved local candidate passes indexer gate only after test whitelist, before any download | 821.214 | 823.7305 | 2.5165 |
| 13 | V-03 outer tampering of ZIP bytes and artifact version is outer-verify and restores cleanly | 3607.097 | 3608.9767 | 1.8797 |
| 14 | V-03 outer tampering of artifact bytes and .zip.sha256 is outer-verify and restores cleanly | 3480.927 | 3482.5143 | 1.5873 |
| 15 | V-03 inner missing, extra, wrong hash and wrong manifest identity fail inner-verify with synced outer | 3400.355 | 3402.2366 | 1.8816 |
| 16 | V-03 inner entrypoint omission, case collision, reserved names and self-reference fail inner-verify | 4176.355 | 4177.9951 | 1.6401 |
| 17 | V-03 inner directory entries terminate with named rules and do not trap budget | 3149.977 | 3151.7349 | 1.7579 |
| 18 | V-03 inner CRC32 header mismatch with unchanged data and synced outer fails inner-verify | 2220.701 | 2222.4703 | 1.7693 |
| 19 | V-03 inner non-ASCII and dir-vs-file case collisions fail inner-verify with synced outer | 3551.256 | 3553.5922 | 2.3362 |
| 20 | V-03 Unicode full lowercase input collision is rejected before staging | 525.022 | 526.4944 | 1.4724 |
| 21 | V-04 repeat output and overlapping InputDir/metadata are rejected without touching existing data | 3165.490 | 3167.7076 | 2.2176 |
| 22 | V-04 injected compress, cleanup and commit-occupancy failures leave no partial candidate | 3139.809 | 3141.5051 | 1.6961 |
| 23 | V-05 real A2R indexer, signed snapshot and AutoMan Core install, launch, receipt and corrupt-zip isolation | 3644.453 | 3654.9542 | 10.5012 |

- **≤10.000 s 门槛**：最大体内 `elapsed_ms` 为 **4,176.355 ms**（序 16），最大 TAP `duration_ms` 为 **4,177.9951 ms**（序 16，含清理等收尾）；F-4 直接回归序 17/19/20 的 TAP 分别为 3,151.7349 / 3,553.5922 / 526.4944 ms，全部远低于 10,000 ms。`testCase` 包装器在函数体结束后断言 `elapsedMs <= 10_000`；该断言本身只量体内，因此本轮额外用含 `t.after` 的 TAP 精确值逐一复核 18 例，未用平均值或舍入掩盖超限。
- **永久回归断言确实覆盖 F-4**：[`test/windows-payload.test.mjs#L596-L630`](../../test/windows-payload.test.mjs#L596-L630) 的目录正例新增 `payload/中文 目录/` 并 `verifyOk`；[`#L673-L736`](../../test/windows-payload.test.mjs#L673-L736) 在同步 ZIP 外层摘要/长度和包内清单后分别加入 `payload/İ.txt` + `payload/i̇.txt` 与 `payload/İdir/` + `payload/i̇dir/`，断言 exit 1、`inner-verify`、`case-conflicting|duplicate`、含 `i̇` 且不是 `outer-verify`（文件对还显式断言），最后恢复原包并 `verifyOk`；新增 [`#L738-L751`](../../test/windows-payload.test.mjs#L738-L751) 真的把两个冲突文件写进 `InputDir`，断言公开入口 exit 1、`input paths conflict by case or duplicate`、含 `i̇` 且不产生 `$out`。此前 r2 的 `Ä/ä`、`APP.EXE/` 对 `app.exe` 断言仍在。断言检查的是实际行为，不是仅测试总数。
- **测试体零编译**：新用例调用 `writeBasicSample`（在树外 scratch 写短字节样本）、公开 PowerShell 入口和预构建 Core/索引器/packager 子命令；未调用 `prepare-payload-tools.mjs`、`cargo`、`rustc` 或 `auto trans`。`runPwsh` 显式传 `PACS_PACKAGER`，打包脚本只调用预构建打包器和 .NET ZIP/哈希 API；统一运行在 52.6 s 内完成 23 个真实进程用例，且本轮准备阶段无编译。旧 V-03 `missing lower_path` 是已删除中间字段的报错，在当前树上不再出现过：序 13、14 的恢复及通过断言均成功，源码无该字段读取。

探针/对照证据均在本轮新树外目录 `D:/autostack/plan-artifacts/plan-005/review-r3/plan005-review-r3-20261224-1723/`：`unified.tap`、`unified-summary.json`、`timings-unified.jsonl`、`occupancy-unified.log`、`probe-unicode-f4/probe-result.json`（驱动 `probe-unicode.log`）、`probe-control-and-spoof/probe-result.json` 及 `probe-structure/probe-structure-result.json`。F-4 重放结果与实现者留存 `.../f4-tests/probe-unicode-f4/probe-result.json` 的 ZIP 长度/摘要、`verifyExit=1`、Core `catalog=0/install=1` 一致；本轮仍以自己新跑的退出码、消息、哈希为准。

### 4. AC-01～AC-04、V-01～V-05、SD-01 与残余边界

| 验收 / 验证 | 本轮覆盖（当前提交的实际证据） | 判定 |
|---|---|---|
| AC-01；V-01、V-03 | 统一运行序 6（V-01 两产品/独立枚举/只读哈希）及序 13～20（外层/内层、目录、CRC、冲突、输入前拒）全部 pass；F-4 真实反例由公开 `-VerifyOnly` 与 Core 两侧拒绝，正例单 `İ` 两侧接受；外层同步后的 Unicode 目录/文件冲突位于同一 inner 键集合 | 通过（F-4 关闭） |
| AC-02；V-02 | 统一运行序 7～12 全部 pass（登记/schema/delivery/system-installer、元数据与入口/运行时/URL/tag、批准仓库、真实 A2R 索引器与 `publishIndex` 白名单/下载前拒绝）；F-4 diff 未改这些校验路径，只改路径折叠键及测试 | 通过 |
| AC-03；V-03、V-04 | 序 13～22 全部 pass；外层失败与内层失败仍区分并恢复，重复输出/重叠/清理/提交占用保护保留；F-4 公开 `-VerifyOnly` 为 `inner-verify` 且非外层掩盖；真实 Core 对同一损坏候选拒绝 | 通过 |
| AC-04；V-05 | 统一运行序 23 真实 A2R 索引器 + `publishIndex` 测试钥签名 + pinned Core 验收 pass；本轮独立正面对照（单 `İ`）又走通真实签名索引、`catalog`、`install`；F-4 负对照中 `catalog` exit 0 而 `install` exit 1 证明拒绝发生在载荷路径校验而非索引不合法 | 通过 |

- **既有 F-1～F-3/NB-1～NB-3 未被破坏**：本轮序 17（目录条目循环规则）、序 18（CRC 头与实际数据）、序 19（非 ASCII/目录-文件冲突）均 pass；修复 diff 未触碰已关闭的目录递增、CRC 反射校验、仓库 `.`/`..`、`u64` 边界、参数诊断校验。相关结论复用 r2 实测与本轮回归，不将旧证据冒充新跑。
- **SD-01 与规格管理**：本轮相对上一 review 唯一的规范改动是 §3.3 完整 Unicode 小写及 Auto 共用口径；其描述与实际 Auto/Core 实现一致。`new_spec_components` 指向实际存在的 [`docs/specs/software/windows-payload.md`](../specs/software/windows-payload.md)，`supersedes_spec_components: []`（未改索引 v1）、`touched_goals: []`（未改目标）；无 legacy `specs.json`。SD-01 的 `official-release-index.md` 链接目标存在；相对 README 的 `../../../README.md#准备索引生成器` 目标存在且锚点标题为 `## 准备索引生成器`；README 的 `docs/specs/software/windows-payload.md` 链接存在。
- **NB-R2-1 仍按原非阻断保留**：本轮又独立重放 `.../probe-structure`（驱动 exit 0、wall `3,784.848 ms`）：正常中文文件+合法目录 `-VerifyOnly` exit 0，重复目录 exit 1 `inner-verify`；手工构造的 `payload/.auto-install.json/` 目录条目仍被 `-VerifyOnly` exit 0 放行，而同一候选经真实签名索引后 Core `install catalog` exit 0、`install alpha-app --yes` exit 1（`provider_failed`，创建回执时 os error 5）。源码的目录循环仍未调用 `is_reserved_rel`，SD-01 §6 的“无保留路径占用”总述与该极端第三方目录条目边界仍有措辞落差；但本工具自身生成的 ZIP 从不写目录条目，正常打包/复核/安装路径不受影响，客户端目录循环也未前置拒绝。该边界与 r2 时完全相同，仍是非阻断，不擅自放宽原验收，也不把它当作 F-4 回归。未发现其他新的阻断或非阻断 finding。

### 5. 终审结论与合并门

- **结论**：`verdict: pass`（`review_scope: final`），冻结 `reviewed_commit = 43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`，`plan_revision = 1`。F-4 阻断已关闭；不再有需 work 修复的检查。此前 r2 pass 因 F-4 失效，F-4 needs_fix 工作已在本提交验收；当前 pass 仅绑定本提交，不声称已合入任何分支。
- **剩余 merge/closeout 门（均由编排方或 merge 阶段执行，本轮未做）**：① 在主检出登记本轮 `stage: review` 的 `pass` 回执并固定上述 `reviewed_commit`/本 docs-only 提交，然后执行 **merge T-07**；② 按 Plan §5 更新设计的交付状态和路线 005 的证据链接，写交付报告，核对工具使用说明/006 交接；③ 通过守卫对专用工作树及组目录做归档与清理，记录守卫检查和最终提交，确认主检出/计划归档计数。完成这些之前不得宣称合入、交付或清理完成。
