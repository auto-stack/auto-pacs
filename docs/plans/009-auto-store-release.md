---
plan_id: PLAN-009
status: executing
feature_name: Auto Store v0.1.0 正式上架与 AutoPacs 四应用共存验收
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-26
plan_revision: 1
depends_on: [PLAN-004, PLAN-005, PLAN-007, PLAN-008]
current_step: 4
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-009 · Auto Store v0.1.0 正式上架与 AutoPacs 四应用共存验收

## 0. 变更摘要

按用户授权启动 `auto-store` **0.1.0** 正式上架路径（参考 [PLAN-007 AutoExplorer 首次发行](archived/007-auto-explorer-release.md)）。本机（Linux/aarch64）已完成：

1. `auto-store` Release CI 修正（`.github/workflows/release.yml`）并推送至 `main` `df654101dbe5248dc1607a284f9e1e066ad50688`；
2. 创建并推送附注标签 `v0.1.0`（tag object `1453592d4e6390b87bbb3edd9fd78d3ac18982f2`）；
3. `catalog/approved-repositories.json` 核准 `auto-store` 官方仓库；
4. 构建并独立复核冻结的 `linux/aarch64` 正式 PACS 载荷包与 `.filemap.json`；
5. 完成 release 二进制解包直启验收（`packaged_launch.py`）以及 `seq3 -> seq4` 基线过渡、A2R `pacs-indexer` 与官网对账预演。

**当前未改动** `catalog/stable-candidate.json`、`catalog/stable-trust.json`、`catalog/official-public-key.pem` 及线上 `pacs.auto-lang.cn`（必须等待 Release 附件在 GitHub 可匿名回读且由签名密钥持有者正式签发）。

## 1. 冻结版本与制品身份

- **官方仓库**：`https://github.com/auto-stack/auto-store`（已加入 [approved-repositories.json](../../catalog/approved-repositories.json)）
- **源码提交**：`df654101dbe5248dc1607a284f9e1e066ad50688`
- **附注标签**：`v0.1.0`（tag object `1453592d4e6390b87bbb3edd9fd78d3ac18982f2`，已推送至 `origin`）
- **Release 页面**：https://github.com/auto-stack/auto-store/releases/tag/v0.1.0
- **本机冻结产物目录**（gitignored）：`/home/zpm/autostack/auto-store/dist/v0.1.0-linux-aarch64/`

| 文件 | 大小 | SHA-256 |
|---|---:|---|
| `auto-store-0.1.0-linux-aarch64-df654101dbe5.zip` | 522,882 B | `4529f10ec014f20b7150e12e2395bb911b9e6a5cf7d7f1a0077240cf8ef5acef` |
| `auto-store-0.1.0-linux-aarch64-df654101dbe5.zip.filemap.json` | 2,524 B | `5bae5cec44af18f1f1c4e3016d2f93eebd1cc6dd27321f90ea838bda284dab9e` |
| `auto-store-0.1.0-linux-aarch64-df654101dbe5.zip.sha256` | 65 B | `9e63c93f38d36936d44154db10e065d1d6c9328ed2003c850e36663378fca515` |
| `artifact.json` | 1,203 B | `df256b1b4719a9d77a755edca39b8c3287c47325c51f2137da5be8be962368ab` |

内含 release 瘦身二进制：`auto-store`（**453K**）、`auto-store-bridge`（**517K**），以及 `pac.at`、`src/front/app.at`、`src/back/api.at`、`vendor/themes/` 与 `payload/resources/release-manifest.json`。

## 2. 本机已验证证据

| 检查项 | 结果 |
|---|---|
| `package-payload.mjs --verify-only` | `{"verified":true,"id":"auto-store","version":"0.1.0","os":"linux","arch":"aarch64","sha256":"4529f10ec014f20b7150e12e2395bb911b9e6a5cf7d7f1a0077240cf8ef5acef","bytes":522882}` |
| `tests/packaged_launch.py`（release 双二进制） | `[PASS] packaged-launch: 7.380s`（解包零 symlink、`--version`/`--self-check` 通过、真实宿主+回环桥+AV 窗口 `ReloadAll=Ok`、0 凭据泄漏、0 残留会话目录） |
| `seq3 -> seq4` 只读预演 | `assertReviewedReleaseTransition` 通过；真实 A2R `pacs-indexer` 返回 `value:0`；`verifyAndReconcileIndex` 对账 4 产品：`["auto-edit","auto-explorer","auto-scape","auto-store"]`，`title_zh` / `category` / `icon` / `release_notes` 全部正确保留 |
| `auto-pacs` 10 个测试文件回归 | 见本次提交前验证结果（含新增 `approved-repositories.json` 后全套通过） |

## 3. 剩余外部执行步骤（Runbook）

> 当前主机未安装 `gh` CLI，不具备生产私钥 `official-20261223`，也非 Windows x64 主机。以下 4 步由拥有对应权限/环境的发布者按顺序执行：

### 步骤 A · 上传 Linux/arm64 冻结包至 GitHub Release `v0.1.0`

确认 `.github/workflows/release.yml` 已在 `v0.1.0` 创建 Release（或手动创建），然后上传以下三个文件（勿改动文件名与字节）：

```bash
cd /home/zpm/autostack/auto-store/dist/v0.1.0-linux-aarch64
gh release upload v0.1.0 \
  auto-store-0.1.0-linux-aarch64-df654101dbe5.zip \
  auto-store-0.1.0-linux-aarch64-df654101dbe5.zip.sha256 \
  auto-store-0.1.0-linux-aarch64-df654101dbe5.zip.filemap.json \
  --repo auto-stack/auto-store
```

*(若需同时发布 `linux/x86_64`，在 x86_64 Linux 机器检出 tag `v0.1.0` 后执行 `cargo build --release --manifest-path bridge/Cargo.toml` + `scripts/package-linux.mjs --arch x86_64` 并上传对应三件套。)*

### 步骤 B · Windows x64 构建、V-06 验证与上传

在 Windows x64 主机检出 `auto-store` tag `v0.1.0`（提交 `df654101dbe5248dc1607a284f9e1e066ad50688`）：

```powershell
cd auto-store
cargo test --manifest-path bridge/Cargo.toml
cargo build --release --manifest-path bridge/Cargo.toml
pwsh -NoProfile -File tests/first-install.ps1 -Mode Integration

# 使用准备好的 pacs-packager 打包 Windows x64 便携包
pwsh -NoProfile -File scripts/package-windows.ps1 `
  -OutputDir dist\v0.1.0-windows-x86_64 `
  -Commit df654101dbe5248dc1607a284f9e1e066ad50688 `
  -Tag v0.1.0 `
  -Arch x86_64 `
  -Packager <path-to-pacs-packager.exe>

# 上传 Windows 制品至同一 v0.1.0 Release
gh release upload v0.1.0 `
  dist\v0.1.0-windows-x86_64\*.zip `
  dist\v0.1.0-windows-x86_64\*.zip.sha256 `
  dist\v0.1.0-windows-x86_64\*.filemap.json `
  --repo auto-stack/auto-store
```

### 步骤 C · 更新 `catalog/stable-candidate.json`（seq3 → seq4）与两处基线测试

1. 保留现有 3 条 seq3 记录（`auto-scape@0.1.0`、`auto-edit@0.5.1`、`auto-explorer@0.1.0`）逐字段不变；
2. 将 `sequence` 升为 `4`（如接近 2027-01-22 需同步延期 `expires_at`）；
3. 追加已上传并确认匿名可下载的 `artifact.json` 记录（Linux/arm64 与 Windows/x64，及可选 Linux/x86_64）；
4. 同步更新 [test/release-baseline.test.mjs](../../test/release-baseline.test.mjs) 与 [test/website-reconciliation.test.mjs](../../test/website-reconciliation.test.mjs) 中写死的 `seq3` / 3 产品断言为 `seq4`。

### 步骤 D · 生产签名、构建官网、原子部署与公开回读

在持有 `official-20261223` 私钥的受权发布环境执行：

```bash
# 1. 下载线上当前已验签 seq3 信封作为 previous output（用于递增与保留校验）
curl -fsSL https://pacs.auto-lang.cn/v1/stable/index.json -o /tmp/seq4-index.json
curl -fsSL https://pacs.auto-lang.cn/v1/preview/index.json -o /tmp/live-preview.json

# 2. 生成并签发 seq4（会逐项下载 GitHub Release ZIP 校验字节与 SHA-256）
node scripts/publish-index.mjs publish \
  --indexer <pacs-indexer> \
  --candidate catalog/stable-candidate.json \
  --approvals catalog/approved-repositories.json \
  --output /tmp/seq4-index.json \
  --key-id official-20261223 \
  --private-key <official-private-key.pem> \
  --public-key catalog/official-public-key.pem
```

```powershell
# 3. 构建同批官网并原子部署
pwsh -NoProfile -File scripts/build-website.ps1 `
  -IndexFile C:\path\to\seq4-index.json `
  -PreviewIndexFile C:\path\to\live-preview.json `
  -ArtifactRoot <scratch-dir>
pwsh -NoProfile -File scripts/deploy-website.ps1 -DistDir <dist-dir>
```

```bash
# 4. 公开回读校验与用户端安装验证
node scripts/publish-index.mjs verify \
  --url https://pacs.auto-lang.cn/v1/stable/index.json \
  --key-id official-20261223 \
  --public-key catalog/official-public-key.pem

auto install auto-store
auto-store --self-check
```

## 4. 退出与归档条件

1. GitHub Release `v0.1.0` 已上传全部正式平台 ZIP、`.sha256` 与 `.filemap.json`；
2. 公开 `https://pacs.auto-lang.cn/v1/stable/index.json` 为 `sequence: 4`，`publish-index.mjs verify` 全部通过；
3. Windows x64 `V-06` 与正式渠道 `auto install auto-store` / `auto-store` 实窗验证通过；
4. 补写交付报告 `docs/reports/010-auto-store-release.md`，将本计划移入 `docs/plans/archived/` 并回写路线。
