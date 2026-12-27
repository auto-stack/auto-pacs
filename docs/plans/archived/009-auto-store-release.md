---
plan_id: PLAN-009
status: archived
feature_name: Auto Store v0.1.1 正式上架与 AutoPacs 六应用共存验收
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-27
plan_revision: 3
depends_on: [PLAN-004, PLAN-005, PLAN-007, PLAN-008, PLAN-010, PLAN-011]
current_step: 7
total_steps: 7
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-009 · Auto Store v0.1.1 正式上架与 AutoPacs 六应用共存验收

## 0. 变更摘要

按用户确认将正式发行版本升至 **`0.1.1`**（原初始基线标签 `v0.1.0` `df654101dbe5248dc1607a284f9e1e066ad50688` 保持原样未改动），并基于当前线上 **`seq 5`**（6 份制品 / 5 个产品）完成双 Linux 平台（`linux/aarch64` + `linux/x86_64`）冻结载荷包构建与 Windows 交接准备。

本机（Linux/aarch64）已完成：

1. 将 `auto-store` 版本升至 `0.1.1`（`pac.at`、`bridge/Cargo.toml`、`bridge/Cargo.lock`、`tests/packaged_launch.py` 动态读取版本、`README.md`），通过 `cargo test`（33/33，零警告）、`cargo build` / `--release`、`x86_64-pc-windows-gnu` 交叉 `check`、`audit_autoui.py` 与 `first_install.py`（fixture 6/6、integration 5/5，V-06 在 Linux 跳过）；
2. 提交并推送 `auto-store` `main` 至 **`1314fdb4a608d752463e0c63703707841e918023`**，创建并推送附注标签 **`v0.1.1`**（tag object **`2d2f68fb63aa831ecdeaaaefb7afe6b18d4cbcb1`**）；
3. GitHub Actions `release.yml` 已在 `v0.1.1` 生成并挂载全部 6 个 CI 资产（`linux-aarch64` / `linux-x86_64` / `windows-x86_64` 及其 `.sha256`）；
4. 构建并独立复核冻结的 **`linux/aarch64`**（本机 release 二进制）与 **`linux/x86_64`**（CI 官方二进制校验后组包）两套正式 PACS 载荷包与 `.filemap.json`；
5. 完成 `linux/aarch64` release 解包直启验收（`packaged_launch.py`）以及 **`seq5 -> seq6`** 基线过渡、A2R `pacs-indexer` 与官网对账只读预演（6 产品 / 8 制品共存）；
6. 修复 `test/release-drill.test.mjs` 对 `auto-store/pac.at` 版本写死为 `0.1.0` 的隐含假设（显式固定 `pacV1Path` 为 `0.1.0`、`pacV2Path` 为 `0.1.1`）。

**当前未改动** `catalog/stable-candidate.json`、`catalog/stable-trust.json`、`catalog/official-public-key.pem` 及线上 `pacs.auto-lang.cn`（正式 Release 附件上传、Windows x64 打包/V-06 与 `official-20261223` 签发部署由 Windows 发布主机触发）。

## 1. 冻结版本与制品身份

- **官方仓库**：`https://github.com/auto-stack/auto-store`（已加入 [approved-repositories.json](../../../catalog/approved-repositories.json)）
- **源码提交**：`1314fdb4a608d752463e0c63703707841e918023`
- **附注标签**：`v0.1.1`（tag object `2d2f68fb63aa831ecdeaaaefb7afe6b18d4cbcb1`，已推送至 `origin`；初始基线标签 `v0.1.0` `df654101dbe5248dc1607a284f9e1e066ad50688` / tag object `1453592d4e6390b87bbb3edd9fd78d3ac18982f2` 保持原样）
- **Release 页面**：https://github.com/auto-stack/auto-store/releases/tag/v0.1.1
- **Release Notes**：内置 AutoOS 高清亮暗双色应用图标，优化顶栏、等高卡片与侧边栏底部布局；支持自动检查更新、增量差分升级、一键回滚、保数据卸载、分类筛选与实时下载进度

### 1.1 `linux/aarch64` 冻结产物（gitignored）

目录：`/home/zpm/autostack/auto-store/dist/v0.1.1-linux-aarch64/`

| 文件 | 大小 | SHA-256 |
|---|---:|---|
| `auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip` | 7,447,224 B | `d44d24fe1c3254fa489a9cfb781e33856fc6d77ff4545cb3ed81ae65821d7996` |
| `auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip.filemap.json` | 8,996 B | `ec05b857932d3b97a183f6d98de7dd99d03872fa5dc2386ad27a2391a3700939` |
| `auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip.sha256` | 65 B | `6e8888444df82827fdc8734360a6a64b8ebdfb7285b553d268a914deb7e928e4` |
| `artifact.json` | 1,305 B | `ea319d70caf931ffd6018736a5d031889a6e779cb462952fc4123b206b2e1703` |

内含本机 release 瘦身二进制：`auto-store`（**453K**）、`auto-store-bridge`（**517K**），以及 `pac.at`、`src/front/app.at`、`src/back/api.at`、`vendor/themes/`、`assets/icons/{light,dark}/` 与 `payload/resources/release-manifest.json`。

### 1.2 `linux/x86_64` 冻结产物（gitignored）

目录：`/home/zpm/autostack/auto-store/dist/v0.1.1-linux-x86_64/`（由 GitHub Actions `v0.1.1` 官方 CI 资产 `auto-store-ci-bins-v0.1.1-linux-x86_64.tar.gz` 校验 `.sha256` 后解包组包）

| 文件 | 大小 | SHA-256 |
|---|---:|---|
| `auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip` | 7,449,748 B | `d1328ca792d1e81b24f9ed7d4afc165ebe5f5e602cd5e14b6d610ac2b8355146` |
| `auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip.filemap.json` | 8,994 B | `1492e4cc4327221a839980741e6613d2f061debf084b5f62fb7fc7c49b3966cf` |
| `auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip.sha256` | 65 B | `86c43d413798ee3167d2e74b83fc4b2407261bc596c34dcb1686c1829cfad026` |
| `artifact.json` | 1,302 B | `82fa1d83f5d294e4dbd43babd2246ec247088134a8d44aa6db12f8da0bdfa590` |

内含 CI release 瘦身二进制：`auto-store`（**432K**，ELF x86-64）、`auto-store-bridge`（**551K**，ELF x86-64），以及与 `linux/aarch64` 一致的 `pac.at`、`src/`、`vendor/themes/`、`assets/icons/{light,dark}/` 与 `payload/resources/release-manifest.json`。

## 2. 本机已验证证据

| 检查项 | 结果 |
|---|---|
| `auto-store` 单测与交叉编译 | `cargo test` **33/33**（launcher 5 + bridge 28，0 warning）；`cargo build` / `--release` / `x86_64-pc-windows-gnu` check 均通过 |
| `audit_autoui.py` | 0 dead recipe、0 zombie `dark_mode`、0 view `*_class` 字段 |
| `first_install.py`（`release/auto-ui-tool`） | `fixture` **6/6 PASS**；`integration --allow-linux-v06-defer` **5/5 PASS**（`V-06-integration` 在 Linux `NOT_RUN`） |
| `package-payload.mjs --verify-only`（`linux/aarch64`） | `{"verified":true,"id":"auto-store","version":"0.1.1","os":"linux","arch":"aarch64","sha256":"d44d24fe1c3254fa489a9cfb781e33856fc6d77ff4545cb3ed81ae65821d7996","bytes":7447224}` |
| `tests/packaged_launch.py`（`linux/aarch64` release 双二进制） | `[PASS] packaged-launch: 7.435s`（解包零 symlink、`--version`/`--self-check` 返回 `0.1.1`/`ok 0.1.1`、真实宿主+回环桥+AV 窗口 `ReloadAll=Ok`、0 凭据泄漏、0 残留会话目录） |
| `package-payload.mjs --verify-only`（`linux/x86_64`） | `{"verified":true,"id":"auto-store","version":"0.1.1","os":"linux","arch":"x86_64","sha256":"d1328ca792d1e81b24f9ed7d4afc165ebe5f5e602cd5e14b6d610ac2b8355146","bytes":7449748}` |
| `seq5 -> seq6` 只读预演 | `assertBaselineRetained` / `assertTransition` 通过；真实 A2R `pacs-indexer` 返回 `0`；`verifyAndReconcileIndex` 对账 **6 产品 / 8 制品**：`["ash","auto-edit","auto-explorer","auto-scape","auto-store","auto-todo"]`，`auto-store@0.1.1` 的 `title_zh` / `icon` / `category` / `release_notes` 与 `["linux/x86_64","linux/aarch64"]` 目标全部正确保留 |
| `auto-pacs` Linux 适用 12 个测试文件回归 | 见本次提交前验证结果（不含浏览器 `website-browser.test.mjs` 与 Windows `windows-payload.test.mjs`） |

## 3. Windows 发布主机交接 Runbook（`v0.1.1` · `seq5 -> seq6`）

> 本机未安装 `gh` CLI，不具备生产私钥 `official-20261223`，也非 Windows x64 主机。以下 4 步由 Windows 发布主机按顺序执行（可直接拉回 Spark 上的两个冻结目录，或按 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 统一上传）：

### 步骤 A · 上传双 Linux 冻结包至 GitHub Release `v0.1.1`

从 Spark 拉回或直接在其上执行（勿改动文件名与字节）：

```bash
# linux/aarch64
gh release upload v0.1.1 \
  /home/zpm/autostack/auto-store/dist/v0.1.1-linux-aarch64/auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip \
  /home/zpm/autostack/auto-store/dist/v0.1.1-linux-aarch64/auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip.sha256 \
  /home/zpm/autostack/auto-store/dist/v0.1.1-linux-aarch64/auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip.filemap.json \
  --repo auto-stack/auto-store --clobber

# linux/x86_64
gh release upload v0.1.1 \
  /home/zpm/autostack/auto-store/dist/v0.1.1-linux-x86_64/auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip \
  /home/zpm/autostack/auto-store/dist/v0.1.1-linux-x86_64/auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip.sha256 \
  /home/zpm/autostack/auto-store/dist/v0.1.1-linux-x86_64/auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip.filemap.json \
  --repo auto-stack/auto-store --clobber
```

### 步骤 B · Windows x64 构建、V-06 验证与上传

在 Windows x64 主机检出 `auto-store` tag `v0.1.1`（提交 `1314fdb4a608d752463e0c63703707841e918023`）：

```powershell
cd auto-store
git fetch origin --tags
git checkout v0.1.1
cargo test --manifest-path bridge/Cargo.toml
cargo build --release --manifest-path bridge/Cargo.toml
pwsh -NoProfile -File tests/first-install.ps1 -Mode Integration

# 使用准备好的 pacs-packager 打包 Windows x64 便携包
pwsh -NoProfile -File scripts/package-windows.ps1 `
  -OutputDir dist\v0.1.1-windows-x86_64 `
  -Commit 1314fdb4a608d752463e0c63703707841e918023 `
  -Tag v0.1.1 `
  -Arch x86_64 `
  -Packager <path-to-pacs-packager.exe>

# 上传 Windows 制品至同一 v0.1.1 Release
gh release upload v0.1.1 `
  dist\v0.1.1-windows-x86_64\*.zip `
  dist\v0.1.1-windows-x86_64\*.zip.sha256 `
  dist\v0.1.1-windows-x86_64\*.filemap.json `
  --repo auto-stack/auto-store --clobber
```

### 步骤 C · 更新 `catalog/stable-candidate.json`（`seq5 -> seq6`）与基线测试

1. 保留现有 6 条 seq5 记录（`auto-scape@0.1.0`、`auto-edit@0.5.1`、`auto-explorer@0.1.0`、`ash@0.5.2`、`auto-todo@2.1.1` `linux/aarch64` + `windows/x86_64`）逐字段不变；
2. 将 `sequence` 升为 **`6`**（如接近 2027-01-22 需同步延期 `expires_at`）；
3. 追加已上传并确认匿名可下载的 `auto-store@0.1.1` `artifact.json` 记录（`linux/aarch64`、`linux/x86_64`、`windows/x86_64`）；
4. 同步更新 [test/release-baseline.test.mjs](../../../test/release-baseline.test.mjs) 与 [test/website-reconciliation.test.mjs](../../../test/website-reconciliation.test.mjs) 中写死的 `seq5` / 5 产品断言为 `seq6` / 6 产品。

### 步骤 D · 生产签名、构建官网、原子部署与公开回读

在持有 `official-20261223` 私钥的 Windows 受权发布环境执行：

```powershell
# 1. 下载线上当前已验签 seq5 信封作为 previous output（用于递增与保留校验）
curl.exe -fsSL https://pacs.auto-lang.cn/v1/stable/index.json -o seq6-index.json
curl.exe -fsSL https://pacs.auto-lang.cn/v1/preview/index.json -o live-preview.json

# 2. 生成并签发 seq6（逐项匿名下载 GitHub Release ZIP 校验字节与 SHA-256）
node scripts/publish-index.mjs publish `
  --indexer <pacs-indexer.exe> `
  --candidate catalog/stable-candidate.json `
  --approvals catalog/approved-repositories.json `
  --output seq6-index.json `
  --key-id official-20261223 `
  --private-key <official-private-key.pem> `
  --public-key catalog/official-public-key.pem

# 3. 构建同批官网并原子部署
pwsh -NoProfile -File scripts/build-website.ps1 `
  -IndexFile C:\path\to\seq6-index.json `
  -PreviewIndexFile C:\path\to\live-preview.json `
  -ArtifactRoot <scratch-dir>
pwsh -NoProfile -File scripts/deploy-website.ps1 -DistDir <dist-dir>

# 4. 公开回读校验与用户端安装验证
node scripts/publish-index.mjs verify `
  --url https://pacs.auto-lang.cn/v1/stable/index.json `
  --key-id official-20261223 `
  --public-key catalog/official-public-key.pem

auto install auto-store
auto-store --self-check
```

## 4. 退出与归档结果（2026-12-27 已闭合 · `seq 7` 三平台正式上线）

1. **三平台制品上传 GitHub Release `v0.1.1`（`releaseId: 498685686`，共 12 个新增 PACS 附件，源码提交 `1314fdb4a608d752463e0c63703707841e918023`）**：
   - **`linux/aarch64`**：`auto-store-0.1.1-linux-aarch64-1314fdb4a608.zip`，`7,447,224 B`，SHA-256 `d44d24fe1c3254fa489a9cfb781e33856fc6d77ff4545cb3ed81ae65821d7996`
   - **`linux/x86_64`**：`auto-store-0.1.1-linux-x86_64-1314fdb4a608.zip`，`7,449,748 B`，SHA-256 `d1328ca792d1e81b24f9ed7d4afc165ebe5f5e602cd5e14b6d610ac2b8355146`
   - **`windows/x86_64`**：`auto-store-0.1.1-windows-x86_64-1314fdb4a608.zip`，`7,288,462 B`，SHA-256 `492500fc577f3eb1470c1db4eaef2c9516461b8384f158a792aeafb4032d6a52`（注：冻结提交 `scripts/package-windows.ps1:88` 存在 `$mode:` 语法笔误，本次在不改动 `1314fdb` 源码的前提下直接以同等参数调用 `package-payload.mjs` 组包，建议下个版本改为 `${mode}:`）
2. **Windows 构建与校验**：`cargo test` **33/33 PASS**、`cargo build --release` 通过、`first-install.ps1 -Mode Fixture` **6/6 PASS**（含真实 AV 窗口冒烟 `ReloadAll=Ok`）、解包 `--version` = `0.1.1` / `--self-check` = `ok 0.1.1`。
3. **正式签名与官网部署（`seq 6 -> seq 7`）**：
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 已通过 `publish-index.mjs verify`（`sequence: 7`，`key_id: official-20261223`，`expires_at: 2027-01-22T06:30:00Z`，`payload_sha256: 78a32a6e7339e69eb42a407af2e2061597fa8a574f10c5cc269ebed904c5deff`，全 **10** 份资产匿名校验通过）；
   - 官网活跃发布：`b986c827d0988bcf61a1cb564705f3e94ddd7b6a0685b4a61f78a9f7c5d0891a`（`verified_files: 24`）。
4. **双端公开 `auto install` 隔离验收**：
   - **Windows**：`plan_cda6772cdbad2a224e9aadeb6e6659f2` → `state=succeeded` → `auto-store.exe --version` `0.1.1` / `--self-check` `ok 0.1.1`
   - **Spark (`linux/aarch64`)**：`plan_93f1fb4ef62102304f1b90d56cdcf840` → `state=succeeded` → `auto-store --version` `0.1.1` / `--self-check` `ok 0.1.1`
5. **跟踪文件与归档**：[catalog/releases/auto-store.at](../../../catalog/releases/auto-store.at) 已自动标记 `done: true`，本计划归档至 `docs/plans/archived/009-auto-store-release.md`。
