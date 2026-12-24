# AutoPacs

Auto 生态的官方软件目录与签名制品索引工程。各产品仓通过 GitHub Releases 发布二进制，AutoPacs 生成索引，AutoMan 的 `auto install` 下载并安装相应制品。[正式软件目录](https://pacs.auto-lang.cn/)

[产品登记表](catalog/products.json)已登记 AutoScape、AutoEdit、AutoExplorer、AutoJade、AutoInput 和独立应用 [Auto Store](../auto-store/README.md)。登记表用于产品身份和预定交付方式，实际可安装版本以[正式签名索引](https://pacs.auto-lang.cn/v1/stable/index.json)为准。新增产品的准入、制品和网页步骤见[多应用发行设计](docs/design/official-artifact-distribution.md#multi-app)。

- [分发设计](docs/design/official-artifact-distribution.md)
- [交付路线和计划](docs/roadmaps/auto-pacs-roadmap.md)
- [官网界面参考](docs/design/ui-reference/README.md)
- [官网部署](docs/deployment.md)

AutoMan 客户端在同层 [auto-man 仓](../auto-man/README.md)实现。Auto 语言及官网导航在同层 [auto-lang 仓](../auto-lang/README.md)维护。

## 准备索引生成器

索引生成器是 `indexer/` 下的两模块 Auto 工程。将其中的 `.at` 源码复制到检出外的准备目录，在该目录用具备包级 A2R 的 AutoMan 构建。

```powershell
$env:AUTO_RUST_ENGINE = 'ace'
$env:AUTO_ACE_RUST_PROOF = Join-Path $PWD 'a2r-proof.json'
auto trans --path main.at rust
rustc --edition=2021 -Awarnings rust/src/main.rs -o pacs-indexer.exe
```

收据应显示 `engine=a2r`、一次 A2R 派发和零次旧入口派发。发布测试消费已构建的索引器。回到仓根后，设置 `PACS_INDEXER` 为生成程序的绝对路径，再执行以下命令。

```powershell
node --test test/index-signature.test.mjs test/publish-index.test.mjs
```

## 发布和读回

`candidate.json` 按 [索引 v1 合同](docs/specs/software/official-release-index.md)提供发布记录。Auto 生成器校验记录，发布工具从每个 GitHub Release 附件实际下载并核对长度与 SHA-256。签名使用传入的 Ed25519 密钥。候选封装通过验签后替换同目录的入口文件。

```powershell
node scripts/publish-index.mjs publish --indexer $env:PACS_INDEXER --candidate $candidate --approvals catalog/approved-repositories.json --output $indexPath --key-id $keyId --private-key $privateKey --public-key $publicKey
node scripts/publish-index.mjs verify --url $publishedIndex --key-id $keyId --public-key $trustedPublicKey
```

读回使用从独立可信渠道取得的公钥。命令验证公开 HTTPS 索引和其中的真实 Release 附件，并输出序号、载荷摘要以及每个附件的实际长度和摘要。
