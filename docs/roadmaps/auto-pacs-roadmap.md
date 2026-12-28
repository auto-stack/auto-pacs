# AutoPacs 官方制品发布与目录站点路线

2026-12-28 · 第 7 版 · [设计](../design/official-artifact-distribution.md#multi-app) · [产品登记](../../catalog/products.json)

**已交付**　AutoScape 0.1.1（Windows x64 + Linux arm64，保留 0.1.0 Windows x64）、AutoEdit（Windows x64 0.5.2，Linux arm64 0.5.1）、AutoExplorer 0.1.1（Windows x64 + Linux arm64，保留 0.1.0 Windows x64）、AutoShell (ash) 0.5.2（Windows x64 + Linux arm64）、AutoTodo 2.1.1（Windows x64 + Linux arm64）、AutoReader 0.1.0（Windows x64）、Auto Store 0.1.1（Windows x64 + Linux arm64 + Linux x64）、AutoJade 0.6.1（Windows x64 + Linux arm64）、AutoCalendar（Windows x64 0.5.2，Linux arm64 0.5.1）与 AutoCalc（Windows x64 2.1.1，Linux arm64 2.1.0）已上线稳定签名索引（sequence 15，`official-20261223`），安装 CLI 与[官网目录](https://pacs.auto-lang.cn/)已联通。AutoOS 管理准入与签发策略，AutoPacs 维护发布和官网，AutoMan 负责安装。

2026-12-28 · [PLAN-021 原生桌面版](../reports/021-native-desktop-releases.md) 已发布并回读稳定序列 **15**，Windows x64 新增 AutoCalc 2.1.1、AutoCalendar 0.5.2 和 AutoEdit 0.5.2。见[两平台原生发布要求](../guides/multi-platform-release-guide.md)。

后续新发和补发统一执行 [PLAN-022 原生 release 编译规范](../specs/software/release-build.md)。序列 15 记录历史交付状态。AutoEdit 0.5.2 的 Windows 宿主仍用 AV 执行界面，后续发行须改为应用本体提前编译。

## M1 · 单产品基线

| Plan | 交付与完成条件 | 依赖 |
|---|---|---|
| [001 官方制品与签名索引](../plans/archived/001-official-artifact-index.md) | **已交付并归档（2026-12-23）**。`auto-pacs` `main` `1b30e11` 交付 A2R 生成器、SD-01 规范、公开信任锚点（`official-20261223`）与在线 `/v1/stable/index.json`；AutoScape `v0.1.0` Release 已核对。**双端升级（2026-12-27）**：[020 Plan](../plans/archived/020-auto-scape-v0.1.1-dual-platform-release.md) 发布 `auto-scape@0.1.1`（`fe3c2df264d7…` / Release `v0.1.1`）覆盖 `linux/aarch64`（`35,208,215 B`）与 `windows/x86_64`（`39,996,352 B`），上线 `stable seq 14`（完整保留 `0.1.0`）。 | 已满足。 |
| [002 AutoMan 原生制品 CLI](../plans/archived/002-signed-artifact-cli.md) | **已交付并归档（2026-12-23）**。`auto-man` `master` `ab21959` 经正式 `/v1/stable/index.json`（`official-20261223`）和受限系统 `PATH` 完成安装、启动及状态回读；独立裸机发行验证留待后续批次。 | 已满足（001 已归档）。 |
| [003 官网软件目录](../plans/archived/003-auto-pacs-web-catalog.md) | **已交付并归档（2026-12-23）**。`auto-pacs` `main` `2b0a1c9` 上线正式目录（`1acb0f0a...`），`auto-lang` `master` `a2b896c303` 接入顶栏入口（`20261223-a2b896c303`）；网页、签名索引与真实 CLI 指向同一份正式发布。 | 已满足（001、002 均已归档，M1 闭合）。 |

<a id="phase-1"></a>
## 第一阶段 · 从一个可安装应用扩到两个（2026-12-25 已交付）

**退出条件**　普通用户根据官网上的命令，从同批签名索引安装 AutoScape 和 AutoEdit。在同一安装根下可分别启动，版本、摘要、入口和 CLI 回读相符。新增包安装失败时已装应用仍可用。第一阶段不等待 Store 远端或 GUI 上架。

**已满足（2026-12-25）**　正式 stable sequence 2 同时发布 `auto-scape@0.1.0` 与 `auto-edit@0.5.1`；真实 Core 在隔离根从公开 HTTPS 索引安装并启动两包，普通浏览器在官网核对两产品及详情，实际 GitHub 附件匿名回读摘要一致。证据见 [006 Plan](../plans/archived/006-auto-edit-pilot.md) 与[交付报告](../reports/006-auto-edit-pilot.md)。

| 计划 | 写入范围与依赖 | 交给下一步的证据 |
|---|---|---|
| [004 多应用官网](../plans/archived/004-multi-app-web-catalog.md) · **已交付并归档（2026-12-24）** | 网站模板、浏览器脚本、构建与逐页对账。沿用 v1，独立开工。`auto-pacs` `main` `b7977de` 已合入；六包/官方单包构建与测试通过，未部署。 | 单包与多包、选版、依赖数量、搜索计数和串页反例均通过，交付可用构建入口。 |
| [005 Windows 公共打包工具](../plans/archived/005-windows-payload-kit.md) · **已交付并归档（2026-12-24）** | 打包工程与脚本。可与 004 并行，独立测试目录。`auto-pacs` `main` `e1268fa` 已合入（reviewed `43ca357` → rebased `22baa22`）；F-1～F-4 全部关闭。 | 固定输入生成可复核的 ZIP、摘要和单项记录，AutoMan 实际消费；统一 23/23 通过（18 新例最长 TAP 4.1779951 s），双样本真实索引器 + 签名 + Core 双包安装/启动/坏包隔离通过，`handoff-006` 示例已就绪。 |
| [006 AutoEdit 发行试点](../plans/archived/006-auto-edit-pilot.md) · **已交付并归档（2026-12-25）** | `auto-pacs` `main` `9c587eb`（reviewed `cce98b1`，F-01/F-02 修复 `80c7e30`）：AutoEdit 0.5.1 便携构建/005 组包、`auto-stack/auto-edit` Release v0.5.1、官方 seq2 签发、同批官网构建部署与公开回读；真实 GitHub ZIP 与 Core 同根安装/启动/失败保护均通过。**Linux arm64 增补（2026-12-27）**：[019 Plan](../plans/archived/019-auto-edit-linux-arm64-release.md) 增补 `linux/aarch64`（`15,946,663 B`，`45eda6cc…`）至既有 `v0.5.1`，上线 `stable seq 13`。 | V-01～V-05 / AC-01–AC-04 全部通过，最终独立终审 r2 `pass`；真实两包、官方 index seq2 与官网已上线。 |
| [007 AutoExplorer 首次发行](../plans/archived/007-auto-explorer-release.md) · **已交付并归档（2026-12-25）** | `auto-pacs` 分支合入 `main`（reviewed candidate `59abcdf`）：AutoExplorer 0.1.0 源码 `cd90b282…`、`auto-stack/auto-explorer` tag/Release v0.1.0、官方 seq3 生产签名、官网与三应用同根安装/公开回读。 | V-01～V-06 / AC-01–AC-05 通过，独立终审 `pass`；官方 stable seq3 已上线，AutoExplorer 0.1.0 ZIP SHA-256 `17f48e5b…`。 |

2026-12-27 正式发布并回读的历史快照为序列 **14**（`payload_sha256: 0dd3547bab67118a92e7e3c46a94e6c7810c3b2ad276bef375dc13ae8a26c2c3`），过期时间为 2027-01-22 06:30 UTC；官网活跃发布 `f4ea7426145423e4849e9249ea0cbdadaa84c6e5af3e13bf1ec8743221275e7e`（`verified_files: 33`）。序列 4 新增 AutoShell (`ash`) 0.5.2（`windows/x86_64`，见 [008 Plan](../plans/archived/008-ash-release.md)），序列 5 新增 AutoTodo 2.1.1（`linux/aarch64` + `windows/x86_64`），序列 6 新增 AutoReader 0.1.0（`windows/x86_64`，见 [012 Plan](../plans/archived/012-auto-reader-release.md)），序列 7 新增 Auto Store 0.1.1（三平台，见 [009 Plan](../plans/archived/009-auto-store-release.md)），序列 8 新增 AutoJade 0.6.1（`linux/aarch64` + `windows/x86_64`，见 [014 Plan](../plans/archived/014-auto-jade-release.md)），序列 9 新增 AutoCalendar 0.5.1（`linux/aarch64` + `windows/x86_64`，见 [015 Plan](../plans/archived/015-auto-calendar-release.md)），序列 10 新增 AutoCalc 2.1.0（`linux/aarch64` + `windows/x86_64`，见 [016 Plan](../plans/archived/016-auto-calc-release.md)），序列 11 为 `ash` 0.5.2 增补 `linux/aarch64`（见 [017 Plan](../plans/archived/017-ash-linux-arm64-release.md)），序列 12 发布 AutoExplorer 0.1.1（`linux/aarch64` + `windows/x86_64`，见 [018 Plan](../plans/archived/018-auto-explorer-v0.1.1-dual-platform-release.md)），序列 13 为 AutoEdit 0.5.1 增补 `linux/aarch64`（见 [019 Plan](../plans/archived/019-auto-edit-linux-arm64-release.md)），序列 14 发布 AutoScape 0.1.1（`linux/aarch64` + `windows/x86_64`，见 [020 Plan](../plans/archived/020-auto-scape-v0.1.1-dual-platform-release.md)）；序列 1～13 历史制品均完整保留。

**并行的图形客户端**　[AutoMan 010](../../../auto-man/docs/plans/010-store-install-service.md) 提供安装服务，[Auto Store 001](../../../auto-store/docs/plans/001-store-first-install.md) 交付独立窗口。首期使用已发行应用和测试包；真实 AutoEdit 已由 PLAN-006 完成公开发行和 CLI/官网联验。

<a id="explorer-release"></a>
## AutoExplorer 首次发行（2026-12-25 立项）

[AutoPacs PLAN-007](../plans/archived/007-auto-explorer-release.md) · **已交付并归档（2026-12-25）** · Windows x64 用户级 ZIP。普通用户通过正式渠道执行 `auto install auto-explorer`，从启动器打开文件管理器。产品侧见 [Explorer 发行入口](https://github.com/auto-stack/auto-explorer/blob/main/docs/ROADMAP.md#autopacs-release)。

AutoExplorer 0.1.0 已完成独立构建、三应用同根共存、GitHub Release、官方 seq3 签发、官网部署、公开命令安装与安装后文件操作验收。产物摘要、证据和已知边界见[交付报告](../reports/007-auto-explorer-release.md)；独立终审见[复审记录](../reviews/007-auto-explorer-release.md)。

**双端升级（2026-12-27）**：[AutoPacs PLAN-018](../plans/archived/018-auto-explorer-v0.1.1-dual-platform-release.md) · **已交付并归档**。合入 `pacs-006/007` 补丁至 `auto-lang` (`4302dfa0a3`) 与 `auto-ui` (`77f281a191`) 后，发布 `auto-explorer@0.1.1`（`a397af22fc51…` / Release `v0.1.1`）覆盖 `linux/aarch64`（`24,271,465 B`）与 `windows/x86_64`（`22,116,850 B`），上线 `stable seq 12`（完整保留 `0.1.0` `windows/x86_64`），双端隔离 `auto install auto-explorer` 烟测均通过。

## 后续阶段 · 产品逐个准入

| 产品或能力 | 依赖与验收 |
|---|---|
| AutoShell (`ash`) | **双端已交付（[PLAN-008](../plans/archived/008-ash-release.md) + [PLAN-017](../plans/archived/017-ash-linux-arm64-release.md)）**：`ash@0.5.2`（`ca337153…` / Release `v0.5.2`）已覆盖 `windows/x86_64`（`11,569,077 B`，`seq 4`）与 `linux/aarch64`（`12,519,305 B`，`seq 11`），Spark 隔离 `auto install ash` 与 CLI 烟测均通过。 |
| AutoCalc | **已交付并归档（[PLAN-016](../plans/archived/016-auto-calc-release.md)）**：`auto-calc@2.1.0`（`827de099…` / Release `v2.1.0`，8 附件）双端制品（`linux/aarch64` `894,326 B`、`windows/x86_64` `825,465 B`）已签发上线 `stable seq 10`，官网、公开索引回读及 Windows + Spark 隔离 `auto install` + `--self-check` 验收均通过。 |
| AutoCalendar | **已交付并归档（[PLAN-015](../plans/archived/015-auto-calendar-release.md)）**：`auto-calendar@0.5.1`（`41d087e0…` / Release `v0.5.1`，8 附件）双端制品（`linux/aarch64` `7,543,928 B`、`windows/x86_64` `7,694,027 B`）已签发上线 `stable seq 9`，官网、公开索引回读及 Windows + Spark 隔离 `auto install` + `--self-check` 验收均通过。 |
| Jade | **已交付并归档（[PLAN-014](../plans/archived/014-auto-jade-release.md)）**：`auto-jade@0.6.1`（`9530a1b1…` / Release `v0.6.1`，8 附件）双端制品（`linux/aarch64` `10,581,005 B`、`windows/x86_64` `10,860,496 B`）已签发上线 `stable seq 8`，官网、公开索引回读及 Windows + Spark 隔离 `auto install` + `--self-check` 验收均通过。 |
| AutoInput | 增加独立的系统安装包展示与附件核验，网页标注管理员权限。机器注册与原用户启用可回读后再开放托管安装。 |
| Auto Store | **已交付并归档（[PLAN-009](../plans/archived/009-auto-store-release.md)）**：`auto-store@0.1.1`（`1314fdb4…` / Release `v0.1.1`，12 附件）三平台制品（`linux/aarch64` `7,447,224 B`、`linux/x86_64` `7,449,748 B`、`windows/x86_64` `7,288,462 B`）已签发上线 `stable seq 7`，官网、公开索引回读及 Windows + Spark 隔离 `auto install` + `--self-check` 验收均通过。 |
| AutoTodo | **已交付并归档（[PLAN-010](../plans/archived/010-auto-todo-release.md)）**：`auto-todo@2.1.1`（`3819d8f0…` / Release `v2.1.1`，8 附件）双端制品（`linux/aarch64` `8,723,047 B`、`windows/x86_64` `8,444,824 B`）已签发上线 `stable seq 5`，官网与双端 `auto install` + `--self-check` 验收均通过。 |
| AutoReader | **已交付并归档（[PLAN-012](../plans/archived/012-auto-reader-release.md)）**：`auto-reader@0.1.0`（`5a455d75…` / Release `v0.1.0`，4 附件）`windows/x86_64` 制品（`33,317,641 B`，`sha256: abace4d0…`）已签发上线 `stable seq 6`，官网、公开索引回读与隔离 `auto install auto-reader --yes` + `--self-check` 验收均通过；跨平台暂受 WinRT `windows = '=0.58.0'` 约束。 |
| 双端齐发编排 | **已交付并归档（[PLAN-011](../plans/archived/011-windows-spark-dual-platform-release-orchestration.md)）**：Windows 单一控制面通过 `SSH/SCP` 远程驱动 Spark（`linux/aarch64`）与本地 Windows（`windows/x86_64`）隔离 worktree 构建自检、拉回核验、REST/CLI 统一上传 GitHub Release 并串联 Plan A 一键签发部署；已以 `auto-todo v2.1.1` 完成真实双端齐发闭环。 |
| 版本就绪跟踪 | **已交付并归档（[PLAN-013](../plans/archived/013-atom-release-readiness-tracker.md)）**：在 `catalog/releases/<product>.at` 以 Atom 格式（无外层 `{ }`、换行可省逗号）集中跟踪各平台就绪状态与 `commit`；配合 `scripts/release-tracker.mjs` 与 `release-dual-platform.ps1 -UseTracker -CutTag -Deploy` 实现 Windows 统一打唯一 tag 并在部署成功后自动回写 `done: true`。 |
| 更新与回滚 | 配合 [AutoMan M2–M4](../../../auto-man/docs/roadmaps/auto-install-roadmap.md) 与 [008 增量 Filemap 与自动更新管线](../plans/008-incremental-filemap-and-update-pipeline.md)推进。Linux x64/arm64 与 Atom 元数据规范已落地；Stage 2（v1.2）新增可选 `.filemap.json` 支撑 HTTP `Range` 文件级增量更新，Stage 3（v2.0）已落地 `zstd --patch-from` 字节级差分；真实应用演练见 [报告 008](../reports/008-linux-incremental-release-drill.md)（节省 99.88%），多应用共存与 AutoStore 运行中自更新演练见 [报告 009](../reports/009-store-self-update-drill.md)（节省 99.87%）。 |

当前登记十一个产品（十个用户级应用与一项系统安装器）。正式可安装数由有效签名快照决定（当前 `seq 15` 含 10 个产品、25 份制品，其中 9 个产品已覆盖 `windows/x86_64` + `linux/aarch64`）。原 Auto Kanban 在 Autonix 的应用与后端联验仍归 S3。
