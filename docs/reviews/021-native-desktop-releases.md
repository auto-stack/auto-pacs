# PLAN-021 原生桌面发行复审

2026-12-28 · review_scope = final · revision 2

[计划](../plans/archived/021-native-desktop-releases.md) 的验收范围为Calc、Calendar、Edit 三个 Windows x86_64 新版、两平台原生发行规则及公网回读。Linux 仅纳入后续发行规范。独立复核了平台准入规则、Edit 的模块一致性及原生启动验证。Jade 暂停交付，不纳入本次发布验收。

专用工作树 D:/autostack/.wt/pacs-021 下的本次涉及的仓库使用 codex/pacs-021-native。AutoPacs 基线 05344ff4f0f6ac457a30b55d415155f1729747e3，reviewed_commit = 1ee5e4ac6b83b8fbadd03afe7ff9df646b53ecb7。三个发布产品基线依次为 827de09、41d087e、a7c3203。Edit 另合入上游 ca1cf12 的文档分支，保存已交付的编辑里程碑及独立 APE 计划。

## 冻结交付物

| 发布记录 | 代码提交 | ZIP 字节 | ZIP SHA-256 |
|---|---|---:|---|
| [auto-calc 2.1.1](https://github.com/auto-stack/auto-calc/releases/tag/v2.1.1) | e3b63e935c128bd6b15ee12996b0e89b24e71f01 | 15274371 | c20a4a1a8f62a32915f216bb851abd0681974e9954e1d901f903f0ddd8ef7842 |
| [auto-calendar 0.5.2](https://github.com/auto-stack/auto-calendar/releases/tag/v0.5.2) | da2bd5ee5a2954479c78b08ef104b55220a3abbc | 16363208 | 6f5cfd0c3159a59b4e11a3e0459c6d03b4af11eedaf23ed17129c0c9dc35b15d |
| [auto-edit 0.5.2](https://github.com/auto-stack/auto-edit/releases/tag/v0.5.2) | 47e675894b127d8326a2d0b2ba83af79a13784ce | 42990977 | b9b9db9077334a170cb0d9a155ec6130c807ce26d7780404df03536942821f09 |

## 验收证据

- AC-01、SD-01　[发布指南](../guides/multi-platform-release-guide.md)、[官方分发设计](../design/official-artifact-distribution.md)及 [Windows 载荷](../specs/software/windows-payload.md) 明确原生要求。归集新 Windows / Linux 记录核对四件套，打包、复核和归集拦截旧网页路径。81cd46c 的旧示例及缺失 SHA-256 附件问题已修复。独立还原源码运行 node --test test/native-desktop.test.mjs test/collect-release.test.mjs，8/8，5.972 s。主任务 5.285 s，最长单项 2.930 s。覆盖新旧平台合并、已签历史兼容、旧式 web/index.html、文件映射不匹配和缺件。静态路径检查不能证明渲染方式，仍需验证实际应用窗口。
- AC-02　Calc 真窗计算 2-3，结果 -1，重启保留历史。Calendar 从干净目录验证闰日、切月、五视图、日程创建、重载、修改与删除。两者均以 A2R 生成并由 AutoUI 原生渲染。
- Edit 使用 AV/Iced 进程内运行时。25 个模块与源码核对，预编译缓存 1207 个文件未带开发路径或测试文档，正式版使用标准 SDK。校验命令面板、中文文件名、双栏共用文档和保存后字节。初次约 3.53 s 出窗，完整交互 7.48 s，正常关闭后再次启动约 2.19 s。
- 构建、预编译与人工桌面走查独立计时，未计作快速自动化单项。未逐项验证所有高级命令、第三方插件或 Linux 构建。

结论为通过上述范围的产品与规范复核。AC-03 已通过，见[线上回读报告](../reports/021-native-desktop-releases.md)。
