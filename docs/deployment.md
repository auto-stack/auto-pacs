# AutoPacs 网站部署

目标地址是 `https://pacs.auto-lang.cn/`。AutoPacs 与 Auto Language 官网共用服务器 `112.74.45.241`，各自使用独立 Nginx 虚拟主机、静态目录和 TLS 证书。参考 Auto Language 的 [官网部署脚本](../../auto-lang/scripts/deploy-website.ps1)及[部署指南](../../auto-lang/docs/guides/website-deployment-guide.md)。

## 构建与上传

用 AutoMan 和支持 ACE Vue 的 AutoUI 工具生成网站。构建脚本默认获取正式签名索引 `https://pacs.auto-lang.cn/v1/stable/index.json`（以及只读保留的历史预览快照 `https://pacs.auto-lang.cn/v1/preview/index.json`），也可经 `-IndexFile` 与 `-PreviewIndexFile` 传入本地副本。构建会使用 `catalog/official-public-key.pem`、`catalog/stable-trust.json` 与 `catalog/stable-candidate.json` 完成 Ed25519 验签和逐字段对账，并在输出目录生成 `reconciliation.json`。

```powershell
pwsh -File scripts/build-website.ps1 -ArtifactRoot D:/autostack/plan-artifacts/auto-pacs/plan-003
pwsh -File scripts/deploy-website.ps1 -DistDir <构建输出行中的目录>
```

可以给构建脚本传 `-AutoExe` 和 `-AutoUiTool` 以选用确定版本的工具。上传脚本沿用官网的 SSH/SCP 工作流，校验归档摘要及 `index.html`、`v1/stable/index.json`、`v1/preview/index.json`、`reconciliation.json` 齐全后展开到 `/home/visus/auto-pacs/releases/<摘要>`，原子切换 `current`。既有发行目录可用于恢复。服务器脚本在来包缺少 `v1/preview/index.json` 时也会保留既有预览快照。日常内容部署由 `visus` 完成，首次启用虚拟主机需要管理员运行下面的命令。

```powershell
ssh -t visus@112.74.45.241 "sudo bash /home/visus/auto-pacs/deploy/install-nginx.sh"
```

## Nginx 与 TLS

DNS 在 `auto-lang.cn` 下增加 `pacs` 的 A 记录，值为 `112.74.45.241`。安装器创建 `auto-pacs.conf`，通过 HTTP webroot 向 Let's Encrypt 申请该子域的证书。启用 TLS 后 HTTP 重定向到同域 HTTPS。安装器检查 Nginx 整体配置并重载，失败时恢复本虚拟主机的上一份配置。

续期沿服务器已有的 `acme.sh` 客户端。续期成功后管理员重跑安装器，将更新的证书装入该子域的证书路径并重载 Nginx。首次部署的证书有效期至 2027-03-10。原官网继续使用其原有的 `auto-website` 目录、Nginx 虚拟主机和证书。

## 访问检查

- 网站首页显示 A2Vue 生成的目录，支持搜索、平台筛选和清除条件。软件详情位于 `/packages/auto-scape/`，可直接访问或刷新。页面正文由 AutoUI 生成，浏览器脚本处理 URL 查询参数、过滤、安装命令复制与校验值复制。
- 详情页展示 AutoScape 的实际平台、版本、运行时要求、GitHub Release 链接、ZIP 下载、SHA-256 校验值与正式安装命令 `auto install auto-scape`。
- `/v1/stable/index.json` 以 JSON 原样返回正式签名索引，`/v1/preview/index.json` 保留历史预览快照。
- 网页目录、对账规则与跨仓边界见 [web-catalog.md](specs/web-catalog.md)。
- 原官网 `https://auto-lang.cn/` 继续正常访问。
