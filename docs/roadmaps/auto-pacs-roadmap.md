# AutoPacs 官方制品发布与目录站点路线

2026-12-24 · 第 2 版 · [设计](../design/official-artifact-distribution.md#multi-app) · [产品登记](../../catalog/products.json)

**已交付**　AutoScape 的 Windows x64 制品、稳定签名索引、安装 CLI 与[官网目录](https://pacs.auto-lang.cn/)已联通。AutoOS 管理准入与签发策略，AutoPacs 维护发布和官网，AutoMan 负责安装。

## M1 · 单产品基线

| Plan | 交付与完成条件 | 依赖 |
|---|---|---|
| [001 官方制品与签名索引](../plans/archived/001-official-artifact-index.md) | **已交付并归档（2026-12-23）**。`auto-pacs` `main` `1b30e11` 交付 A2R 生成器、SD-01 规范、公开信任锚点（`official-20261223`）与在线 `/v1/stable/index.json`；AutoScape `v0.1.0` Release 已核对。 | 已满足。 |
| [002 AutoMan 原生制品 CLI](../plans/archived/002-signed-artifact-cli.md) | **已交付并归档（2026-12-23）**。`auto-man` `master` `ab21959` 经正式 `/v1/stable/index.json`（`official-20261223`）和受限系统 `PATH` 完成安装、启动及状态回读；独立裸机发行验证留待后续批次。 | 已满足（001 已归档）。 |
| [003 官网软件目录](../plans/archived/003-auto-pacs-web-catalog.md) | **已交付并归档（2026-12-23）**。`auto-pacs` `main` `2b0a1c9` 上线正式目录（`1acb0f0a...`），`auto-lang` `master` `a2b896c303` 接入顶栏入口（`20261223-a2b896c303`）；网页、签名索引与真实 CLI 指向同一份正式发布。 | 已满足（001、002 均已归档，M1 闭合）。 |

<a id="phase-1"></a>
## 第一阶段 · 从一个可安装应用扩到两个

**退出条件**　普通用户根据官网上的命令，从同批签名索引安装 AutoScape 和 AutoEdit。在同一安装根下可分别启动，版本、摘要、入口和 CLI 回读相符。新增包安装失败时已装应用仍可用。第一阶段不等待 Store 远端或 GUI 上架。

| 计划 | 写入范围与依赖 | 交给下一步的证据 |
|---|---|---|
| [004 多应用官网](../plans/archived/004-multi-app-web-catalog.md) · **已交付并归档（2026-12-24）** | 网站模板、浏览器脚本、构建与逐页对账。沿用 v1，独立开工。`auto-pacs` `main` `b7977de` 已合入；六包/官方单包构建与测试通过，未部署。 | 单包与多包、选版、依赖数量、搜索计数和串页反例均通过，交付可用构建入口。 |
| [005 Windows 公共打包工具](../plans/archived/005-windows-payload-kit.md) · **已交付并归档（2026-12-24）** | 打包工程与脚本。可与 004 并行，独立测试目录。`auto-pacs` `main` `e1268fa` 已合入（reviewed `43ca357` → rebased `22baa22`）；F-1～F-4 全部关闭。 | 固定输入生成可复核的 ZIP、摘要和单项记录，AutoMan 实际消费；统一 23/23 通过（18 新例最长 TAP 4.1779951 s），双样本真实索引器 + 签名 + Core 双包安装/启动/坏包隔离通过，`handoff-006` 示例已就绪。 |
| [006 AutoEdit 发行试点](../plans/006-auto-edit-pilot.md) · drafting | 可先冻结版本和独立构建。接收 005 组包，待 004 与 005 均通过后联验，正式发布由受权维护者执行。 | 两份真实制品、同批网页与快照、CLI 同根安装和失败保护记录。 |

若 006 尚未具备发布条件，仍需在当前正式索引到期前单独完成续签。2026-12-24 读回的序号为 1，过期时间为 2027-01-22 06:30 UTC。实施时重新读取线上基线。

**并行的图形客户端**　[AutoMan 010](../../../auto-man/docs/plans/010-store-install-service.md) 提供安装服务，[Auto Store 001](../../../auto-store/docs/plans/001-store-first-install.md) 交付独立窗口。首期使用已发行应用和测试包，真实 AutoEdit 在 006 后补入联验。

## 后续阶段 · 产品逐个准入

| 产品或能力 | 依赖与验收 |
|---|---|
| Explorer、Jade | 分别完成文件服务独立运行、编辑器保存与重开，复用 005 和 006 的流程，成熟一项发布一项。 |
| AutoInput | 增加独立的系统安装包展示与附件核验，网页标注管理员权限。机器注册与原用户启用可回读后再开放托管安装。 |
| Auto Store | 产品已登记。所有者补远端后核准仓库。依赖 [Store 首期与发行路线](../../../auto-store/docs/roadmaps/auto-store-roadmap.md)、兼容宿主及真实 Release，验收先装 AutoMan 再装 Store。 |
| 更新与回滚 | 配合 [AutoMan M2–M4](../../../auto-man/docs/roadmaps/auto-install-roadmap.md) 提供两版固定制品与差分信息，实测运行中的 Store 可退出切换或失败回退。AutoMan 自身引导及桌面注册归 M3。 |

当前登记六个产品，首个目标组合为五个用户级应用和一项系统安装器。正式可安装数由有效签名快照决定。原 Auto Kanban 在 Autonix 的应用与后端联验仍归 S3。
