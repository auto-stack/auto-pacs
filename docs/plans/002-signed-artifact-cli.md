---
plan_id: PLAN-002
status: drafting
feature_name: AutoMan 原生预编译制品 CLI 安装
author: [Codex]
created_at: 2026-12-10
updated_at: 2026-12-10
plan_revision: 2
depends_on: [PLAN-001]
current_step: 0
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

复用 `InstallService` 的目录分类、预览确认、任务及回读。Auto 制品提供方读取 [001 的签名索引](001-official-artifact-index.md)，按包和平台选包，锁定预览所绑定的制品摘要。下载至用户暂存，完成归档及入口校验后原子激活。

## 3. 技术栈

`auto-man-install` 及独立 Core workspace；Rust 现有 HTTP 设施或经评估的共享下载实现、Ed25519 验签、SHA-256 和安全归档读取。工具链预先提供给验机，用户执行安装路径只需已受信任的 Core CLI 和载荷声明的系统运行时。

## 4. 需求分析与背景调查

AutoMan `5ea9783` 的 `crates/auto/src/cmd_install.rs` 已提供 `catalog`、`inventory`、`plan`、`submit` 和任务回读。共享核心在 `crates/auto-man-install/src/{service,contract,store}.rs`，现有 `provider/mod.rs` 注册 Nix 与 WinGet。安装源和任务的现行契约由 [install-provider](../../../auto-man/docs/specs/software/install-provider.md) 维护。 [M1 路线](../roadmaps/auto-pacs-roadmap.md) · [底座设计 §3.1](../../../auto-man/docs/design/auto-install-unified-base.md#31-签名静态索引与预编译制品拉取)

PLAN-001 T-01 交接格式和样本后可开始实现。最终验收依赖 001 实际公开的 HTTPS 索引和 Release。006、008 继续维护宿主适配，涉及公共契约的实现按写入窗口和提交修订顺序衔接。

## 5. 详细设计

按可信目录的稳定 ID 分派。原生条目只在官方索引验签、序号与有效期、目标和运行时条件全通过后给出计划。来源不可用显示可诊断状态，现有宿主条目继续从宿主适配回读。`submit` 使用已有锁重新核对来源和预览身份，索引更新导致同一预览所选制品发生变化时重新预览。记录已接受序号，同序号有效负载有变化时拒绝。

第一版下载完整归档。校验归档摘要和长度，暂存时限制文件路径在自有目录内，核对逐文件清单及声明入口。以活动安装记录的原子提交作为成功边界。保留可从清单和已安装文件重建的校验结果。路径、用户状态及安装源可通过 inventory 回读。更新、回滚、桌面注册和 CLI 自举分别沿后续路线交付，当前动作列表只显示支持的操作。复用既有 `auto.install/1` 回读形态并保持宿主调用语义。

### 规范增量

| ID | 目标 | 行为变化 | 验收 |
|---|---|---|---|
| SD-01 | `auto-man/docs/specs/software/install-provider.md` §1～5（由 AutoMan 发布） | 在宿主管理路径上增加原生来源的路由、计划绑定、验签、提交与重启回读条件。 | AC-01～AC-03 |

向统一安装设计和路线回填已验证的命令、版本与目标。

## 6. 测试设计

全部待执行。使用 001 的互操作样本、独立 HTTPS 获取到的正式索引和干净 Windows x64 普通账户。

| ID | 入口与设置 | 可观察结果 |
|---|---|---|
| V-01 | 干净机 Core `cargo build --locked --manifest-path core/Cargo.toml -p auto --no-default-features --features core` 的预构建产物；执行 `auto install auto-scape` 和 `auto install inventory` | 跟踪真实 HTTPS 请求、制品摘要与激活记录，读取已安装版本，从声明入口实际打开 AutoScape。目标机没有 Git、Rust 或源码。 |
| V-02 | 用样本测试配置投放坏签名、过期或倒退索引、同序号不同有效负载、目标不兼容、摘要损坏、越界归档 | 真实 CLI 按阶段拒绝，读回现役目录和记录的摘要。先用有效样本确认入口工作，再比较失败结果。 |
| V-03 | 暂存后、激活前终止进程并重新打开 CLI；并发重复提交同一任务 | 首次未完成记录可核对，重试后只有一个有效安装，成功可在新进程读回。 |
| V-04 | 运行 Core 安装 CLI 套件和安装核心测试；对接 006、008 的替身 fixture | Nix、WinGet 路由、`auto.install/1` 和配置安装路径保持兼容。 |

测试运行命令为 `cargo tcore` 和 `cargo test -p auto-man-install`。工作阶段在证据中记录准确过滤器及命中的新增用例。

## 7. 验收标准

- **AC-01** 基于 PLAN-001 的公开产物，普通用户能安装并打开 AutoScape，CLI 重开后可查到 ID、版本、来源和安装归属。
- **AC-02** V-02 的负例在激活前拒绝，V-03 重开和恢复没有第二份成功记录。
- **AC-03** Core 保持无 UI 依赖，现有宿主和 `auto env install` 兼容验证通过。

## 8. 执行步骤

计划在 AutoPacs 跟踪，预定 AutoMan 实现工作树 `D:/autostack/.wt/pacs-002/auto-man`，分支 `codex/plan-002-signed-artifact-cli`。001 提供者发布权限留在 001，002 使用可读的正式索引和制品。

- [ ] T-01 `owner_stage: work` 消费 001 T-01 冻结样本，核对公共 provider 和 Core 依赖，落实索引验签、序号持久化和精确选包。对应 V-02。
- [ ] T-02 `owner_stage: work` 依赖 T-01。在现有 CLI 和任务系统接入下载、暂存、校验、原子激活和 inventory 回读。对应 V-02、V-03。
- [ ] T-03 `owner_stage: work` 依赖 T-02。通过 Core 门和 Nix、WinGet 套件，验证项目配置安装兼容。对应 V-04。
- [ ] T-04 `owner_stage: work` 依赖 T-03 和 001 已部署成果。在干净机用真实 CLI 下载、安装、校验、启动并重开回读，记录制品与运行器摘要。对应 V-01。
- [ ] T-05 `owner_stage: review` 依赖 T-04。独立复验正例、安装事务和兼容，记录与实现修订绑定的判定。

## 9. 复审记录

2026-12-10 · stage: new · PLAN-010 r1 · outcome: pass · next: 009 T-01 交接后 work T-01。设计基线为 §3.1、现行 install-provider 和 AutoMan `5ea9783`；验证尚待执行。

2026-12-10 · stage: new · PLAN-010 r2 · outcome: pass。计划正文、设计与路线从 AutoMan 迁入 AutoPacs，保留原编号及验收历史。

2026-12-10 · 编号迁移 · AutoMan 原稿 / AutoPacs 旧编号 PLAN-010 → AutoPacs PLAN-002 r2。保留任务、验收与上述历史记录。

## 10. 待澄清事项

001 交接正式公钥与参考快照；002 执行人确定干净 Windows 验机、系统运行时版本和独立 Core 发行件。验收环境可记录 OS、架构、运行时及工具链缺席情况后进入 T-04。
