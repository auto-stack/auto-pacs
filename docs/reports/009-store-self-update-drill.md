# 报告 009：多应用双平台发行与 AutoStore 运行中自更新演练

- **日期**：2026-12-26
- **目标平台**：`linux/aarch64`（Spark 本机，同批签名索引共存 `windows/x86_64` 伴随记录）
- **演练脚本**：[test/store-self-update-drill.test.mjs](../../test/store-self-update-drill.test.mjs)
- **打包入口**：[auto-store/scripts/package-linux.mjs](../../../auto-store/scripts/package-linux.mjs)
- **前置报告**：[报告 008：Linux/arm64 真实应用增量发布演练](./008-linux-incremental-release-drill.md)

## 1. 演练范围

未修改任何正式签名基线或 `catalog/approved-repositories.json`（测试内使用临时 approvals 副本与临时签名密钥）。通过真实 `auto-store/scripts/package-linux.mjs` 与 A2R `pacs-packager` / `pacs-indexer` 打包并签发：

- `auto-store` `v0.1.0` / `v0.1.1`（含真实编译的 `auto-store-bridge` ELF `7,975,840 B`、真实 `src/front/app.at`、`src/back/api.at`、`pac.at` 及 POSIX 启动脚本）
- `auto-explorer` `v0.1.0`（用于验证多应用共存与隔离）
- `auto-explorer` `v0.1.0` `windows/x86_64` 伴随记录（验证双平台索引共存）

## 2. 实测数据

| 指标 | 实测值 |
|---|---:|
| `auto-store-bridge` 真实 ELF 大小 | 7,975,840 B |
| `auto-store` `v0.1.0` 完整 ZIP | 1,836,000 B |
| `auto-store` `v0.1.1` 完整 ZIP | 1,835,998 B |
| `.filemap.json`（HTTP `200`） | 1,577 B |
| `.zstpatch` 启动器字节差分补丁（HTTP `200`） | 38 B |
| 变更清单/元数据切片（HTTP `206` × 2） | 448 B + 352 B |
| **运行中自更新 HTTP 传输总字节** | **2,415 B** |
| **相对完整 ZIP 节省比例** | **99.87%**（Core 报告 `saved 99.9%`） |
| 本地零 symlink 复用文件 | 3 个（`8,142,130 B`，含 7.61 MiB ELF） |
| 单项演练总耗时 | 2,443 ms |

`stdout_tail` 实测原文：
> `Updated to .../apps/auto-store (previous version preserved for running processes and rollback). Incremental update reused 3 files (8142130 bytes) locally, patched 1 files (38 bytes), downloaded 2 files (800 bytes) via HTTP Range (wire 2415 / 1835998 bytes, saved 99.9%). AutoGet used one stream. Launcher: .../bin/auto-store`

## 3. 验收矩阵

| 验收项 | 结果 |
|---|---|
| `auto install catalog` 双应用 + `release_notes` / `title_zh` / `category` 透传 | 通过 |
| `auto-store` 与 `auto-explorer` 同根安装并生成 `$XDG_DATA_HOME/applications/auto-pacs-*.desktop` | 通过（含 `Name[zh_CN]` 与 `X-AutoPacs-Version=0.1.0`） |
| **旧版 `v0.1.0` 运行中（`--hold`）执行自更新至 `v0.1.1`** | 通过：旧进程全程存活且收到停止信号后正常退出 `0` |
| 实际 HTTP 传输 `< 5%` 且 7.61 MiB ELF 零 symlink 本地复用 | 通过：`2,415 B`（`99.87%` 节省），SHA-256 完全一致 |
| 重启后版本切至 `0.1.1`，`.desktop` 更新至 `X-AutoPacs-Version=0.1.1` | 通过 |
| 共存应用 `auto-explorer` 不受影响 | 通过 |
| `auto install rollback auto-store` 恢复 `0.1.0` 与 `.desktop` 版本号 | 通过 |

## 4. 全套测试结果

```bash
cd /home/zpm/autostack/auto-pacs
bun scripts/prepare-payload-tools.mjs --out /tmp/pacs-i3
PACS_PAYLOAD_PREP=/tmp/pacs-i3 \
PACS_PACKAGER=/tmp/pacs-i3/build-packager/pacs-packager \
PACS_INDEXER=/tmp/pacs-i3/build-indexer/pacs-indexer \
bun test \
  test/linux-payload.test.mjs \
  test/atom-metadata.test.mjs \
  test/incremental-filemap.test.mjs \
  test/binary-patch.test.mjs \
  test/release-drill.test.mjs \
  test/store-self-update-drill.test.mjs
rm -rf /tmp/pacs-i3
```

结果：**10 pass / 0 fail**（6 个测试文件，`8.48s`）。
