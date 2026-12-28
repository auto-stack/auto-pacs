# AutoPacs 官方制品分发设计

Windows 和 Linux 桌面应用及工具按[原生 release 编译规范](../specs/software/release-build.md)逐目标验收。应用本体及内置功能须在发布前生成原生机器码，禁止客户端补编译和 AV 执行内置代码。GUI 只交付原生界面，禁止 Vue 和 WebView 桌面外壳。目录网站仍可使用 Web 技术。历史签名记录保持不可变。

## 1. 官方索引工程与官网接入

**2026-12-24 · 第 2 版。** `auto-pacs` 独立工程维护官方应用目录、发布记录和站点构建。远端为 `auto-stack/auto-pacs`，服务地址为 `https://pacs.auto-lang.cn`。它作为 Auto Language 官网体系的一部分，由主站链接进入，共享品牌和可复用的静态部署设施，域名、站点根目录和发布入口各自独立。AutoOS 保持官方目录准入和签发策略的所有权。各产品仓继续在固定版本的 GitHub Releases 托管可下载制品。

| 环节 | 实现与交付 |
|---|---|
| 制品发布 | 产品仓 CI 产出带清单的归档和发布记录。记录包 ID、版本、提交、目标和运行时、固定 Release 附件地址、字节数与 SHA-256。发布端用实际下载文件核对记录。 |
| 索引生成与发布 | `auto-pacs` 用 Auto `.at` 实现记录读取、规则验证和静态索引生成。CI 调用已有 HTTP 和 Ed25519 工具，签发凭据留在受控发布环境，仓库保存可公开的记录和产物。每次成功发布一个可完整验证的签名快照。 |
| 安装客户端 | AutoMan Core 的原生制品提供方通过固定机器入口获取索引，验签后选择目标版本与制品。现有 `auto install` 负责预览、确认、任务和回读，直接从索引指向的制品地址下载。 |
| 网页目录 | `auto-pacs` 用 AutoUI `.at` 和 A2Vue 生成静态列表与详情，展示版本、平台、安装命令及 Release 链接。浏览页由同一份发布记录生成，和已签发索引对齐。 |

M1 已采用 `/v1/stable/index.json` 作为机器入口。该地址返回单份签名封装，绑定原始索引字节与签名；浏览器访问根路径进入目录。索引按渠道记录序号，同序号仅接受同一份有效负载。发布前验证完整制品，新快照可完整读取后再替换渠道当前快照。签发后可核对序号、摘要、提交和 Release 附件身份。签名信任失败保持已安装应用可用。

AutoScape 0.1.0 与 AutoEdit 0.5.1 的 Windows x64 制品均已完成签名索引、CLI 和官网交付；2026-12-25 上线官方 stable sequence 2，官网目录同批显示两产品。现有索引与 CLI 可以容纳多个产品；PLAN-004 已交付多产品官网构建：按产品 ID 计数、按与 CLI 一致的语义版本选择默认制品、显示完整运行时声明并逐页对账，保留历史版本的核对。多应用试点见[第一阶段路线](../roadmaps/auto-pacs-roadmap.md#phase-1)。PLAN-005 已交付 Windows x64 公共打包工具（`scripts/package-windows.ps1`、Auto 规则与 `-VerifyOnly`），固定输入生成包内清单、ZIP、摘要和单项记录；[PLAN-006](../plans/archived/006-auto-edit-pilot.md) 已完成 AutoEdit 的真实构建、公开 GitHub Release、同根安装/启动、官网对账与上线回读，并保留 AutoScape 原记录与入口。

## 2. 首版页面

见 [AutoPacs 页面参考](ui-reference/README.md)。网页与发布数据的连接由 [PLAN-003](../plans/archived/003-auto-pacs-web-catalog.md) 负责。

AutoMan 客户端的底座及安装生命周期继续见 [AutoMan 安装底座](../../../auto-man/docs/design/auto-install-unified-base.md)。

<a id="multi-app"></a>
## 3. 多应用发行

### 身份、准入和版本

| 文件 | 职责 | 何时写入 |
|---|---|---|
| [products.at](../../catalog/products.at) | Atom（`.at`）官方产品目录单一作者态源，包含稳定产品 ID、中英文名、简介、交付方式、准入仓库、分类、图标（`icon` + `catalog/icons/<id>.svg`）与关键词。合同见 [Atom 包元数据与统一图标规范](../specs/software/atom-package-metadata.md)。 | 确定产品身份或更新展示图标/元数据后。 |
| [products.json](../../catalog/products.json) | v1 兼容登记表（`auto-pacs-products/1`），与 `products.at` 保持一致。 | 新增产品时同步维护。 |
| [approved-repositories.json](../../catalog/approved-repositories.json) | 绑定获准签发的 ID 和真实产品仓库 URL。 | 核准仓库归属后。未准入的产品不得签发。 |
| [stable-candidate.json](../../catalog/stable-candidate.json) | 本批完整正式候选，按 ID、版本、系统、架构唯一。网页与索引共享发布事实。 | 已有 Release 附件、可复验摘要、来源提交和运行证据后。 |
| [正式索引](https://pacs.auto-lang.cn/v1/stable/index.json) | 经签发、未过期的可安装快照。 | 与对应网页完成对账后同步切换。 |

`user-zip` 指由 AutoMan 在用户空间管理的自包含载荷。`system-installer` 指涉及机器级更改的外部安装器，后续单独核对下载来源和权限。v1 的每条记录都必须是兼容 ZIP，旧客户端会整体拒绝混入其他格式的快照。正式页不从登记表猜测下载地址、安装命令或上架状态。

### 打包、验证和切换

1. 产品仓冻结源码、依赖、版本、平台和功能变体，交出可独立运行的目录。[公共工具](../plans/archived/005-windows-payload-kit.md)生成 `payload/`、逐文件清单、ZIP、摘要和单项 `artifact.json`。产品团队按[逐平台验收](../specs/software/release-build.md#逐平台验收)核对应用构建、无缓存启动和首次使用内置功能的行为，保留与最终 ZIP 绑定的证据。
2. 只上传验收通过的 ZIP 至固定 Release。签发前按目标复核验收记录与下载件的摘要。核对仓库、标签、完整提交和下载字节，将已审记录合入完整集合。已发行的同一身份不可换包。以上一受信快照为比较基线，递增序号，给出新有效期。未新增应用也需在到期前续签。
3. [官网构建](../plans/archived/004-multi-app-web-catalog.md)双向核对候选与签名快照，按 ID 和目标与 CLI 一致地选最新语义版本。按产品计数，运行时支持零至多项。逐个浏览 `/packages/<id>/` 核对实际显示的版本、链接、命令和摘要。未通过时保留旧站。
4. 部署同批页面和快照，保留预览入口。若客户端已接受新序号，需要撤回时用更高序号签发修正集合并同步发布。已安装状态和回滚由 AutoMan 负责。

### 六个产品的交付差异

| 产品 | 进入发行流程的条件 |
|---|---|
| AutoScape | 保留现有 0.1.0 的 URL、字节、摘要和主入口，作为兼容对照。 |
| AutoEdit | 首个新增包。重新构建便携 EXE，验证多文档保存、重开和两应用共存。 |
| AutoExplorer | 保留工程名 `file-manager` 和桌面 ID `027-file-manager`。离开 AutoOS 仍能管理文件，未配置 AutoGet 时明确下载能力边界。 |
| AutoJade | 保留桌面 ID `jade-edit`。应用界面、编辑逻辑与后端均须完成原生 release 编译，验证首次查找替换、保存、冲突保护、重开及工作区隔离。 |
| AutoInput | 机器级 TSF 注册和原用户词典部署分别验收。先设计受核验的系统安装包下载，后续由支持该范围的安装服务接管。 |
| [Auto Store](../../../auto-store/docs/designs/auto-store.md#distribution) | 已登记 `auto-store`，远端由所有者补充。取得真实远端、兼容宿主、可运行制品与固定 Release 后走 ZIP 准入，届时支持从 CLI 首装。后续版本仍通过该 ID 发布，退出、切换和失败恢复由外部 AutoMan 服务执行。 |
