# PLAN-012 交付报告 · AutoReader 0.1.0 首次发行（Windows x64）

- **状态**: 已完成（已上线 `https://pacs.auto-lang.cn/`，seq 6）
- **发布时间**: 2026-12-26T18:26–18:40Z（2026-12-27 UTC+8）
- **产品标识**: `auto-reader`（AutoReader，`delivery: "user-zip"`，`category: "reading"`，`icon: "book-open-text"`）
- **正式安装命令**: `auto install auto-reader`
- **关联产品侧计划**: `auto-reader` `READER-024`（`docs/plans/archived/024-pacs-v0.1.0-release.md`）

## 平台范围说明

- 本期仅发布 `windows/x86_64`（`src/back/reader_assist/engine.rs` 无条件依赖 WinRT `windows = '=0.58.0'`，且 Spark 尚无 `auto-reader` 检出）。后续跨平台补齐可在同一个 `v0.1.0` Release 上通过 Plan A 增量追加。

## 冻结来源与制品身份

- **源码仓库**: `https://github.com/auto-stack/auto-reader`
- **源码提交 (`source_commit`)**: `5a455d7587d0b172779a1c7555be709de3073d0e`（`auto-reader` `READER-024` 合入提交）
- **GitHub Tag / Release**: [`v0.1.0`](https://github.com/auto-stack/auto-reader/releases/tag/v0.1.0)（4 附件：`*.zip`、`*.zip.sha256`、`*.zip.filemap.json`、`*.zip.artifact.json`）
- **发行 ZIP 包**: `auto-reader-0.1.0-windows-x86_64-5a455d7587d0.zip`
  - 大小：`33,317,641` B
  - SHA-256：`abace4d08680e088eae6edc1410d452ac93c8ac84053168616ee56847b21bce9`
  - Filemap SHA-256：`5604b344bcde8b0939f5143e3d1df43fb849b1554501d3fedc1ad840be5868a2`
  - 入口：`payload/auto-reader.exe`
  - 依赖声明：`runtime_requirements: []`
- **构建编排耗时**: `release-dual-platform.ps1 -Product auto-reader -Tag v0.1.0 -Platforms windows-x86_64 -Deploy`（`total_elapsed_ms: 799638`，Windows 构建 `630109 ms`，`A2X_RT_BUDGET=536870912`）

## 正式签名与官网上线身份

- **签名密钥 ID**: `official-20261223`（私钥未入库、未读取）
- **Stable 序列**: `5 → 6`（全部 6 份 `seq 5` 历史制品逐字段深比较 `ALL_6_PRIOR_ARTIFACTS_BYTE_IDENTICAL=true`，唯一新增 `auto-reader@0.1.0` `windows/x86_64`）
- **Signed Stable Payload SHA-256**: `f5cf3a292ced8133695daa821032c586b301146c904575cc0872090788d04c66`
- **过期时间 (`expires_at`)**: `2027-01-22T06:30:00Z`
- **Preview Snapshot SHA-256**: `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`（字节未变）
- **官网 Active Release**: `f5ab1496dac7873935bcc66fbe688e5331cd774a5a64863bd9e423d94597c813`
- **对账报告**: `artifact_count: 7`, `product_count: 6`, `verified_files: 21`
- **详情页**: `https://pacs.auto-lang.cn/packages/auto-reader/`
- **发布回执**: `D:/autostack/release-staging/auto-reader/v0.1.0/release-receipt.json`

## 验证汇总

| 阶段 | 命令 / 场景 | 结果 |
|---|---|---|
| T-01 准入登记 | `atom-metadata.mjs verify-products` (`count: 9`) + `test/atom-metadata.test.mjs` | **PASS**（`3/3`，`auto-pacs` `main` `09201c6`） |
| T-02 产品构建与自检 | `auto-reader` `READER-024`（`launcher/` + `package-portable.mjs` + `build-release.ps1` + 预打标 `--self-check`） | **PASS**（独立复审 `docs/reviews/reader-024-r1.md` `PASS`，已推送 `v0.1.0` -> `5a455d7`） |
| T-03 正式签发上线 | `release-dual-platform.ps1 -Product auto-reader -Tag v0.1.0 -Platforms windows-x86_64 -ConfigPath ... -Deploy` | **PASS**（`rc=0`，4 附件上传 GitHub Release，`seq 6` 签发并原子部署官网） |
| T-04 公开回读（索引 + 官网） | `publish-index.mjs verify --url https://pacs.auto-lang.cn/v1/stable/index.json` + 首页/详情页 JS bundle 核对 | **PASS**（`sequence: 6`, 7 制品，首页 `pacs-package-ash-8561156aaa7f.js` 含 `auto-reader`/`0.1.0`，详情页 `pacs-package-auto-reader-20f0af3bef77.js` 含 `auto-reader` 与 SHA-256 `abace4d0…`） |
| T-04 隔离实装验收 | `auto.exe install auto-reader --yes`（隔离 `AUTO_INSTALL_STATE_DIR` / `LOCALAPPDATA`，官方公钥锚点 `official-20261223`，直连公开 HTTPS 索引）+ `--version` + `--self-check` | **PASS**（`AutoGet used 4 parallel ranges`, `auto-reader 0.1.0`, `AUTOREADER_SELF_CHECK_OK version=0.1.0 ... front=12382 back=7688`，沙箱已清理） |
| T-05 工作树回归（4 个独立套） | `node --test test/index-signature.test.mjs test/release-baseline.test.mjs test/publish-index.test.mjs test/website-reconciliation.test.mjs` | **PASS**（`26/26`；含 `../auto-explorer` / `../auto-todo` 的 2 个跨仓测试将在合入 `D:/autostack/auto-pacs` `main` 后、推送前全量执行） |
| T-05 历史基线不变性 | `git show HEAD:catalog/stable-candidate.json` vs `catalog/stable-candidate.json` 逐字段深比较 | **PASS**（`ALL_6_PRIOR_ARTIFACTS_BYTE_IDENTICAL=true`） |

## 备注

- 初次运行 `release-dual-platform.ps1` 时，共享 `D:/autostack/release-host-config.json` 的 `windows_cargo_target_dir` 指向不存在的 `C:/Users/zhaop/.cache/pacs-011-win-release-target`，导致 `gen-vue` 退出；通过 `-ConfigPath D:/autostack/plan-artifacts/reader-024/release-host-config.json` 指向已缓存的 `C:/Users/zhaop/.cache/pacs-reader-win-release-target` 解决，未改动共享配置文件。
- `pacs-packager.exe` 与 `pacs-indexer.exe` 为 A2R 编译产物，处理 AutoReader 的 ~353 个文件时需 `A2X_RT_BUDGET=536870912`。
- `auto-pacs` `main` 工作区原本存在未跟踪目录 `.am/`，全程未改动。
