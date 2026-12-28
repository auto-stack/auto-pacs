# PLAN-021 原生桌面版发布记录

2026-12-28 · [计划](../plans/archived/021-native-desktop-releases.md) · [复审及包校验值](../reviews/021-native-desktop-releases.md) · [发布规范](../guides/multi-platform-release-guide.md)

本次更新 Windows x86_64 稳定渠道。以下三个版本使用 AutoUI 原生桌面窗口。验证覆盖从 ZIP 解压后脱离开发工具独立启动，以及实际窗口的核心操作。

| 应用 | 本次升级 | 核心操作 |
|---|---|---|
| [AutoCalc](https://pacs.auto-lang.cn/packages/auto-calc/) | 2.1.0 → 2.1.1 | 真窗计算 2 − 3 得到 −1，重启保留历史 |
| [AutoCalendar](https://pacs.auto-lang.cn/packages/auto-calendar/) | 0.5.1 → 0.5.2 | 闰日、切月、五个视图、日程增删改查与重新加载 |
| [AutoEdit](https://pacs.auto-lang.cn/packages/auto-edit/) | 0.5.1 → 0.5.2 | 中文文档、命令面板、双栏联动、保存与重启 |

AutoEdit 使用 Iced 软件渲染。运行时将内嵌模块展开到本地临时目录，正常退出清理，并在本机保留约 78 MB 可复用缓存。

## 上线验证

- [稳定渠道](https://pacs.auto-lang.cn/v1/stable/index.json) 序列从 14 递增到 15。完整保留原 22 份记录，新增 3 份 Windows 制品，合计 10 个产品、25 份制品。预览索引未变。
- 使用 official-20261223 公钥验证线上签名，下载并校验全部 25 份 ZIP。线上索引与本次签发文件逐字节一致。载荷 SHA-256 为 8dea32e2309a950a08ee768d8ededa544064773c33a3092bb845602d8addb269。
- 从官网回读首页及三个详情页的 HTML 和 JS，与本次部署内容一致。本机 auto install catalog 返回上述三个 Windows 版本，三项已托管旧版均显示 update。验证未替换用户已安装的软件。

## 本次范围

AutoJade 暂缓发布，稳定目录保持 0.6.1。Linux 本次保留已有记录。后续新增和补发的 Windows、Linux 桌面产品均要求原生界面。自动检查拦截已知的网页启动器结构，发行前仍须打开真实原生窗口验证。
