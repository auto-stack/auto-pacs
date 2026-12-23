# AutoPacs 官方制品发布与目录站点路线

2026-12-10 · 工程路线

首批由 AutoPacs 跟踪，安装客户端在 AutoMan 仓实现。目录预览已部署至 `pacs.auto-lang.cn`，后续由 Auto Language 官网导航接入。AutoOS 负责官方准入与签发策略，`auto-pacs` 承接发布和目录构建，AutoMan 负责安装客户端。 [设计 §3.1.1](../design/official-artifact-distribution.md#1-官方索引工程与官网接入)

| Plan | 交付与完成条件 | 依赖 |
|---|---|---|
| [001 官方制品与签名索引](../plans/archived/001-official-artifact-index.md) | **已交付并归档（2026-12-23）**。`auto-pacs` `main` `1b30e11` 交付 A2R 生成器、SD-01 规范、公开信任锚点（`official-20261223`）与在线 `/v1/stable/index.json`；AutoScape `v0.1.0` Release 已核对。 | 已满足。 |
| [002 AutoMan 原生制品 CLI](../plans/archived/002-signed-artifact-cli.md) | **已交付并归档（2026-12-23）**。`auto-man` `master` `ab21959` 经正式 `/v1/stable/index.json`（`official-20261223`）和受限系统 `PATH` 完成安装、启动及状态回读；独立裸机发行验证留待后续批次。 | 已满足（001 已归档）。 |
| [003 官网软件目录](../plans/archived/003-auto-pacs-web-catalog.md) | **已交付并归档（2026-12-23）**。`auto-pacs` `main` `2b0a1c9` 上线正式目录（`1acb0f0a...`），`auto-lang` `master` `a2b896c303` 接入顶栏入口（`20261223-a2b896c303`）；网页、签名索引与真实 CLI 指向同一份正式发布。 | 已满足（001、002 均已归档，M1 闭合）。 |

后续沿 M2 做双版本切换、增量与回滚，沿 M3 做安装器自举与桌面注册。Auto Kanban 在 Autonix 的应用与后端联合验收仍归 S3。

客户端 M1–M4 状态见 [AutoMan 安装路线](../../../auto-man/docs/roadmaps/auto-install-roadmap.md)。
