# AutoPacs 网页目录规范

`https://pacs.auto-lang.cn/` 是面向人类的官方软件目录，由 AutoUI `.at` 源码经 A2Vue 编译为静态站点。机器消费入口继续保持同域固定路径 `/v1/stable/index.json`，历史预览快照 `/v1/preview/index.json` 仅作只读保留，不再作为官网正文输入。一份有效签名快照可同时包含多个产品与同产品的历史版本。

## 路由与页面

- `/`：目录首页（`data-pacs-page="catalog"`）。产品按 ID 稳定排序，每行带唯一的 `pacs-row-<id>` 标记，展示产品名、摘要、实际平台与默认版本。首页按产品 ID 计数，不因同产品的历史版本重复计行。展示搜索框、平台筛选与清除条件，并链接正式签名索引 `/v1/stable/index.json`。
- `/packages/<id>/`：软件详情页（`data-pacs-page="detail"`，正文带 `data-pacs-package-id="<id>"`），可直接访问和刷新。展示默认版本的包名、摘要、版本、目标平台、全部运行时要求、源码仓、GitHub Release 链接、ZIP 下载与 SHA-256 校验值，以及面向终端的真实安装命令 `auto install <id>`。每个详情页由该产品自己的构建输入生成，并引用带 `pacs-package-detail-<id>` 标记的专属 A2Vue 资源（`/assets/pacs-package-<id>-<摘要>.js`）；不能以在共享脚本中出现过所有产品文本代替逐页绑定。
- `/v1/stable/index.json`：当前正式签名索引信封（`Cache-Control: no-cache`）。
- `/v1/preview/index.json`：历史预览快照，部署时不得丢弃；传入构建的预览文件必须逐字节保留。
- 登记表 `catalog/products.json` 不参与公开页面生成。没有已发行记录的产品（例如仅有登记项的 `auto-store`）不得生成目录行、详情页或安装入口。

页面脚本仅处理 URL 查询参数、前端筛选、键盘清除以及命令/校验值的剪贴板复制与文本回退选择；软件名称、摘要、版本、平台、运行时名称、命令、下载链接和校验值均由发布输入生成。搜索与筛选按产品名、摘要、ID 和平台组合匹配可见行，并更新可见条数、单复数、无结果状态和 `q`/`platform` URL 参数。过滤后进入详情再返回应恢复原过滤状态，移动端保持单列且无横向溢出。产品文字以 `.at` 字符串正确转义，并由 A2Vue 按 HTML 文本与属性语境输出转义后的内容，不使用未转义的 HTML 插入。

## 信任锚点与对账

网站构建和最终汇编以仓库公开锚点为基准：

- 公钥：[catalog/official-public-key.pem](../../catalog/official-public-key.pem)
- 信任配置：[catalog/stable-trust.json](../../catalog/stable-trust.json)
- 规范化候选记录：[catalog/stable-candidate.json](../../catalog/stable-candidate.json)

执行 `scripts/prepare-website.mjs` 与 `scripts/finalize-website.mjs` 时必须通过以下校验，任一失败即中止构建或部署：

1. 信封通过 [scripts/index-signature.mjs](../../scripts/index-signature.mjs) 使用 `stable-trust.json` 指定的 `key_id` 和官方公钥完成 Ed25519 验签。
2. 载荷满足 `schema: "auto-pacs-index/1"`、`channel: "stable"`、安全正整数 `sequence >= 1` 以及未过期的 UTC `expires_at`。候选记录也必须满足相同格式，并与快照的渠道、序号和到期时间一致。
3. 候选与快照分别按 `(id, version, os, arch)` 建立完整集合。两侧都必须非空，拒绝重复键、任一侧缺项或多项、无效 ID 或版本以及网页范围外的目标（当前仅 `windows` / `x86_64`）。集合按身份而不是数组位置配对，因此交换两侧或各自的记录顺序不改变匹配结果；历史版本的每一项都参与核对。
4. 逐身份比对 `id`、`title`、`summary`、`version`、`os`、`arch`、`source_commit`、`url`、`bytes`、`sha256`、`release_url`、`repository_url`、`archive`、`manifest_path`、`entrypoint` 与 `runtime_requirements` 全部字段。`runtime_requirements` 按声明对象集合比较（条目换序不改变匹配），每条必须含非空 `id` 与 `name` 且同记录内不重复；错误信息标明身份与字段。
5. 每个产品按与 AutoMan CLI 相同的语义版本顺序选择默认制品：按 `id`、`os`、`arch` 分组取 `semver::Version` 最大值，覆盖两位数字、预发布与仅构建元数据不同的版本（构建元数据参与总排序）。首页只呈现该默认版本的元数据；历史目录仍保留在对账身份与报告中。`runtime_requirements` 可为零至多项；详情显示全部已声明名称，空数组显示 `No additional runtime requirements declared.`，不得补入产品专属依赖。

## 页面绑定与报告

1. 汇编器为每个 ID 写 `packages/<id>/index.html`，绑定唯一 ID、标题及该页记录的构建资源，支持直接访问。各产品构建输出使用自己的详情标记与值，共享脚本只能是样式与交互行为。共享资源使用正确的根路径（`/assets/`、`/fonts/`）。
2. 汇编器校验首页行与详情路由一一对应，且每页专属 A2Vue 资源中的 ID 标记、标题、摘要、版本、目标、安装命令、下载链接、Release/源码链接、SHA-256、运行时名称及空运行时提示与默认记录一致；不能只用“公共 JavaScript 里出现过全部字符串”作为页面对账依据。
3. 汇编后的 `dist/v1/stable/index.json` 必须与输入信封逐字节相同；传入的 `dist/v1/preview/index.json` 必须与输入预览文件逐字节相同。
4. 通过全部校验后才生成 `dist/reconciliation.json`（`schema: "auto-pacs-reconciliation/2"`）。报告包含 `channel`、`sequence`、`expires_at`、签名 `key_id`、信封/载荷 SHA-256；`artifact_count` 与 `product_count` 明确区分；`reconciled_artifacts` 列出全部制品的 `id`、`version`、`os`、`arch`；`products` 逐默认详情列出 `id`、`title`、`version`、`target`、`source_commit`、`install_command`、`url`、`release_url`、`repository_url`、`bytes`、`sha256`、`detail_path` 与 `runtime_requirements`；`verified_files` 为对账读取的文件数。传入预览时另有 `preview_envelope_sha256`。
5. 机器索引合同继续为 v1；对账报告使用独立 `auto-pacs-reconciliation/2` 版本，其消费者（构建脚本、测试与本规范）须同步迁移。
6. 任何校验失败均返回非零，失败输出写入隔离暂存目录并清理，不交付通过报告，已有可用目录不被修改；成功时再原子替换目标目录。构建脚本按产品分别生成并调用 A2Vue 构建，任何产品的构建失败均不得形成可交付目录。

## 官网入口与跨仓边界

Auto Language 主站（`auto-lang` 仓）在 `website/.vitepress/theme/data/navigation.ts` 的 `NAV_TOP_LEAVES` 中登记唯一顶栏入口 `AutoPacs` / `软件目录`，指向 `https://pacs.auto-lang.cn/`。该入口在主站仅作外部链接导航，不参与主站路由激活态判定。

AutoMan 的 CLI 安装器独立消费 `/v1/stable/index.json`（见跨仓规范 `auto-man/docs/specs/software/install-provider.md`），本页展示的 `auto install <id>` 与 CLI 正式验收命令保持一致。`build-website.ps1` 默认使用仓库正式锚点；测试锚点只能显式传入 `-PublicKey`、`-Trust`、`-Candidate`，不得替换正式入口。

## 部署保护

`scripts/deploy-website.ps1` 在上传前确认 `index.html`、`v1/stable/index.json`、`v1/preview/index.json` 与 `reconciliation.json` 齐备。服务器端 `scripts/server/activate-site.sh` 校验归档 SHA-256 后原子切换 `current` 软链接；若来包未携带 `v1/preview/index.json` 且当前生效版本已存在该文件，则自动保留既有预览快照。
