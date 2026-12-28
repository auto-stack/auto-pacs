# AutoPacs

Auto 生态的官方软件目录与签名制品索引工程。各产品仓通过 GitHub Releases 发布二进制，AutoPacs 生成索引，AutoMan 的 `auto install` 下载并安装相应制品。[正式软件目录](https://pacs.auto-lang.cn/)

[产品登记表](catalog/products.json)已登记 AutoScape、AutoEdit、AutoExplorer、AutoJade、AutoInput、独立应用 [Auto Store](../auto-store/README.md) 和 [AutoTodo](../auto-todo/README.md)；统一的 Atom（`.at`）目录与图标资产见 [catalog/products.at](catalog/products.at) 与 [Atom 包元数据与统一图标规范](docs/specs/software/atom-package-metadata.md)。登记表用于产品身份和预定交付方式，实际可安装版本以[正式签名索引](https://pacs.auto-lang.cn/v1/stable/index.json)为准。新增产品的准入、制品和网页步骤见[多应用发行设计](docs/design/official-artifact-distribution.md#multi-app)。

- [**Windows 与 Linux 原生 release 编译规范及验收记录**](docs/specs/software/release-build.md)
- [**多平台应用发布标准指南（方案 A · 所有新版本参考此文档）**](docs/guides/multi-platform-release-guide.md)
- [分发设计](docs/design/official-artifact-distribution.md)
- [交付路线和计划](docs/roadmaps/auto-pacs-roadmap.md)
- [官网界面参考](docs/design/ui-reference/README.md)
- [官网部署](docs/deployment.md)

AutoMan 客户端在同层 [auto-man 仓](../auto-man/README.md)实现。Auto 语言及官网导航在同层 [auto-lang 仓](../auto-lang/README.md)维护。

## AutoExplorer 发行计划

[AutoPacs PLAN-007](docs/plans/archived/007-auto-explorer-release.md) 已交付并归档：AutoExplorer **0.1.0** 于 2026-12-25 作为首个正式版本发布到 AutoPacs，Windows x64 用户级安装命令为 `auto install auto-explorer`。正式可用版本与摘要以[正式签名索引](https://pacs.auto-lang.cn/v1/stable/index.json)为准。

## 准备索引生成器

索引生成器是 `indexer/` 下的两模块 Auto 工程。将其中的 `.at` 源码复制到检出外的准备目录，在该目录用具备包级 A2R 的 AutoMan 构建。

```powershell
$env:AUTO_RUST_ENGINE = 'ace'
$env:AUTO_ACE_RUST_PROOF = Join-Path $PWD 'a2r-proof.json'
auto trans --path main.at rust
rustc --edition=2021 -Awarnings -C link-args=/STACK:16777216 rust/src/main.rs -o pacs-indexer.exe
```

收据应显示 `engine=a2r`、一次 A2R 派发和零次旧入口派发。Windows MSVC 默认主线程栈保留为 1 MiB，多记录索引的 debug A2R 调用链会溢出主栈，因此使用 16 MiB 栈保留（按页按需提交）。发布测试消费已构建的索引器。回到仓根后，设置 `PACS_INDEXER` 为生成程序的绝对路径，再执行以下命令。

```powershell
node --test test/index-signature.test.mjs test/publish-index.test.mjs
```

## Windows x64 公共打包

打包规则与合同见 [Windows 公共载荷规范](docs/specs/software/windows-payload.md)。产品仓提供已构建独立运行目录，元数据 JSON 放在该目录之外，输出目录必须尚不存在。只有 `catalog/products.json` 中登记为 `user-zip` 的产品可组包；`system-installer`、未知登记项、与 `approved-repositories.json` 冲突的仓库 URL 及未提供的远端/tag 都会被具名拒绝。

先用显式预构建脚本在检出外准备打包器、索引器（A2R）和两个测试样本 EXE（日常测试体不执行编译）：

```powershell
node scripts/prepare-payload-tools.mjs --out D:/autostack/plan-artifacts/payload-prep
$receipt = Get-Content D:/autostack/plan-artifacts/payload-prep/receipt.json | ConvertFrom-Json
$env:PACS_PACKAGER = $receipt.packager.path
$env:PACS_INDEXER = $receipt.indexer.path
$env:PACS_PAYLOAD_PREP = 'D:/autostack/plan-artifacts/payload-prep'
```

组包与只读复核（本地候选一致性证明不等于正式发布资格）：

```powershell
pwsh -NoProfile -File scripts/package-windows.ps1 -InputDir $inputDir -Metadata $metadata -OutputDir $out
pwsh -NoProfile -File scripts/package-windows.ps1 -VerifyOnly -Metadata $metadata -OutputDir $out
```

输出目录恰含 `<id>-<version>-windows-x86_64-<提交前12位>.zip`、同名 `.zip.sha256`（`<完整zip名>.sha256`）和可并入候选的 `artifact.json`。隔离测试登记表可通过 `-ProductsFile` / `-ApprovalsFile` 提供。运行打包跨组件测试前，需已有包含 Pacs 目录支持的 AutoMan Core debug 可执行文件（通过 `PACS_CORE_BIN` 指定，默认解析 `D:/autostack/auto-man/target/debug/deps/auto.exe`），并执行：

```powershell
$env:PACS_TEST_ROOT = 'D:/autostack/plan-artifacts/payload-test-tmp'
node --test test/index-signature.test.mjs test/publish-index.test.mjs test/windows-payload.test.mjs
```

## Linux x64 / arm64 跨平台打包

AutoPacs 索引与打包器同样支持 `linux/x86_64` 与 `linux/aarch64`（元数据显式指定 `"os": "linux"` 与 `"arch": "x86_64" | "aarch64"`，入口为无 `.exe` 后缀的可执行文件，`runtime_requirements` 为 `[]`）。同一 `(id, version)` 可同时发布 `windows/x86_64`、`linux/x86_64` 与 `linux/aarch64` 制品记录。

在 Linux 主机（支持 `node` 或 `bun`）上准备 A2R 工具并打包/复核：

```bash
bun scripts/prepare-payload-tools.mjs --out /tmp/autopacs-prep
export PACS_PAYLOAD_PREP=/tmp/autopacs-prep
export PACS_PACKAGER="$PACS_PAYLOAD_PREP/build-packager/pacs-packager"
export PACS_INDEXER="$PACS_PAYLOAD_PREP/build-indexer/pacs-indexer"

bun scripts/package-payload.mjs --input-dir "$INPUT_DIR" --metadata "$METADATA" --output-dir "$OUT_DIR"
bun scripts/package-payload.mjs --verify-only --metadata "$METADATA" --output-dir "$OUT_DIR"

bun test test/index-signature.test.mjs test/release-baseline.test.mjs test/publish-index.test.mjs test/website-reconciliation.test.mjs test/linux-payload.test.mjs
```

输出目录恰含 `<id>-<version>-linux-<arch>-<提交前12位>.zip`、同名 `.zip.sha256` 与 `artifact.json`。

## 发布和读回

`candidate.json` 按 [索引 v1 合同](docs/specs/software/official-release-index.md)提供发布记录。Auto 生成器校验记录，发布工具从每个 GitHub Release 附件实际下载并核对长度与 SHA-256。签名使用传入的 Ed25519 密钥。候选封装通过验签后替换同目录的入口文件。

```powershell
node scripts/publish-index.mjs publish --indexer $env:PACS_INDEXER --candidate $candidate --approvals catalog/approved-repositories.json --output $indexPath --key-id $keyId --private-key $privateKey --public-key $publicKey
node scripts/publish-index.mjs verify --url $publishedIndex --key-id $keyId --public-key $trustedPublicKey
```

读回使用从独立可信渠道取得的公钥。命令验证公开 HTTPS 索引和其中的真实 Release 附件，并输出序号、载荷摘要以及每个附件的实际长度和摘要。
