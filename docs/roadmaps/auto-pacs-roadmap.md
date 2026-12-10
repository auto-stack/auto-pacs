# AutoPacs 官方制品发布与目录站点路线

2026-12-10 · 工程路线

首批由 AutoPacs 跟踪，安装客户端在 AutoMan 仓实现。目录预览已部署至 `pacs.auto-lang.cn`，后续由 Auto Language 官网导航接入。AutoOS 负责官方准入与签发策略，`auto-pacs` 承接发布和目录构建，AutoMan 负责安装客户端。 [设计 §3.1.1](../design/official-artifact-distribution.md#1-官方索引工程与官网接入)

| Plan | 交付与完成条件 | 依赖 |
|---|---|---|
| [001 官方制品与签名索引](../plans/001-official-artifact-index.md) | 一个公开的 AutoScape Windows x64 Release 附件、Auto 实现的索引构建器、一个可经 HTTPS 获取的签名索引，以及固定的互操作样本。 | AutoScape 已交付的载荷构建和实际发布权限。域名部署使用经核实的官网环境。 |
| [002 AutoMan 原生制品 CLI](../plans/002-signed-artifact-cli.md) | 普通账户用 Core `auto install auto-scape` 完成从索引到启动及状态回读。 | 001 先交接格式与样本后可并行开发，最终验收消费 001 实际发布的制品和索引。 |
| [003 官网软件目录](../plans/003-auto-pacs-web-catalog.md) | AutoUI `.at` 生成的静态列表和详情上线，官网可进入，页面与 CLI 指向同一份发布。 | 001 的发布记录和部署入口。组件开发可与 002 并行，公开安装说明以 002 的实际 CLI 结果为准。 |

后续沿 M2 做双版本切换、增量与回滚，沿 M3 做安装器自举与桌面注册。Auto Kanban 在 Autonix 的应用与后端联合验收仍归 S3。

客户端 M1–M4 状态见 [AutoMan 安装路线](../../../auto-man/docs/roadmaps/auto-install-roadmap.md)。
