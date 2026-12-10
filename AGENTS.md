# AutoPacs 工作约定

这里维护 Auto 官方制品索引、发布流程和官网软件目录。先读 [路线](docs/roadmaps/auto-pacs-roadmap.md) 和相关 Plan。采用 AutoOS 的 auto-plan 流程，计划进度登记在主检出的 `docs/plans/`。

- AutoPacs 在本仓从 `PLAN-001` 独立编号。跨仓引用注明归属仓。
- 实现、复审和合入顺序使用同一个专用工作树。组目录为 `D:/autostack/.wt/pacs-<NNN>/`，各仓为组内兄弟目录。依赖查找沿已设环境变量、组内兄弟检出、主检出顺序进行。
- Worktree 内严禁创建 junction 或 symlink。移除前使用 `bash D:/autostack/wt-guard.sh <路径>` 检查；依据 AutoOS 的保护规则处理。临时证据存放在工作树之外。
- 发布记录是网页和签名索引的共同输入。Auto 源码负责生成，密码学操作通过已有工具。产品制品继续由各产品仓的 GitHub Releases 提供。
