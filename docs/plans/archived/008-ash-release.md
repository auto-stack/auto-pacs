---
plan_id: PLAN-008
status: archived
feature_name: AutoShell (ash) 首次发行准备与 AutoPacs 四应用共存演练
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-26
plan_revision: 1
depends_on: [PLAN-005, PLAN-006, PLAN-007]
current_step: 8
total_steps: 8
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-008 · AutoShell (`ash`) 首次发行准备与 AutoPacs 四应用共存演练

## 0. 变更摘要

沿用 [AutoExplorer 发行](../archived/007-auto-explorer-release.md) 的用户级 ZIP、公共打包器、隔离共存演练、基线差集复核、GitHub Release、签名索引与官网发布流程，准备将 Windows x64 `ash`（AutoShell `0.5.2`）发布至 `auto-pacs` 正式渠道。

**发行结果**：已获用户确认并完成 T-01 至 T-08 全部发行与验收步骤（`v0.5.2` GitHub Release、正式 `official-20261223` seq 4 签发、`https://pacs.auto-lang.cn/` 原子部署及公开端到端验收通过）。

## 1. 目标

正式上线后，Windows x64 用户使用支持 AutoPacs 的 AutoMan Core 与正式信任配置，在任意工作目录执行：

```powershell
auto install ash
# 安装成功后新开终端，以加载更新后的用户 PATH
ash --version
```

安装与运行不依赖源码仓库、编译器或额外运行时（以实测 PE 导入表为准）。已有 `auto-scape`、`auto-edit`、`auto-explorer` 的安装根可以增装 `ash`，原应用、启动器及用户数据保持字节不变。

## 2. 产品身份与元数据

- **Product ID**: `ash`
- **Title**: `AutoShell`
- **Delivery**: `user-zip`
- **Version / Tag**: `0.5.2` / `v0.5.2`（基于 `auto-shell` `PLAN-118` 冻结 `main` 提交，不触碰既有 `v0.5.1`）
- **Repository**: `https://github.com/auto-stack/auto-shell`
- **Entrypoint**: `ash.exe` → `payload/ash.exe`
- **Manifest**: `payload/resources/release-manifest.json`
- **Baseline Index**: 线上 `stable` seq 3（`auto-scape@0.1.0`, `auto-edit@0.5.1`, `auto-explorer@0.1.0`）→ 预演目标 seq 4（追加 `ash@0.5.2`）

## 3. 执行步骤

- [x] T-01 `owner_stage: work`（预授权）在 `auto-shell` 完成 `PLAN-118`（`0.5.1 -> 0.5.2`），冻结 `source_commit`，构建独立 Windows x64 `ash.exe` 并在树外中文空格路径完成烟测与 PE 动态导入表检查。
- [x] T-02 `owner_stage: work`（预授权）在 `catalog/products.json` 登记 `ash`（暂不改正式 `approved-repositories.json` 与 `stable-candidate.json`）；使用 `scripts/prepare-payload-tools.mjs` 准备 A2R 工具；使用 `scripts/package-windows.ps1` 组包 `ash-0.5.2-windows-x86_64-<12hex>.zip`、`.zip.sha256`、`artifact.json`，通过 `-VerifyOnly` 正例与篡改版本/入口负例。
- [x] T-03 `owner_stage: work`（预授权）新增 `test/ash-release.ps1` 与 `test/support/ash-release-runner.mjs`，运行 `-Mode Local` 完成四应用（`ash`, `auto-explorer`, `auto-edit`, `auto-scape`）隔离共存、顺序增装、重复安装保护、损坏 ZIP 及解包失败隔离演练。
- [x] T-04 `owner_stage: work`（预授权）使用 fixture 签名密钥运行 `-Mode Baseline`，验证 seq 3 → seq 4 保留全部三条旧记录并唯一新增已审 `ash@0.5.2`，拦截全部负例。
- [x] T-05 `owner_stage: review`（预授权）运行 `auto-pacs` 现有 Node 回归测试套件与独立复审（`Plan 008 Prep Reviewer`），提交预发布准备变更并向用户汇报冻结哈希与演练证据，等待正式发布授权。
- [x] T-06 `owner_stage: work`（已授权）推送 `auto-shell` `main`、创建并推送 `v0.5.2` tag、发布 GitHub Release 并上传 `.zip` 与 `.zip.sha256`，匿名回读核对字节与摘要。
- [x] T-07 `owner_stage: work`（已授权）更新 `catalog/approved-repositories.json` 与 `catalog/stable-candidate.json`（seq 4），用 `official-20261223` 正式签发并构建部署官网至 `https://pacs.auto-lang.cn/`。
- [x] T-08 `owner_stage: work`（已授权）运行 `test/ash-release.ps1 -Mode Published` 完成公开端到端验收，独立终审并归档报告。

## 4. 演练与复审记录

- **T-01 冻结构建与独立烟测**：
  - `auto-shell` `PLAN-118` 已通过独立复审（`PASS`）、归档并本地合入 `main`（未推送、未打 `v0.5.2` tag）。
  - `source_commit`: `ca3371537ba5268bad018f6e09a81a66a7d8ff50`
  - 独立 `ash.exe`: `D:\autostack\plan-artifacts\plan-008\auto-pacs\t01\input\ash.exe`（`30,059,520` B，SHA-256 `2cf8cf75b389ad3305cd1064946d8048b74db257a42c6b718a335311a6c1b873`）；`auto-shell/target` 已 `cargo clean`。
  - 隔离中文空格路径烟测全部通过：`--version` (`ash (AutoShell) v0.5.2`)、`1 + 2` (`3`)、`show sample.json`（5 行，含 ANSI 高亮）、`show sample.json | get id` (`36`)、`--json`、`desktop.ash --self-test`、`build-notes-service.ash --self-test`。
  - PE 动态导入表检查：仅引用标准 Windows 系统 DLL / UCRT / `VCRUNTIME140.dll`，无额外第三方 DLL（`runtime_requirements: []`）。
- **T-02 A2R 工具准备与组包校验**：
  - A2R 工具：`D:\autostack\plan-artifacts\plan-008\auto-pacs\tools\receipt.json`（`pacs-packager.exe` / `pacs-indexer.exe` 构建成功）。
  - 组包产物（`t02\bundle\`）：`ash-0.5.2-windows-x86_64-ca3371537ba5.zip`（`11,569,077` B，SHA-256 `fb77c0dda1e17e1d6f7797b61c75f5d0fed7a753d8544ce7e64e09efc35e6eaa`）、`.zip.sha256`、`artifact.json`。
  - ZIP 内条目仅 `payload/ash.exe`（30,059,520 B）与 `payload/resources/release-manifest.json`（214 B）。
  - `-VerifyOnly` 正例通过；`neg-version`（exit 1）与 `neg-entrypoint`（exit 1）均具名拒绝。
- **T-03 四应用隔离共存演练（`Local`）**：
  - `ASH-RELEASE LOCAL PASS checks=262/262`（`t03\evidence\local-2026-12-26T10-22-15-663Z-45936\result.json`）。
  - 覆盖场景：`fresh-ash-first`（4 应用全新安装 + `bin/*.exe` 启动 + 重复安装保护）、`existing-three-add-ash`（3 应用既有根增装 `ash` + 旧树/启动器/回执字节不变）、`corrupt-ash`（损坏 ZIP 拦截 + 隔离）、`unpack-failure-ash`（校验和匹配非 ZIP 拦截 + 隔离）。
- **T-04 基线演练（`Baseline`, seq 3 → seq 4, fixture key）**：
  - `ASH-RELEASE BASELINE PASS checks=18/18`（`t04\evidence\baseline-2026-12-26T10-22-14-692Z-49440\result.json`）。
  - 保留全部三条 seq 3 旧记录，唯一新增已审 `ash@0.5.2`，全部负例（删旧包、改摘要、改 `entrypoint`/`url`、夹带未审应用、候选/快照不一致、序号不递增）均被拦截。
- **T-05 回归测试与独立复审**：
  - `auto-pacs` Node 回归套件（5 个测试文件）：**41 passed; 0 failed**。
  - `catalog/approved-repositories.json` 与 `catalog/stable-candidate.json` 保持未改。
  - 独立复审（`Plan 008 Prep Reviewer`）：**`PASS`**（无阻塞或待修发现；已确认授权边界、跨制品字段与哈希一致性、4 应用共存与负例证据、`ash` CLI 真实启动断言）。
- **T-06 GitHub Release `v0.5.2`**：
  - `auto-shell` `main` 已推送，`v0.5.2` annotated tag 指向 `ca3371537ba5268bad018f6e09a81a66a7d8ff50`。
  - Release ID `498402308`（`https://github.com/auto-stack/auto-shell/releases/tag/v0.5.2`，`2026-12-26T12:43:10Z`），匿名回读 `.zip`（`11,569,077` B，`fb77c0dda1e17e1d6f7797b61c75f5d0fed7a753d8544ce7e64e09efc35e6eaa`）与 `.zip.sha256` 一致。
- **T-07 正式签发 seq 4 与官网部署**：
  - `catalog/approved-repositories.json` 与 `catalog/stable-candidate.json`（seq 4）已更新；`test/release-baseline.test.mjs` 与 `test/website-reconciliation.test.mjs` 已同步至 seq 4 断言。
  - `official-20261223` 签发：`4,373` B，envelope SHA-256 `31d9e8c741c38ef419158fb54672f3986749fa393a9398d0c31c220ec9220a78`，payload SHA-256 `2a65a3e9c9787f1c106c7d833e11537b21100d819fc8ae47ae903d9bc97e05ca`。
  - 官方 `Baseline`：`PASS 18/18`（`t06\baseline-official\baseline-2026-12-26T12-43-55-793Z-20732`）。
  - 官网 active release：`3acb7fb8f24604baff5d65e38632650d50de8e5a5c014852c6a63c4aaf79c0c5`（`reconciliation.json` SHA-256 `1220a900f0f397fcb209930896e7ca7dbf8baa5571b4a1529cb008196b430602`，`verified_files: 15`），公开 HTTPS 验签与 4 资产校验通过，预览快照保持 `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`。
- **T-08 公开端到端验收与回归**：
  - `ASH-RELEASE PUBLISHED PASS checks=26/26`（`t08\published\published-2026-12-26T12-45-52-170Z-18224`）：新鲜 profile 仅用官方信任配置完成全部 4 产品真实安装与启动器验证。
  - `auto-pacs` Node 回归套件（5 个测试文件，含 seq 4 断言）：**41 passed; 0 failed**。
  - 报告见 [008-ash-release.md](../../reports/008-ash-release.md)。
  - 独立终审（`Plan 008 Final Reviewer`）：技术发行、安全扫描、全部哈希一致性、Baseline `18/18`、Published `26/26`、Node `41/41` 全部通过；已按复审意见完成归档状态、§0 文案与相对路径修正。
