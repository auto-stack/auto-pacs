# PLAN-008 交付报告 · AutoShell (`ash`) 0.5.2 正式发行

- **状态**: 已完成（已上线 `https://pacs.auto-lang.cn/`，seq 4）
- **发布时间**: 2026-12-26T12:43–12:47Z
- **产品标识**: `ash`（AutoShell，`delivery: "user-zip"`）
- **正式安装命令**: `auto install ash`

## 冻结来源与制品身份

- **源码仓库**: `https://github.com/auto-stack/auto-shell`
- **源码提交 (`source_commit`)**: `ca3371537ba5268bad018f6e09a81a66a7d8ff50`（`auto-shell` `PLAN-118`，版本 `0.5.2`）
- **GitHub Tag / Release**: [`v0.5.2`](https://github.com/auto-stack/auto-shell/releases/tag/v0.5.2)（Release ID `498402308`，`published_at: 2026-12-26T12:43:10Z`）
- **独立可执行文件**: `ash.exe`（`30,059,520` B，SHA-256 `2cf8cf75b389ad3305cd1064946d8048b74db257a42c6b718a335311a6c1b873`）
- **发行 ZIP 包**: `ash-0.5.2-windows-x86_64-ca3371537ba5.zip`
  - 大小：`11,569,077` B
  - SHA-256：`fb77c0dda1e17e1d6f7797b61c75f5d0fed7a753d8544ce7e64e09efc35e6eaa`
  - `.zip.sha256`: `65` B，内容与 ZIP SHA-256 一致
  - 包内条目：`payload/ash.exe`、`payload/resources/release-manifest.json`（`214` B）
  - 依赖声明：`runtime_requirements: []`（PE 动态导入表仅含标准 Windows 系统 DLL / UCRT / `VCRUNTIME140.dll`）

## 正式签名与官网上线身份

- **签名密钥 ID**: `official-20261223`（私钥未入库、未读取）
- **Stable 序列**: `3 → 4`（保留 `auto-scape@0.1.0`、`auto-edit@0.5.1`、`auto-explorer@0.1.0` 全部记录逐字段不变，唯一新增 `ash@0.5.2`）
- **Signed Stable Envelope**: `4,373` B，SHA-256 `31d9e8c741c38ef419158fb54672f3986749fa393a9398d0c31c220ec9220a78`
- **Signed Stable Payload SHA-256**: `2a65a3e9c9787f1c106c7d833e11537b21100d819fc8ae47ae903d9bc97e05ca`
- **Preview Snapshot**: `1,460` B，SHA-256 `64d2b4cda5b4c3536c7c80e82439daa0bdfba1c5de54f5fdd5819be81d8c4084`（字节未变）
- **官网 Active Release**: `3acb7fb8f24604baff5d65e38632650d50de8e5a5c014852c6a63c4aaf79c0c5`
- **对账报告 (`reconciliation.json`)**: `artifact_count: 4`, `product_count: 4`, `verified_files: 15`, SHA-256 `1220a900f0f397fcb209930896e7ca7dbf8baa5571b4a1529cb008196b430602`
- **详情页**: `https://pacs.auto-lang.cn/packages/ash/`

## 验证汇总

| 阶段 | 命令 / 场景 | 结果 | 证据目录 |
|---|---|---|---|
| T-01 冻结构建与烟测 | `auto-shell` `PLAN-118` + 隔离中文空格路径烟测 + PE 导入表 | **PASS**（424/821/42/3，`Plan 118 Reviewer: PASS`） | `plan-artifacts/plan-008/auto-pacs/t01` |
| T-02 A2R 组包校验 | `package-windows.ps1` + `-VerifyOnly` + 2 个篡改负例 | **PASS**（正例 exit 0，负例均具名 exit 1） | `plan-artifacts/plan-008/auto-pacs/t02` |
| T-03 四应用共存演练 | `test/ash-release.ps1 -Mode Local` | **PASS `262/262`** | `plan-artifacts/plan-008/auto-pacs/t03/evidence/local-2026-12-26T10-22-15-663Z-45936` |
| T-04 预演基线演练 | `test/ash-release.ps1 -Mode Baseline`（fixture seq 3→4） | **PASS `18/18`** | `plan-artifacts/plan-008/auto-pacs/t04/evidence/baseline-2026-12-26T10-22-14-692Z-49440` |
| T-05 预审与回归 | `Plan 008 Prep Reviewer` + 5 个 Node 测试文件 | **PASS**（`41/41`） | `plan-008` 提交 `65502a6` |
| T-06 GitHub Release | 推送 `main`/`v0.5.2` + 发布 Release + 匿名回读 | **PASS**（字节/摘要逐位一致） | `plan-artifacts/plan-008/auto-pacs/t06` |
| T-07 正式签发与上线 | `publish-index.mjs` + 官方 `Baseline` + `build/deploy-website.ps1` + `verify` | **PASS**（`18/18` + 4 资产 HTTPS 验签一致） | `plan-artifacts/plan-008/auto-pacs/t06` |
| T-08 公开端到端验收 | `test/ash-release.ps1 -Mode Published` + 5 个 Node 测试文件（seq 4） | **PASS `26/26`**, Node **`41/41`** | `plan-artifacts/plan-008/auto-pacs/t08/published/published-2026-12-26T12-45-52-170Z-18224` |

## 后续备注

- `auto-shell/packaging/scoop/ash.json` 仍指向 `0.5.1`，不在本次 `auto-pacs` 发行范围，后续可在 Scoop 维护时同步更新至 `v0.5.2`。
- 用户本机现有的 `D:\auto\bin\ash.exe` 未被自动覆盖；可随时通过 `auto install ash` 或重新本地安装切换。
