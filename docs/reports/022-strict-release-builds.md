# PLAN-022 原生 release 编译规范交付记录

2026-12-28 · [计划](../plans/archived/022-strict-release-builds.md) · [复审](../reviews/022-strict-release-builds.md)

Windows、Linux 新版本和补发目标按[编译规范](../specs/software/release-build.md)验收。产品发布人记录内置模块的构建命令及最终 ZIP 的无缓存验证结果。归集方按目标和摘要复核。是否统一 A2R 或部分采用 AC 后续单独决策。

本地检查了发布指南、设计、载荷规范、路线、README 与新规范的链接。运行 `node --test test/native-desktop.test.mjs test/collect-release.test.mjs`，8 项通过，总计 6.255 秒。测试覆盖原有包布局和归集行为。新增规则通过场景走查复核，未实现自动识别全部 AV 执行路径的功能。

交付限于本地文档和规范。原有四件套、签名索引、已发布包和在用软件保持不变。
