# AutoPacs PLAN-002 交付报告

- **计划**：[PLAN-002 r6（已归档）](../plans/archived/002-signed-artifact-cli.md)
- **终审报告**：[002-signed-artifact-cli.md](../reviews/002-signed-artifact-cli.md)（独立终审 `pass`，0 阻塞发现）
- **交付日期**：`2026-12-23`
- **状态**：已合入 `auto-man` `master` 并完成归档与守卫清理

## 交付范围与提交

- **AutoMan 实现**（`codex/plan-002-signed-artifact-cli` `--ff-only` 合入 `master`）：
  - 基线 `fab61ef` → 交付提交 `ab21959abd065eac597d798bf482007734f76ced`（7 个提交：`91c2c4e`、`14c7060`、`98394c7`、`553334f`、`4e70d7f`、`383870f`、`ab21959`）。
  - 依赖兄弟检出：`auto-lang` `1f018a5912`、`auto-web` `41f490c`、`auto-get` `0b49579`。
  - 主要能力：
    - `auto-pacs` 原生制品提供方（`crates/auto-man-install/src/provider/pacs{,/{index,archive,layout,user_path,windows}}.rs`）：Ed25519 验签、严格 UTC 到期、防回退序号锁、HTTPS 跳转白名单、显式代理解析、AutoGet 4 分块并行下载与长度/SHA-256 校验、防 zip-slip/保留名/尺寸溢出的解包与逐文件清单校验、ZIP 激活前清理、统一根 `<根>\apps\<id>` + `<根>\bin\<id>.exe` 启动器与默认 profile 单次用户 `PATH` 注册。
    - CLI 与任务系统（`crates/auto/src/cmd_install{,/terminal}.rs`、`service.rs`）：两步选址、交互式终端进度与代理错误诊断、结构化 `auto.install/1` JSON 兼容、`prepare_install` 后 `task_state_token` 刷新、`matches_destination` 与写前落盘。
    - 规范增量 SD-01：`auto-man/docs/specs/software/install-provider.md`（保留 `master` §9 r7）。
    - 测试资产：`crates/auto/tests/plan002_pacs_cli.rs`（V-02/V-03 真实 Core CLI 套件）、`plan001_t01_frozen_fixture_verifies`、`v06_first_install_custom_root_with_spaces_persists_and_reuses`。
- **正式索引前置上线（PLAN-001 进展）**：
  - 经用户授权在仓库外 `D:/autostack/keys/` 生成正式 Ed25519 密钥对（`key_id: official-20261223`，私钥限权 `VISUS\zhaop:(R,W)` 且不入 Git）。
  - `https://pacs.auto-lang.cn/v1/stable/index.json`（`sequence: 1`、`expires_at: 2027-01-22T06:30:00Z`、文件 SHA-256 `01f873e7c8820de8b116b6adc8fa170759f255eaf34eeee3b17b0712792fdfd4`、payload SHA-256 `24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495`）已原子切换上线（服务端发布目录 `5b15adb5b35a3185c54d09c1ebd5e3952c8d2b7c44b1ebaf56500a723df5fdb3`），并通过 `publish-index.mjs verify` 匿名回读。

## 最终验证汇总（冻结 `ab21959`）

- 冻结 Core `auto.exe` SHA-256：`15b181408ea863723ed8e7d36502f824cfc828ac481293f8c27ce9e95d91d64d`（`CLEAN_ZERO_UI_DEPS`）。
- 资源等待（独立记录）：编译/测试前等待 `.worktree-plan-058` 与 `dsh-cmp-096` 结束，分三次共 `105 s`（墙钟约 `135 s`）。

| 模块 / 范围 | 结果与计数 | 准备/构建 | 执行耗时 | 总墙钟 |
|---|---|---|---|---|
| `cargo nextest run -p auto-man-install --offline --test-threads=1` | 47/47 passed, 0 failed, 0 skipped | `4.532 s` + `3.652 s` | `4.504 s` | `5.679 s` |
| `cargo nextest run -p auto-man-install-ui --offline` | 12/12 passed, 0 failed, 0 skipped | `2.381 s` | `0.789 s` | `1.833 s` |
| `cargo tcore --offline --no-fail-fast` | 41 passed, 0 failed, 1 skipped | `8.429 s` + `0.735 s` | `1.129 s` | `2.549 s` |
| `python -m unittest discover -s scripts -p "test_install_transaction.py" -v` | 12/12 passed | — | `0.366 s` | `0.611 s` |
| T-04 正式 `stable` 渠道实测（受限 `PATH`，`git`/`rustc` 不可见） | `install` exit `0`（AutoGet 4 分块并行，ZIP 清零），`inventory` 回读 `managed`，启动器转发 exit `0`/`2` | 复用冻结 `auto.exe` | `8.619 s` + `0.021 s` | `~10 s` |

全部 6 项新增用例均 `<= 10.000 s`（区间 `0.013 s` – `1.129 s`）。

## 遗留边界与后续

- 独立无工具链裸机 Windows x64 发行验证（r6 授权留待后续发行验证）。
- 原生 `update` / `uninstall` / 版本切换与增量更新（沿 M2 路线推进）。
- 6 条非阻塞备忘（NB-1 ～ NB-6，详见终审报告）。
- `PLAN-001`（正式发布收尾复审）与 `PLAN-003`（官网目录最终验收与正式命令接入）仍按各自计划推进。
