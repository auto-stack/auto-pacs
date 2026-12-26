# AutoPacs 网站部署

目标地址是 `https://pacs.auto-lang.cn/`。AutoPacs 与 Auto Language 官网共用服务器 `112.74.45.241`，各自使用独立 Nginx 虚拟主机、静态目录和 TLS 证书。参考 Auto Language 的 [官网部署脚本](../../auto-lang/scripts/deploy-website.ps1)及[部署指南](../../auto-lang/docs/guides/website-deployment-guide.md)。

## 构建与上传

用 AutoMan 和支持 ACE Vue 的 AutoUI 工具生成网站。构建脚本默认获取正式签名索引 `https://pacs.auto-lang.cn/v1/stable/index.json`（以及只读保留的历史预览快照 `https://pacs.auto-lang.cn/v1/preview/index.json`），也可经 `-IndexFile` 与 `-PreviewIndexFile` 传入本地副本。构建会使用 `catalog/official-public-key.pem`、`catalog/stable-trust.json` 与 `catalog/stable-candidate.json` 完成 Ed25519 验签、完整制品集合对账和逐产品默认选版，再为每个产品生成 A2Vue 页面输入、分别构建并汇编成 `dist`。

```powershell
pwsh -File scripts/build-website.ps1 -ArtifactRoot D:/autostack/plan-artifacts/plan-004/build
pwsh -File scripts/deploy-website.ps1 -DistDir <构建输出行中的目录>
```

可以给构建脚本传 `-AutoExe` 和 `-AutoUiTool` 以选用确定版本的工具。脱机测试还可用 `-PublicKey`、`-Trust`、`-Candidate` 显式传入隔离锚点；正式构建不得覆盖默认官方锚点。构建输出 `index.html`、每个产品的 `packages/<id>/index.html` 与专属 A2Vue 资源、`v1/stable/index.json`（与输入逐字节一致）、传入的 `v1/preview/index.json`（逐字节保留），以及 `auto-pacs-reconciliation/2` 报告 `reconciliation.json`。报告分别给出 `artifact_count` 与 `product_count`，记录全部已对账制品身份及每个默认详情的版本、目标、源码提交、命令、链接、长度、SHA-256 与运行时要求。

上传脚本沿用官网的 SSH/SCP 工作流，校验归档摘要及 `index.html`、`v1/stable/index.json`、`v1/preview/index.json`、`reconciliation.json` 齐全后展开到 `/home/visus/auto-pacs/releases/<摘要>`，原子切换 `current`。既有发行目录可用于恢复。服务器脚本在来包缺少 `v1/preview/index.json` 时也会保留既有预览快照。日常内容部署由 `visus` 完成，首次启用虚拟主机需要管理员运行下面的命令。

逐页对账失败的构建返回非零并清理隔离的暂存目录，不生成通过报告，也不改写已经可用的目录；重新以有效快照和完整候选执行同一命令即可恢复。传入的正式索引过期或与候选的渠道、序号、到期时间或任一制品字段不一致时，不得切换站点。

```powershell
ssh -t visus@112.74.45.241 "sudo bash /home/visus/auto-pacs/deploy/install-nginx.sh"
```

## Nginx 与 TLS

DNS 在 `auto-lang.cn` 下增加 `pacs` 的 A 记录，值为 `112.74.45.241`。安装器创建 `auto-pacs.conf`，通过 HTTP webroot 向 Let's Encrypt 申请该子域的证书。启用 TLS 后 HTTP 重定向到同域 HTTPS。安装器检查 Nginx 整体配置并重载，失败时恢复本虚拟主机的上一份配置。

续期沿服务器已有的 `acme.sh` 客户端。续期成功后管理员重跑安装器，将更新的证书装入该子域的证书路径并重载 Nginx。首次部署的证书有效期至 2027-03-10。原官网继续使用其原有的 `auto-website` 目录、Nginx 虚拟主机和证书。

## 访问检查

- 网站首页按产品显示目录行，支持按名称、摘要、ID 与平台组合搜索筛选，更新可见条数、单复数、无结果状态和 URL 参数，并可清除条件。过滤后进入详情返回应恢复过滤。
- 软件详情位于 `/packages/<id>/`，可直接访问或刷新；页面绑定唯一 ID，展示默认版本的平台、版本、全部运行时要求、GitHub Release、ZIP 下载、SHA-256 与正式安装命令 `auto install <id>`。历史版本不重复计入首页产品数，运行时为空的产品不显示额外依赖。
- `/v1/stable/index.json` 以 JSON 原样返回正式签名索引，`/v1/preview/index.json` 保留历史预览快照。
- 网页目录、逐页对账规则与跨仓边界见 [web-catalog.md](specs/web-catalog.md)。
- 原官网 `https://auto-lang.cn/` 继续正常访问。

## 双产品回读（PLAN-006 示例）

2026-12-26 的正式 stable sequence **4** 同时发布 `auto-scape@0.1.0`、`auto-edit@0.5.1`、`auto-explorer@0.1.0` 与新增 `ash@0.5.2`（AutoShell）。序列 4 的 `official-20261223` 签名索引 payload SHA-256 为 `2a65a3e9c9787f1c106c7d833e11537b21100d819fc8ae47ae903d9bc97e05ca`（envelope SHA-256 `31d9e8c741c38ef419158fb54672f3986749fa393a9398d0c31c220ec9220a78`），live `/v1/stable/index.json` 为 4,373 B；`/v1/preview/index.json` 仍为部署前的 1,460 B 字节（SHA-256 `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`）。部署 active release `3acb7fb8f24604baff5d65e38632650d50de8e5a5c014852c6a63c4aaf79c0c5`，公开命令 `auto install ash` 与全部四个详情页已回读（`ASH-RELEASE PUBLISHED PASS checks=26/26`）。证据见 `D:/autostack/plan-artifacts/plan-008/auto-pacs/t06`、`t08`。

2026-12-25 的正式 stable sequence **3** 同时发布 `auto-scape@0.1.0`、`auto-edit@0.5.1` 与新增 `auto-explorer@0.1.0`。序列 3 的 `official-20261223` 签名索引 payload SHA-256 为 `934cd2a67e5a4e83c1492ed7c9ee80376db8a335be36d67fd669df46fa4d6630`（envelope/SHA-256 `27c804331d595f622937a4e4909d5ee9f307e3f6103f9a46b1e1d017cfd957ef`），live `/v1/stable/index.json` 为 3,409 B；`/v1/preview/index.json` 仍为部署前的 1,460 B 字节（SHA-256 `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`）。部署 active release `0663c7409f962e43a4b56ba3922df0989510ca0b293fa898fbb9c5af23d14346`，公开命令 `auto install auto-explorer` 与三个详情页已回读。该快照由 005 公共打包器、官方私钥签发并部署；本地 fixture 预演和验证证据见 `D:/autostack/plan-artifacts/plan-007/auto-pacs/t06`、`t07`、`t08`。本条之后保留的「双产品回读（PLAN-006 示例）」是历史 seq2 示例。

2026-12-25 的正式 stable sequence 2 同时发布 `auto-scape@0.1.0` 与 `auto-edit@0.5.1`，序列 2 的 `official-20261223` 签名索引 payload SHA-256 为 `a7f784b799451a6b96ae20de4ce10b9d2ec0a07ef861daf80739d60ab1c1478d`（envelope SHA-256 `d24513e96ea58836d28e67a8ad0becf2281670234e6a551af4202fb7507ccef5`）。

发布后用官方公钥回读真实索引和两个 Release 附件，确认序号、签名、长度和摘要：

```powershell
node scripts/publish-index.mjs verify `
  --url https://pacs.auto-lang.cn/v1/stable/index.json `
  --key-id official-20261223 `
  --public-key catalog/official-public-key.pem
```

预期 JSON 的 `sequence` 为 2，`assets` 同时包含 `auto-edit@0.5.1`（17,204,564 B）与 `auto-scape@0.1.0`（55,808,897 B）及各自真实摘要。随后在新建的隔离 profile/应用根中走真实安装、inventory 和安装后 launcher 启动；不要设置 `fixture_index`、`fixture_archives` 或复用旧 profile：

```powershell
pwsh -NoProfile -File test/auto-edit-pilot.ps1 -Mode Published `
  -EvidenceDir D:/autostack/plan-artifacts/plan-006/t07/published-runs
```

更新的候选在正式切换前，还要先用官方公钥验证上一受信签名快照，并核对它的每个旧记录在新候选与新签名快照中按 id/version/os/arch 四元组仍存在且完整字段未变；`-Mode Baseline` 的 `-Baseline`、`-SignedSnapshot`、`-Candidate`、`-PublicKey`、`-KeyId`、`-ReviewedArtifact` 需要显式指向本次冻结输入：

```powershell
pwsh -NoProfile -File test/auto-edit-pilot.ps1 -Mode Baseline `
  -Baseline <上一受信签名快照.json> -SignedSnapshot <新签名快照.json> `
  -Candidate <审核后的新候选.json> -ReviewedArtifact <本次新增 artifact.json> `
  -PublicKey catalog/official-public-key.pem -KeyId official-20261223 `
  -EvidenceDir D:/autostack/plan-artifacts/plan-006/t05/baseline-runs
```

旧 AutoScape 记录的地址、入口、运行时或其它字段变异，或旧记录被同时从候选与快照删除，都必须具名失败；未被审核的新增项和同版换摘要同样失败。正式签名私钥仍只保存在发布环境，不写入仓库或站点。
