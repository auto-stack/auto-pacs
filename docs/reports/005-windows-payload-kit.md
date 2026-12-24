# PLAN-005 交付报告：Windows x64 用户级应用公共打包工具

- 交付日期：2026-12-24
- 状态：已合入、归档并清理（公共打包工具、规范与文档交付；交付当时未上传、签发或部署，真实 AutoEdit 发行后续已由 [006](../plans/archived/006-auto-edit-pilot.md) 完成，见 [006 交付报告](006-auto-edit-pilot.md)）
- 关联计划：[005 Windows 公共打包工具](../plans/archived/005-windows-payload-kit.md)
- 独立终审：[005 Windows x64 用户级应用公共打包工具 · 独立终审](../reviews/005-windows-payload-kit.md)（`review_scope: final`，最新 r3 `pass`；`reviewed_commit` `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`，docs-only 复审提交 `625165e`）
- 规范增量：SD-01 → [Windows x64 用户级公共载荷规范](../specs/software/windows-payload.md)
- 相关设计：[多应用发行](../design/official-artifact-distribution.md#multi-app)；路线：[第一阶段](../roadmaps/auto-pacs-roadmap.md#phase-1)；使用说明：[README Windows x64 公共打包](../../README.md#windows-x64-公共打包)

## 合入与提交

| 项目 | 身份 |
|---|---|
| 权威工作树 / 分支 | `D:/autostack/.wt/pacs-005/auto-pacs` / `codex/plan-005-windows-payload-kit` |
| 原实现基线 | `083a00ae90a44dce06c64bbb91573de2a02501b2`（001、002、004 已交付） |
| `reviewed_commit`（r3） | `43ca3570ab2bd85496d9aaa6319f1037b9d9dbb3`；最终 F-4 修复链 `d126d4b` + `43ca357`，回归 `428fd2a`，规范 `25c97d3`，F-4 复核记录 `20861b5`；`prep-f4b` 绑定该提交 |
| rebase 等价 | 以 `git range-diff 5e40d98..625165e 34544bb..e1268fa` 对齐（全部 `=`）：`20861b5→a51ae45`、`d126d4b→ef048eb`、`428fd2a→91cd272`、`25c97d3→648064f`、`43ca357→22baa22`、`625165e→e1268fa`。代码/测试/规范树与 `43ca357` 逐字节相同，跨版本树差只有主检出 Plan 与 Review 文档 |
| 合入 | 合入前 `main` `34544bb`；`main` 以 `--ff-only` 快进至 `e1268fa765e202a104d481542508bbad51726b99`。已审代码 equiv 为 `22baa22`。归档、路线/设计更新与本报告为后续 docs-only 收尾提交 |
| History note | 中途一次并发合入曾到 `5e40d98`；独立复审随后发现 F-4（.NET 与 Rust Unicode 小写不等价），旧 pass 被撤回并以 `needs_fix` 重开。在 `dff5789`/`7fc97fa` 恢复工作后，F-4 修复通过新的 r3 final review，才在 `e1268fa` 重新合入；旧 pass/旧计时不再作为交付依据 |

最终历史中 `5e40d98`、`d5cdd28`、`fee12e7`、`edb8f87` 等保留了首轮 F-1～F-3 修复；`ef048eb`、`22baa22`、`91cd272`、`648064f` 是 F-4 的修复、回归与规范提交；`e1268fa` 为最终 rebased review 记录。

## 交付范围

- **公共打包入口**（`scripts/package-windows.ps1`、`scripts/prepare-payload-tools.mjs`）：从 `-InputDir` 与元数据组包；校验产品登记与准入边界（只接受 `user-zip`，`system-installer` 与无远端产品不生成候选）；在 `$OutputDir` 父目录同卷独立暂存 ZIP、摘要和 `artifact.json`，全部复核通过后 `Directory.Move` 原子提交。失败不覆写旧输出，清理失败报告 `leftover temporary data at:`；`-VerifyOnly` 只读复核，不执行包内程序。
- **A2R 规则与记录**（`packager/payload_rules.at`、`packager/main.at`）：校验元数据（含 `u64` semver 边界、URL 段、已批准仓库冲突）、输入路径（含重解析点拒绝、保留名、Unicode 完整小写冲突）、生成包内 `payload/resources/release-manifest.json`、16 字段单项 `artifact.json` 和 `.zip.sha256` 预期摘要；`check-outer` / `check-inner` 记录和清单一致性检查。
- **ZIP 内层复核**：`-VerifyOnly` 按 ZIP 条目逐条解压，校验读取字节数、SHA-256、CRC-32 与中央目录声明；拒绝缺项/多项/清单错值/入口遗漏/大小写冲突/保留路径/自引用，接受合法目录条目并拒绝冲突目录（`payload`、`payload/res/`、中文目录）。**F-4 修复**后 `prepare_bundle` 与 `check_inner` 的输入/目录/文件冲突键全部在 Auto 中由 `Str.lower()` 计算，等价客户端 Rust `str::to_lowercase()`（含 U+0130 → `i`+U+0307 展开）；PowerShell 不再传入或信任 `lower_path`。
- **永久测试**（`test/windows-payload.test.mjs`、`test/support/zip-codec.mjs`）：覆盖 V-01～V-05（18 个新增用例，另扩展既有 V-03 条目的断言；5 个既有 signature/publish 用例保留）；新增 F-4 的文件对、目录对与真实 InputDir 输入冲突回归，中文目录正例；F-1 目录循环、F-2 CRC-32、F-3 Unicode 冲突回归保留。测试体零编译，消费显式预构建产物。
- **文档**：README 的 Windows x64 公共打包说明；SD-01 的 Windows 载荷规范；设计交付状态与路线 005 行；`handoff-006` 示例输入与双样本候选（`alpha-app`、`beta-reader`）在树外供 006 使用。
- **不做的事**：不上传 Release、不签发正式索引、不改任何正式产品候选/密钥、不部署站点、不改 Go/Node 发布工具或 AutoMan 客户端；这些边界与 006 的真实产品试点分开。

## 最终验证（`reviewed_commit` `43ca357`，测试体零编译）

| 测试模块 / 实际范围 | 结果、计数与耗时 | 准备/构建 | 清理 | 备注 |
|---|---|---|---|---|
| 显式预构建 `node scripts/prepare-payload-tools.mjs --out D:/autostack/plan-artifacts/plan-005/prep-f4b`（`43ca357`） | 成功；A2R proof 打包器/索引器 `engine=a2r, a2r_dispatches=1, legacy_dispatches=0`；打包器 SHA-256 `cf0503519f71c02173a61c464d6ab7713802bccfeeb4ee6c7d3e28ef35e529a8`，索引器 `28099bb…`，收据 SHA-256 `7fbd34c5…` | 外层 build wall `99,765.287 ms`（auto trans×2 + debug rustc×4），占用等待 `18,346.816 ms` 单列；`prep-f4` 早先因 `d126d4b` 的 move-required 编译失败，由 `43ca357` 修正后才构建 | 树外目录；构建中间产物未进入检出 | 收据 `git_revision=43ca357…`；Core `1939d70350c157e1a786e1b56347061dc2eab056f1a01eb1b958799a8be82582`；工具链 Node `v25.2.1`、PowerShell `7.6.11`、rustc `1.98.0` |
| 实现阶段统一运行 `node --test --test-reporter=tap test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs` | **23/23 pass**（18 新增 + 5 既有，0 fail/skip/cancel）；exit 0；TAP `duration_ms 56,972.7767 ms`，外层 wall `57,046.136 ms`；最大新增 `elapsed_ms 7,023.132 ms` / TAP `7,029.8127 ms` | 预构建 `prep-f4b` 复用，测试内 0 构建 | 各例 `t.after` 在 TAP duration 内；无 cleanup 失败 | 占用等待 `1,918.387 ms` 单列；`PACS_TEST_ROOT` 树外预建；日志 `D:/autostack/plan-artifacts/plan-005/f4-tests/{unified.tap,timings.jsonl,summary.json}` |
| 独立终审 r3 统一运行（`plan005-review-r3`，fresh context） | **23/23 pass**（exit 0；0 fail/cancel/skip/todo）；外层 wall `52,648.553 ms`，TAP `duration_ms 52,424.025 ms`；18 新例最大体内 `4,176.355 ms` / 最大 TAP `4,177.9951 ms`（均 ≤10.000 s，含 `t.after`）；5 既有 `3.5815`–`157.841 ms` | 复用已核哈希/proof 的 `prep-f4b`，准备/构建 `0 s`；未启动 cargo/rustc/auto trans | `t.after` 计入每例 TAP（差值合计 `51.4751 ms`，Node 未单列总清理）；运行后 test-tmp 为空、无 cleanup 失败 | 占用等待 `3,579.2 ms` 单列；日志 `D:/autostack/plan-artifacts/plan-005/review-r3/plan005-review-r3-20261224-1723/`（unified.tap、timings-unified.jsonl、occupancy 等） |
| F-4 原反例独立重放 | 同步外层后加入 `payload/İ.txt` + `payload/i̇.txt`：`-VerifyOnly` **exit 1** `inner-verify: ... duplicate or case-conflicting archive path: payload/i̇.txt`；真实签名索引 Core `install catalog` exit 0 而 `install alpha-app --yes` exit 1 `provider_failed: unsafe or duplicate ZIP path: payload/i̇.txt` | 无构建；预构建与 Core 哈希已核 | 树外 scratch | 两侧一致拒绝；probe wall `1,667.422 ms`（r3）；实现者先出的同结果见 `f4-tests/probe-unicode-f4/probe-result.json` |
| F-4 正面对照与防绕过 | 单个 `İ.txt` 合法包：打包/VerifyOnly/真实 index+Core 安装全部 exit 0；给冲突 ZIP 5 条目伪造不同 `lower_path` 后直接 `check-inner` 仍 `value:1` 冲突拒绝 | 无构建 | 树外 scratch | 不误杀合法 Unicode；旧 `lower_path` 不再参与判定 |
| 既有 5 个 signature/publish 用例 | 5/5 pass（非本轮新增义务） | 无 | 用例内 | 保留在统一运行中 |

F-4 修复后测试新增义务：扩展 `V-03 inner non-ASCII and dir-vs-file case collisions...`（U+0130 文件对、目录对、路径、错误标记）与 `V-03 inner directory entries...`（中文目录正例）；新增 `V-03 Unicode full lowercase input collision is rejected before staging`（真实 InputDir 两个冲突文件在 prepare 被拒、无 `$out`）。原始 TAP 中对应用例 TAP 为 `3,553.5922`、`3,151.7349`、`526.4944 ms`（r3 独立运行）。

### 已关闭的历史 finding

- **F-1**：`check_inner` `dirs` 循环补 `i = i + 1`；目录路径与 `seen` 键冲突检查、合法目录条目回归通过。
- **F-2**：`-VerifyOnly` 流式计算 CRC-32 并与 ZIP 头字段比对（含清单与 deflate 条目）；不安全/错误 CRC 报 `inner-verify`。
- **F-3**：非 ASCII 大小写冲突（`Ä/ä`、目录/文件冲突）已能拒绝；其一般不变量由 F-4 继续收紧。
- **F-4**：用 Auto `Str.lower()` 取代 PowerShell `ToLowerInvariant()` 和外部传入 `lower_path`；输入与 ZIP 内层使用同一 Rust `to_lowercase` 语义；原反例的 `-VerifyOnly` 与 Core 拒绝一致，新增永久正反例。**r3 独立终审 pass；0 阻断 finding。**
- **NB-1～NB-3**：repository owner/repo `.`/`..` 拒绝、semver `u64` 边界、空 Metadata 与输入诊断阶段前缀；在首轮修复后回归并通过。

## 残留限制（非阻断）

- **NB-R2-1**：第三方手工 ZIP 可包含目录条目 `payload/.auto-install.json/`（或 `.auto-launch-target/`），`-VerifyOnly` 目前接受而真实 Core 会在后续写回执/文件阶段失败；本打包器从不生成目录条目，正常包不受影响。仍作为非阻断边界留档于 Review，未在 005 扩大范围修复。
- `scripts/publish-index.mjs` 的 `githubRepository` 正则仍接受 `.`/`..` 段；有人绕过 005 打包器手工构造候选用它时可能出现该输入。005 的打包入口已拒绝；这是发布工具既有边界，非 005 产物缺陷。
- 未进行任何外部发布、签名或部署；真实 AutoEdit 的构建、共存验收与 release 由 006 按正式授权推进。Auto Store 远端缺失、其他产品准入均不在 005 范围。
- 历史 Review 保留首轮 `needs_fix`、r2 `pass`、F-4 `needs_fix` 及 r3 `pass` 的证据链；**最新有效结论以 r3 与文首横幅为准**。

## 归档、清理与交接

- `docs/plans/005-windows-payload-kit.md` 已用 `git mv` 移至 `docs/plans/archived/`，所有入站链接（design、roadmap、006、archived 004、Review、README/规范/auto-man）已同步；存档 Plan 状态 `archived`，T-01～T-07 全完成。归档、路线/设计更新、006 入站链接与本报告由 docs-only 提交 `b8f21820b997e3c7712769446e2552d75350f00d` 发布；最终 cleanup 回执为紧随的 docs-only 提交。
- 移除前 `wt-guard.ps1` 对工作树与 scratch 均 clean（0 reparse point），`git status --porcelain` 为空，reviewed 提交已在 `main`。已移除工作树 `D:/autostack/.wt/pacs-005/auto-pacs`、已合入分支 `codex/plan-005-windows-payload-kit`、空群组目录 `D:/autostack/.wt/pacs-005`；`git worktree list` 仅剩 main。
- 树外作用域 `D:/autostack/plan-artifacts/plan-005/`（1,166 文件、567 包括根的目录、200,014,635 逻辑字节，0 reparse point）在把 `handoff-006`（22 文件、517,556 字节）、`prep-f4b`（25 文件、23,229,761 字节）与 4 个 F-4 证据副本（`f4-range-diff.txt`、`f4-probe-result.json`、`f4-unified.tap`、`f4-timings.jsonl`）移交到 `D:/autostack/plan-artifacts/plan-006/` 后整体删除。`plan-006` 所收副本供后续真实 AutoEdit 试点复用，不作为 005 新的验收输入；原 `plan-005` 的摘要、哈希与退出码已折入本报告、存档 Plan 与 Review。
- 无远端变更、无上传/签发/部署、无产品仓写入；`.retention/policy.json` 已登记 005 的 merge closeout。真实 AutoEdit 的构建与发布由 006 独立授权与验收。
