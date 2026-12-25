# 报告 008：Linux/arm64 真实应用增量发布与全生命周期演练

- **日期**：2026-12-26
- **目标平台**：`linux/aarch64`（Spark 本机）
- **演练脚本**：[test/release-drill.test.mjs](../../test/release-drill.test.mjs)
- **关联计划**：
  - [AutoPacs 008：增量 Filemap 与自动更新管线](../plans/008-incremental-filemap-and-update-pipeline.md)
  - [AutoMan 011：版本化原子更新、回滚与文件级增量更新](../../../auto-man/docs/plans/011-versioned-update-and-incremental.md)
  - [Auto Store 003：自动检查更新与一键更新体验](../../../auto-store/docs/plans/003-auto-update-ux.md)

## 1. 演练范围

使用仓库内真实构建产物与真实 Atom 元数据，通过本地 HTTP/1.1 `Range` 服务器与真实 `auto` CLI 跑通完整发布与更新闭环（未修改任何正式签名基线或 `catalog/approved-repositories.json`）：

- **主程序（真实 ELF）**：`auto-store/bridge/target/debug/auto-store-bridge`（v0.1.0 为原始 7.50 MiB 二进制；v0.1.1 在尾部追加 4 KiB 演练标记，保持为合法 ELF）。
- **静态资源（真实 `.at`）**：`auto-store/src/front/app.at`（128 KiB）、`auto-store/src/back/api.at`（8.8 KiB）。
- **元数据（真实 Atom）**：`auto-store/pac.at` 与 `auto-pacs/catalog/products.at`（演练内使用临时 `approved-repositories.json` 副本）。
- **工具链**：A2R 编译的 `pacs-packager` / `pacs-indexer`、`zstd` v1.5.5、`auto-man/target/debug/auto`。

## 2. 实测数据

| 指标 | 实测值 |
|---|---:|
| v0.1.0 主程序 ELF 大小 | 7,863,232 B |
| v0.1.1 主程序 ELF 大小（+4 KiB 尾标） | 7,867,328 B |
| v0.1.0 完整 ZIP | 1,807,356 B |
| v0.1.1 完整 ZIP | 1,807,412 B |
| `v0.1.1` `.filemap.json`（HTTP `200`） | 1,135 B |
| `v0.1.1` `.zstpatch` 字节差分补丁（HTTP `200`） | 714 B |
| `release-manifest.json` 切片（HTTP `206`） | 265 B |
| **实际 HTTP 传输总字节** | **2,114 B** |
| **相对完整 ZIP 节省比例** | **99.88%** |
| 单项全流程耗时（打包 + 验签 + 全生命周期） | 2,258 ms |

## 3. 全生命周期验证结果

| 步骤 | 命令 / 动作 | 断言与结果 |
|---|---|---|
| 1. 目录与 Atom 元数据 | `auto install catalog` | 通过：`auto-store` 携带 `icon: "package"`、`title_zh: "Auto Store · 软件中心"`、`category: "system"`、`version: "0.1.0"` |
| 2. 首装 `v0.1.0` | `auto install plan/submit --op install` | 通过：ELF SHA-256 一致，启动器已生成 |
| 3. 用户数据隔离 | 在 `apps/auto-store` 外写入 `auto-store-user/prefs.json` | 就绪 |
| 4. 增量更新至 `v0.1.1` | 切签 seq 2，`auto install plan/submit --op update` | 通过：总传输 2,114 B（节省 99.88%），`stdout_tail` 报 `patched 1 files` 与 `reused 2 files`；`.at` 资产为真实复制且非 symlink；新 ELF SHA-256 完全一致 |
| 5. 回滚至 `v0.1.0` | `auto install rollback auto-store` | 通过：`.auto-launch-target` 与活动 ELF SHA-256 切回 `v0.1.0` |
| 6. 保留数据卸载 | `auto install plan/submit --op uninstall` | 通过：`apps/auto-store` 与启动器已删除，inventory 为空，外部 `prefs.json` 完好保留 |

## 4. 全套测试命令与结果

```bash
cd /home/zpm/autostack/auto-pacs
bun scripts/prepare-payload-tools.mjs --out /tmp/pacs-sc
PACS_PAYLOAD_PREP=/tmp/pacs-sc \
PACS_PACKAGER=/tmp/pacs-sc/build-packager/pacs-packager \
PACS_INDEXER=/tmp/pacs-sc/build-indexer/pacs-indexer \
bun test \
  test/linux-payload.test.mjs \
  test/atom-metadata.test.mjs \
  test/incremental-filemap.test.mjs \
  test/binary-patch.test.mjs \
  test/release-drill.test.mjs
rm -rf /tmp/pacs-sc
```

结果：**9 pass / 0 fail**（5 个测试文件，总耗时 `6.00s`）：
- `test/incremental-filemap.test.mjs`：1/1（`426.84ms`）
- `test/linux-payload.test.mjs`：3/3（`499.67ms`, `500.38ms`, `1127.67ms`）
- `test/binary-patch.test.mjs`：1/1（`856.61ms`）
- `test/atom-metadata.test.mjs`：3/3（`0.55ms`, `0.51ms`, `279.42ms`）
- `test/release-drill.test.mjs`：1/1（`2263.72ms`）

## 5. 已知边界

- 演练使用临时签名密钥与本机回环 HTTP/1.1 `Range` 服务器（`fixture_base_url`），未向生产 `pacs.auto-lang.cn` 发布正式索引。
- 本演练在 `linux/aarch64` 执行；Windows x64 线上 `V-06` 仍需在 Windows 宿主补跑。
