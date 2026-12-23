# AutoPacs PLAN-001 交付报告

- **计划**：[PLAN-001 r2（已归档）](../plans/archived/001-official-artifact-index.md)
- **终审报告**：[001-official-artifact-index.md](../reviews/001-official-artifact-index.md)（独立终审 `pass`，0 阻塞发现）
- **交付日期**：`2026-12-23`
- **状态**：已合入 `auto-pacs` `main` 并完成归档与守卫清理

## 交付范围与提交

- `codex/plan-001-official-index` 经 `--ff-only` 合入 `auto-pacs` `main`：`f1d0229` → `1b30e11b6173689c11aa0cd29fa7ecb5ac47918d`（18 个文件，680+/0-）。
- 交付内容：
  - **规范与互操作样本**：`docs/specs/software/official-release-index.md`（SD-01）、`test/fixtures/v1/{payload.json,snapshot.json,test-public-key.pem}`、`test/support/fixture-key.mjs`。
  - **A2R 索引生成器与发布器**：`indexer/{pac.at,main.at,release_index.at}`、`scripts/{index-signature.mjs,publish-index.mjs}`、`test/{index-signature.test.mjs,publish-index.test.mjs}`、`README.md`。
  - **公开信任锚点与规范化记录**：`catalog/{approved-repositories.json,official-public-key.pem,stable-trust.json,stable-candidate.json}`（正式私钥 `D:/autostack/keys/auto-pacs-stable-private-key.pem` 严格保存在仓外并限权 `VISUS\zhaop:(R,W)`）。
  - **正式制品与线上索引**：
    - AutoScape `v0.1.0` Windows x64 公开 Release 附件（`55,808,897` 字节，SHA-256 `6cf4b884065cadc5914fb1fae8d1d9fe67866936af72e1da36471eb01c08033e`，提交 `0169b30b94449973f45ba6716faa3d22dee91273`）。
    - `https://pacs.auto-lang.cn/v1/stable/index.json`（`key_id: official-20261223`，`sequence: 1`，`expires_at: 2027-01-22T06:30:00Z`，封装 SHA-256 `01f873e7c8820de8b116b6adc8fa170759f255eaf34eeee3b17b0712792fdfd4`，payload SHA-256 `24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495`，服务端发布目录 `5b15adb5b35a3185c54d09c1ebd5e3952c8d2b7c44b1ebaf56500a723df5fdb3`）。

## 验证汇总（冻结 `1b30e11`）

| 范围 | 结果与计数 | 准备/构建 | 执行耗时 | 总墙钟 |
|---|---|---|---|---|
| `node --test test/index-signature.test.mjs test/publish-index.test.mjs` | 5/5 passed | 复用 `pacs-indexer.exe`（`11a6c0c6...`） | `391.7505 ms`（最长 `162.2697 ms`） | `452 ms` |
| V-03 Path A：`scripts/publish-index.mjs verify`（HTTPS + 完整 ZIP） | PASS | — | `5.615 s` | `5.615 s` |
| V-03 Path B：Python + Git `openssl pkeyutl -verify -rawin` | PASS | — | `220 ms` | `220 ms` |
| 关联 HTTPS 端点（`auto-lang.cn/`、`pacs.auto-lang.cn/`、`/v1/preview/index.json`） | 3/3 `HTTP/1.1 200 OK` | — | — | — |

## 后续衔接

- [PLAN-002（已归档）](../plans/archived/002-signed-artifact-cli.md) 已消费本正式索引完成验收与合入。
- [PLAN-003](../plans/archived/003-auto-pacs-web-catalog.md) 现已解除全部前置依赖，可切换消费正式 `/v1/stable/index.json`、开放真实 `auto install` 命令并接入官网导航。
