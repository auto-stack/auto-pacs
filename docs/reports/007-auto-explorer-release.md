# PLAN-007 交付报告：AutoExplorer 首次发行与 AutoPacs 三应用共存验收

- 交付日期：2026-12-25
- 状态：已发布、已合入、归档并清理；AutoExplorer 0.1.0 已通过授权正式上线
- 关联计划：[007 AutoExplorer 首次发行](../plans/archived/007-auto-explorer-release.md)
- 独立终审：[007 AutoExplorer 首次发行与 AutoPacs 三应用共存验收 · 独立终审](../reviews/007-auto-explorer-release.md)（reviewed candidate `59abcdf`，结论 `pass`；首次 `needs_fix` F-01 已修复并关闭）
- 规范增量：无。沿用 001/002/004/005 的索引、CLI、官网与打包合同；只新增产品记录、发行适配与验证证据。

## 交付范围与真实发布身份

- **正式首发版本**：AutoExplorer **0.1.0**，经用户明确确认后发布。原 manifest 版本即 `0.1.0`；此前 Agent 自增的 `0.8.0` 候选已由提交 `cd90b282…` 回退并明确作废，不创建标签、不上传、不作为发行依据。
- **源码与独立 EXE**：AutoExplorer 提交 `cd90b282695e5cea5d544540b4aa812414375a75`；产品 `tools/portable/build_portable.py` 从干净源码重建；最终 `auto-explorer.exe` 58,644,992 B，SHA-256 `f9791f8a510507ebb428ba97e4cbe52d3068a48759898a8b2341ceb5b9b34dd1`。构建同时提交了 AutoExplorer 原生生成类型修复、AutoUI 主 Tick + 额外 timer 支持及 AutoLang 兼容分支；最终生成/编译器身份见 `D:/autostack/plan-artifacts/plan-007/auto-pacs/t03/build-portable-0.1.0.json`。
- **正式 ZIP**：`auto-explorer-0.1.0-windows-x86_64-cd90b282695e.zip`，22,081,493 B，SHA-256 `17f48e5b1cc19914de35900cd4350da4a5dbdc256b49b09e763b30ddcd44293e`。ZIP 仅含 `payload/auto-explorer.exe` 与 `payload/resources/release-manifest.json`；清单绑定 app auto-explorer、version 0.1.0、source_revision `cd90b282…` 与上述 EXE 摘要。`package-windows.ps1` 与 `-VerifyOnly` exit 0；version、entrypoint 负例均具名拒绝。
- **GitHub Release**：`auto-stack/auto-explorer` annotated tag `v0.1.0`（tag object `70321fad309f545edc3aa2b58b90617cde72f94e`）指向 `cd90b282…`；Release id `497003628`，发布时间 `2026-12-25T06:15:57Z`，https://github.com/auto-stack/auto-explorer/releases/tag/v0.1.0 。ZIP 与 `.zip.sha256` 两个资产均 uploaded；匿名回下载 ZIP 22,081,493 B、SHA-256 `17f48e5b…` 与冻结字节一致。
- **官方 stable sequence 3**：`catalog/approved-repositories.json` 加入 AutoExplorer 官方仓库；`catalog/stable-candidate.json` seq2→3，旧 AutoScape 0.1.0 与 AutoEdit 0.5.1 记录逐字段保留，新增 AutoExplorer 0.1.0。生产密钥 `official-20261223` 签发 `t06/signed/index.json` 3,409 B（SHA-256 `27c804331d595f622937a4e4909d5ee9f307e3f6103f9a46b1e1d017cfd957ef`；payload SHA-256 `934cd2a67e5a4e83c1492ed7c9ee80376db8a335be36d67fd669df46fa4d6630`）。官方 Baseline：旧 seq2 到签名 seq3 **18/18 PASS**，只有 AutoExplorer 新增。
- **官网与部署**：以签名 seq3、部署前 live preview 字节、官方公钥/trust/candidate 构建并原子切换服务器 active release `0663c7409f962e43a4b56ba3922df0989510ca0b293fa898fbb9c5af23d14346`。公开 `publish-index.mjs verify` exit 0：seq3，三个 Release 附件真实 bytes/sha 全部匹配；live stable 3,409 B 与签名文件相同，live preview 1,460 B（SHA-256 `64d2b4cd…`）与部署前字节相同。首页与三个详情页 HTTP 200，headless Edge 检查三产品/标题/命令/版本/摘要并通过、无 page error。
- **新增本地驱动**：`test/auto-explorer-release.ps1` 与 `test/support/auto-explorer-release-runner.mjs` 提供 Local/Baseline/Published，使用固定三包输入。首次独立 review 的 F-01（两项“current official candidate”断言仍写死 seq2 两产品）已由 `70473d7` 修正为 seq3 三产品，指定 Node 回归重跑 **18/18 PASS**，并获新的独立 `pass`。

## 最终验证与实际计数

| 验收 / 范围 | 最终结果 | 证据摘要 |
|---|---|---|
| V-01 / AC-01 独立便携 EXE | 通过（附已披露边界） | 中文空格路径、隔离 Windows profile、无 AutoGet 配置；真实 EXE 新建目录、导航、上下文菜单复制仅目标文件、同名拒绝、重命名、移动、双面板、无下载服务准确提示、重开、系统打开、ACL 拒写保源均通过。最终 EXE 与已做实窗的构建 SHA `f979…` 相同。 |
| V-02 / AC-01 ZIP 与复核 | 通过 | `package-windows.ps1` + `-VerifyOnly` exit0；原候选 ZIP/摘要逐字节一致；改 version/entrypoint 的副本具名拒绝。 |
| V-03 / AC-02 三应用共存 | 通过 | `-Mode Local` PILOT PASS **250/250**、5 场景；两种新装顺序、已有两包根增装、三 launcher 实际启动、重复安装/坏 ZIP/解包失败不覆盖旧应用/用户样例/入口/回执。 |
| V-04 / AC-03 固定基线/发布预演 | 通过 | 新 `-Mode Baseline` **18/18** 含 11 个 Explorer 具名负例；冻结提交 Node 回归 **18/18**；seq2→seq3 官方签名过渡、官网构建及 V-05 浏览器回读通过。 |
| V-05 / AC-04 正式公开入口 | 通过 | github tag/Release 匿名回读 ZIP 与摘要匹配；`publish-index.mjs verify` 公开 HTTPS 返回 seq3 及三资产真实摘要；正式官网首页/三详情和 headless Edge 回读通过，旧预览字节未变。 |
| V-06 / AC-05 正式渠道安装 | 通过 | Published 模式纯 official trust fresh profile **37/37**，三包安装/回执/清单/launcher 启动通过；已有两包 profile 增装 Explorer 旧快照不变；安装后的 EXE 复做 V-01 全部 OK 并重开保留文件；真实 PTY 经 drive/root/确认提示执行原命令 `auto install auto-explorer` exit0，inventory=`auto-explorer@0.1.0 auto-pacs/managed`。 |

## 已知边界与后续

- 物理鼠标右键手势未独立验证：上下文菜单由可见“更多操作”按钮打开，它派发同一 `PaneItemCtx` handler；菜单内容、状态和文件落盘已实测。该限制在 Plan 与 Review 中保留。
- 原生 Explorer 的界面验收显式使用 `WGPU_BACKEND=vulkan`；默认图形后端在普通用户环境的行为未单独验收。
- 两处 “current official candidate” 测试依赖可变的正式 catalog，未来升到 seq4 时需再次同步；这次 F-01 已在 `70473d7` 关闭并重审通过。未声称跨版本升级或第二个真实发行版已验证。
- 结构化证据保留在 `D:/autostack/plan-artifacts/plan-007/auto-pacs/`（t01–t09）；旧的 `t03/candidate-v1` 是已撤回的 0.8.0 历史，不属于交付。源码修复分支、最终 tag/Release、官方 seq3、live 站点与安装回执均已核对。
