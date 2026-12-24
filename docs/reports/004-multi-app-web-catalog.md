# PLAN-004 交付报告：AutoPacs 多应用官网与逐包对账

- 交付日期：2026-12-24
- 状态：已合入并归档（代码、规范与文档交付；交付当时未部署；后续多应用正式上线与 AutoEdit 试点已由 [006](../plans/archived/006-auto-edit-pilot.md) 完成，见 [006 交付报告](006-auto-edit-pilot.md)）
- 关联计划：[004 多应用官网](../plans/archived/004-multi-app-web-catalog.md)
- 独立终审：[004 多应用官网与逐包对账 · 独立终审](../reviews/004-multi-app-web-catalog.md)（`review_scope: final`，`pass`，0 阻断 finding）
- 规范增量：SD-01、SD-02 → [网页目录规范](../specs/web-catalog.md)
- 相关设计：[多应用发行](../design/official-artifact-distribution.md#multi-app)；路线：[第一阶段](../roadmaps/auto-pacs-roadmap.md#phase-1)；本地构建：[部署](../deployment.md)

## 合入与提交

| 仓库 / 分支 | 基线 | 合入 | 说明 |
|---|---|---|---|
| `auto-pacs` `codex/plan-004-multi-app-web-catalog` → `main` | `16a228d31f2a856a1b8ffcb44f53e70f17ba454d`（工作树基线）；合入前 main `3b3401a` | `b7977de4cdc67a85d61b1017c503c2057c427216`，`main` **fast-forward** | 工作树交付提交：`70e2947`（原 `3296246`）、`e910d95`（原 `5818161`）、`b7977de`（原 `872d61f`）。`git range-diff` 逐条为 `=`，生产代码/测试树在 rebase 前后不变；仅主检出的 `docs/plans/004…` 随主线前进。 |

`reviewed_commit` 固定为 `581816121c0a1782f4ed44a02bca8fcdb5fc322d`；经 rebase 后等价实现提交为 `e910d95`，其中代码与测试内容不变。合入后的归档、路线/设计进度与本报告为同一 docs-only 收尾提交。冻结的 `docs/plans/004-multi-app-web-catalog.md` 已用 `git mv` 移至 `docs/plans/archived/`，所有入站相对链接同步调整。

## 交付范围

- **完整集合对账与默认选版**（`scripts/prepare-website.mjs`）：Ed25519 验签；payload 与 candidate 的 schema/channel/sequence/UTC expiry 校验；按 `(id, version, os, arch)` 建完整集合，拒绝空/重复/缺项/多项/无效 ID 或版本/不支持目标；16 个字段逐项匹配（`runtime_requirements` 按条目集合匹配）；按与 AutoMan CLI 相同的 `semver::Version` 总排序（含预发布、构建元数据）按产品 ID 选择默认制品；产品按 ID 排序，历史版本全部保留在对账集合与报告的 `reconciled_artifacts` 中。首页/详情数据不读取登记表 `catalog/products.json`。
- **多产品页面与交互**（`website/src/front/app.at`、`website/browser/catalog.js`、`catalog.css`）：模板由核对结果生成所有产品行；逐行按名称、摘要、ID、平台组合过滤，更新可见数量、单复数、无结果与 URL 查询参数；保留 Esc/清除/返回恢复、键盘进入、移动端单列、命令与 SHA-256 复制及失败回退选区。运行时显示全部声明名称（0 项显示 `No additional runtime requirements declared.`）。产品文字经 `.at` 转义，由 A2Vue 按 HTML 语境输出；不注入原始 HTML。
- **逐产品构建与逐页汇编**（`scripts/build-website.ps1`、`scripts/finalize-website.mjs`）：每个产品独立生成 A2Vue 输入并构建，汇编器写 `packages/<id>/index.html`、页专属 `assets/pacs-package-<id>-<hash>.js/.css` 与共享 `/assets/pacs-site-*.js/.css`、`/fonts/`；详情页 `data-pacs-page="detail"`、`data-pacs-package-id="<id>"` 与专属 bundle 标记绑定唯一 ID、标题和记录。逐页核对首页行标记/链接/详情目录一一对应、每页的 bundle 唯一性与身份 marker、标题/摘要/版本/目标/命令/下载与 Release/源码链接/SHA-256/运行时、stable 逐字节等于输入、preview 逐字节保留。
- **报告与失败隔离**：`reconciliation.json` 升至 `auto-pacs-reconciliation/2`（机器索引仍为 v1），报告 `artifact_count` 与 `product_count` 分开、包含全部 reconciled artifact 身份及每个默认详情的 id/title/version/target/source_commit/install_command/url/release_url/repository_url/bytes/sha256/detail_path/runtime_requirements；传入 preview 时含 `preview_envelope_sha256`。`composeWebsite` 在隔离 staging 中生成，只在对账通过后写报告并原子换入；失败清理 staging、不产通过报告并保留已有可用 dist。构建失败返回非零。
- **文档与测试**：`docs/specs/web-catalog.md` 的 SD-01/SD-02、`docs/deployment.md` 的本地构建/对账说明、设计的交付边界与路线 004 进度同步；新增 `test/website-browser.test.mjs`、`test/support/website-catalog-fixture.mjs`、`test/support/prepare-browser-site.mjs`、`test/support/tooling.mjs`，扩展 `test/website-reconciliation.test.mjs`。
- **已收束的边界**：未部署、未修改正式候选/签名密钥/主站；未生成真实 `auto-store` 页面；多应用正式上线与 006 的真实 AutoEdit 试点留在 006。

## 实际验证（工作阶段最终运行）

| 命令 / 范围 | 结果与计数 | 准备/构建 | 发现 | 测试执行 | 清理 | 总 wall time |
|---|---|---|---|---|---|---|
| `node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs`（Node v25.2.1，worktree `e910d95` 等价内容） | **12/12 pass**；0 fail/skip/cancel；12 executed（含 2 个既有签名向量、10 个新增/重写对账用例），0 excluded | 0 s（无构建，只 import 模块 + 短时 spawned CLI） | Node runner 内部；未单列测量 | Node `duration_ms 459.9258`（单案见下表） | 用例内临时目录 `rm`；未单列测量 | `601 ms` |
| `PACS_BROWSER_DIST=<六包 dist> node --test test/website-browser.test.mjs` | **6/6 pass**；0 fail/skip/cancel；6 executed，0 excluded | 独立准备阶段 `61.2 s`（六包 A2Vue 构建，不在用例内）；测试体内 0 构建 | Node runner 内部；未单列测量 | Node `duration_ms 4751.7402`（单案见下表） | 每 case 关闭 context/page；server/browser 在 after 关闭；未单列测量 | `4906 ms` |
| `node test/support/prepare-browser-site.mjs --out D:/autostack/plan-artifacts/plan-004/browser-site`（显式 pre-test build） | exit 0；6 产品/11 制品，`reconciliation.json` SHA-256 `6D6FCC82…`；`artifact_count 11`、`product_count 6`、`verified_files 21` | 本次成功 `61.2 s`（另记两次前置失败 `0.1 s`/`77.7 s`：工具根定位与 AutoUI 双重转义，均已在交付中修复） | 不适用 | 构建/对账步骤 | 1 次成功 | `61.2 s` |
| V-05 正常入口 `pwsh -NoProfile -File scripts/build-website.ps1 -ArtifactRoot D:/autostack/plan-artifacts/plan-004/build-official-final -IndexFile D:/autostack/plan-artifacts/plan-004/stable-20261224.json -PreviewIndexFile D:/autostack/plan-artifacts/plan-004/preview-20261224.json` | exit 0；1 产品/1 制品；report SHA-256 `AC498D6D…`；stable/preview 逐字节保留；无部署 | 该命令 `11.7 s`（含 prepare → A2Vue build → finalize） | 不适用 | 独立 `reconcileRenderedDist` + Edge 首页/详情/刷新/390px 复核 | 不适用 | `11.7 s` 构建；独立复核见下 |

**准备/构建等待说明**：夹具准备前另一代理的 `edit-036` / `auto-explorer` / `auto-lookup` AutoUI 测试与 `cargo`/`rustc` 持续活跃；按占用规则记录并等待约 10 分钟后，本次单分支准备构建在 `14:56:04` 成功（等待发生在用例耗时之外；日志 `browser-site-occupancy-wait.log`）。复审独立的 scoped 重跑也因并发占用先作等待采样，复用已按哈希绑定的六包 dist，不启动重型 build。

### 新增用例耗时（全部 ≤ 10.000 s）

| 新用例（`node --test` 名称） | 行为 / oracle | 实际 elapsed | 结果 |
|---|---|---|---|
| valid signed single official snapshot yields one product and escaped multi-row markup | 正式单包仅 1 产品；单行/详情标记、命令、链接、摘要存在且无模板 token | 3.2141 ms | pass |
| V-01 selects the same IDs and default versions as AutoMan CLI for 1, 2, 5, and 6 products | 1/2/5/6 产品 11 制品集合的 ID、默认版本、标题摘要、目标与真实 CLI `install catalog` 对照 | 179.1167 ms | pass |
| V-01 official single-product snapshot still yields exactly AutoScape in the CLI catalog | 官方单包快照仅出 AutoScape 0.1.0 | 43.6715 ms | pass |
| V-01 semver ordering follows Rust semver including prerelease and build metadata | 数字、预发布、build metadata 的语义顺序与非法版本 | 0.3281 ms | pass |
| V-02 artifact and runtime_requirements reordering does not change reconciliation | 两侧数组乱序、runtime 条目换序仍匹配 | 0.8967 ms | pass |
| V-01 replaying the full six-product set exposes historical versions, ordering, runtime counts and escaping | 11 历史/默认制品、6 行、0–3 runtime、`<`/`&`/引号转义 | 1.4488 ms | pass |
| V-02 rejects missing, duplicate, historical-field, sequence, expiry, signature and target errors | 缺/多/重复/历史摘要/序号/到期/误签/不支持目标/坏 ID/坏版本/运行时错误；恢复正例通过 | 7.0762 ms | pass |
| V-04 per-page reconciliation reports artifact and product counts separately | v2 报告 artifact=11/product=6、身份列表、默认详情字段 | 19.2895 ms | pass |
| V-04 rejects swapped detail bindings, edited single-page links, missing details and replaced stable bytes | 交换两页 bundle、改单页 URL、删详情、改 stable 字节均指名失败 | 66.6367 ms | pass |
| V-04 compose preserves preview bytes and never overwrites a usable catalog after failure | preview 原样保留且哈希记录；失败时旧 dist 字节不变、无 staging、无通过报告 | 67.7941 ms | pass |
| V-03 desktop catalog lists all products, filters name/summary/id/platform and enters the second row | 6 行、计数、组合筛选/URL、清空、从第二行进入详情 | 715.7249 ms | pass |
| V-03 query escaping, no-result clear, keyboard entry and back restore filtering | 无结果状态、Esc、清除、返回恢复 `?q=`、键盘 Enter | 671.7829 ms | pass |
| V-03 all six detail routes load directly, refresh, and show their own mixed runtime data | 六详情 200、刷新保持、各字段/运行时与专属标记 | 1632.7659 ms | pass |
| V-03 copy install command and SHA-256, then keep selected text when clipboard access fails | 剪贴板实际文本、反馈状态、失败时选中 command/sha | 458.4668 ms | pass |
| V-03 390px layout is single-column without horizontal overflow and keeps the second row reachable | 390px 目录/详情单列、无溢出、第二行可达 | 567.5453 ms | pass |
| V-03 registry entries without release records have no catalog row or detail page | 登记但无记录的 `auto-store` 无行且详情 404 | 246.5586 ms | pass |

既有的两个 index-signature 向量用例本会话也通过：`1.8986 ms`、`0.6098 ms`（非新增义务）。

### 独立终审复跑（`plan004-reviewer`，fresh context）

- `node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs`：**12/12 pass**，Node `533.4042 ms`，wall `603 ms`，最长 `257.2762 ms`。
- `PACS_BROWSER_DIST=… node --test test/website-browser.test.mjs`：**6/6 pass**，Node `5687.6386 ms`，wall `5805.4 ms`，最长 `1945.031 ms`。
- 对实际官方 dist 用默认正式锚点独立重算 `reconcileRenderedDist`：1 产品/1 制品、报告相等，内部 `8.0711 ms`、wall `83.6 ms`；Edge `verify-official-v05.mjs`：`official_browser: pass`（rowCount 1、mobile columns 1/overflow 0、errors []，wall `6002.5 ms`）。
- 独立探针：缺 `sha256` 被字段化拒绝；测试钥签名索引配正式锚点被 `untrusted key_id` 拒绝；未修改样本通过。终审逐条确认 AC-01..AC-03，0 阻断 finding。

## 输入、工具与产物指纹

- 系统输入：`stable-20261224.json` 信封 SHA-256 `01F873E7C8820DE8B116B6ADC8FA170759F255EAF34EEEE3B17B0712792FDFD4`，payload `24CC4B95CB40FA44B91A9A692532CF705F355FC6BD4EA4D0375C9E14B33F3495`（sequence 1，`official-20261223`，expires `2027-01-22T06:30:00Z`）；`preview-20261224.json` SHA-256 `DD1048E0C57B8CA564BEBEE86E46E8F45DE98896A5BECA5BEECB2E124D23CCB1`。两者均按字节保留在构建产物。
- V-05 官方 dist（`.../build-official-final/auto-pacs-480fbf43-4396-4b16-8612-c69e8ae2a787/dist`）：`index.html` `4C45B1B4…`，`packages/auto-scape/index.html` `287373B9…`，`assets/pacs-package-auto-scape-8d8694720d40.js` 95,312 B，`assets/pacs-package-auto-scape-ffcdcafe8314.css` 11,724 B，`assets/pacs-site-c7a14a554395.{css,js}`，报告 `AC498D6D103ED59A6028344DDC75C9851B30CF52635CBDAEFF1A0CAF024E7859`。
- 六包夹具 dist（`.../browser-site/build/auto-pacs-ac2d403e-6b39-4385-8fd3-d9ad20dff8f7/dist`）：11 artifact / 6 product；报告 `6D6FCC82D536EDC2E2AC933E7714CC580A9380196D89F3AE1CA6404206048BCE`；`preview_envelope_sha256` `e91600d2d8cf7ad3f18ea37db53b519709ac21ed00a5f29de7de38e8f2a4723c`。每产品专属 `pacs-package-<id>-<hash>.js/.css` 与共享 `pacs-site-…` 文件均在下。
- 工具：Node `v25.2.1`；V-01/V-02 CLI 对照与夹具准备使用配置解析出的 `D:/autostack/auto-man/target/debug/deps/auto.exe`（`auto 0.1.0+v0.6-pre-1277-legacy-retire-87-gab21959-dirty`，SHA-256 `1939D70350C157E1A786E1B56347061DC2EAB056F1A01EB1B958799A8BE82582`）；AutoUI `auto-ui-tool.exe` SHA-256 `CB40A6D4B6237C8EFD2F090A2DB2421FF1C53ED021BE2C9EF2CEC8A95C559F18`；V-05 正常入口走 PATH 默认 `auto.exe`（`0C025E3F…`，旧 tag `…71-ge70dca7-dirty`），浏览器用 AutoUI 依赖的 Playwright 以 Edge channel 运行。
- 工作阶段证据（树外 `D:/autostack/plan-artifacts/plan-004/`）：`final-tests-reconciliation.log`、`final-tests-browser.log`、`build-official-final.log`、`verify-official-v05.out`、`browser-site/`、`evidence-20261224/`（9 张目录/详情/筛选/390px 截图）、`browser-site-occupancy-wait.log`。摘要、hash 与耗时已折入本报告和 Review；该 Plan 独有 scratch 在合入清理时按规则整体删除，不保留未决 hold。

## 残留限制（非阻断，随独立终审记录）

- **NB-1 V-05 工具身份记录**：正式 V-05 构建用 PATH 默认的旧 `auto.exe`（`0C025E3F…`）完成；构建日志未打印可执行路径。最终官方 dist 已由独立终审用最终源码、默认正式锚点与官方输入从磁盘重算并做 Edge 实读验证（报告/字节/路由一致），而 V-01/V-02 与夹具准备使用 pinned `1939D703…`。空闲时可用显式 `-AutoExe` 指向 pinned 工具重跑同一 V-05 命令以进一步绑定工具身份。
- **NB-2 runtime 对象成员顺序**：条目数组换序被接受并已有实现/用例证明；同一 runtime 对象仅改变成员顺序（`{name,id}` 与 `{id,name}`）尚未做规范化，当前 producer 固定 `id→name`，不影响 r1 验收。
- 本轮没有部署、未改正式候选/密钥、未宣称多应用已上线；这些属于 006 或后续维护。没有其它未关闭的实现、测试或验收门。

## 归档与清理

- 计划文档移至 [docs/plans/archived/004-multi-app-web-catalog.md](../plans/archived/004-multi-app-web-catalog.md)，frontmatter `status: archived`，`current_step: 7 / total_steps: 7`，T-01..T-07 全部勾选，§9 记录 work→review→merge 及其提交、时序与残留限制。
- 路线 004 行改为“已交付并归档（2026-12-24）”，设计链接指向归档路径，`005` 的 004 相对链接同步为 `archived/004…`；相关规范/deployment 与本报告同批发布。
- 移除前 `pwsh -NoProfile -File D:/autostack/wt-guard.ps1 D:/autostack/.wt/pacs-004/auto-pacs` 返回 `wt-guard: clean`（无 reparse point）；确认工作树提交均已落地后移除工作树、分支 `codex/plan-004-multi-app-web-catalog` 与空群组目录 `D:/autostack/.wt/pacs-004`。`D:/autostack/plan-artifacts/plan-004/` 删除 108,413 文件、13,616 目录、4,605 reparse junctions（仅链接本身、未跟随）共 1,562,884,859 字节；另删 3 个自建的 `plan-artifacts/auto-pacs/plan-004-download-*.json` 探针。无 holds；已更新 `.retention/policy.json`。无部署、无远端变更。
