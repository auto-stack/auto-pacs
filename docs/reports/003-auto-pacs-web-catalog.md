# PLAN-003 交付报告：AutoPacs 官网页面与软件目录

- 交付日期：2026-12-23
- 状态：已合入、已上线、已归档（M1 闭合）
- 关联计划：[003-auto-pacs-web-catalog.md](../plans/archived/003-auto-pacs-web-catalog.md)
- 独立终审：[003-auto-pacs-web-catalog.md](../reviews/003-auto-pacs-web-catalog.md)（`pass`，0 阻塞项）
- 规范增量（SD-01）：[web-catalog.md](../specs/web-catalog.md)

## 合入提交

| 仓库 | 分支 | 基线 | 合入提交 | 变更规模 |
|---|---|---|---|---|
| `auto-pacs` | `main` | `0724649977a6e014c77dd29cca38c40c18249468` | `2b0a1c99f72cc68f5f13b06c5bedb8f8274fc73d` | 11 文件，+599/-112 |
| `auto-lang` | `master` | `d1f1e3f7e5f9352cacf480ecaecfb339cd41d502` | `a2b896c303893ff8df992d842e3f00afd3fcd43a` | 2 文件，+5/-4 |

## 生产部署与指纹

### AutoPacs 目录子域（`https://pacs.auto-lang.cn/`）

- 生效发行 ID：`1acb0f0af3547dcd158cbc706e75ed78fab177dabf7a8e3af0c3e900c8ad3c6b`
- 构建工具链 SHA-256：
  - `auto.exe`（A2Vue 构建）：`0c025e3f54b24837d02b81bce651349aa0bd95b0ca412266c51d8313a1c31e2e`
  - `auto-ui-tool.exe`：`3b63eeaca156948cd772c581750c369ff3216fb68a6c835c46598ec1d8a7df4b`
- 构建耗时：`71,767 ms`
- 绑定索引：
  - `key_id`：`official-20261223`
  - `channel`：`stable`，`sequence`：`1`，`expires_at`：`2027-01-22T06:30:00Z`
  - 信封 SHA-256：`01f873e7c8820de8b116b6adc8fa170759f255eaf34eeee3b17b0712792fdfd4`
  - 载荷 SHA-256：`24cc4b95cb40fa44b91a9a692532cf705f355fc6bd4ea4d0375c9e14b33f3495`
  - 历史预览快照 SHA-256（只读保留）：`64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`
  - AutoScape `0.1.0` ZIP：`55,808,897` 字节，SHA-256 `6cf4b884065cadc5914fb1fae8d1d9fe67866936af72e1da36471eb01c08033e`

### Auto Language 主站导航（`https://auto-lang.cn/`）

- 生效发行：`20261223-a2b896c303`
- 归档 SHA-256：`6045e9886922aea13c8e257ad242c7a424e4d2bcca7c41cbb24cabff5f7e1dfc`
- 保留策略：`clean_url_aliases: 1208`，`preserved_cached_assets: 4132`
- 回滚备份：`/home/visus/auto-website-backup-20261223-a2b896c303`
- 入口：`AutoPacs`（EN）/ `软件目录`（ZH）→ `https://pacs.auto-lang.cn/`，桌面导航断点统一为 `1280px`

## 验证结果汇总

- **对账与验签单测（V-02）**：`node --test test/index-signature.test.mjs test/website-reconciliation.test.mjs` → **6/6 pass**（`249.4437 ms`，最长单测 `11.5346 ms`）。
- **目录浏览器核验（V-01）**：Edge `159.0.4402.72` 本地与线上均通过 `desktop`、`search`、`empty`、`detail`、`mobile`（390px 单列无溢出）、键盘进详情、刷新保活、`Copy install command`（`"auto install auto-scape"`）、`Copy SHA-256`、`errors: []`。
- **主站导航与回归（V-03）**：
  - `vitepress build` 成功（`274.44s`，`NODE_OPTIONS='--max-old-space-size=8192'`）。
  - `verify-main-to-pacs.mjs` 本地与线上均通过 12/12 视口/语言检查，线上点击 `AutoPacs` → `https://pacs.auto-lang.cn/` → `/packages/auto-scape/` → 复制 `"auto install auto-scape"` 全链路通过（`errors: []`）。
  - `site-ui.spec.ts`（Edge）：全部 19 项导航、键盘、视口溢出及 `/`/`/zh/`/`/v05/`/`/apps` 控制台清洁测试通过（`1.2m`）。
  - 线上 HTTP 探测：`https://auto-lang.cn/`、`/zh/`、`/os`、`/apps`、`/docs/` 及 `https://pacs.auto-lang.cn/v1/preview/index.json` 全部 `200`。
- **干净环境真实 CLI（V-03）**：
  - `auto-man/core/target/debug/auto.exe`（自 `master` `ab21959` 构建，SHA-256 `262d2d80c7815cc179372f137f849168b374f39cf31244c8449545d3d6e3a9cd`）。
  - 隔离 profile + `catalog/stable-trust.json` + 受限 `PATH=C:\Windows\System32;C:\Windows` + `AUTO_PACS_PREVIEW` 未设置：`auto install auto-scape --yes` `11,097 ms` 退出 `0`（AutoGet 4 分块下载、ZIP 已清理）；`auto install inventory` 退出 `0` 并回读 `auto-scape 0.1.0`；`bin\auto-scape.exe`（`233,472` 字节）`--version` 打印 `auto-scape 0.1.0 (0169b30b94449973f45ba6716faa3d22dee91273)` 并退出 `0`。
- **机器入口复验（V-03）**：`publish-index.mjs verify` 复验 `https://pacs.auto-lang.cn/v1/stable/index.json` 签名及 `55,808,897` 字节 Release ZIP 通过。
