---
plan_id: PLAN-018
status: archived
feature_name: 合入 pacs-006/007 工具链补丁并双端发布 AutoExplorer v0.1.1（seq 11 -> seq 12）
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 2
depends_on: [PLAN-007, PLAN-011, PLAN-013]
current_step: 5
total_steps: 5
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-018 · 合入 `pacs-006/007` 补丁并双端发布 `auto-explorer v0.1.1`

## 0. 背景与目标

`auto-explorer` 原仅上线 `windows/x86_64` `v0.1.0`（`cd90b282`，见 [PLAN-007](007-auto-explorer-release.md)），当时依赖本地未合入分支 `codex/pacs-007-action-condition-index`（`auto-ui`）与 `codex/pacs-007-autolang-compat`（`auto-lang`），且 `main`（`bf05708`）已移除 `tools/portable/build_portable.py`。

本计划：
1. 在干净兄弟工作树 `D:/autostack/.wt/pacs-018/` 将 `pacs-006/007` 补丁干净合入 `auto-lang` 与 `auto-ui` 的 `origin/master` 并通过定向单测；
2. 升级 `auto-explorer` 至 **`v0.1.1`**，恢复并跨平台化 `tools/portable/build_portable.py`，新增 `scripts/package-portable.mjs` 与 `pacs.release_notes`；
3. 通过 Spark + Windows 双端原生构建、烟测、统一唯一标签 `v0.1.1` 发布至 **`stable seq 12`**（完整保留 `v0.1.0` 历史记录），并完成双端公开 `auto install` 验收。

## 1. 交付与验收结果（2026-12-27 已闭合 · `seq 12`）

1. **上游 `pacs-006/007` 工具链合入 `origin/master`**：
   - `auto-lang`：合入 `codex/pacs-007-autolang-compat`（0 冲突，4 文件 `+178/-15`），推送 `ec0e41fe15..4302dfa0a3`。定向单测：`auto-host-runtime` **164/164**、`ace-a2x-rust` PASS、`ace-core` **186/186**（1 ignored）。
   - `auto-ui`：合入 `codex/pacs-007-action-condition-index`（解决 `rust.rs` 末尾 3 行冲突并保留 `PLAN-291`）并补充 `crates/auto-ui-compiler/src/ui_gen/rust.rs:18668` 的 `__at_num` 赋值修复，推送 `ecf95d0f1..77f281a191a959420fba261151f32c7eadfbb0c3`。定向单测：`auto-ui-dialect` **90/90**、`auto-ui-compiler` **1233/1233**（2 ignored）。
   - 双端 release `auto-ui-tool` 构建完成并归档复用至 `C:\Users\zhaop\.cache\pacs-018-bin\auto-ui-tool.exe` 与 Spark `/home/zpm/autostack/plan-artifacts/plan-018/bin/auto-ui-tool`。
2. **源码提交与唯一标签**：`auto-stack/auto-explorer@v0.1.1`（`a397af22fc51c571fee652e80a820ae72dad9d0a`，**8** 个发布附件）。
   - 恢复并跨平台化 `tools/portable/build_portable.py`（零 junction/symlink），新增 `scripts/package-portable.mjs`；
   - 升级 `pac.at` 至 `0.1.1` 并补充 `pacs.release_notes`；
   - 修复 `src/back/downloads.at:195`（`result["task"]`）及恢复 `src/front/app.at` 中 `bf05708` 遗漏的 7 处 `v0.1.0`（`cd90b28`）Rust UI 兼容 hunk（保留 `PLAN-050` 的 `app_for_ext_with`）。
3. **双端冻结制品**：
   - **`linux/aarch64`**：`auto-explorer-0.1.1-linux-aarch64-a397af22fc51.zip`，`24,271,465 B`，SHA-256 `c74af3f26c787c09ae811b2bf5ca1935eed0a8f8cc894e5ff9c43ad278b51d96`，filemap SHA-256 `1f6d8c9bb3d2e61b0d289a53ee27ddb4784e7e9085e79b82d7f6bb4666d939ef`；Spark 原生可执行文件 `66,413,360 B`（`a3ced9a3…`，`source_dirty: false`，仅依赖标准系统库），`xvfb-run` 烟测存活（`RC=124`，Iced + MCP `127.0.0.1:9247`）。
   - **`windows/x86_64`**：`auto-explorer-0.1.1-windows-x86_64-a397af22fc51.zip`，`22,116,850 B`，SHA-256 `cedfb6b31a0b53be486f95f2aaf43ca8ad7b909038b96689b1e624097958cb6c`，filemap SHA-256 `a7e6e8d728e500b25ddd028950b213ede99e63d8cac8a84296db53035b779aab`；Windows 原生 EXE `59,228,672 B`（`ebb54905…`），独立启动烟测存活。
4. **正式签名与官网部署（`seq 11 -> seq 12`）**：
   - `release-dual-platform.ps1 -Product auto-explorer -UseTracker -SkipSparkBuild -SkipWindowsBuild -Deploy` 执行成功（收据 `D:\autostack\release-staging\auto-explorer\v0.1.1\release-receipt.json`，总耗时 `323,721 ms`）；
   - `https://pacs.auto-lang.cn/v1/stable/index.json` 通过 `publish-index.mjs verify`（`sequence: 12`，`key_id: official-20261223`，`payload_sha256: efceace9b3d5607196b1e059c96c0f7276b33ea28d5ca15a7a460650bc8a996d`，全 **19** 份资产 / **10** 产品匿名校验通过，完整保留 `auto-explorer@0.1.0 (windows/x86_64)`）；
   - 官网活跃发布：`3a273651008c09774ac53c1468c76a73a4f666ead9b07c0d400a5189b85d3ebe`（`verified_files: 33`）。
5. **双端隔离公开 `auto install` 验收**：
   - **Windows (`windows/x86_64`)**：`plan_63528c2e9ba2a73a9b9f526a4a754c8a` / `job_5b52d742aaa022c8f07279f14c631998` → `target_version: "0.1.1"` → `state=succeeded` → `auto-explorer.exe`（`59,228,672 B`）独立启动 3s 存活（`PID=18340`）。
   - **Spark (`linux/aarch64`)**：`plan_4fe5d5470b92341c936e4cac00d942ac` / `job_a2066640b349125a56a4cb2bc22b486a` → `target_version: "0.1.1"` → `state=succeeded` → `xvfb-run -a timeout 5` 烟测存活（`RC=124`，Iced + MCP `127.0.0.1:9247`）。
6. **回归与归档**：
   - `auto-pacs` 7 文件回归套件 **40/40 PASS**（`3.45s`）；
   - [catalog/releases/auto-explorer.at](../../../catalog/releases/auto-explorer.at) 已自动回写 `done: true`，本计划归档至 `docs/plans/archived/018-auto-explorer-v0.1.1-dual-platform-release.md`。
