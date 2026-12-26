# 报告 009：多应用双平台发行与 AutoStore 运行中自更新演练

- **日期**：2026-12-26
- **目标平台**：`linux/aarch64`（Spark 本机，同批签名索引共存 `windows/x86_64` 伴随记录）
- **演练脚本**：[test/store-self-update-drill.test.mjs](../../test/store-self-update-drill.test.mjs)
- **打包入口**：[auto-store/scripts/package-linux.mjs](../../../auto-store/scripts/package-linux.mjs)
- **前置报告**：[报告 008：Linux/arm64 真实应用增量发布演练](./008-linux-incremental-release-drill.md)

## 1. 演练范围

未修改任何正式签名基线或 `catalog/approved-repositories.json`（测试内使用临时 approvals 副本与临时签名密钥）。通过真实 `auto-store/scripts/package-linux.mjs` 与 A2R `pacs-packager` / `pacs-indexer` 打包并签发：

- `auto-store` `v0.1.0` / `v0.1.1`（含真实编译的原生可信启动器 `auto-store` debug ELF `6,828,584 B`、回环桥 `auto-store-bridge` debug ELF `7,975,840 B`、真实 `src/front/app.at`、`src/back/api.at`、`pac.at` 及完整 `vendor/themes/`）
  - 注：同代码 release 产物（`opt-level = "z"`, `lto = true`, `strip = true`）体积为 `auto-store` **`453K`**、`auto-store-bridge` **`517K`**。
- `auto-explorer` `v0.1.0`（用于验证多应用共存与隔离）
- `auto-explorer` `v0.1.0` `windows/x86_64` 伴随记录（验证双平台索引共存）

## 2. 实测数据（原生启动器 + 回环桥 + 主题包）

| 指标 | 实测值 |
|---|---:|
| `auto-store` 原生启动器 debug ELF | 6,828,584 B |
| `auto-store-bridge` 回环桥 debug ELF | 7,975,840 B |
| `auto-store` `v0.1.0` 完整 ZIP | 3,441,685 B |
| `auto-store` `v0.1.1` 完整 ZIP | 3,441,685 B |
| `.filemap.json`（HTTP `200`） | 2,536 B |
| 变更清单/元数据切片（HTTP `206` × 2） | 448 B + 569 B |
| 差分补丁（两版 ELF 相同，无需传输） | 0 B |
| **运行中自更新 HTTP 传输总字节** | **3,553 B** |
| **相对完整 ZIP 节省比例** | **99.90%**（Core 报告 `saved 99.9%`） |
| 本地零 symlink 复用文件 | 8 个（`14,979,852 B`，含双 ELF 与 `vendor/themes/themes.at`） |
| 单项演练总耗时 | 4,121 ms |

`stdout_tail` 实测原文：
> `Updated to .../apps/auto-store (previous version preserved for running processes and rollback). Incremental update reused 8 files (14979852 bytes) locally, patched 0 files (0 bytes), downloaded 2 files (1017 bytes) via HTTP Range (wire 3553 / 3441685 bytes, saved 99.9%). AutoGet used one stream. Launcher: .../bin/auto-store`

## 3. 验收矩阵

| 验收项 | 结果 |
|---|---|
| `auto install catalog` 双应用 + `release_notes` / `title_zh` / `category` 透传 | 通过 |
| `auto-store` 与 `auto-explorer` 同根安装并生成 `$XDG_DATA_HOME/applications/auto-pacs-*.desktop` | 通过（含 `Name[zh_CN]` 与 `X-AutoPacs-Version=0.1.0`） |
| **旧版 `v0.1.0` 运行中（`--hold`）执行自更新至 `v0.1.1`** | 通过：旧进程全程存活且收到停止信号后正常退出 `0` |
| 实际 HTTP 传输 `< 5%` 且双 ELF + `vendor/themes/themes.at` 零 symlink 本地复用 | 通过：`3,553 B`（`99.90%` 节省），三文件 SHA-256 完全一致 |
| 重启后版本切至 `0.1.1`，`.desktop` 更新至 `X-AutoPacs-Version=0.1.1` | 通过 |
| 共存应用 `auto-explorer` 不受影响 | 通过 |
| `auto install rollback auto-store` 恢复 `0.1.0` 与 `.desktop` 版本号 | 通过 |

## 4. 全套测试结果

```bash
cd /home/zpm/autostack/auto-pacs
bun scripts/prepare-payload-tools.mjs --out /tmp/pacs-ready
PACS_PAYLOAD_PREP=/tmp/pacs-ready \
PACS_INDEXER=/tmp/pacs-ready/build-indexer/pacs-indexer \
bun test \
  test/atom-metadata.test.mjs \
  test/binary-patch.test.mjs \
  test/incremental-filemap.test.mjs \
  test/index-signature.test.mjs \
  test/linux-payload.test.mjs \
  test/publish-index.test.mjs \
  test/release-baseline.test.mjs \
  test/release-drill.test.mjs \
  test/store-self-update-drill.test.mjs \
  test/website-reconciliation.test.mjs
rm -rf /tmp/pacs-ready
```

结果：**36 pass / 0 fail**（10 个测试文件：前 9 文件 32/32 `11.77s`，`publish-index.test.mjs` 4/4 `781ms`）。
