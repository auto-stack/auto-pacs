# PLAN-008：增量 Filemap 与自动更新管线

- **状态**：Stage 2 (v1.2 `.filemap.json`) 与 Stage 3 (v2.0 `.zstpatch`) 已实现
- **日期**：2026-12-25
- **关联计划**：
  - [AutoMan 011：版本化原子更新、回滚与文件级增量更新](../../../auto-man/docs/plans/011-versioned-update-and-incremental.md)
  - [Auto Store 003：自动检查更新与一键更新体验](../../../auto-store/docs/plans/003-auto-update-ux.md)

## 1. 目标

在不破坏既有单 ZIP 发布模型（`auto-pacs-index/1` 与 3 文件输出包默认行为）的前提下，为多文件应用提供可验签的条目级字节偏移索引 `.filemap.json`，使 `auto-man` 可通过 HTTP `Range` 直接从同一份 GitHub Release `.zip` 中仅拉取变更文件。

## 2. `auto-pacs-filemap/1` 规范

文件名为 `<zip_name>.filemap.json`，UTF-8 JSON：

```json
{
  "schema": "auto-pacs-filemap/1",
  "zip_name": "app-1.1.0-linux-aarch64-0123456789ab.zip",
  "zip_bytes": 123456,
  "zip_sha256": "<64-lower-hex>",
  "entries": [
    {
      "path": "payload/app",
      "data_offset": 41,
      "compressed_size": 4321,
      "uncompressed_size": 10240,
      "method": 8,
      "crc32": 123456789,
      "sha256": "<64-lower-hex>",
      "unix_mode": 33261
    }
  ]
}
```

字段约束：
- `entries` 按 `path` 升序排列，包含 `payload/resources/release-manifest.json`。
- `data_offset` 为 ZIP 本地文件头之后的压缩数据起始字节偏移，`compressed_size` 为紧随其后的压缩字节长度。
- `method` 仅允许 `0`（store）或 `8`（deflate）。
- `unix_mode` 为可选整数（Linux 包携带 POSIX 文件权限位）。

## 3. `auto-pacs-index/1` 可选扩展字段

制品记录（`artifact.json` 与签名索引 `artifacts[]`）新增两个**可选且必须成对出现**的字段：
- `filemap_url`：必须严格等于 `${url}.filemap.json`。
- `filemap_sha256`：64 位小写十六进制 SHA-256。

旧索引与旧 3 文件输出包不包含这两个字段时继续完全有效。

## 4. 打包与校验改造（Stage 2 · v1.2）

- `scripts/package-payload.mjs`：
  - 新增 `--emit-filemap` 参数（默认 `false`，保持既有 3 文件输出测试零回归）。
  - 启用时同步写出 `<zip_name>.filemap.json`，并将 `filemap_sha256` 传入 `zip-stats.json` 由 A2R `pacs-packager` 记录至 `artifact.json`。
  - `assertBundleValid()` 在检测到 `filemap_url` 或 `filemap_sha256` 时严格要求 4 个文件并逐条校验 `data_offset`、`compressed_size`、`method`、`crc32` 与 `sha256`。
- `packager/payload_rules.at` & `indexer/release_index.at`：
  - 校验可选 `filemap_url` / `filemap_sha256` 成对性、URL 后缀与长度。

## 5. Stage 3（v2.0 · 路线规划）

面向大体积单文件可执行程序（`.exe` 或独立 ELF），未来可评估在 Release 附件中追加纯 Rust 生成的 `zstd --patch-from` 相邻版本补丁（`patch_from_version`、`patch_url`、`patch_sha256`），客户端还原后强制校验目标 SHA-256，缺失基线或校验失败时透明回退全量 ZIP。

## 6. 验收门禁

- 新增 `test/incremental-filemap.test.mjs` 覆盖：
  1. `--emit-filemap` 产出 4 个文件及合法 `filemap_url` / `filemap_sha256`。
  2. `verifyPayload` 校验通过。
  3. 篡改 `.filemap.json` 或 `filemap_sha256` 被拒绝。
  4. `pacs-indexer` 接受带 `filemap_url` / `filemap_sha256` 的制品记录。
- `linux-payload.test.mjs` 与 `atom-metadata.test.mjs` 全量无回归。
