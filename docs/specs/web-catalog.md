# AutoPacs 网页目录规范

`https://pacs.auto-lang.cn/` 是面向人类的官方软件目录，由 AutoUI `.at` 源码经 A2Vue 编译为静态站点。机器消费入口继续保持同域固定路径 `/v1/stable/index.json`，历史预览快照 `/v1/preview/index.json` 仅作只读保留，不再作为官网正文输入。

## 路由与页面

- `/`：目录首页（`data-pacs-page="catalog"`）。展示官方软件条目、搜索框、平台筛选、清除条件和指向正式签名索引 `/v1/stable/index.json` 的入口。
- `/packages/<id>/`：软件详情页（`data-pacs-page="detail"`），可直接访问和刷新。展示包名、摘要、版本、目标平台、运行时要求、源码仓、GitHub Release 链接、ZIP 下载与 SHA-256 校验值，以及面向终端的真实安装命令 `auto install <id>`。
- `/v1/stable/index.json`：当前正式签名索引信封（`Cache-Control: no-cache`）。
- `/v1/preview/index.json`：历史预览快照，部署时不得丢弃。

页面脚本仅处理 URL 查询参数、前端筛选、键盘清除以及命令/校验值的剪贴板复制与文本回退选择；软件名称、版本、平台、命令、下载链接和校验值均由发布输入生成。

## 信任锚点与同源对账

网站构建和最终汇编以仓库公开锚点为基准：

- 公钥：[catalog/official-public-key.pem](../../catalog/official-public-key.pem)
- 信任配置：[catalog/stable-trust.json](../../catalog/stable-trust.json)
- 规范化候选记录：[catalog/stable-candidate.json](../../catalog/stable-candidate.json)

执行 `scripts/prepare-website.mjs` 与 `scripts/finalize-website.mjs` 时必须通过以下校验，任一失败即中止构建或部署：

1. 信封通过 [scripts/index-signature.mjs](../../scripts/index-signature.mjs) 使用 `stable-trust.json` 指定的 `key_id` 和官方公钥完成 Ed25519 验签。
2. 载荷满足 `schema: "auto-pacs-index/1"`、`channel: "stable"`、安全正整数 `sequence >= 1` 以及未过期的 UTC `expires_at`。
3. 软件包记录的 `id`、`title`、`summary`、`version`、`os`、`arch`、`source_commit`、`url`、`bytes`、`sha256`、`release_url`、`repository_url`、`archive`、`manifest_path`、`entrypoint`、`runtime_requirements` 与 `catalog/stable-candidate.json` 逐字段一致。
4. 汇编后的 `dist/index.html`、`dist/packages/<id>/index.html`、`dist/v1/stable/index.json` 与 JS/HTML 产物包含精确的 `id`、`title`、`version`、目标平台（`Windows x64`）、安装命令（`auto install <id>`）、`url`、`release_url`、`repository_url`、`sha256` 与 `/v1/stable/index.json`。
5. 最终生成 `dist/reconciliation.json` 记录本次构建绑定的渠道、序号、过期时间、签名 `key_id`、信封/载荷 SHA-256、`source_commit` 和校验文件数。

## 官网入口与跨仓边界

Auto Language 主站（`auto-lang` 仓）在 `website/.vitepress/theme/data/navigation.ts` 的 `NAV_TOP_LEAVES` 中登记唯一顶栏入口 `AutoPacs` / `软件目录`，指向 `https://pacs.auto-lang.cn/`。该入口在主站仅作外部链接导航，不参与主站路由激活态判定。

AutoMan 的 CLI 安装器独立消费 `/v1/stable/index.json`（见跨仓规范 `auto-man/docs/specs/software/install-provider.md`），本页展示的 `auto install <id>` 与 CLI 正式验收命令保持一致。

## 部署保护

`scripts/deploy-website.ps1` 在上传前确认 `index.html`、`v1/stable/index.json`、`v1/preview/index.json` 与 `reconciliation.json` 齐备。服务器端 `scripts/server/activate-site.sh` 校验归档 SHA-256 后原子切换 `current` 软链接；若来包未携带 `v1/preview/index.json` 且当前生效版本已存在该文件，则自动保留既有预览快照。
