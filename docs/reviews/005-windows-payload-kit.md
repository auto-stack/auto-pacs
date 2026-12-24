# PLAN-005 Windows x64 用户级应用公共打包工具 · 独立终审（T-06）

- `plan_id`: PLAN-005
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **needs_fix**
- `reviewed_commit`: `572424d0f8f5d7b099389123e3fbe670866ab8b1`
- 审查日期：2026-12-24
- 审查者：独立子代理 `plan005-reviewer`（由 lead 委派，fresh context，未参与本计划实现）。在同一个冻结实现树上只读检查代码、测试、规范并独立执行用例和树外反例探针；本复核限于本机源码、预构建工具与客户端 Core 行为，不是外部审计或安全认证。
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
