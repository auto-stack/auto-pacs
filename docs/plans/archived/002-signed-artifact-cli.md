---
plan_id: PLAN-002
status: archived
feature_name: AutoMan 原生预编译制品 CLI 安装
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-23
plan_revision: 6
depends_on: [PLAN-001]
current_step: 5
total_steps: 5
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-002 AutoMan 原生预编译制品 CLI 安装

## 0. 变更摘要

在现有 `auto install` 接入 Auto 原生制品提供方，用正式签名索引和 GitHub Release 在干净 Windows x64 环境安装、验证并启动 AutoScape。

## 1. 目标

普通账户有固定版本 Core `auto.exe` 即可运行 `auto install auto-scape`。CLI 预览、任务和 `auto install inventory` 回读同一包身份、来源、版本和本地安装元数据。应用从已验证入口启动。

## 2. 架构方案

复用 `InstallService` 的目录分类、预览确认、任务及回读。Auto 制品提供方读取 [001 的签名索引](../001-official-artifact-index.md)，按包和平台选包，锁定预览所绑定的制品摘要。下载至用户暂存，完成归档及入口校验后原子激活。

## 3. 技术栈

`auto-man-install` 及独立 Core workspace；Rust 现有 HTTP 设施或经评估的共享下载实现、Ed25519 验签、SHA-256 和安全归档读取。工具链预先提供给验机，用户执行安装路径只需已受信任的 Core CLI 和载荷声明的系统运行时。

## 4. 需求分析与背景调查

AutoMan `5ea9783` 的 `crates/auto/src/cmd_install.rs` 已提供 `catalog`、`inventory`、`plan`、`submit` 和任务回读。共享核心在 `crates/auto-man-install/src/{service,contract,store}.rs`，现有 `provider/mod.rs` 注册 Nix 与 WinGet。安装源和任务的现行契约由 [install-provider](../../../../auto-man/docs/specs/software/install-provider.md) 维护。 [M1 路线](../../roadmaps/auto-pacs-roadmap.md) · [底座设计 §3.1](../../../../auto-man/docs/design/auto-install-unified-base.md#31-签名静态索引与预编译制品拉取)

PLAN-001 T-01 交接格式和样本后可开始实现。最终验收依赖 001 实际公开的 HTTPS 索引和 Release。006、008 继续维护宿主适配，涉及公共契约的实现按写入窗口和提交修订顺序衔接。

## 5. 详细设计

按可信目录的稳定 ID 分派。原生条目只在官方索引验签、序号与有效期、目标和运行时条件全通过后给出计划。来源不可用显示可诊断状态，现有宿主条目继续从宿主适配回读。`submit` 使用已有锁重新核对来源和预览身份，索引更新导致同一预览所选制品发生变化时重新预览。记录已接受序号，同序号有效负载有变化时拒绝。

第一版下载完整归档。校验归档摘要和长度，暂存时限制文件路径在自有目录内，核对逐文件清单及声明入口。以活动安装记录的原子提交作为成功边界。保留可从清单和已安装文件重建的校验结果。路径、用户状态及安装源可通过 inventory 回读。更新、回滚、桌面注册和 CLI 自举分别沿后续路线交付，当前动作列表只显示支持的操作。复用既有 `auto.install/1` 回读形态并保持宿主调用语义。

首次交互式 Windows 原生安装分两步，先选本地固定盘符，再确认该盘上的统一安装根。用户应用数据所在盘默认 `%LOCALAPPDATA%\auto`，其他盘默认 `<盘符>:\auto`，例如 `D:\Tools\auto`。确认提交后保存该根供后续安装复用。`--yes` 在首次安装采用默认根。

制品位于 `<根>\apps\<包 ID>`，小型启动器位于 `<根>\bin\<包 ID>.exe`。启动器转发参数与退出码。默认 profile 将统一的 `bin` 目录添加到 Windows 用户 PATH 一次。旧版 `Auto\Apps` 配置归并到 `auto` 根，之前选过其他目录的用户仍能从原处回读旧应用。已有安装的文件保持在原位置。下载 ZIP 校验、解包后清理。

正式入口为 `https://pacs.auto-lang.cn/v1/stable/index.json`，通过 profile 中预置的官方公钥信任配置启用。联调显式选择 `AUTO_PACS_PREVIEW=1`，从同域 `/v1/preview/index.json` 使用固定预览公钥验证真实 HTTPS 安装闭环。预览与正式渠道分别记录已接受的序号。

交互式直接安装使用终端选单、确认卡与安装阶段展示。下载进度从实际接收并写入暂存的字节计算，使用签名索引的大小作为总量。失败展示具体原因、任务号和相关处理步骤。结构化命令、`--format json` 和重定向输出保留原有 JSON。HTTPS 请求遵循 `HTTPS_PROXY`、`NO_PROXY` 和 Windows 系统代理，索引与 Release 下载均维持证书校验。

### 规范增量

| ID | 目标 | 行为变化 | 验收 |
|---|---|---|---|
| SD-01 | `auto-man/docs/specs/software/install-provider.md` §1～5（由 AutoMan 发布） | 在宿主管理路径上增加原生来源的路由、计划绑定、验签、提交与重启回读条件。 | AC-01～AC-03 |

向统一安装设计和路线回填已验证的命令、版本与目标。

## 6. 测试设计

已完成正式 `stable` 渠道（`https://pacs.auto-lang.cn/v1/stable/index.json`，`key_id: official-20261223`）的受限系统 `PATH` 隔离 profile 验证及完整核心/CLI 回归，见 §9。依据 2026-12-23 用户授权（r6），本轮以正式 `stable` 索引 + 本机受限 `PATH`（`C:\Windows\System32;C:\Windows`，不可见 `git`/`rustc`）与隔离 profile 完成 T-04 验收；独立无工具链裸机 Windows 验机留到后续发行验证。

| ID | 入口与设置 | 可观察结果 |
|---|---|---|
| V-01 | 隔离 Windows x64 用户 profile + 受限系统 `PATH`（无 Git/Rust）使用预构建 Core CLI 与正式 `pacs-trust.json`；执行 `auto install auto-scape --yes` 和 `auto install inventory`。独立裸机留到后续发行验证。 | 验证首次盘符/目录、后续复用、正式索引验签、下载与安装摘要、ZIP 清理、launcher 参数/退出码转发及重启回读。 |
| V-02 | 用样本测试配置投放坏签名、过期或倒退索引、同序号不同有效负载、目标不兼容、摘要损坏、越界归档 | 真实 CLI 按阶段拒绝，读回现役目录和记录的摘要。先用有效样本确认入口工作，再比较失败结果。 |
| V-03 | 暂存后、激活前终止进程并重新打开 CLI；并发重复提交同一任务 | 首次未完成记录可核对，重试后只有一个有效安装，成功可在新进程读回。 |
| V-04 | 运行 Core 安装 CLI 套件和安装核心测试；对接 006、008 的替身 fixture | Nix、WinGet 路由、`auto.install/1` 和配置安装路径保持兼容。 |
| V-05 | 真实 PowerShell 终端使用 v2rayN HTTP 代理安装；再改用不可达代理并保留索引直连 | 选盘、目录和确认分步呈现，实际下载字节推进、失败有代理提示且不显示任务 JSON。显式 JSON 回读仍可解析。 |
| V-06 | 在 Windows 隔离 profile 交互选择 D 盘和含空格的统一根，再用另一 profile 执行 `--yes`。在原 profile 回读已安装应用。 | 两个新 profile 都形成 `apps` 和 `bin`，安装设置保存根目录。启动器可从 PATH 解析并传递参数与退出码。旧记录沿原路径回读。 |

测试运行命令为 `cargo tcore` 和 `cargo test -p auto-man-install`。工作阶段在证据中记录准确过滤器及命中的新增用例。

## 7. 验收标准

- **AC-01** 基于 PLAN-001 的公开产物，普通用户能安装并打开 AutoScape，CLI 重开后可查到 ID、版本、来源和安装归属。
- **AC-02** V-02 的负例在激活前拒绝，V-03 重开和恢复没有第二份成功记录。
- **AC-03** Core 保持无 UI 依赖，现有宿主和 `auto env install` 兼容验证通过。

## 8. 执行步骤

计划在 AutoPacs 跟踪。AutoMan 实现使用 `D:/autostack/.wt/pacs-002/auto-man`，分支 `codex/plan-002-signed-artifact-cli`。001 提供者发布权限留在 001，002 使用公开预览索引进行阶段验证、使用正式索引进行最终验收。

- [x] T-01 `owner_stage: work` 消费 001 T-01 冻结样本，核对公共 provider 和 Core 依赖，落实索引验签、序号持久化和精确选包。对应 V-02。
- [x] T-02 `owner_stage: work` 依赖 T-01。在现有 CLI 和任务系统接入下载、暂存、校验、原子激活和 inventory 回读。对应 V-02、V-03。
- [x] T-03 `owner_stage: work` 依赖 T-02。通过 Core 门和 Nix、WinGet 套件，验证项目配置安装兼容。对应 V-04。
- [x] T-04 `owner_stage: work` 依赖 T-03 和 001 已部署成果。按 r6 授权在受限系统 `PATH`（无 Git/Rust）+ 隔离 profile 中用冻结 Core CLI 消费正式 `/v1/stable/index.json` 下载、安装、校验、启动并重开回读，记录制品与运行器摘要。对应 V-01。
- [x] T-05 `owner_stage: review` 依赖 T-04。独立复验正例、安装事务和兼容，记录与实现修订绑定的判定。

## 9. 复审记录

2026-12-10 · stage: new · PLAN-010 r1 · outcome: pass · next: 009 T-01 交接后 work T-01。设计基线为 §3.1、现行 install-provider 和 AutoMan `5ea9783`；验证尚待执行。

2026-12-10 · stage: new · PLAN-010 r2 · outcome: pass。计划正文、设计与路线从 AutoMan 迁入 AutoPacs，保留原编号及验收历史。

2026-12-10 · 编号迁移 · AutoMan 原稿 / AutoPacs 旧编号 PLAN-010 → AutoPacs PLAN-002 r2。保留任务、验收与上述历史记录。

2026-12-10 · stage: new · PLAN-002 r3 · outcome: pass · next: work。用户明确首装两步选址、安装后清理下载 ZIP，并将 update/remove 留到后续验证。以 AutoMan `0fc49c7` 的现有 CLI、提供方和任务实现为基线。确认 AutoPacs 预览端点 200、正式端点 404。

2026-12-10 · stage: work · r3 · outcome: partial · AutoMan 工作树 `C:/Users/zhaop/.codex/worktrees/pacs-002/auto-man`，分支 `codex/plan-002-signed-artifact-cli`，实现 `12f8268`。实际构建用 `cargo build --locked --offline --manifest-path core/Cargo.toml -p auto --no-default-features --features core`，最终 debug CLI SHA-256 `eb0115ea69a754df88d8fa6b3ce89b8f10b9c6c772bba229a51c44c27935aef3`。依赖工作树为 AutoLang `344ca261d9`、AutoWeb `ad00b68`、AutoDown `6cdc263`、AutoUI `ff072008`、AutoAI `e7a00bd`、AutoShell `ed1026e`。

- V-01 预览。在 Windows x64 的独立测试 profile，`AUTO_PACS_PREVIEW=1` 时由公开索引查到 AutoScape v0.1.0，从 GitHub 获取 55,808,897 字节 ZIP 并校验签名、归档及逐文件清单。真实终端分别接受 C 盘默认目录和 D 盘带空格的自定义目录，写入默认设置并回读同一安装。两次从任务创建到成功分别为 6.134 秒和 6.296 秒，首轮未优化的实际下载耗时 11.58 秒。安装 ZIP 与暂存目录均已清理，取消和落点冲突未保存目录，重复安装保留一条成功记录。以仅含 Windows 系统目录的 PATH 从安装目录启动 AutoScape，Counter、Todo 均成功打开。
- V-02 部分与 V-04 受影响范围。安装核心、Nix 与 WinGet 共 28 个用例通过，其中覆盖签名字节、到期、序号倒退及归档路径拒绝。运行时间分别为单元 0.02 秒、核心 0.50 秒、Nix 0.88 秒、WinGet 1.20 秒。Core `plan006_install_cli` 6 个用例通过（1.16 秒），包含 `auto env install` 兼容和双进程幂等。上述测试复用显式预构建产物。V-03 完整断点注入、未覆盖的 V-02 负例和正式 V-01/T-04 仍待执行。
- 构建、浏览和安装证据存于 `D:/autostack/plan-artifacts/auto-pacs/plan-002/`。PLAN-001 的正式索引和签名公钥仍是最终验收条件。原生 update 和 remove/uninstall 留到后续工作。
- 最终二进制的追加复测仍可读取线上预览索引。GitHub 连接在该次 ZIP 请求中失败，同时间独立 HEAD 请求也超时。任务返回可重试失败，测试目录里没有应用、ZIP 或残留暂存。此前 C/D 盘成功安装使用了同一安装实现，最终修订额外验证了目标目录已存在时的保护分支。

2026-12-10 · stage: new · PLAN-002 r4 · outcome: pass · next: work。根据用户实际失败任务和新增交互需求，补齐交互式下载阶段、终端错误展示和代理验收；原生更新和卸载仍沿后续范围。

2026-12-10 · stage: work · r4 · V-05 通过。AutoMan 实现 `f43191e`，完整候选使用 `cargo build --locked --offline -j 4 -p auto` 生成，SHA-256 为 `3cd51ec4afa6b175dae71f1eac36fb4e7fffe14a49ed3691085acdb550c559f6`。交互终端按键从 C 切到 D 盘、输入带空格目录，彩色进度条随实际字节推进并显示速率和 ETA。通过本机 v2rayN HTTP 代理 `127.0.0.1:10809` 安装 AutoScape v0.1.0，实测任务从入队到成功为 8.825 秒，安装 ZIP 已清理。错误代理返回 1 并展示 GitHub 连接原因与代理配置，目录无载荷和暂存；显式 `--format json` 能解析同样的失败。

安装核心 29 项、Core `plan006_install_cli` 6 项通过。安装单元、核心、Nix、WinGet 测试分别用时 0.03、0.54、1.04、1.82 秒；CLI 集成用时 2.68 秒。完整候选位于 `D:/autostack/plan-artifacts/auto-pacs/plan-002/full-target/debug/auto.exe`，日志与隔离 profile 位于同一证据根。交互式、追加式和机器可读输出的分流参考 [pnpm reporter](https://pnpm.io/cli/install#--reportername)。

2026-12-10 · stage: work · r4 代理复验。旧候选以 `http://127.0.0.1:10809` 建立了到本机代理端口的 TCP 连接并完成安装（任务用时 10.18 秒）；故意写入 `http\://` 时观察到进程直连 GitHub 和 CDN。AutoMan `384a8de` 显式解析代理配置、保留 `NO_PROXY` 匹配、拒绝畸形代理地址并在连接失败时报告已配置的代理主机和端口。新的完整候选 SHA-256 为 `de74005dd2844cb615a555a769d102cc4685d54a87a6deb48888ac3b624feada`。畸形地址在联网前返回 `invalid_argument`；有效地址建立 `127.0.0.1:10809` 连接并收到 4,793,076 字节，慢速探测在 75 秒的采样上限停止。不可达代理的终端提示经过实测，代理解析和索引共 4 个单测通过（0.12 秒）。

2026-12-10 · stage: work · r5 · V-06 通过。AutoMan 实现 `f0aaca4`，完整候选 SHA-256 为 `19b4e19edab403826a0f635c610d793c92a5e3498b6b458763b56008e22e853f`。用公开预览索引和 AutoScape 0.1.0 复验 D 盘带空格自定义根与首次 `--yes` 的默认根。两个隔离 profile 均生成应用目录和 233,472 字节的启动器，清理下载 ZIP。当前测试 shell 从 PATH 运行 `auto-scape --version`，无效参数的退出码 2 透传，用户 PATH 的注册表原值保持一致。现有用户 profile 的应用仍能回读并运行。

安装核心在串行模式通过 36 项，Core CLI 通过 6 项。Nix 替身的用例并行运行时共享故障注入环境变量，串行结果覆盖完整安装、更新和卸载。验证日志和脚本在本计划的证据根。

制品下载接入 AutoGet 库由 [AutoGet PLAN-010](../../../../auto-get/docs/plans/010-embedded-http-downloads.md) 承接。签名索引、暂存校验、安装和启动入口仍由 AutoMan 提供。

2026-12-23 · stage: work · r5 · outcome: blocked（T-01～T-03 完成，T-04/T-05 受外部前置阻塞）· worktree: `D:/autostack/.wt/pacs-002/auto-man` · branch: `codex/plan-002-signed-artifact-cli` · base: `fab61ef`（`master`）· commit: `383870f6a86371eb8d0b9f4f388827769f610ed6`（rebase 后提交序列 `91c2c4e`→`14c7060`→`98394c7`→`553334f`→`4e70d7f`→`383870f`）。兄弟检出：`auto-lang` `1f018a5912`、`auto-web` `41f490c`、`auto-get` `0b49579`。新构建 Core `core/target/debug/auto.exe` SHA-256 为 `a481012eaa1779cb2ff41c5856236818322112e3e6251d886ad66d4bf2f81b7f`；`cargo tree --manifest-path core/Cargo.toml --no-default-features --features core --offline` 确认零 UI 依赖（`CLEAN_ZERO_UI_DEPS`）。

- rebase 合并保留 `master` 的 `AUTONIX_CATALOG_SCHEMA`、`state_token`（含安装身份与 `catalog_digest`）、`Running`/`Reconciling` 预写、`matches_destination`、Route B 无 UI CLI 及 `install-provider.md` §9 r7。在 `submit_with_progress` 中于 `prepare_install` 后重算 `task_state_token` 防止首装自定义根误报 `state_changed`，`run_task` 改用 `catalog_for(Some(&task.id))`。新增 `pacs-trust.json` 可选绝对路径 `fixture_index`/`fixture_archives` 本地夹具及受 `AUTO_INSTALL_STATE_DIR` + `AUTO_PACS_TEST_STOP_BEFORE_ACTIVATE` 双门控的激活前中断钩子。
- 实测汇总（全部为离线 debug 构筑；首次测前因 `.worktree-plan-058` PID `46544`/`77328`/`34896` 与 `auto-ui-runtime` PID `62556` 在运行，独立等待 45 s / 墙钟 58 s 至空闲后执行；发现与清理耗时未单独采集）：

| Test module / actual scope | Result and executed/excluded counts | Preparation/build | Discovery | Tests | Cleanup | Total wall time |
|---|---|---|---|---|---|---|
| `cargo nextest run -p auto-man-install --offline --test-threads=1` | 46/46 passed, 0 failed, 0 skipped | `19.375 s` (`fake-host`) + `2.704 s` (tests `--no-run`) | unobserved | `5.032 s` | unobserved | `6.778 s` |
| `cargo nextest run -p auto-man-install-ui --offline` | 12/12 passed, 0 failed, 0 skipped | `14.081 s` (tests `--no-run`) | unobserved | `0.871 s` | unobserved | `2.281 s` |
| `cargo tcore --offline --no-fail-fast` (`AUTO_INSTALL_FAKE_HOST`、`AUTO_TE_CHILD_BIN` 显式指向同源构建) | 41 passed, 0 failed, 1 skipped | `173.690 s` (Core `--no-run`) + `1.701 s` (`auto`) + `1.517 s` (`te-child`) | unobserved | `4.045 s` | unobserved | `5.967 s` |
| `cargo test --no-run -p auto --test plan002_pacs_cli --offline` | compile check only（未执行） | `90.172 s` | — | NOT_RUN | — | `90.172 s` |

- 新增用例（全部 `<= 10.000 s`）：

| New case ID | What behavior and oracle it tests | Profile | Actual elapsed seconds | Result / <=10s gate |
|---|---|---|---|---|
| `auto-man-install::provider::pacs::index::tests::plan001_t01_frozen_fixture_verifies` | 校验 PLAN-001 T-01 冻结 `snapshot.json` 签名、payload SHA-256 及 `auto-scape` `0.1.0-fixture` | debug/test | `0.013 s` | Pass |
| `auto::plan002_pacs_cli::v03_concurrent_duplicate_submit_produces_one_task_and_one_install` | 双并发 `submit --key` 仅产生 1 条 `succeeded` 任务与 1 份安装 | core debug/test | `0.661 s`（首轮 `0.788 s`） | Pass |
| `auto::plan002_pacs_cli::v03_crash_after_staging_before_activation_reconciles_and_retries_cleanly` | 暂存后激活前强杀，`inventory` 为空、`run` 对账 `interrupted`，重试后仅 1 份 `succeeded` 与 1 份安装 | core debug/test | `3.177 s`（首轮 `0.685 s`） | Pass |
| `auto::plan002_pacs_cli::v02_corrupt_archive_manifest_and_escaping_zip_reject_before_activation` | 摘要损坏、清单哈希不符、越界 `../` ZIP 在激活前拒绝并保留现役安装 | core debug/test | `3.251 s`（首轮 `0.926 s`） | Pass |
| `auto::plan002_pacs_cli::v02_positive_control_and_index_rejections_preserve_active_install` | 正例安装+启动器转发，随后坏签、过期、序号倒退、同序号改载荷、不兼容目标、陈旧计划均拒绝且保留现役目录与序号 | core debug/test | `4.043 s`（首轮 `1.502 s`） | Pass |

- 线上预览复验（新构建 Core `auto.exe`，隔离目录 `D:/autostack/plan-artifacts/auto-pacs/plan-002/rebase-preview-check/`，`AUTO_PACS_PREVIEW=1`）：直连 GitHub 41.891 s 返回 `provider_unavailable`（未落盘）；改用 `HTTPS_PROXY=http://127.0.0.1:10809` 与 `NO_PROXY=pacs.auto-lang.cn` 后 **9.973 s 成功**（AutoGet 4 分块并行），ZIP 已清理（`ZIP_LEFTOVERS=0`），`inventory` 读回 `auto-scape` `0.1.0`（`managed`、`install_path`），启动器 `bin\auto-scape.exe`（233,472 字节）`--version` 返回 `auto-scape 0.1.0 (0169b30b94449973f45ba6716faa3d22dee91273)`，无效参数透传退出码 `2`。
- **T-04 / T-05 / 合入阻塞条件**：
  1. `https://pacs.auto-lang.cn/v1/stable/index.json` 仍返回 HTTP `404`（前置 `PLAN-001` 仍为 `executing` 2/5，正式签发公钥与 stable 索引尚未交付）。
  2. 正式 V-01/T-04 要求在无 Git、Rust、源码的干净 Windows x64 验机上验收。

未合入 `auto-man` `master`，未归档 `PLAN-002`。

2026-12-23 · stage: new · PLAN-002 r6 · outcome: pass · next: work T-04 / review T-05。用户授权生成正式 Ed25519 签发密钥（存 `D:/autostack/keys/`，不入 Git，`key_id: official-20261223`）并部署 `https://pacs.auto-lang.cn/v1/stable/index.json`；因暂不具备独立裸机，授权修订 V-01 接受“正式 `/v1/stable/index.json` + 本机受限系统 `PATH`（`C:\Windows\System32;C:\Windows`）与隔离 profile”作为本轮 T-04 验收，独立裸机留到后续发行验证。

2026-12-23 · stage: work · PLAN-002 r6 · outcome: pass · next: review T-05 · worktree: `D:/autostack/.wt/pacs-002/auto-man` · branch: `codex/plan-002-signed-artifact-cli` · base: `fab61ef`（`master`）· frozen `reviewed_commit`: `ab21959abd065eac597d798bf482007734f76ced`（在 `383870f` 上补入 `v06_first_install_custom_root_with_spaces_persists_and_reuses` 与 SD-01 正式渠道更新）。兄弟检出：`auto-lang` `1f018a5912`、`auto-web` `41f490c`、`auto-get` `0b49579`。冻结 Core `core/target/debug/auto.exe` SHA-256 为 `15b181408ea863723ed8e7d36502f824cfc828ac481293f8c27ce9e95d91d64d`；UI 依赖检查 `CLEAN_ZERO_UI_DEPS`。

- 资源等待（单独记录）：最终重编/回归前检测到 `.worktree-plan-058` 与 `dsh-cmp-096` 占用编译/测试，分三次共等待 `105 s`（墙钟约 `135 s`）至空闲后执行；全部离线 debug 构筑：

| Test module / actual scope | Result and executed/excluded counts | Preparation/build | Discovery | Tests | Cleanup | Total wall time |
|---|---|---|---|---|---|---|
| `cargo nextest run -p auto-man-install --offline --test-threads=1` | 47/47 passed, 0 failed, 0 skipped | `4.532 s` (`fake-host`) + `3.652 s` (tests `--no-run`) | unobserved | `4.504 s` | unobserved | `5.679 s` |
| `cargo nextest run -p auto-man-install-ui --offline` | 12/12 passed, 0 failed, 0 skipped | `2.381 s` (tests `--no-run`) | unobserved | `0.789 s` | unobserved | `1.833 s` |
| `cargo tcore --offline --no-fail-fast`（绑定同源 `fake-host` 与 `te-child`） | 41 passed, 0 failed, 1 skipped | `8.429 s` (Core `--no-run`) + `0.735 s` (`auto`) | unobserved | `1.129 s` | unobserved | `2.549 s` |
| `python -m unittest discover -s scripts -p "test_install_transaction.py" -v` | 12/12 passed | — | unobserved | `0.366 s` | unobserved | `0.611 s` |

- 全部 6 项新增用例（均 `<= 10.000 s`）：

| New case ID | What behavior and oracle it tests | Profile | Actual elapsed seconds | Result / <=10s gate |
|---|---|---|---|---|
| `auto-man-install::provider::pacs::index::tests::plan001_t01_frozen_fixture_verifies` | PLAN-001 T-01 冻结 `snapshot.json` 验签与 payload SHA-256 | debug/test | `0.013 s` | Pass |
| `auto-man-install::provider::pacs::tests::v06_first_install_custom_root_with_spaces_persists_and_reuses` | 首装带空格自定义根经 `plan_at` + `submit`（含 `prepare_install` 后重算 `task_state_token`）成功并持久化，后续 `plan` 自动复用 | debug/test | `0.088 s` | Pass |
| `auto::plan002_pacs_cli::v03_concurrent_duplicate_submit_produces_one_task_and_one_install` | 双并发 `submit --key` 仅产生 1 任务 1 安装 | core debug/test | `0.480 s` | Pass |
| `auto::plan002_pacs_cli::v03_crash_after_staging_before_activation_reconciles_and_retries_cleanly` | 暂存后激活前强杀，`inventory` 空、`run` 对账 `interrupted`，重试仅 1 份 `succeeded` 与 1 份安装 | core debug/test | `0.588 s` | Pass |
| `auto::plan002_pacs_cli::v02_corrupt_archive_manifest_and_escaping_zip_reject_before_activation` | 摘要损坏、清单哈希不符、越界 `../` ZIP 在激活前拒绝并保留现役安装 | core debug/test | `0.768 s` | Pass |
| `auto::plan002_pacs_cli::v02_positive_control_and_index_rejections_preserve_active_install` | 正例安装+启动器转发，随后坏签/过期/倒退/同序改载荷/不兼容/陈旧计划均拒绝且保留现役安装与序号 | core debug/test | `1.129 s` | Pass |

- **T-04 正式 `stable` 渠道实测**（冻结 Core `auto.exe` SHA-256 `15b18140...`，隔离目录 `t04-stable-final/`，`AUTO_PACS_PREVIEW` 未设置，`pacs-trust.json` 使用 `official-20261223`，`PATH=C:\Windows\System32;C:\Windows` 下 `where git` 与 `where rustc` 均返回 `1`，经 `HTTPS_PROXY=http://127.0.0.1:10809`、`NO_PROXY=pacs.auto-lang.cn`）：
  - `auto.exe install auto-scape --yes`：exit `0`，**`8.619 s`**，`source: https://pacs.auto-lang.cn/v1/stable/index.json`，AutoGet **4 parallel ranges**，`ZIP_LEFTOVERS=0`，序列号文件落盘 `{"sequence":1,"sha256":"24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495"}`。
  - `auto.exe install inventory`：exit `0`（`21 ms`），回读 `auto-scape` `0.1.0`、`provider: auto-pacs`、`ownership: managed`、`install_path` 一致。
  - 启动器 `bin\auto-scape.exe`（`233,472` 字节）：`--version` exit `0` 输出 `auto-scape 0.1.0 (0169b30b94449973f45ba6716faa3d22dee91273)`，无效参数透传 exit `2`。

2026-12-23 · stage: review · PLAN-002 r6 · review_scope: final · outcome: pass · reviewed_commit: `ab21959abd065eac597d798bf482007734f76ced`（base `fab61ef`）· plan_blob: `c6c6203afc61b31452f95e9bae3747daf20a83d1`。独立只读 `research` 子代理（`886790b2-6d03-496c-b329-ca4b130ef1a1`）复核代码、安全边界、不变量、SD-01 与落盘证据，0 阻塞发现，6 条非阻塞备忘。详审见 [终审报告](../../reviews/002-signed-artifact-cli.md)。

2026-12-23 · stage: merge · PLAN-002 r6 · outcome: pass · checkpoints:
- `prepared`: `ab21959` 已通过终审，Core `auto.exe` SHA-256 `15b181408ea863723ed8e7d36502f824cfc828ac481293f8c27ce9e95d91d64d`，`CLEAN_ZERO_UI_DEPS`。
- `landed`: `codex/plan-002-signed-artifact-cli` 经 `--ff-only` 合入 `D:/autostack/auto-man` `master`（`fab61ef` → `ab21959abd065eac597d798bf482007734f76ced`），主检出既有 4 项文档 WIP（含 `docs/installation.md`）完整保留。
- `canonical_verified`: `auto-man/docs/specs/software/install-provider.md` SD-01 与实现一致，保留 `master` §9 r7。
- `archived`: 交付报告见 [002-signed-artifact-cli.md](../../reports/002-signed-artifact-cli.md)，本计划已迁至 `docs/plans/archived/002-signed-artifact-cli.md`（`5/5`）。
- `cleaned`: `wt-guard.ps1` 与 `wt-guard.sh` 均返回 `clean`；移除 `D:/autostack/.wt/pacs-002/{auto-man,auto-lang,auto-web,auto-get}` 与空组目录、删除已合入分支 `codex/plan-002-signed-artifact-cli`、清理 `D:/autostack/plan-artifacts/auto-pacs/plan-002/` 并登记 `.retention/policy.json`（`plan-001`、`plan-003`、`D:/autostack/keys/` 完好）。

## 10. 待澄清事项

无阻塞项。已于 2026-12-23 合入 `auto-man` `master` 并归档；独立无工具链裸机 Windows x64 发行验证、原生 `update`/`uninstall` 及终审 NB-1～NB-6 留给后续计划与发行批次。
