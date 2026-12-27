---
plan_id: PLAN-013
status: archived
feature_name: Atom 格式版本就绪跟踪文件（catalog/releases/<product>.at）与单 Tag 双端齐发编排集成
author: [Antigravity]
created_at: 2026-12-27
updated_at: 2026-12-27
plan_revision: 2
depends_on: [PLAN-011]
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-013 · Atom 格式版本就绪跟踪文件与单 Tag 双端齐发集成

## 0. 背景与目标

在 [PLAN-011](011-windows-spark-dual-platform-release-orchestration.md) 跑通 Windows + Spark 双端齐发后，发现一个协作痛点：如果 Spark 验证完先打一个 tag，Windows 验证完再打 tag，就会产生两个 tag（或需要移动 tag）。

本计划在 `auto-pacs` 仓集中维护轻量 Atom 格式跟踪文件 `catalog/releases/<product>.at`：

```atom
version: "2.1.2"
platforms: {
    linux_aarch64: { ready: true, commit: "3819d8f02fae" }
}
done: false
```

- 无最外层 `{ }`，key 无引号，换行分隔时可省略逗号（解析器同时兼容逗号分隔与尾随逗号）。
- 未列出的平台默认未就绪（`ready: false`），规范化输出省略未就绪平台。
- 平台记录验证通过的短提交号（`commit`），Windows 在统一打**唯一不可变 tag** 前自动核验 commit 一致性，防止某端改码后另一端绿灯过时。
- `done: true` 仅在 `-Deploy` 公开上线成功后由编排脚本自动回写，杜绝发布中途失败留假状态。

## 1. 交付范围

1. [scripts/release-tracker.mjs](../../../scripts/release-tracker.mjs)：零依赖递归下降 Atom 解析器、规范化序列化、schema 校验与 CLI（`mark-ready` / `check` / `mark-done` / `show` / `status`）。
2. [catalog/releases/auto-todo.at](../../../catalog/releases/auto-todo.at)：补齐已上线 `auto-todo@2.1.1` 双端就绪且 `done: true` 的种子记录。
3. [scripts/release-dual-platform.ps1](../../../scripts/release-dual-platform.ps1)：向后兼容新增 `-UseTracker`、`-CutTag`、`-AllowTrackerCommitDrift`、`-NoUpdateReleaseTracker` 开关，并在 Phase 6 部署成功后自动回写 `done: true`。
4. [test/release-tracker.test.mjs](../../../test/release-tracker.test.mjs)：覆盖语法兼容性、规范化回写、全生命周期、漂移门禁、错误校验与 CLI 端到端测试。
5. [docs/guides/multi-platform-release-guide.md](../../guides/multi-platform-release-guide.md)：补充 Atom 版本跟踪与单 Tag 协作标准步骤。

## 2. 验证结果（2026-12-27 已闭合）

- 功能提交：`7d0ad47`（已快进合入 `main`）。
- PowerShell AST 语法检查 `scripts/release-dual-platform.ps1`：**0 errors**。
- CLI 烟测：`node scripts/release-tracker.mjs status` 与 `show --product auto-todo --json` 均正常输出 `auto-todo v2.1.1 [done]`。
- 主检出 7 组回归测试套（`release-tracker`、`dual-platform-orchestration`、`release-baseline`、`website-reconciliation`、`collect-release`、`index-signature`、`atom-metadata`）：**39/39 PASS**（`3.01s`）。
