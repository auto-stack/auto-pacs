# AutoPacs 网站部署

目标地址是 `https://pacs.auto-lang.cn/`。AutoPacs 与 Auto Language 官网共用服务器 `112.74.45.241`，各自使用独立 Nginx 虚拟主机、静态目录和 TLS 证书。参考 Auto Language 的 [官网部署脚本](../../auto-lang/scripts/deploy-website.ps1)及[部署指南](../../auto-lang/docs/guides/website-deployment-guide.md)。

## 构建与上传

用 AutoMan 和支持 ACE Vue 的 AutoUI 工具生成网站。构建脚本默认获取固定的 GitHub Release 预览快照，也可接收同一附件的本地副本。构建会核对快照 SHA-256，并从该快照生成页面中显示的软件版本、平台与下载链接。

```powershell
pwsh -File scripts/build-website.ps1 -ArtifactRoot D:/autostack/plan-artifacts/auto-pacs/plan-003
pwsh -File scripts/deploy-website.ps1 -DistDir <构建输出行中的目录>
```

可以给构建脚本传 `-AutoExe` 和 `-AutoUiTool` 以选用确定版本的工具。已有预览索引可经 `-IndexFile` 传入。上传脚本沿用官网的 SSH/SCP 工作流，校验归档摘要后展开到 `/home/visus/auto-pacs/releases/<摘要>`，原子切换 `current`。既有发行目录可用于恢复。日常内容部署由 `visus` 完成，首次启用虚拟主机需要管理员运行下面的命令。

```powershell
ssh -t visus@112.74.45.241 "sudo bash /home/visus/auto-pacs/deploy/install-nginx.sh"
```

## Nginx 与 TLS

DNS 在 `auto-lang.cn` 下增加 `pacs` 的 A 记录，值为 `112.74.45.241`。安装器创建 `auto-pacs.conf`，通过 HTTP webroot 向 Let's Encrypt 申请该子域的证书。启用 TLS 后 HTTP 重定向到同域 HTTPS。安装器检查 Nginx 整体配置并重载，失败时恢复本虚拟主机的上一份配置。

续期沿服务器已有的 `acme.sh` 客户端。续期成功后管理员重跑安装器，将更新的证书装入该子域的证书路径并重载 Nginx。首次部署的证书有效期至 2027-03-10。原官网继续使用其原有的 `auto-website` 目录、Nginx 虚拟主机和证书。

## 访问检查

- 网站首页显示 A2Vue 生成的目录，支持搜索、平台筛选和清除条件。软件详情位于 `/packages/auto-scape/`，可直接访问或刷新。页面正文由 AutoUI 生成，浏览器脚本处理 URL 查询参数、过滤和校验值复制。
- 详情页展示 AutoScape 的实际平台、版本、运行时要求和 GitHub Release 链接。安装区使用 ZIP 下载和 SHA-256，安装命令在 PLAN-002 验收后开放。
- `/v1/preview/index.json` 以 JSON 原样返回预览签名快照。
- 原官网 `https://auto-lang.cn/` 继续正常访问。正式签名渠道 `/v1/stable/index.json` 随 PLAN-001 的正式签发交付。

2026-12-10 已在 Edge 通过公开域名打开目录，从页面点击读取预览签名索引并核对 SHA-256，再由页面链接打开原官网。已确认 HTTP 跳转到 HTTPS，原官网两个域名分别返回 200。证据位于 `D:/autostack/plan-artifacts/auto-pacs/plan-003/`。
