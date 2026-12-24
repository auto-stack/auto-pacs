# PLAN-004 多应用官网与逐包对账 · 独立终审（T-06）

- `plan_id`: PLAN-004
- `plan_revision`: 1
- `review_scope`: final
- `verdict`: **pass**
- `reviewed_commit`: `581816121c0a1782f4ed44a02bca8fcdb5fc322d`
- 审查日期：2026-12-24
- 审查者：独立子代理 `plan004-reviewer`（由 lead 委派，fresh context）。与实现会话分开，在同一个实现树上只读检查代码、测试和规范；本复核限于本机源码、工具和构建产物，不是外部审计或安全认证。
- 只写了本 Review 文件并单独提交为 documentation-only；未修改实现、测试、规范、主检出的 Plan，未合入、归档、部署或清理工作树。

## 冻结基线

| 项目 | 身份 |
|---|---|
| 权威 Plan | 主检出 `D:/autostack/auto-pacs`，HEAD `646da30acfafa444e2b2c46a8ac72d7b43145b15`，`docs/plans/004-multi-app-web-catalog.md`，Git blob `3ffb2fcf6f713a8286f1f43b1ef3055a17b9fd61` |
| 批准语义基线 | PLAN-004 r1，`status: execution_done`，已读 §5–§7 的正文、规范增量、检查项和 AC-01..AC-03 以及 §9 实施交接 |
| 实现工作树 | `D:/autostack/.wt/pacs-004/auto-pacs` |
| 分支 / 基线 | `codex/plan-004-multi-app-web-catalog` / `16a228d31f2a856a1b8ffcb44f53e70f17ba454d` |
| 实现提交 | `3296246b0810bb58065474d5dc960338117f662f`、`581816121c0a1782f4ed44a02bca8fcdb5fc322d`；审查入口和退出时 `git status --short` 均为空 |
| 依赖 | AutoMan `ab21959abd065eac597d798bf482007734f76ced`；AutoUI `e24eec1c91ddcc72e5a67e23c05eec11de3b8c01`；Node `v25.2.1` |
| CLI 对照工具 | 测试解析器 `test/support/tooling.mjs#L13-L25` 取 `target/debug/` 与 `target/debug/deps/` 中较新的 `auto.exe`；实选 `D:/autostack/auto-man/target/debug/deps/auto.exe`，SHA-256 `1939D70350C157E1A786E1B56347061DC2EAB056F1A01EB1B958799A8BE82582`，`auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty` |
| AutoUI 工具 | `D:/autostack/auto-ui/target/debug/auto-ui-tool.exe`，`auto-ui-tool 0.1.0`，SHA-256 `CB40A6D4B6237C8EFD2F090A2DB2421FF1C53ED021BE2C9EF2CEC8A95C559F18`；浏览器用例从该依赖的已安装 Playwright 运行 |

工作树中的 `docs/plans/004-multi-app-web-catalog.md` 是基线时的 `executing` 副本，不是本审查的权威 Plan；本次没有改动它或主检出的 Plan。权威语义以 r1 §5–§7 和 §9 交接为准，`supersedes_spec_components` 仍为 `[docs/specs/web-catalog.md]`，`new_spec_components: []`，`touched_goals: []`。

## 验收与证据地图

| AC | 检查 | 实现和断言 | 本轮观测 | 结果 |
|---|---|---|---|---|
| AC-01 | V-01、V-02 | `scripts/prepare-website.mjs#L60-L373`；`test/website-reconciliation.test.mjs#L58-L394` | 12/12 通过，4 个产品数（1/2/5/6）逐一与真实 AutoMan CLI 默认版本、ID、标题、摘要和目标一致；有效签名下的内容反例均独立拒绝，恢复正例通过；本轮补探测缺字段、测试钥对正式锚点和格式等价对照 | pass |
| AC-02 | V-03、V-05 | `scripts/prepare-website.mjs#L396-L512`；`scripts/finalize-website.mjs#L330-L432`；`website/src/front/app.at`、`website/browser/catalog.js`、`catalog.css`；`test/website-browser.test.mjs` | 6 产品/11 制品真实构建 dist 上 6/6 通过；官方单包 dist 的 1 行/1 详情、默认版本、命令、链接、摘要、运行时及 390px 在 Edge 实测通过 | pass |
| AC-03 | V-04、V-05 | `scripts/finalize-website.mjs#L68-L280`、`#L314-L432`；`test/website-reconciliation.test.mjs#L396-L629` | 串页绑定、单页下载链接、缺详情、stable 字节四类反例均失败；preview 按字节保留且写入哈希；失败保留旧 dist、不产生通过报告并清理 staging；官方 dist 独立复核通过 | pass |

### AC-01 / V-01：完整集合、选版与真实 CLI

- [`RECONCILED_ARTIFACT_FIELDS`](../../scripts/prepare-website.mjs#L13-L30) 是 16 个字段；`compareArtifact` 逐项检查两侧 `Object.hasOwn` 后比较，错误带 `id@version (os/arch)` 与字段名。`runtime_requirements` 校验为数组、每条含非空 `id`/`name` 且同记录 `id` 不重复；按条目排序后的声明内容比较，所以条目换序不影响匹配。
- `indexArtifacts` 以 `(id, version, os, arch)` 建 Map，先拒绝空集合、重复键、无效 ID、无效 semver、范围外目标，再双向核对缺项、多项；历史版本全部在集合内，不只在默认版本内。`verifyAndReconcileIndex` 先 Ed25519 验签，再检查 payload 与 candidate 的 `schema: auto-pacs-index/1`、`channel: stable`、正整数 `sequence`、UTC `expires_at`、未过期及两侧渠道/序号/到期一致。签名用例、index-signature 既有向量用例都通过。
- 选版从已核对的完整集合按产品 ID 取最大版本，再按 ID 排序；[`parseSemverVersion` / `compareSemver`](../../scripts/prepare-website.mjs#L81-L175) 覆盖两位数字、预发布、构建元数据。对照 AutoMan `crates/auto-man-install/src/provider/pacs/index.rs#L511-L523` 的 `version > slot.0`（`semver` 1.0.28，Cargo.lock 锁 `1.0.28`）及该 crate 的 `Version`/`BuildMetadata` 排序实现，构建元数据确实参与总排序，包括数字前导零的 tie-break。网页只允许当前唯一目标 `windows/x86_64`，因此按 ID 选版与 CLI 的 `(id, os, arch)` 分组在现范围等价。
- 真实 CLI 对照在 `runCliCatalog` 中为新 `mkdtemp` 的 `state`/`localappdata`/空 host catalog/ARP 夹具写入 `AUTO_INSTALL_STATE_DIR`、`LOCALAPPDATA`、`AUTO_INSTALL_CATALOG`、`AUTO_INSTALL_WINGET_ARP_FILE`，移除 `AUTO_PACS_PREVIEW`、`AUTO_INSTALL_PROVIDER`、`CARGO_MANIFEST_DIR`、`AUTO_UI_TOOL_BIN`、`AUTO_UI_ROOT`，并在隔离 state 中写有 `fixture_index` 的 `pacs-trust.json`。启动的是上述真实预编译 `auto.exe` 的 `install catalog`，没有在测试体内编译或构造伪 CLI。
- 1/2/5/6 个产品对应 3/6/10/11 个制品；样本包含 `0.9.0`、`0.10.0-rc.1`、`0.10.0` 和仅构建元数据不同的版本，测试断言 CLI `entries` 与网页的 ID 列表、每个 ID 的默认版本、标题、摘要、可用性、目标和平台一致；官方单包样本仍只出 `auto-scape@0.1.0`。完整六包样本还断言产品计数 6、历史/预发布制品保留、运行时数量 `[3,2,1,0,2,1]`、转义和渲染数据。
- V-02 反例覆盖两侧重复、缺包、多包、历史包摘要、序号不符、到期不符、两侧过期、渠道、空集合、运行时名称变化、错误签名，以及不支持目标、非法 ID、非法版本、运行时形状；内容反例用重新签发后的有效签名触发，没有用签名错误掩盖内容错误。错误信息和位置分别断言，最后用未修改样本确认恢复通过。
- 本轮只在树外作辅助探针：候选侧缺少 `sha256` → `field "sha256" is missing from release candidate`；两侧都缺 → `missing from stable index`；测试签发索引配默认正式锚点 → `untrusted key_id`；同一有效样本对照组通过。这些不是新增永久用例。

### AC-02 / V-03：六产品真实浏览器夹具

- 夹具输入由 [`test/support/prepare-browser-site.mjs`](../../test/support/prepare-browser-site.mjs#L20-L92) 用测试钥、`fixture-v1` trust、`sequence: 7`、有效期和固定测试候选生成，显式调用 `scripts/build-website.ps1` 并传 `-PublicKey`、`-Trust`、`-Candidate`、`-AutoExe`、`-AutoUiTool`、`-IndexFile`、`-PreviewIndexFile`；`fixture-info.json` 记录 AutoMan `deps/auto.exe`、AutoUI 工具、输入和 dist，预览 SHA-256 为 `e91600d2d8cf7ad3f18ea37db53b519709ac21ed00a5f29de7de38e8f2a4723c`。
- 被审查的 dist 为 `D:/autostack/plan-artifacts/plan-004/browser-site/build/auto-pacs-ac2d403e-6b39-4385-8fd3-d9ad20dff8f7/dist`：`reconciliation.json` SHA-256 `6D6FCC82D536EDC2E2AC933E7714CC580A9380196D89F3AE1CA6404206048BCE`，`artifact_count: 11`、`product_count: 6`、`reconciled_artifacts` 11 条、`products` 6 条、`verified_files: 21`，六份 `packages/<id>/index.html` 和六份详情专用 `.js`/`.css` 存在，`auto-store` 无页面。
- 浏览器用例消费预构建 dist，不构建前置：缺 `PACS_BROWSER_DIST` 或 AutoUI 根时在模块入口返回具名 `PREPARATION_REQUIRED`；仅起本机 HTTP 静态服务器并使用已安装 Playwright/Edge。`test/support/prepare-browser-site.mjs` 是单独的 prep 阶段。
- [`desktop catalog`](../../test/website-browser.test.mjs#L130-L184) 断言 6 行按 ID 排序、行链接唯一、名称/摘要/ID/平台筛选、单复数、无结果类、URL 参数、清空，并从第二行 `bravo-app` 进入；[`query/no-result/keyboard/back`](../../test/website-browser.test.mjs#L186-L232) 断言 Escape、清空、`goBack()` 后 `/ ?q=charlie` 状态恢复、聚焦链接 Enter 进入；[`六详情直达/刷新`](../../test/website-browser.test.mjs#L234-L253) 逐个检查 200、标题、摘要、版本、目标、命令、摘要值、下载/Release/源码链接、包 ID、面包屑和运行时；[`复制及失败回退`](../../test/website-browser.test.mjs#L255-L294) 检查命令与 SHA-256 的剪贴板实际内容和反馈，失败时选区文本；[`390px`](../../test/website-browser.test.mjs#L296-L333) 检查目录/详情无横向溢出、详情计算为一列、页脚和复制按钮可用；[`registry-only`](../../test/website-browser.test.mjs#L335-L350) 确认登记项 `auto-store` 在 6 包中无行且详情 404。夹具中带 `<Notes>`、`&`、双引号、撇号的标题/摘要及运行时名称在 DOM 中以原文出现，未出现注入元素。

### AC-02 / AC-03 / V-05：正式单包入口与实际 dist

- 实际输出为 `D:/autostack/plan-artifacts/plan-004/build-official-final/auto-pacs-480fbf43-4396-4b16-8612-c69e8ae2a787/dist`。从该 dist 重算：`index.html` `4c45b1b4…`、详情页 `287373b9…`、`reconciliation.json` `AC498D6D103ED59A6028344DDC75C9851B30CF52635CBDAEFF1A0CAF024E7859`；`v1/stable/index.json` 与输入 `stable-20261224.json` 同 SHA-256 `01F873E7C8820DE8B116B6AD8C8FA170759F255EAF34EEEE3B17B0712792FDFD4` 1461 字节，`v1/preview/index.json` 与输入 `preview-20261224.json` 同 SHA-256 `DD1048E0C57B8CA564BEBEE86E46E8F45DE98896A5BECA5BEECB2E124D23CCB1` 1462 字节；二者逐字节相等。
- 报告为 `auto-pacs-reconciliation/2`，`channel: stable`、`sequence: 1`、到期 `2027-01-22T06:30:00Z`、`key_id: official-20261223`，`artifact_count: 1`、`product_count: 1`，唯一 `auto-scape@0.1.0`、`Windows x64`，安装命令 `auto install auto-scape`，源码提交、下载/Release/源码链接、字节数、SHA-256、两项运行时和 `detail_path` 均来自正式索引/默认记录；`verified_files: 6`，`preview_envelope_sha256` 与输入预览相同。独立的 `reconcileRenderedDist` 使用默认正式锚点重新核对 dist 并对照报告，`report` 与重新得到的 summary（加预览哈希）整体相等；本轮 Edge 打开发首页/详情/刷新及 390px 为 `rowCount: 1`、`overflow: 0`、`columns: 1`、`errors: []`。
- [`build-website.ps1`](../../scripts/build-website.ps1#L35-L65) 只把显式 `-PublicKey`/`-Trust`/`-Candidate` 传给 Node 校验，不传时使用 `catalog/` 正式锚点；构建脚本只做本地 `prepare → 各产品 A2Vue build → finalize`，没有部署、SSH 或远端切换步骤。V-05 的本地命令输出为上述 ArtifactRoot；本轮核对只读该 dist 与证据，未部署。
- 正式锚点负对照：本轮把测试钥签名的夹具交给 `loadDefaultTrust()` 默认锚点验签，得到 `untrusted key_id`，同夹具用测试锚点通过；说明正式入口不能接受测试钥。

## 本轮实测计时

| 命令 / 范围 | 实际结果 | 本轮耗时 | 备注 |
|---|---|---|---|
| `node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs` | **12/12 pass**，0 fail，0 skipped，0 cancelled | Node `duration_ms: 533.4042`；PowerShell wall `603 ms`；最长用例 `257.2762 ms` | fresh run，工作树 HEAD `5818161`，Node v25.2.1 |
| `PACS_BROWSER_DIST=…/browser-site/…/dist node --test test/website-browser.test.mjs` | **6/6 pass**，0 fail，0 skipped，0 cancelled | Node `duration_ms: 5687.6386`；wall `5805.4 ms`；最长用例 `1945.031 ms` | fresh run，复用已按上述哈希绑定的 dist；未构建前置 |
| 独立 `reconcileRenderedDist` 对官方 dist（默认正式锚点/输入） | exit 0；1 产品/1 制品；所有哈希和字节相等；报告与 summary 相等 | 内部 `8.0711 ms`；进程 wall `83.6 ms` | 本轮只读复核，树外临时脚本 |
| `verify-official-v05.mjs` 对实际官方 dist + Edge | exit 0；`official_browser: pass`，`rowCount: 1`、`errors: []` | wall `6002.5 ms` | 先读过 helper；它调用同一对账并检查 visible 单行/详情/刷新/390px，截图写在新目录 `review-v05-shots` |
| 辅助负例/正例探针（缺字段、默认锚点拒测试钥、对象成员顺序） | exit 0；缺字段被拒、测试钥被正式锚点拒、原样对照通过 | 不列入永久用例 | 观测结果见下文限制 |

新义务的实际用例耗时（均低于 10.000 s）：

| 新用例 | 实际 elapsed | 结果 |
|---|---|---|
| valid signed single official snapshot yields one product and escaped multi-row markup | 3.2033 ms | pass |
| V-01 selects the same IDs and default versions as AutoMan CLI for 1, 2, 5, and 6 products | 257.2762 ms | pass |
| V-01 official single-product snapshot still yields exactly AutoScape in the CLI catalog | 45.6674 ms | pass |
| V-01 semver ordering follows Rust semver including prerelease and build metadata | 0.2973 ms | pass |
| V-02 artifact and runtime_requirements reordering does not change reconciliation | 0.8925 ms | pass |
| V-01 replaying the full six-product set exposes historical versions, ordering, runtime counts and escaping | 1.4047 ms | pass |
| V-02 rejects missing, duplicate, historical-field, sequence, expiry, signature and target errors | 7.4606 ms | pass |
| V-04 per-page reconciliation reports artifact and product counts separately | 17.2996 ms | pass |
| V-04 rejects swapped detail bindings, edited single-page links, missing details and replaced stable bytes | 61.0124 ms | pass |
| V-04 compose preserves preview bytes and never overwrites a usable catalog after failure | 70.4626 ms | pass |
| V-03 desktop catalog lists all products, filters name/summary/id/platform and enters the second row | 1094.5862 ms | pass |
| V-03 query escaping, no-result clear, keyboard entry and back restore filtering | 735.5506 ms | pass |
| V-03 all six detail routes load directly, refresh, and show their own mixed runtime data | 1945.031 ms | pass |
| V-03 copy install command and SHA-256, then keep selected text when clipboard access fails | 454.8406 ms | pass |
| V-03 390px layout is single-column without horizontal overflow and keeps the second row reachable | 521.9708 ms | pass |
| V-03 registry entries without release records have no catalog row or detail page | 343.8373 ms | pass |

同命令的既有 index-signature 两个用例为 `2.0631 ms`、`0.5856 ms`。没有 skipped、failed 或 NOT_RUN 的验收项；未把耗时超过 10 秒的用例舍入或隐藏。实现阶段的等待日志 `browser-site-occupancy-wait.log` 记录 14:41:19–14:51:19 的并发占用（GAVE_UP busy）及随后 14:51:38、14:53:37 两次失败、14:56:04 成功的 prep；那些等待不在上表用例时长内。本轮 15:09:37 检查到其他代理的 `edit-036` / `auto-lookup` 等 `auto-ui-tool`、`cargo`、`rustc` 活跃；15:15:19 起作 12 次约 3 秒的有界采样，至 15:15:51 仍 busy，因此未启动重型 prep/AutoUI 构建，只执行上述 scoped Node 用例和既有产物只读复核；等待不并入执行时间。

## V-04 的逐页反例和失败保护

- `reconcileRenderedDist` 不按全局脚本字符串“出现过全部值”判定：它先核对 `v1/stable/index.json` 按字节等于已验签输入，再各自核对 catalog 首页与 `packages/<id>/index.html` 的页面标记、唯一 ID、标题，及每页引用的专属 A2Vue bundle/style 数量、bundle 之间的独立性和 bundle 内唯一的 `pacs-package-detail-<id>` marker，再在该页 bundle 检查 title、summary、version、target、install command、url、release_url、repository_url、sha256、运行时各项/空运行时提示和签名索引路径。首页行标记、详情链接与 packages 目录分别与产品一一对应。
- 所以互换两页 bundle 引用会在该页 marker 位置失败并指名 `alpha-app`；改单页 bundle 中的下载 URL 会在对应字段失败；删 `charlie-app` 详情会报路由不匹配；改最后一个字节的 stable 会报 stable 字节不匹配。反例测试保留 assets 里原正确 bundle/text，故旧式全局搜索会被识别的错位在这里仍被检出。
- [`composeWebsite`](../../scripts/finalize-website.mjs#L330-L432) 先写 `stable.index`/可选 preview 再按页生成，只在 reconcile 通过后写入 `reconciliation.json`，最后 `rename` 原子换入目标；“失败保留旧 dist/不产报告”的测试验证了 worked control 的 index/report/preview 三份旧字节完全不变、失败目标不存在且无 `failed-dist.staging-*` 残留。成功用例断言 `preview` 文件字节等于输入、`preview_envelope_sha256` 等于输入 SHA-256、`artifact_count: 11` 与 `product_count: 6` 分开保留在 schema `auto-pacs-reconciliation/2` 报告里。
- 在真实官方与浏览器 dist 上独立复跑时，报告与对账返回一致，`artifact_count`/`product_count` 与数组长度相等；浏览器 11/6、官方 1/1。`preview_envelope_sha256` 在浏览器报告为 `e91600d2…`、官方报告为 `dd1048e0…`。`docs/specs/web-catalog.md`、`scripts/finalize-website.mjs`、`test/website-reconciliation.test.mjs` 是报告 schema 的全部消费者；`scripts/deploy-website.ps1` 仅检查报告文件存在。全仓及其他相关依赖检出未检出另一个 `auto-pacs-reconciliation`/`reconciled_artifacts` 消费者。

## 测试纪律与边界

- 上述新义务最长为浏览器详情用例 `1945.031 ms`；对账最长 CLI 用例 `257.2762 ms`，均显著低于 10.000 s。Node 文件总时长和 PowerShell wall 分别记录，未用 suite 总量掩盖单例。
- 可达调用路径没有按需构建：对账测试只 import 生产模块、在临时目录写合成 dist、用预编译 `auto.exe install catalog` 作对照；浏览器测试只读取环境指定的 dist、启动 Node HTTP server 和已安装 Playwright，不调用 `prepare-browser-site.mjs`、A2Vue、Vite、pnpm、Cargo 或 rustc。缺少 dist/AutoUI 根时报具名准备失败；唯一生成站点测试夹具的入口是树外显式 `prepare-browser-site.mjs`。本轮没有重跑该 prep 或正式 V-05 构建（并发占用见上）；V-03 使用已有 dist，绑定它的是本轮重算的报告/输入哈希、fixture-info 和实际通过的浏览器输出。

## 冻结规范增量与文档核对

- **SD-01**（[`docs/specs/web-catalog.md`](../specs/web-catalog.md) 路由与页面）：多产品按 ID 稳定排序并只按产品计数、详情独立路由/刷新、默认选版、全部运行时声明、组合筛选及 URL/清空/返回恢复、键盘、390px 单列、转义、无发行记录的 `auto-store` 不公开，均与提交的 `.at`、浏览器脚本/CSS、构建和浏览器断言一致。每条详情引用 `/assets/pacs-package-<id>-<摘要>.js/.css`，共享资源在根 `/assets/`，编译 CSS 的字体相对 `/assets/` 为 `../fonts/…` 并落到 `dist/fonts/`；两份实际 dist 的引用文件均存在。
- **SD-02**（同文件信任锚点与对账）：16 字段完整集合双向核对、运行时按条目集合、与 CLI 一致的 semver、逐页绑定、stable/preview 字节、`auto-pacs-reconciliation/2` 报告的字段和计数、失败返回非零并保留旧目录、机器索引仍为 v1，均与实现/断言相符。`catalog/stable-candidate.json` 仍为 `schema: auto-pacs-index/1`（sequence 1，1 条制品，16 字段），`catalog/`、`docs/specs/software/official-release-index.md` 与 `scripts/publish-index.mjs` 未改；没有写入 legacy `specs.json`。
- [`docs/deployment.md`](../deployment.md#L7-L18) 的本地构建/逐页对账/失败保护说明、[`docs/design/official-artifact-distribution.md`](../design/official-artifact-distribution.md#L16) 的多应用扩展边界已随分支更新；没有把正式多包上线或部署写成已完成。路线 `004` 仍为 drafting、主检出 Plan 仍为 execution_done/待合入更新，这些是 merge 的进度登记，不是本分支的规范缺口。
- 改动文件没有硬编码工作树或临时工作树路径；代码/测试的路径来自 `repoRoot`、`import.meta.url`、环境变量或 `os.tmpdir()`。文档示例中的 `D:/autostack/plan-artifacts/plan-004/build` 属既有文档示例模式（基线为 plan-003 路径）。未发现无依据的新增声明或遗留的部署入口。

## 发现与残留限制

**阻断性 finding：无。** AC-01、AC-02、AC-03 都满足 r1 契约；没有需要 work 修复的 finding。

- **NB-1（非阻断，V-05 证据绑定限制）**：正式 V-05 构建没有在本轮重跑；记录里的 `build-official-final.log` 只显示分布路径和构建日志，没有打印实际解析的 AutoMan 可执行文件。本会话 PATH 默认 `auto` 指向较旧的 `D:/autostack/auto-man/target/debug/auto.exe`（SHA-256 `0C025E3F54B24837D02B81BCE651349AA0BD95B0CA412266C51D8313A1C31E2E`，`auto 0.1.0+v0.6-pre-1277-legacy-retire-71-ge70dca7-dirty`），不是上述 pinned AutoMan CLI 的 `deps/auto.exe`。V-01/V-02 的 CLI 对照和 V-03 的 `fixture-info.json` 明确使用 pinned `1939D703…` 工具；V-05 的既有 dist 已由本轮最终 HEAD 代码、默认正式锚点和官方输入独立对账并在 Edge 验证，报告和字节摘要与记录一致，因此这是工具身份记录限制，不是已观察到的验收行为失败。若要把 V-05 证据进一步绑定到 pinned AutoMan，可在空闲时用显式 `-AutoExe` 指向 pinned 工具重跑同一命令确认输出摘要；本轮因持久占用未执行。
- **NB-2（非阻断，集合比较的精度）**：运行时要求按每个条目的 `JSON.stringify` 文本排序比较，条目换序会被接受（永久用例已证明），但同一个要求对象只改变成员顺序（`{name,id}` 对 `{id,name}`）会被判为 `runtime_requirements` 不匹配（本轮辅助探针实际观察到）。当前正式候选和索引生成侧都固定 `id→name` 顺序，r1 的声明条目换序样本通过；如果未来由其他序列化器生成签名载荷，建议先规范化对象成员再比较。此为边界收紧，不阻塞当前验收。

## 待合入关闭门（仅 merge/归档）

1. **T-07 merge**：由 merge 角色在权威主检出合入分支的 `3296246`、`5818161` 及本 Review 文档；保持 `reviewed_commit` 为 `581816121c0a1782f4ed44a02bca8fcdb5fc322d`。
2. 合入时发布本文冻结的 SD-01/SD-02 规范与 deployment/design 变更，按 Plan §5.3 同步路线 `004` 进度和主检出 Plan/review receipt（本次审查按 lead 约束不改 Plan），然后归档并按工作树守卫规则清理；核实归档后的最终提交、Plan 计数与工作树为空。
3. 除上述 merge/archive 登记、发布和清理外，没有剩余的实现、测试或验收门；没有要求部署、正式上线或改动 006 的试点边界。
