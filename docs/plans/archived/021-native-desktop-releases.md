---
plan_id: PLAN-021
status: archived
feature_name: Windows 原生桌面应用与 Windows / Linux 发行规范
author: [Codex]
created_at: 2026-12-28
updated_at: 2026-12-28
plan_revision: 2
depends_on: [PLAN-011, PLAN-014, PLAN-015, PLAN-016, PLAN-019, PLAN-020]
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

## 0. 变更摘要

按最终确认的范围，从最新源码构建、验证、发布三个 Windows 原生包，规定 Windows 和 Linux 后续均交付原生桌面产品。
## 1. 目标
Calc、Calendar、Edit 各有可独立启动的原生 EXE。已有稳定版本不覆盖。
## 2. 架构方案
产品仓负责原生运行与独立构建，AutoPacs 承担制品校验、归集、签发、发布和回读。
## 3. 技术栈
AutoUI 原生桌面、Rust、AutoPacs Windows 打包器与既有发布工具。
## 4. 需求分析与背景调查
参见 docs/roadmaps/auto-pacs-roadmap.md、docs/design/official-artifact-distribution.md、docs/guides/multi-platform-release-guide.md。seq14 中 Calc、Calendar 和 Jade 的 Windows 包使用浏览器启动器，Edit 版本落后。独立组 D:/autostack/.wt/pacs-021，分支 codex/pacs-021-native，证据在 D:/autostack/plan-artifacts/plan-021/pacs-native。保留主检出改动及其他进行中的计划。
## 5. 详细设计
冻结前检查本地与远端源码版本。测试通过后才可上载版本递增的 Windows x86_64 四件套。禁止以旧二进制、Vue、WebView 包装或伪签名替代。既有版本与其他平台资产保留。
### 规范增量
SD-01 在 docs/guides/multi-platform-release-guide.md、docs/design/official-artifact-distribution.md 和相关载荷规范中将可接受网页启动器的旧规则改为桌面产品只接受原生 UI，CLI 例外。关联 AC-01。
## 6. 测试设计
实现阶段独立准备工具及模块。测试独立目录冷启动、实际窗口归属与关键功能，反例拒绝 Vue 和错误清单。复审检查源码与产物身份，发布后由集成方回读签名索引及公开产物。
## 7. 验收标准
AC-01 两平台规范与准入检查。AC-02 每包与新源码匹配，独立启动原生 UI，功能验证和打包验证完成。AC-03 公网签名索引回读匹配，历史资产保留。
## 8. 执行步骤
- [x] T-01 发行规范与测试 AC-01
- [x] T-02 Calc 2.1.1 原生构建验证 AC-02
- [x] T-03 Calendar 0.5.2 原生构建验证 AC-02
- [x] T-04 按修订 2 将 Jade 移出本次发布范围，保留本地候选供排查，确认稳定目录未变。
- [x] T-05 Edit 0.5.2 原生构建验证 AC-02
- [x] T-06 审核以上成果，上传、签发和公开回读 AC-03
T-01 证据　旧版三份文件映射均含 payload/web/index.html。node --test native-desktop 与 collect-release 修订后共 8 项通过，合计 5.285 s，最长 2.930 s。独立复跑 5.972 s。
T-02　e3b63e935c12，ZIP 解压后 2.097 s 打开、1.813 s 重启。真窗输入 2-3 得 -1，重启保留历史。回读 15,274,371 字节及 SHA-256 一致。
T-03　da2bd5ee5a29，解压后 1.236 s 打开、1.815 s 重启。闰日、切月、五视图、日程 CRUD 和重新加载通过。回读 16,363,208 字节及 SHA-256 一致。
T-05　47e675894b12，合并远端文档计划，应用模块与主分支和 044 工作树一致。默认 GPU 路径建窗超过 90 s，使用 Iced tiny-skia。首次文件事件编译超过 AV 分批写入限制，构建机分批预热，正式运行时沿用标准 SDK 校验。普通用户环境重放 3.526 s 出窗，5.42 s 读取中文文件，6.55 s 完成双栏同步，7.48 s 完成磁盘保存，正常退出。ZIP 重启 2.186 s，回读 42,990,977 字节一致。
## 9. 复审记录
stage: review · phase AC-02 · 47e6758 通过独立模块、预编译输出、二进制与功能复核。Jade 暂停交付。
stage: review · phase AC-01 · native_calc 对 81cd46c 提出旧文档示例与缺校验附件问题，1ee5e4a 经独立复核通过。AC-02 前两包已先行复核入库并发布 GitHub Release，待统一签发。
revision 2 · final · 通过修订后的 AC-01、AC-02、AC-03。[复审](../../reviews/021-native-desktop-releases.md) 和[回读报告](../../reports/021-native-desktop-releases.md) 已归档。
## 10. 待澄清事项
Jade 启动内存占用较高，按要求暂不上传。专用工作树及相关排查证据保留。后续发版需单独确认。
