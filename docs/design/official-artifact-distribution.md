# AutoPacs 官方制品分发设计

## 1. 官方索引工程与官网接入

**2026-12-10 · 首版设计。** `auto-pacs` 独立工程维护官方应用目录、发布记录和站点构建。远端为 `auto-stack/auto-pacs`，服务地址为 `https://pacs.auto-lang.cn`。它作为 Auto Language 官网体系的一部分，由主站链接进入，共享品牌和可复用的静态部署设施，域名、站点根目录和发布入口各自独立。AutoOS 保持官方目录准入和签发策略的所有权。各产品仓继续在固定版本的 GitHub Releases 托管可下载制品。

| 环节 | 实现与交付 |
|---|---|
| 制品发布 | 产品仓 CI 产出带清单的归档和发布记录。记录包 ID、版本、提交、目标和运行时、固定 Release 附件地址、字节数与 SHA-256。发布端用实际下载文件核对记录。 |
| 索引生成与发布 | `auto-pacs` 用 Auto `.at` 实现记录读取、规则验证和静态索引生成。CI 调用已有 HTTP 和 Ed25519 工具，签发凭据留在受控发布环境，仓库保存可公开的记录和产物。每次成功发布一个可完整验证的签名快照。 |
| 安装客户端 | AutoMan Core 的原生制品提供方通过固定机器入口获取索引，验签后选择目标版本与制品。现有 `auto install` 负责预览、确认、任务和回读，直接从索引指向的制品地址下载。 |
| 网页目录 | `auto-pacs` 用 AutoUI `.at` 和 A2Vue 生成静态列表与详情，展示版本、平台、安装命令及 Release 链接。浏览页由同一份发布记录生成，和已签发索引对齐。 |

M1 拟采用 `/v1/stable/index.json` 作为机器入口。该地址返回单份签名封装，绑定原始索引字节与签名；浏览器访问根路径进入目录。索引按渠道记录序号，同序号仅接受同一份有效负载。发布前验证完整制品，新快照可完整读取后再替换渠道当前快照。签发后可核对序号、摘要、提交和 Release 附件身份。签名信任失败保持已安装应用可用。

先用一个 AutoScape Windows x64 制品验证索引与 CLI，网页目录随后消费已验证的发布记录。发布端和网页为静态交付，索引仍可指向将来的对象存储镜像。源码依赖沿现有 AutoMan 工程流程处理。 [交付路线](../roadmaps/auto-pacs-roadmap.md)

## 2. 首版页面

见 [AutoPacs 页面参考](ui-reference/README.md)。网页与发布数据的连接由 [PLAN-003](../plans/archived/003-auto-pacs-web-catalog.md) 负责。

AutoMan 客户端的底座及安装生命周期继续见 [AutoMan 安装底座](../../../auto-man/docs/design/auto-install-unified-base.md)。
