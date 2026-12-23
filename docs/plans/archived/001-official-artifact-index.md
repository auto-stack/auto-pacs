---
plan_id: PLAN-001
status: archived
feature_name: Auto 官方制品发布与签名索引
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-23
plan_revision: 2
depends_on: []
current_step: 5
total_steps: 5
supersedes_spec_components: []
new_spec_components: [docs/specs/software/official-release-index.md]
touched_goals: []
---

# PLAN-001 Auto 官方制品发布与签名索引

## 0. 变更摘要

用独立 `auto-pacs` 工程建立 Auto 官方索引发布链，服务地址为 `pacs.auto-lang.cn`。第一份真实索引收录 AutoScape Windows x64 的公开 GitHub Release 附件。

## 1. 目标

产品仓交付可下载制品，`auto-pacs` 用 Auto 生成静态索引，官方发布流程签发并提供 HTTPS 读取入口。[PLAN-002](002-signed-artifact-cli.md) 取得规范、验证公钥和互操作样本。

## 2. 架构方案

AutoScape 固定版本 Release → Auto 发布记录验证 → Ed25519 签名快照 → 官网子域机器入口。AutoOS 管理官方准入和签发策略，`auto-pacs` 持有发布记录、生成器和部署工程，AutoScape 保持文件托管及载荷所有权。

## 3. 技术栈

Auto `.at`、固定版本的 AutoMan 工具链、GitHub Releases 附件和 HTTPS 静态服务。SHA-256 与 Ed25519 走已有库或 CI 工具。开发测试钥、正式签发身份分别配置，正式私钥由受控发布环境提供。

## 4. 需求分析与背景调查

- 设计基线为[统一安装设计 §3.1.1](../../design/official-artifact-distribution.md#1-官方索引工程与官网接入)及 [M1 路线](../../roadmaps/auto-pacs-roadmap.md)。AutoMan `5ea9783` 有安装提供方和任务，已登记 006 与 008 管 Nix、WinGet。
- [AutoScape PLAN-018](../../../../auto-scape/docs/plans/archived/018-windows-installable-preview.md) 已验证 `scripts/package-preview.ps1`、自包含载荷和逐文件清单。2026-12-10 公开 Releases 页面无条目，公开附件是一项实际交付。 [AutoScape Releases](https://github.com/auto-stack/auto-scape/releases)
- 官网已有 [VitePress 静态部署指南](../../../../auto-lang/docs/guides/website-deployment-guide.md)。开工先核实实际静态托管、域名归属和 HTTPS。工程预定为 `auto-stack/auto-pacs`。2026-12-10 用户授权建立本地仓、迁入资料并开始实施。远端仓由用户建立，正式发布和域名接入由实际维护方承担。

## 5. 详细设计

首版固定 `stable` 渠道和 `auto-scape` 的 Windows x64 归档。记录包含包 ID、版本、目标、运行时条件、源码提交、固定 tag 的附件 URL、字节数、SHA-256、载荷清单以及浏览所需的标题、摘要、项目和 Release 链接。同一包、版本、目标的记录只对应一个摘要。生成器从受控产品名单接收记录，校验记录唯一性，并用实际下载文件比对长度与摘要。

`/v1/stable/index.json` 返回单一签名封装。T-01 固定字段、原始签名字节、编码、键标识、支持的序号与到期条件，并给出正常与失败样本。签名快照含渠道、发布序号、到期时间和已审记录。发布端读取并验证候选快照后更新当前入口。失败保留原快照。若需恢复目录内容，以更高序号重新签发，保留客户端防重放状态。此阶段交付机器入口，网页目录归 [PLAN-003](../003-auto-pacs-web-catalog.md)。

### 规范增量

| ID | 目标 | 行为变化 | 验收 |
|---|---|---|---|
| SD-01 | 新增 `auto-pacs/docs/specs/software/official-release-index.md` | 从安装设计草案形成可读的 v1 公共合同，记录签名字节、身份、字段、发布原子性及错误边界。 | AC-01～AC-03 |

设计、路线状态随实际交付和可访问入口更新。

## 6. 测试设计

用真实生成器、独立验签工具和公开 HTTPS 读回作为观察入口。V-01、V-02 已完成本地验证，V-03 已完成 GitHub Releases 预览环境读回。正式入口和独立机器验收仍待执行。

| ID | 入口与设置 | 可观察结果 |
|---|---|---|
| V-01 | 固定记录和测试钥运行 Auto 生成器，读取输出并独立验签；相同输入重复运行 | 签名覆盖相同字节，输出可由 002 消费。保留格式、样本及摘要。 |
| V-02 | 在已有有效快照后提交摘要错误、同版本冲突及不可获取的附件 | 构建或发布具名拒绝。旧 HTTPS 入口下一次读回仍返回原来的序号和摘要。 |
| V-03 | 从独立机器请求 HTTPS 索引，再请求真实 Release 附件 | 证书、签名、包 ID、版本、目标、长度及独立计算的 SHA-256 与发布记录一致。 |

## 7. 验收标准

- **AC-01** Auto 实现的生成器和 v1 互操作样本可从固定提交复现，PLAN-002 能独立读取和验证。
- **AC-02** 首个外部 HTTPS 快照与真实 GitHub Release 附件核对通过，证据包含 URL、提交、目标、序号、键标识与摘要。
- **AC-03** 错误记录和发布失败都保留已服务快照；官网主站仍可访问。审阅者能独立复查 V-01～V-03。

## 8. 执行步骤

计划在 `D:/autostack/auto-pacs` 的 `main` 登记。预定实现工作树 `D:/autostack/.wt/pacs-001/auto-pacs`，分支 `codex/plan-001-official-index`。AutoScape 载荷走其独立 clone 及产品发布流程。同一仓的执行和复审交接使用同一份提交。

- [x] T-01 `owner_stage: work` 在 AutoPacs 定稿 v1 规范、测试钥互操作样本、正式信任入口和发布记录。核实官网部署路径、责任人及 AutoScape 发布输入，向 002 交接冻结版本。对应 AC-01。
- [x] T-02 `owner_stage: work` 消费 T-01 的 v1 格式和互操作样本，在 `auto-pacs` 交付 `.at` 生成器、CI 签发命令、验证与完整预览快照。对应 V-01、V-02，见 §9。
- [x] T-03 `owner_stage: work` 消费 T-01 的 AutoScape 发布输入，用已验载荷入口生成 Windows x64 归档，在固定 tag 的 Release 发布并匿名回读。对应 V-03 的制品侧，见 §9。
- [x] T-04 `owner_stage: work` 依赖 T-02、T-03。部署 HTTPS 机器入口，获取真实签名索引和附件并独立比对；把证据交给 002。对应 AC-02、AC-03。
- [x] T-05 `owner_stage: review` 依赖 T-04。复验 V-01～V-03，记录索引、制品、规范与生成器提交。

## 9. 复审记录

2026-12-10 · stage: new · PLAN-009 r1 · outcome: pass · next: work T-01。依据 AutoMan `5ea9783`、上述 §3.1.1 和归档 PLAN-018；验收尚待执行。

2026-12-10 · stage: new · PLAN-009 r2 · outcome: pass。计划正文、设计与路线从 AutoMan 迁入 AutoPacs，保留原编号及验收历史。

2026-12-10 · stage: work · PLAN-009 r2 · worktree: `D:/autostack/.wt/pacs-009/auto-pacs` · branch: `codex/plan-009-official-index` · base: `3d2b6e1`。实施签名格式和索引生成，本地验证使用专用测试钥。

2026-12-10 · stage: work · PLAN-009 r2 · commit: `0600545` · T-01 部分通过。已交付 v1 格式、字节验签接缝、公开测试公钥和互操作快照。OpenSSL 3.2.3 独立签发并验证签名，Node 25.2.1 执行 `node --test test/index-signature.test.mjs` 2/2 通过（1.7933 ms 和 0.5616 ms，总时长 57.733 ms）。载荷 SHA-256 为 `ab58fd2abd9b647df20331b3c27c89f1f75f31e9222ebf48714086ea88f562ab`。当前 `auto.exe`（SHA-256 `ce22a3463e6c1548b47bcd7d37b8c03cfc232857c66f4e3c330478d1f35dcb37`）的直接脚本入口可读 stdin，导入 `std.json` 时返回 `ace.sys/text/source.module-missing`。生成器下一步验证固定工具链的包级 A2R 装配。正式公钥发布方式、仓与域名部署环境、公开附件仍待核实。T-01 保持未勾选，V-02 发布恢复与 V-03 公开读取待执行。

2026-12-10 · 编号迁移 · AutoMan 原稿 / AutoPacs 旧编号 PLAN-009 → AutoPacs PLAN-001 r2。保留任务、验收与上述历史记录。在办实现已迁到 `D:/autostack/.wt/pacs-001/auto-pacs`，分支 `codex/plan-001-official-index`，原验证提交 `0600545` 仍可追溯。

2026-12-10 · stage: work · PLAN-001 r2 · branch: `codex/plan-001-official-index` · code commit: `fd7d0f4` · outcome: partial · T-02、T-03 完成。用户授权先跑包级 A2R，再验证真实 Release 的索引发布和读回。AutoMan 运行器 SHA-256 沿用上条记录，AutoLang checkout 为 `1179d4aac2`。从两份真实 `.at` 模块执行 `auto trans --path main.at rust`（40.763 s），收据 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`。独立 `rustc --edition=2021 -Awarnings rust/src/main.rs` 构建（20.629 s），生成器 SHA-256 `11a6c0c6853937355b6165d782dbc72e5d2d9ae884b2357da0c372f03c14093d`。运行签名和发布测试 5/5 通过（总计 0.463 s，单例最长 0.179 s）。相同输入再生成相同快照；重复身份、未经准入的仓库、旧序号冲突、同版本换摘要、损坏下载和 HTTP 404 均拒绝，旧快照字节保持。

AutoScape 采用公开 `main` 可达且与原复审源码一致的提交 `0169b30b94449973f45ba6716faa3d22dee91273`，通过 `scripts/package-preview.ps1 -MirrorRoot D:/autostack -Offline -SkipInstaller` 构建。第一次因 sccache 连接被重置失败，禁用 wrapper 后在 381.247 s 产出归档。上传前逐一校验 34 个载荷文件，公开附件为 55,808,897 字节，SHA-256 为 `6cf4b884065cadc5914fb1fae8d1d9fe67866936af72e1da36471eb01c08033e`，GitHub 上传回执与本地相同。 [AutoScape v0.1.0 Windows x64 预发布](https://github.com/auto-stack/auto-scape/releases/tag/v0.1.0)

使用真实归档经 A2R 生成、预览钥签发并更新快照。随后从公开 HTTPS 地址匿名读回：`publish-index.mjs verify` 和独立 Python/OpenSSL 路径均通过 Ed25519 验签，分别下载并校验完整 ZIP。索引序号为 1，键标识为 `preview-20261210`，载荷 SHA-256 为 `8330adbf808ccba2fecc3cf450206107f622f8d05e17451726b293b721200b1e`，预览公钥 PEM 的 SHA-256 为 `455177004c3072e5ec93b33bd093f37e563dfc60a2a2b029815fe0a09557b7a1`。读回 ZIP 中的版本和源码提交与签名记录一致。 [AutoPacs 签名索引预览](https://github.com/auto-stack/auto-pacs/releases/tag/plan-001-index-preview)

本机原始证据位于 `D:/autostack/plan-artifacts/auto-pacs/plan-001/`，含构建收据、GitHub Release 回执及两条匿名读回记录。首次记录时拟用的 `pac.auto-lang.cn` 为 NXDOMAIN。T-01 的正式信任交接与 T-04 的正式签发及独立机器读回仍待完成，保留 T-05 独立复审。

2026-12-10 · PLAN-003 已由独立 Nginx 虚拟主机部署目录预览。公开路径 `https://pacs.auto-lang.cn/v1/preview/index.json` 可读取同一预览快照并通过独立 Ed25519 验证。正式 `/v1/stable/index.json` 等待官方签发。

2026-12-23 · 正式 `stable` 渠道首次签发上线。经用户授权在仓库外 `D:/autostack/keys/` 生成正式 Ed25519 密钥对（`key_id: official-20261223`，私钥未打印、未入 Git、已限权 `VISUS\zhaop:(R,W)`；公钥 `czxBoqFkc2vpwPUS85oTcTajwZrXr+inc9aLmCOKv8I=`，PEM SHA-256 `734aefbeb359357ffdba314bf2e05d1299080939a8f54aab9e6ce76728951794`）。用 `pacs-indexer.exe` 与 `publish-index.mjs` 签发 `sequence: 1`、`expires_at: 2027-01-22T06:30:00Z` 快照（文件 SHA-256 `01f873e7c8820de8b116b6adc8fa170759f255eaf34eeee3b17b0712792fdfd4`，payload SHA-256 `24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495`），原子切换服务器 `/home/visus/auto-pacs/current` 为 `5b15adb5b35a3185c54d09c1ebd5e3952c8d2b7c44b1ebaf56500a723df5fdb3`。四个 HTTPS 端点（`/v1/stable/index.json`、`/v1/preview/index.json`、`pacs.auto-lang.cn/`、`auto-lang.cn/`）均返回 `200 OK`，`publish-index.mjs verify` 完成 Ed25519 验签与 55,808,897 字节 AutoScape ZIP 核对。

2026-12-23 · stage: work · PLAN-001 r2 · outcome: pass · next: review T-05 · worktree: `D:/autostack/.wt/pacs-001/auto-pacs` · branch: `codex/plan-001-official-index` · base: `f1d0229`（`main`）· frozen `reviewed_commit`: `1b30e11b6173689c11aa0cd29fa7ecb5ac47918d`。补入 `catalog/official-public-key.pem`、`catalog/stable-trust.json`、`catalog/stable-candidate.json`，定稿 SD-01（`docs/specs/software/official-release-index.md`，修正 `pacs.auto-lang.cn` 并登记正式信任锚点），`git grep "PRIVATE KEY"` 零命中。核对 `indexer/*.at` 与准备目录逐字节一致，`pacs-indexer.exe` SHA-256 为 `11a6c0c6853937355b6165d782dbc72e5d2d9ae884b2357da0c372f03c14093d`。

- V-01 / V-02（`node --test test/index-signature.test.mjs test/publish-index.test.mjs`）：**5/5 passed**（总耗时 `391.7505 ms`，墙钟 `452 ms`，单例最长 `162.2697 ms`，全部 `<= 10.000 s`）。
- V-03 双路径独立在线核对（`https://pacs.auto-lang.cn/v1/stable/index.json`）：
  - Path A（Node `publish-index.mjs verify`，`5.615 s`）：`sequence: 1`、`key_id: official-20261223`、`payload_sha256: 24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495`，AutoScape ZIP `55808897` 字节、SHA-256 `6cf4b884065cadc5914fb1fae8d1d9fe67866936af72e1da36471eb01c08033e`。
  - Path B（独立 Python + Git `openssl pkeyutl -verify -rawin`，`220 ms`）：`Signature Verified Successfully`，解码载荷与 `catalog/stable-candidate.json` 全字段一致；`https://auto-lang.cn/`、`https://pacs.auto-lang.cn/`、`/v1/preview/index.json` 均返回 `HTTP/1.1 200 OK`。

2026-12-23 · stage: review · PLAN-001 r2 · review_scope: final · outcome: pass · reviewed_commit: `1b30e11b6173689c11aa0cd29fa7ecb5ac47918d`（base `f1d0229`）· plan_blob: `4b781525d87f1023074a38e55731154603172ccf`。独立只读 `research` 子代理（`56463f2b-0d4f-4923-9e93-7a59bf341e25`）复核全部 18 文件、私钥安全、SD-01、黄金样本与线上 HTTPS 端点，0 阻塞发现，4 条非阻塞备忘。详审见 [终审报告](../../reviews/001-official-artifact-index.md)。

2026-12-23 · stage: merge · PLAN-001 r2 · outcome: pass · checkpoints:
- `prepared`: `1b30e11` 通过终审，Node 5/5（`391.7505 ms`），双路径 V-03 通过，`git grep -ni "PRIVATE KEY"` 零命中。
- `landed`: `codex/plan-001-official-index` 经 `--ff-only` 合入 `auto-pacs` `main`（`f1d0229` → `1b30e11b6173689c11aa0cd29fa7ecb5ac47918d`）。
- `canonical_verified`: `docs/specs/software/official-release-index.md`（SD-01）与 `catalog/*`、`indexer/*`、`scripts/*` 一致。
- `archived`: 交付报告见 [001-official-artifact-index.md](../../reports/001-official-artifact-index.md)，本计划已迁至 `docs/plans/archived/001-official-artifact-index.md`（`5/5`）。
- `cleaned`: `wt-guard.ps1` 与 `wt-guard.sh` 均返回 `clean`；移除 `D:/autostack/.wt/pacs-001`、删除已合入分支 `codex/plan-001-official-index`、清理 `D:/autostack/plan-artifacts/auto-pacs/plan-001/` 并登记 `.retention/policy.json`（`plan-003`、`D:/autostack/keys/` 完好）。

## 10. 待澄清事项

无阻塞项。已于 2026-12-23 合入 `auto-pacs` `main` 并归档；4 条非阻塞硬化建议留给后续索引维护批次。
