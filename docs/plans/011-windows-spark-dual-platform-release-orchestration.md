---
plan_id: PLAN-011
status: planned
feature_name: Windows 端统一驱动 Spark(Linux) 与 Windows 双端齐发编排方案（SSH/SCP + Plan A）
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-26
plan_revision: 1
depends_on: [PLAN-005, PLAN-008, PLAN-010]
current_step: 0
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-011 · Windows 端统一驱动 Spark 与 Windows 双端齐发编排方案

## 0. 背景与核心目标

当前多平台发布已经具备方案 A 的中转与签发基础设施（[collect-release.mjs](../../scripts/collect-release.mjs) + [publish-from-release.ps1](../../scripts/publish-from-release.ps1) + [多平台发布标准指南](../guides/multi-platform-release-guide.md)），但实际操作时仍需要在 Spark（Linux/aarch64）与 Windows 两台机器之间手动切换终端：在 Spark 打包上传、再切回 Windows 打包签发。

**本计划的目标**：将 **Windows 签名机升级为唯一发布控制面**。只要某个应用在 Spark 与 Windows 两端完成了同一个里程碑、合入 `main`、打好标签 `vX.Y.Z` 并推送到 GitHub：

- **Spark 端无需人工登录或手动启停**，也无需配置 `gh` 登录态或任何签名私钥；
- 发布者只需在 **Windows 端执行一条命令**，即可自动完成：
  1. 通过 `SSH` 远程触发 Spark 在隔离工作树检出 `vX.Y.Z`、编译、打包与 `--self-check` 自检；
  2. 通过 `SCP` 将 Spark 产出的 `linux/aarch64` 冻结四件套拉回 Windows 暂存区并二次核验 SHA-256；
  3. 在 Windows 本地隔离工作树编译、打包并自检 `windows/x86_64` 四件套；
  4. 由 Windows 统一执行 `gh release create/upload` 将**双端 8 个附件一次性上传**至同一个 GitHub Release；
  5. 立即串联调用 [publish-from-release.ps1](../../scripts/publish-from-release.ps1)，通过 GitHub Release 回读校验全部 ZIP、使用 `official-20261223` 私钥签发下一序号 `index.json`、构建并原子部署 `https://pacs.auto-lang.cn/`。

---

## 1. 总体架构与信任边界

```text
                       ┌──────────────────────────────────────────────────────────┐
                       │          Windows 发布控制面（唯一持私钥与 gh 凭据）         │
                       │   pwsh scripts/release-dual-platform.ps1                 │
                       │        -Product auto-todo -Tag v2.1.1 -Deploy            │
                       └───────────┬──────────────────────┬───────────────────────┘
                                   │ (1) SSH 远程构建自检  │ (3) 本地隔离构建自检
                                   │ (2) SCP 拉回四件套    │
                                   ▼                      ▼
                    ┌──────────────────────────┐  ┌──────────────────────────┐
                    │   Spark (Linux/aarch64)  │  │  Windows (x86_64 本地)    │
                    │  · 隔离 worktree @ tag   │  │  · 隔离 worktree @ tag   │
                    │  · 无私钥 / 无 gh token  │  │  · 本地 pacs-packager    │
                    │  · 编译 + 打包 + 自检     │  │  · 编译 + 打包 + 自检     │
                    └─────────────┬────────────┘  └────────────┬─────────────┘
                                  │  SCP 4 件套                 │  本地 4 件套
                                  └──────────────┬─────────────┘
                                                 ▼
                       ┌──────────────────────────────────────────────────────────┐
                       │   Windows 暂存目录 D:\autostack\release-staging\<id>\<tag>│
                       │     ├─ linux-aarch64\  (*.zip / .sha256 / .filemap / .artifact.json)
                       │     ├─ windows-x86_64\ (*.zip / .sha256 / .filemap / .artifact.json)
                       │     └─ release-receipt.json                              │
                       └─────────────────────────┬────────────────────────────────┘
                                                 │ (4) gh release upload (双端 8 附件)
                                                 ▼
                       ┌──────────────────────────────────────────────────────────┐
                       │         GitHub Release (auto-stack/<repo>@<tag>)         │
                       └─────────────────────────┬────────────────────────────────┘
                                                 │ (5) publish-from-release.ps1
                                                 │     collect-release -> publish-index (Ed25519)
                                                 │     -> build-website -> deploy-website -> verify
                                                 ▼
                       ┌──────────────────────────────────────────────────────────┐
                       │          https://pacs.auto-lang.cn/ (双端同步上线)        │
                       └──────────────────────────────────────────────────────────┘
```

### 信任边界（零妥协）
1. **私钥只留 Windows**：`D:\autostack\keys\official-20261223.pem` 永不离开 Windows，Spark 上零密钥。
2. **GitHub Release 仍为唯一正式分发源**：SCP 拉回 Windows 只是为了由 Windows 统一做 `gh release upload`（省去 Spark 配 GitHub token 与切换终端）；随后的 `publish-index.mjs` 依然会**直接从 GitHub Release 匿名下载并复核双端 ZIP 字节与哈希**，不信任本地缓存。
3. **严禁污染开发者活动工作区**：无论 Windows 还是 Spark，发布构建一律在独立 `git worktree`（`--detach refs/tags/<tag>`）执行，绝不改动日常开发仓的分支、暂存区或未提交修改。
4. **双端提交号强一致**：阶段 0 同时校验 `origin` 远端标签、Windows 检出与 Spark 检出指向**同一个 40 位小写 commit SHA**，任一不一致立即中止。

---

## 2. 双端标准目录与环境配置规范

### 2.1 Windows 控制机目录规范（`D:\autostack\`）

| 路径 | 用途 | 权限 / Git 约束 |
|---|---|---|
| `D:\autostack\keys\official-20261223.pem` | 生产 Ed25519 签名私钥 | 仅当前发布用户 `(R,W)`，严禁入 Git |
| `D:\autostack\auto-pacs\` | AutoPacs 主控仓（含本方案编排脚本与目录） | 正常 Git 仓库 |
| `D:\autostack\plan-artifacts\payload-prep\` | 预编译 A2R 工具（`pacs-packager.exe`、`pacs-indexer.exe`） | 仓外持久目录，避免每次重编 |
| `D:\autostack\release-staging\<product>\<tag>\` | 每次发布的隔离暂存目录（按平台分子目录） | 仓外目录，保留 `release-receipt.json` 供审计 |
| `D:\autostack\release-worktrees\<product>-<tag>\` | Windows 端临时构建 `git worktree` | 发布完成或失败后自动清理 |
| `D:\autostack\release-host-config.json` | 本机发布环境配置（Spark SSH 别名、路径映射） | 仓外本地配置文件，不入 Git |

**推荐的 `D:\autostack\release-host-config.json` 模板**：
```json
{
  "spark_ssh_host": "spark",
  "spark_autostack_root": "/home/zpm/autostack",
  "spark_prep_dir": "/home/zpm/autostack/plan-artifacts/payload-prep",
  "spark_release_out_root": "/home/zpm/autostack/release-out",
  "windows_autostack_root": "D:/autostack",
  "windows_prep_dir": "D:/autostack/plan-artifacts/payload-prep",
  "windows_staging_root": "D:/autostack/release-staging",
  "windows_worktree_root": "D:/autostack/release-worktrees",
  "key_id": "official-20261223",
  "private_key_path": "D:/autostack/keys/official-20261223.pem",
  "public_key_path": "D:/autostack/auto-pacs/catalog/official-public-key.pem",
  "default_platforms": ["linux-aarch64", "windows-x86_64"]
}
```

### 2.2 Windows 端 SSH 免密与工具前置

1. **配置 `%USERPROFILE%\.ssh\config`**（一次性配置，确保非交互 `BatchMode=yes` 可直连 Spark）：
   ```sshconfig
   Host spark
       HostName <Spark局域网IP或主机名>
       User zpm
       IdentityFile ~/.ssh/id_ed25519
       IdentitiesOnly yes
       BatchMode yes
       ServerAliveInterval 30
       ConnectTimeout 10
   ```
2. **连通性自检**（Windows PowerShell）：
   ```powershell
   ssh spark "uname -a && whoami"
   gh auth status
   ```
3. **工具链要求**：Windows 端已安装 `pwsh`、`git`、`node`/`bun`、`cargo`/`rustc`、`pnpm`、`gh` CLI、以及构建好的 `auto-ui-tool.exe` 与 `payload-prep`。

### 2.3 Spark（Linux/aarch64）构建机目录规范（`/home/zpm/autostack/`）

| 路径 | 用途 | 说明 |
|---|---|---|
| `/home/zpm/autostack/auto-pacs/` | 包含标准远端构建入口 `scripts/spark-build-release.sh` | 每次远程构建前自动 `git fetch` 同步或指定路径 |
| `/home/zpm/autostack/plan-artifacts/payload-prep/` | 常驻预编译 Linux A2R 工具（`pacs-packager`、`pacs-indexer`） | 缺失时由远端脚本自动调用 `prepare-payload-tools.mjs` 一次性生成 |
| `/home/zpm/autostack/release-work/<product>-<tag>/` | 临时只读分离工作树（`git worktree add --detach`） | 绝不触碰 `/home/zpm/autostack/<product>` 主检出；构建后自动 `worktree remove` |
| `/home/zpm/autostack/release-out/<product>/<tag>/linux-aarch64/` | 冻结产物输出目录（供 Windows SCP 拉取） | 恰含四件套 + `manifest-summary.json` |

> **关键工程细节（非交互 SSH 的 `PATH`）**：通过 `ssh spark "..."` 执行远程命令时，Linux 默认**不加载** `~/.bashrc` 中的交互式 `PATH`（导致找不到 `~/.cargo/bin`、`~/.bun/bin`、`pnpm`）。因此远端入口脚本 `spark-build-release.sh` 首行必须显式补齐 `PATH`（`$HOME/.cargo/bin:$HOME/.bun/bin:/home/zpm/autostack/plan-artifacts/plan-041/toolbin:$PATH`）并校验必需工具存在，缺失即具名报错退出。

---

## 3. 通用应用构建契约（所有 Auto 应用即插即用）

为了让后续任意应用（`auto-todo`、`auto-store`、`auto-explorer`、`auto-edit`、`auto-calendar` 等）接入这套双端齐发编排无需改控制脚本，各产品仓只需遵守统一的轻量契约：

1. **元数据**：仓根 `pac.at` 包含 `pacs { id, title, repository, delivery: "user-zip", release_notes, keywords }`；
2. **统一构建打包入口**（二选一）：
   - **默认通用入口**：产品仓提供 `scripts/package-portable.mjs`（如 `auto-todo/scripts/package-portable.mjs`），并且可选提供 `scripts/build-portable-inputs.mjs`（负责编译 `launcher`、`auto-ui-tool gen-vue`、`vite build` 与后端 release 编译）；
   - **或平台钩子**：提供 `scripts/build-release.sh`（Linux）与 `scripts/build-release.ps1`（Windows），接受统一参数 `--tag <tag> --commit <sha40> --output-dir <dir> --packager <exe>`；
3. **统一输出四件套**（输出至 `--output-dir`，文件名严格一致）：
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip`
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip.sha256`
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip.filemap.json`
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip.artifact.json`
4. **统一解包自检契约**：解压 `.zip` 到干净临时目录后，执行入口 `./payload/<id> --self-check`（Windows 为 `.\payload\<id>.exe --self-check`）返回退出码 `0`。

---

## 4. 一条命令双端齐发执行流程（`scripts/release-dual-platform.ps1`）

未来在 Windows 控制机上发布任意应用的新版，命令固定为：

```powershell
# 1. 先做全流程干跑（实际跑完双端编译、打包、SCP 传输与自检，但不上传 Release、不签发部署）
pwsh -NoProfile -File scripts/release-dual-platform.ps1 `
  -Product auto-todo -Tag v2.1.1 -DryRun

# 2. 确认双端自检与哈希一致后，一条命令双端齐发上线
pwsh -NoProfile -File scripts/release-dual-platform.ps1 `
  -Product auto-todo -Tag v2.1.1 -Deploy
```

### 内部 7 阶段执行顺序

| 阶段 | 执行位置 | 动作与门禁 |
|---|---|---|
| **Phase 0 · 前置门禁** | Windows | 读取 `release-host-config.json` 与 `approved-repositories.json`；校验 `gh auth status`、私钥文件权限、`ssh spark true`；向 `origin` 与两台机器分别核对 tag `<tag>` 对应的 **40 位 commit SHA 完全一致**；检查暂存目录与目标平台清单。 |
| **Phase 1 · 远程 Spark 构建** | Spark (via SSH) | Windows 通过 `ssh spark` 调用 `spark-build-release.sh`：在 `/home/zpm/autostack/release-work/<product>-<tag>` 建分离 worktree → 编译 release 启动器/后端/前端 → 调用 `package-portable.mjs`（含 `--verify-only`）→ 解包至 `/tmp` 执行 `--self-check` → 清理 worktree 与 `/tmp`，仅保留冻结四件套在 `release-out`。 |
| **Phase 2 · SCP 拉回与核验** | Windows ← Spark | Windows 执行 `scp` 将 Spark 的 4 个文件拉入 `D:\autostack\release-staging\<product>\<tag>\linux-aarch64\`；在 Windows 本地用 `Get-FileHash -Algorithm SHA256` 核对 `.zip` 与 `.zip.sha256` 及 `.zip.artifact.json` 三方完全一致，防止传输截断。 |
| **Phase 3 · 本地 Windows 构建** | Windows | 在 `D:\autostack\release-worktrees\<product>-<tag>` 建分离 worktree（同一 40 位 SHA）→ 编译 Windows release 启动器/后端/前端 → 调用 `package-portable.mjs --os windows --arch x86_64`（含 `--verify-only`）→ 解包至临时目录执行 `<id>.exe --self-check` → 落盘 `windows-x86_64\` 四件套并清理 worktree。 |
| **Phase 4 · 统一上传 GitHub Release** | Windows → GitHub | `gh release view <tag>` 不存在则自动 `gh release create`；随后执行单次 `gh release upload <tag>` 同时上传 `linux-aarch64\` 4 件套与 `windows-x86_64\` 4 件套（共 8 个附件，`-DryRun` 模式跳过本阶段及之后）。 |
| **Phase 5 · Plan A 统一签发与上线** | Windows → Server | 直接调用既有的 [publish-from-release.ps1](../../scripts/publish-from-release.ps1)（`-Product <id> -Tag <tag> -UpdateCatalogCandidate -Deploy`）：`collect-release.mjs` 从 GitHub Release 汇总双平台 → `publish-index.mjs publish` 匿名回读校验双端 ZIP 并用 `official-20261223` 签发 `sequence + 1` → `build-website.ps1` → `deploy-website.ps1` 原子切站。 |
| **Phase 6 · 公开回读与收据归档** | Windows | `publish-index.mjs verify` 公开验签；输出 `release-receipt.json`（记录双端 SHA-256、字节数、Commit SHA、新序号、构建耗时）；提示提交更新后的 `catalog/stable-candidate.json`。 |

### 断点续跑与灵活开关
- `-Platforms linux-aarch64,windows-x86_64`：默认双端齐发；如某次只需先发单端或补传第三平台（如未来接入 `linux-x86_64` 构建机），直接指定子集即可。
- `-SkipSparkBuild` / `-SkipWindowsBuild`：若某端已在暂存区产出且校验通过，网络波动重跑时可跳过已成功的构建阶段。
- `-DryRun`：跑完 Phase 0–3（真实编译、打包、SCP 拉回、双端 `--self-check` 与本地校验），不触碰 GitHub Release、不签发、不部署。
- `-KeepWorktrees`：排障时保留临时 worktree 现场。

---

## 5. 分步实施清单（T-01 ～ T-06）

| 任务 | 负责位置 | 交付物与验收标准 |
|---|---|---|
| **T-01** | `auto-pacs` | 新增配置示例 `docs/guides/release-host-config.example.json` 与远端构建脚本 `scripts/spark-build-release.sh`（显式 `PATH`、分离 worktree、自动复用/准备 `payload-prep`、解包 `--self-check`、失败清理）。 |
| **T-02** | `auto-pacs` | 新增 Windows 主控脚本 `scripts/release-dual-platform.ps1`，串联 Phase 0–6（SSH 调 Spark、SCP 拉回与本地 SHA-256 核验、本地 Windows 隔离构建与自检、`gh release upload`、调用 `publish-from-release.ps1`）。 |
| **T-03** | `auto-todo` | 新增 `scripts/build-portable-inputs.mjs`（跨 Linux/Windows 一键编译 `launcher`、`gen-vue`、`vite build` 与 `rust-workspace` release 后端），让 `spark-build-release.sh` 与 `release-dual-platform.ps1` 零定制直调。 |
| **T-04** | `auto-pacs` | 编写自动化单元测试 `test/dual-platform-orchestration.test.mjs`（验证参数校验、commit SHA 一致性拒止、SCP 后 SHA-256 截断检测、`spark-build-release.sh` 参数与隔离 worktree 行为）。 |
| **T-05** | Windows + Spark | 在 Windows 机完成 `%USERPROFILE%\.ssh\config` 与 `D:\autostack\release-host-config.json` 配置，以 **`auto-todo` v2.1.1** 执行一次 `-DryRun` 演练，实测 Windows 一条命令拉起 Spark 编译并 SCP 回传 + Windows 本地编译双端 `--self-check` 均通过。 |
| **T-06** | Windows + Spark | 正式执行 `-Deploy` 完成 `auto-todo v2.1.1` 双端齐发上线，在 Spark 与 Windows 两端分别执行 `auto install auto-todo && auto-todo --self-check` 公开安装验收，并归档本计划与 [PLAN-010](010-auto-todo-release.md)。 |

---

## 6. 未来扩展性（增加第 3/4 个平台零重构）

当未来需要同步发布 `linux/x86_64`（例如另一台 x86 Linux 构建机或云端 Runner）或 `macos/arm64` 时：
- 只需在 `release-host-config.json` 中增加对应 SSH 节点映射（如 `"linux_x86_64_ssh_host": "x64-builder"`），在 Phase 1 按 `platforms` 列表并发或顺序调用同一个远端构建协议并 SCP 拉回即可；
- Phase 4（GitHub Release）与 Phase 5（`collect-release.mjs` + `publish-from-release.ps1`）**一行代码都不用改**，天然支持任意数量平台共存。
