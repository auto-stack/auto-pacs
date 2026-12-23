# PLAN-003 独立终审记录（T-04）

- 审查日期：2026-12-23
- 审查方式：独立 `research` subagent（`714139b1-6efc-46f8-95f7-525e357eea6e`），未改动任何文件
- 结论：**`pass`**（0 阻塞项，10 项非阻塞备注）
- 冻结提交：
  - `auto-pacs`（`codex/plan-003-web-catalog` → `main`）：`2b0a1c99f72cc68f5f13b06c5bedb8f8274fc73d`（基线 `0724649977a6e014c77dd29cca38c40c18249468`，11 文件，+599/-112）
  - `auto-lang`（`codex/plan-003-auto-pacs-link` → `master`）：`a2b896c303893ff8df992d842e3f00afd3fcd43a`（基线 `d1f1e3f7e5f9352cacf480ecaecfb339cd41d502`，2 文件，+5/-4）

## 验收与验证矩阵

| 项 | 结果 | 核验摘要 |
|---|---|---|
| AC-01 / V-01 | pass | AutoUI `.at` 经 A2Vue 编译静态目录与直接详情路由；`catalog.js`/`catalog.css` 实现查询参数同步、筛选、无结果重置、`#install` 定位及命令/校验值复制与回退选择。本地与线上 Edge Playwright（`159.0.4402.72`）均通过，并完成桌面/详情/移动端截图目视核对（零溢出、零 `pageerror`）。 |
| AC-02 / V-02 | pass | `scripts/prepare-website.mjs` 使用 `scripts/index-signature.mjs` 与 `catalog/{official-public-key.pem,stable-trust.json}` 完成 Ed25519 验签，校验 `schema`/`channel`/`sequence`/`expires_at`，并对 `catalog/stable-candidate.json` 逐字段核对全部 16 个制品字段。`scripts/finalize-website.mjs` 校验 `dist/v1/stable/index.json` 字节一致性与全部 10 项渲染标记并输出 `reconciliation.json`。`test/website-reconciliation.test.mjs` 与 `test/index-signature.test.mjs` 共 6/6 通过（`249.4437 ms`）。 |
| AC-03 / V-03 | pass | `auto-lang` 在 `NAV_TOP_LEAVES` 添加唯一顶栏入口 `AutoPacs` / `软件目录`（显式双语 `https://pacs.auto-lang.cn/`），并将桌面导航断点统一调整为 `1280px`（`padding: 0.4rem 0.55rem`）。12/12 视口/语言检查（`1440`/`1280` 桌面单行 + `1200`/`1024`/`390`/`360` 折叠菜单，EN/ZH，`aria-current === null`，零溢出）及线上点击跳转与命令复制全部通过。隔离 profile 与受限 `PATH` 下真实 CLI `auto install auto-scape --yes`（`11,097 ms`）、`auto install inventory`、`bin\auto-scape.exe --version` 均退出 `0`；部署后 `publish-index.mjs verify` 复验在线签名索引与 GitHub Release ZIP 通过，`/v1/preview/index.json` 保持 `200`。 |

## SD-01 核对

[docs/specs/web-catalog.md](../specs/web-catalog.md) 与实现、部署脚本及 Nginx 配置一致：16 项对账字段与 `RECONCILED_ARTIFACT_FIELDS` 一一对应，`/v1/` `Cache-Control: no-cache` 与 `scripts/server/install-nginx.sh` 一致，预检与预览快照保留逻辑与 `scripts/deploy-website.ps1` / `scripts/server/activate-site.sh` 一致，跨仓规范引用 `auto-man/docs/specs/software/install-provider.md` 可达。

## 专项检查

- `scripts/deploy-website.ps1` 仅对 `ssh` 增加 `-n` 与 `ServerAliveInterval=10`/`ServerAliveCountMax=2`，消除 Windows 非交互管道挂起，属正当加固。
- `scripts/server/activate-site.sh` 在 `set -euo pipefail` 下安全检查并保留既有 `v1/preview/index.json`。
- `auto-pacs` 全仓 `git grep` 无任何私钥；仅包含公开公钥与测试向量。
- 网页展示 `auto install auto-scape`（不含 `--yes`）符合交互式终端确认设计，自动化非交互验收使用 `--yes`。

## 非阻塞备注（NB）

1. `prepare-website.mjs` 当前直接将 `trust.key_id` 与 `catalog/official-public-key.pem` 配对，未交叉校验 `trust.public_key_b64` 与 PEM 字节（两者当前一致：`czxBoqFkc2vpwPUS85oTcTajwZrXr+inc9aLmCOKv8I=`）。
2. `docs/specs/web-catalog.md` 可后续补充说明 `reconciliation.json` 可选字段 `preview_envelope_sha256` 及 `catalog.js` 的 `#install` 滚动行为。
3. `UnifiedNavbar.vue` 仍会为外部链接调用 `isRouteActive`，其对全部以 `/` 开头的 VitePress 路由均安全返回 `false`（实测 `aria-current === null`）。
4. `prepare-website.mjs` 有意仅检查 `sequence >= 1` 与未过期 UTC `expires_at`（不锁死 `candidate.sequence`），便于同一制品记录重签轮换；实际值记入 `reconciliation.json`。
5. `reconcileRenderedDist` 按共享 SPA 打包体校验标记；`renderWebsiteApp` 当前面向单包与 ≥2 项运行时要求，后续多包阶段再泛化。
6. `website/preview.json` 作为历史指针继续保留在仓库中。
7. `activate-site.sh` 仅强制校验 `index.html` 与 `v1/stable/index.json`（保留回滚兼容），`deploy-website.ps1` 上传前强制校验全部 4 文件。
8. `finalize-website.mjs` 对只读历史 `previewIndexFile` 仅做非空 JSON 校验并记录 SHA-256，不验其历史预览签名。
9. `auto-lang` 主站 Playwright 基线中 3 项本地搜索等待超时及 `/playground` 缺失本地 3030 后端与本计划无关；全部 19 项导航/键盘/视口/控制台检查均通过。
10. 主检出计划状态与归档记录在合入阶段同步完成。
