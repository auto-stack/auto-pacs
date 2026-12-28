# PLAN-022 原生 release 编译要求复审

2026-12-28 · review_scope = final · revision 1

[计划](../plans/archived/022-strict-release-builds.md) · [规范](../specs/software/release-build.md) · [交付记录](../reports/022-strict-release-builds.md)

复审基线 ecb048a37abbab259105b05a8f1e7f8466e3354a，受审提交 b9b1aaf5cd9359dac7366ae72a804d6f58628700。工作树 D:/autostack/.wt/pacs-022/auto-pacs，分支 docs/pacs-022-strict-release。

| 验收项 | 检查结果 |
|---|---|
| AC-01 / SD-01 | 拒绝外部 AV、内嵌预热字节码、首次操作编译及只编译启动器。允许加载已编译动态库和解释用户脚本。两条原生路线执行相同规则，未指定产品路线。 |
| AC-02 / SD-02 | 发布指南覆盖标记就绪、构建、最终包复测、上传、补发与签发。自动流程缺少复核时须分步执行。 |
| AC-03 | 六份文档共 11 个相关链接通过检查。无程序、目录、签名索引或发布脚本改动。原有准入和归集测试 8 项通过。 |

独立阶段复查及最终复核均通过。运行与构建证据由产品发布人和归集方审核。既有脚本不能仅凭 ZIP 判断内嵌宿主的执行方式。
