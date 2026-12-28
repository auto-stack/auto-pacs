---
plan_id: PLAN-022
status: archived
feature_name: Windows 和 Linux 的应用本体须完成原生 release 编译
author: [Codex]
created_at: 2026-12-28
updated_at: 2026-12-28
plan_revision: 1
depends_on: [PLAN-021]
current_step: 3
total_steps: 3
supersedes_spec_components: []
new_spec_components: [software/release-build]
touched_goals: []
---

## 0. 变更摘要
收紧 PLAN-021 的原生桌面准入条件，补齐应用本体的编译与首次使用验收。只修改本地规范和发布文档。

## 1. 目标
Windows 和 Linux 的内置应用逻辑在发布前生成目标机原生代码。是否统一 A2R 或部分采用 AC 另行讨论。

## 2. 架构方案
由产品仓提交构建与运行证据，发布人审核，AutoPacs 指南引用同一份规范。保留既有制品与索引格式。

## 3. 技术栈
产品的原生 release 工具链、现有 AutoPacs 打包与归集工具、Markdown。

## 4. 背景
PLAN-021 的指南允许 AV 桌面通道。Rust 宿主与后端即使完成 release 编译，主界面仍可能在启动或首次操作时由 AV 编译。已有文件映射检查无法证明执行路径。

## 5. 详细设计
SD-01 新增 docs/specs/software/release-build.md，区分内置程序、动态内容和只读数据，明确编译与运行证据。SD-02 同步指南、设计、载荷与发布入口，保留历史记录。实施组 D:/autostack/.wt/pacs-022/auto-pacs，分支 docs/pacs-022-strict-release，基线 ecb048a37abbab259105b05a8f1e7f8466e3354a。

## 6. 测试设计
以外部 AV、预热 AV、纯静态界面、本地脚本和原生插件走查规则。检查文档入口及链接、差异范围，离线运行既有桌面准入与归集测试。

## 7. 验收标准
AC-01 禁止宿主替代应用 release、客户端补编译及 AV 执行内置功能。保留明确的动态扩展边界和路线选择。
AC-02 就绪、上传、补发与签发均引用同一规则，说明现有工具能验证的范围。
AC-03 现有入口可达新规范，历史版本与发布工具合同不变，无线上改动。

## 8. 执行步骤
- [x] T-01 编制规范与验收记录样式，覆盖 AC-01。
- [x] T-02 接入发布指南和配套文档，覆盖 AC-02。
- [x] T-03 本地验证、复审并归档，覆盖 AC-03。

## 9. 复审记录
工作阶段核验。六处入口和 11 个相关链接通过。已配置打包器、索引器和相邻 auto-todo 元数据，既有桌面准入及归集测试 8/8 通过，耗时 6.255 秒。独立复审通过，见[复审记录](../../reviews/022-strict-release-builds.md)。

## 10. 待澄清事项
编译路线分配留待后续决策，当前规则独立生效。
