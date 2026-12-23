# AutoPacs PLAN-002 r6 独立终审报告

- **Plan ID / Revision**：`PLAN-002 r6`
- **review_scope**：`final`
- **Verdict**：`pass`（无阻塞发现）
- **Reviewed at**：`2026-12-23`
- **Reviewer**：独立只读 `research` 子代理（会话 `886790b2-6d03-496c-b329-ca4b130ef1a1`）复核代码、契约、依赖树与落盘证据；限制：未重跑编译或在线安装，测试与线上结果复用本轮同源构筑收据并交叉核对了 `t04-stable-final/` 与二进制哈希。

## 复核基线

| 项目 | 标识 |
|---|---|
| AutoMan 工作树 / 分支 | `D:/autostack/.wt/pacs-002/auto-man` · `codex/plan-002-signed-artifact-cli`（干净） |
| 基线 `master` | `fab61ef` |
| 冻结 `reviewed_commit` | `ab21959abd065eac597d798bf482007734f76ced`（`fab61ef` 之上 7 个提交） |
| 兄弟检出 | `auto-lang` `1f018a5912`、`auto-web` `41f490c`、`auto-get` `0b49579` |
| 冻结 Core `auto.exe` SHA-256 | `15b181408ea863723ed8e7d36502f824cfc828ac481293f8c27ce9e95d91d64d` |
| Core UI 依赖检查 | `CLEAN_ZERO_UI_DEPS`（独立复核 `cargo tree --locked --offline` 无 UI crate） |
| 正式索引 | `https://pacs.auto-lang.cn/v1/stable/index.json`（`key_id: official-20261223`，`sequence: 1`，payload SHA-256 `24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495`） |
| 冻结文档增量（SD-01） | `auto-man/docs/specs/software/install-provider.md`（保留 `master` §9 r7，合入 AutoPacs 原生提供方与正式渠道契约） |

## 验收与测试映射

- **AC-01（通过，r6 口径）**：`t04-stable-final/` 落盘证据核实 `job_0e9b443df6e3339fe93b3caabde8422f` 从 `https://pacs.auto-lang.cn/v1/stable/index.json` 安装 `auto-scape 0.1.0` 成功（AutoGet 4 分块并行、ZIP 已清零、`8.619 s`），`inventory.json` 回读 `managed` 与匹配 `install_path`，`pacs-stable-sequence.json` 记录 `sequence: 1` 及 payload SHA-256，启动器 `233,472` 字节 `--version` 与无效参数退出码透传通过；受限 `PATH` 下 `git`/`rustc` 不可见。独立裸机 Windows 验机按 r6 授权留待后续发行验证。
- **AC-02（通过）**：V-02 坏签、过期、序号倒退、同序改载荷、不兼容目标、陈旧计划、归档摘要损坏、清单哈希不符及越界 `../` ZIP 均在激活前拒绝并保留现役目录与序号；V-03 暂存后激活前强杀经 `run` 对账为 `interrupted` 后重试仅产生 1 份 `succeeded` 与 1 份安装，双并发 `submit --key` 仅产生 1 任务 1 安装。
- **AC-03（通过）**：Core 保持零 UI 依赖；`auto-man-install` 47/47、`auto-man-install-ui` 12/12、`cargo tcore` 41 pass / 1 skip（含 `plan006_install_cli`）、`test_install_transaction.py` 12/12 全部通过。

| 编号 | 判定 | 关键证据与耗时 |
|---|---|---|
| V-01 | Pass（r6） | 正式 `/v1/stable/index.json` + 受限 `PATH` + 隔离 profile（`8.619 s` 安装，`21 ms` 回读）；独立裸机留待后续发行验证。 |
| V-02 | Pass | `plan002_pacs_cli::v02_positive_control_and_index_rejections_preserve_active_install`（`1.129 s`）、`v02_corrupt_archive_manifest_and_escaping_zip_reject_before_activation`（`0.768 s`）、`plan001_t01_frozen_fixture_verifies`（`0.013 s`）。 |
| V-03 | Pass | `plan002_pacs_cli::v03_crash_after_staging_before_activation_reconciles_and_retries_cleanly`（`0.588 s`）、`v03_concurrent_duplicate_submit_produces_one_task_and_one_install`（`0.480 s`）。 |
| V-04 | Pass | `auto-man-install` 47/47（`4.504 s`）、`auto-man-install-ui` 12/12（`0.789 s`）、`cargo tcore` 41/41（`1.129 s`，1 skipped）、`test_install_transaction.py` 12/12（`0.366 s`）。 |
| V-05 | Pass | 沿用 r4 代理与交互终端证据（v2rayN HTTP 代理 + 畸形代理拒绝单测）。 |
| V-06 | Pass | `pacs::tests::v06_first_install_custom_root_with_spaces_persists_and_reuses`（`0.088 s`）及 r5 实测证据。 |

## 安全与不变量复核

- **验签、防回退与代理策略（`pacs/index.rs`）**：通过。Ed25519 与 SHA-256 覆盖原始解码 `payload_b64`；严格 UTC 到期检查；`accept_sequence` 加锁防倒退及同序号改载荷；预览/正式渠道密钥与防回退状态分离；`https_only(true)` 且索引禁重定向、下载仅允许指定 HTTPS 域名 `< 5` 跳；畸形代理直接拒绝。
- **测试夹具与激活前中断钩子（`pacs/index.rs`、`pacs/archive.rs`）**：通过。`fixture_index`/`fixture_archives` 仅限 `Stable` 且要求绝对路径与安全文件名，不绕过验签、序号、长度/SHA-256 或清单校验；`stop_before_activate_for_test` 受 `AUTO_INSTALL_STATE_DIR` + `AUTO_PACS_TEST_STOP_BEFORE_ACTIVATE` 双门控。
- **归档解包与启动器（`pacs/archive.rs`、`pacs/windows.rs`、`launcher/*`、`user_path.rs`）**：通过。防 zip-slip、symlink、Windows 保留设备名、保留文件名与尺寸溢出；仅默认 profile 写用户 `PATH` 且去重；无私钥泄露（仅测试确定性 seed）。
- **核心事务（`service.rs`）**：通过。`submit_with_progress` 在 `ProfileLock` 内完成 `prepare_install` 后用同一已验 `catalog` 刷新 `task_state_token`；`run_task` 保留 `master` 的 `catalog_for`、`writable`、`matches_destination`、`Running`/`Reconciling` 预写及仅回读判成功边界。
- **测试纪律**：全部 6 项新增用例均为 debug/test 构筑、无测试内隐式编译、耗时均 `<= 10.000 s`（最长 `1.129 s`）。

## 非阻塞备忘（供后续计划跟进）

- **NB-1**（`service.rs:157-160`）：默认 Windows 未配置 `pacs-trust.json` 且未开预览时，对宿主目录不存在的 ID 会调 `pacs.catalog_source()?` 返回 `provider_unavailable` 而非 `unknown_id`。
- **NB-2**（`pacs/index.rs:74-77, 444-489`）：`fixture_index`/`fixture_archives` 在 `Channel::Stable` 下未额外要求 `AUTO_INSTALL_STATE_DIR`（仍无法绕过验签/摘要/序号）。
- **NB-3**（`pacs/archive.rs:369-388`）：强杀留下的 `.auto-stage-*` 目录会被 `inventory()` 忽略，尚无自动 GC。
- **NB-4**（`pacs/index.rs:179`）：空环境变量 `HTTPS_PROXY=""` 会遮蔽小写的 `https_proxy`。
- **NB-5**（`plan002_pacs_cli.rs:356`）：ZIP 清理断言仅扫描 `apps/` 顶层（`archive.rs` 已显式删除 `download.zip`，`t04-stable-final/` 递归确认 `0` 个残留）。
- **NB-6**（`pacs/archive.rs:248-254`）：`manifest_size > MAX_MANIFEST_BYTES` 在写入暂存后检查（仍受 `MAX_UNPACKED_BYTES` 与 `copy_checked` 限制）。

## 待合入门禁

合入 `auto-man` `master`（保留主检出既有文档 WIP）、发布交付报告、归档 `PLAN-002`、更新路线与交叉链接、执行 `wt-guard` 守卫清理工作树与 `plan-artifacts/auto-pacs/plan-002` 暂存。
