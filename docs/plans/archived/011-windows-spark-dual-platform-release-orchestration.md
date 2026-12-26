---
plan_id: PLAN-011
status: archived
feature_name: Windows 端统一驱动 Spark(Linux) 与 Windows 双端齐发编排方案（SSH/SCP + Plan A）
author: [Antigravity]
created_at: 2026-12-26
updated_at: 2026-12-26
plan_revision: 2
depends_on: [PLAN-005, PLAN-008, PLAN-010]
current_step: 6
total_steps: 6
supersedes_spec_components: []
new_spec_components: []
touched_goals: []
---

# PLAN-011 · Windows 端统一驱动 Spark 与 Windows 双端齐发编排方案

## 0. 背景与核心目标

当前多平台发布已经具备方案 A 的中转与签发基础设施（[collect-release.mjs](../../../scripts/collect-release.mjs) + [publish-from-release.ps1](../../../scripts/publish-from-release.ps1) + [多平台发布标准指南](../../guides/multi-platform-release-guide.md)），但实际操作时仍需要在 Spark（Linux/aarch64）与 Windows 两台机器之间手动切换终端：在 Spark 打包上传、再切回 Windows 打包签发。

**本计划的目标**：将 **Windows 签名机升级为唯一发布控制面**。只要某个应用在 Spark 与 Windows 两端完成了同一个里程碑、合入 `main`、打好标签 `vX.Y.Z` 并推送到 GitHub：

- **Spark 端无需人工登录或手动启停**，也无需配置 `gh` 登录态或任何签名私钥；
- 发布者只需在 **Windows 端执行一条命令**，即可自动完成：
  1. 通过 `SSH` 远程触发 Spark 在隔离工作树检出 `vX.Y.Z`、编译、打包与 `--self-check` 自检；
  2. 通过 `SCP` 将 Spark 产出的 `linux/aarch64` 冻结四件套拉回 Windows 暂存区并二次核验 SHA-256；
  3. 在 Windows 本地隔离工作树编译、打包并自检 `windows/x86_64` 四件套；
  4. 由 Windows 统一执行 `gh release create/upload` 将**双端 8 个附件一次性上传**至同一个 GitHub Release；
  5. 立即串联调用 [publish-from-release.ps1](../../../scripts/publish-from-release.ps1)，通过 GitHub Release 回读校验全部 ZIP、使用 `official-20261223` 私钥签发下一序号 `index.json`、构建并原子部署 `https://pacs.auto-lang.cn/`。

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
| **Phase 5 · Plan A 统一签发与上线** | Windows → Server | 直接调用既有的 [publish-from-release.ps1](../../../scripts/publish-from-release.ps1)（`-Product <id> -Tag <tag> -UpdateCatalogCandidate -Deploy`）：`collect-release.mjs` 从 GitHub Release 汇总双平台 → `publish-index.mjs publish` 匿名回读校验双端 ZIP 并用 `official-20261223` 签发 `sequence + 1` → `build-website.ps1` → `deploy-website.ps1` 原子切站。 |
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

---

## 7. 执行进度记录（2026-12-26）

### 7.1 工作树与提交身份
- `auto-pacs`：`D:/autostack/.wt/pacs-011/auto-pacs`（分支 `plan-011`，基线 `513170a`，提交 `540c8b797a94b2ae8cd4cbfedc5e24aac96c516d`）
- `auto-todo`：`D:/autostack/.wt/pacs-011/auto-todo`（分支 `plan-011`，基线 `94e1069`，提交 `c17658f9d9000262914fd4be68fb4ef212960c0f`；前置提交 `72aad23463b78faeb7736d383ef0854b0cfc5389`）
- `auto-ui`：`D:/autostack/.wt/pacs-011/auto-ui`（分支 `plan-011`，基线 `2896d12f4`，提交 `6fe35ce3ef6f3471f85c0b7113924ede743a55c6`；含 `auto-lang`/`auto-web`/`auto-down`/`auto-parser` 只读兄弟依赖工作树）

### 7.2 已完成任务
- **T-01**（`auto-pacs`）：新增 `docs/guides/release-host-config.example.json` 与 `scripts/spark-build-release.sh`（严格 LF 换行、非交互 SSH `PATH` 补齐、分离 `worktree`、`"${BASH:-bash}"` 防止 Git Bash 误调 WSL、四件套校验、解包 `--self-check`、`trap` 清理）。
- **T-02**（`auto-pacs`）：新增 `scripts/dual-platform-lib.mjs`（配置校验、commit SHA 三方一致性门禁、SCP 后 SHA-256/字节数防截断校验、GitHub REST API 上传兜底）与 `scripts/release-dual-platform.ps1`（Phase 0–6 主控脚本，支持 `-DryRun`/`-Deploy`/`-SkipSparkBuild`/`-SkipWindowsBuild`/`-KeepWorktrees` 及无 `gh` 时 REST 兜底上传）。
- **T-03**（`auto-todo`）：修复 `scripts/package-portable.mjs` 在 Windows 上的 ESM 动态导入（`pathToFileURL`）；新增 `scripts/build-portable-inputs.mjs`（优先发现同组兄弟工作树 `auto-ui-tool`，串联 `launcher`、`auto build --render vue --gen-only` / `auto-ui-tool gen-vue`、嵌套 worktree 的 `rust-workspace` 路径修复、`pnpm exec vite build` 与 release 后端编译拷贝）。
- **T-04**（`auto-pacs`）：新增 `test/dual-platform-orchestration.test.mjs`。
- **ACE Vue lane 扩展（`auto-ui`）**：在 `crates/auto-ui-runtime/src/ui/ace_vue_script.rs` 支持对通过 `handler_bodies_call_clean` 的 `on_<snake>: msg` 回调契约 handler 由受检 `VueGenerator` 体承载（并保留 `emit('<Pascal>', ...)`），域外调用与无匹配 prop 的空 handler 仍保持硬拒；更新 `crates/auto-ui-tools/src/vue.rs` 诊断文案并新增 `crates/auto-ui-runtime/tests/ace_vue_callback_contract.rs`。
- **T-05（Windows/Spark 宿主准备 + Windows 端全量构建打包自检闭环）**：
  - `%USERPROFILE%\.ssh\config` 新增 `Host spark`（`192.168.68.16`，`User zpm`，`IdentityFile ~/.ssh/id_rsa_big`），`ssh spark "uname -a && whoami"` 实测连通。
  - 生成并校验 `D:\autostack\release-host-config.json`（使用实机私钥路径 `D:/autostack/keys/auto-pacs-stable-private-key.pem`）。
  - 完成 Windows A2R 工具构建：`D:\autostack\plan-artifacts\payload-prep\build-packager\pacs-packager.exe` 与 `build-indexer\pacs-indexer.exe`。
  - 编译并缓存新版 `D:\autostack\plan-artifacts\plan-011\bin\auto-ui-tool.exe`（`C:` 隔离构建，构建后已清理临时 cargo 缓存）。
  - 完整跑通 `auto-todo` Windows 便携构建 → 打包 → 四件套核验 → 解包 `--self-check`（`AUTOTODO_SELF_CHECK_OK`）。

### 7.3 验证结果
- `auto-pacs` `node --test test/dual-platform-orchestration.test.mjs`：**5/5 PASS**（`3.92s`）
- `auto-pacs` A2R 回归套（`PACS_PAYLOAD_PREP=D:\autostack\plan-artifacts\payload-prep`）：**19/20 PASS**（唯一失败为既有 `test/atom-metadata.test.mjs:74` 硬编码 `../auto-explorer/pac.at`）
- `release-dual-platform.ps1` PowerShell AST 语法检查：**OK**
- `auto-ui` `cargo test -p auto-ui-runtime --features ace-bridge --test ace_vue_callback_contract`：**3/3 PASS**（`0.17s`）
- `auto-ui` `cargo test -p auto-ui-runtime --features ace-bridge --test plan108_http_lane`：**3/4 PASS**（`0.18s`；`p108_probe_product_carried` 的 `absent` 为空，仅旧断言预期 `[".Bump", ".Load", ".Tick"]` 而当前 `.Bump`/`.Tick` 已由 ACE lane 原生派生、仅 `[".Load"]` 走 carried——与本次 `on_*: msg` 改动无关）
- `auto-todo` Windows 全量便携构建与自检：
  - `launcher` release 编译：**OK**
  - `auto build --render vue --gen-only`：**OK**（`fp_schedule_tasks_panel.at` 与 `fp_work_items_panel.at` 均以 `ace.vue-lane-carried` 正常承载，自动修复嵌套 worktree `rust-workspace/.cargo/config.toml` `target-dir`）
  - `vite build`：**OK**（`6.15s`）
  - `rust-workspace` release 后端编译：**OK**（`auto-todo-1654e435-back.exe`，`18,460,672 B`）
  - `package-portable.mjs` + `dual-platform-lib.mjs verify-staged`：**OK**（`auto-todo-2.1.0-windows-x86_64-72aad23463b7.zip`，`8,444,637 B`，`sha256: 2eb33826df2637be95a5402eac5db0b37800c28c1476d85a0149ea3ee3bc6aaf`）
  - 解包 `.\payload\auto-todo.exe --self-check`：**OK**（`AUTOTODO_SELF_CHECK_OK version=2.1.0`）

### 7.4 最终合入与上线结果（T-05 / T-06 已闭合）
1. **三仓提交与合入**：
   - `auto-ui`（仅本地快进合入，未推送）：`6fe35ce3ef6f3471f85c0b7113924ede743a55c6`（ACE Vue lane 支持 call-clean `on_<snake>: msg` 回调契约 handler）
   - `auto-todo`（`main` 及已推送标签 `v2.1.1`）：`72aad23463b78faeb7736d383ef0854b0cfc5389` → `c17658f9d9000262914fd4be68fb4ef212960c0f` → `3819d8f02faee5e63738294f0520ca97c04d2324`
   - `auto-pacs`（`main`）：`63f4cefc73cf2bd21f49e29efd3e41c184094dd9`、`5158119`、`eb0133b`、`60acf4a`、`13e7c9e`（及本收口提交修复 `scripts/publish-from-release.ps1` 解析 `build-website.ps1` 输出的 `AutoPacs distribution:` 路径、更新 `catalog/stable-candidate.json` 与 `seq 5` 测试基线）
2. **正式双端发布（`auto-todo v2.1.1`，`seq 4 -> seq 5`）**：
   - GitHub Release：[`https://github.com/auto-stack/auto-todo/releases/tag/v2.1.1`](https://github.com/auto-stack/auto-todo/releases/tag/v2.1.1)（`releaseId: 498497799`，通过 REST API 兜底上传全部 8 个附件）
   - **Linux (`linux/aarch64`)**：`auto-todo-2.1.1-linux-aarch64-3819d8f02fae.zip`，`8,723,047 B`，SHA-256 `64f937c05e7c94405119d0dcac1f6b2a6ab626a754226985ddcf57be3ba55e21`（Spark 分离 worktree 构建、`--self-check` 通过、SCP 拉回核验通过）
   - **Windows (`windows/x86_64`)**：`auto-todo-2.1.1-windows-x86_64-3819d8f02fae.zip`，`8,444,824 B`，SHA-256 `7fab8c1434dfe2ca486ed3a8154df6d995bbe72a0856b8a108b16a52139d40b2`（Windows 分离 worktree 构建、`--self-check` 通过）
   - 公开索引验签：`publish-index.mjs verify` 对 `https://pacs.auto-lang.cn/v1/stable/index.json` 退出码 `0`（`sequence: 5`，`key_id: official-20261223`，`expires_at: 2027-01-22T06:30:00Z`，`payload_sha256: d5f45304199cf04c77836ef7c5329b39918c1c869488fa60c1840234d137f9f9`，6 个资产全部匿名验签通过）
   - 官网原子切站：活跃版本 `5887616bc73cf33bfec7fb2c7b480137e90fbd1e34611b962961a2996011270e`（`verified_files: 18`），`AutoTodo` 显示 `Windows x64 · Linux arm64`
3. **双端公开安装与 `--self-check` 验收**：
   - **Windows**（隔离 `AUTO_INSTALL_STATE_DIR` + `stable-trust.json`）：`plan_81b9fbc36164ae601a7069111d8c7070` → `state: "succeeded"` → `AUTOTODO_SELF_CHECK_OK version=2.1.1`
   - **Spark（Linux arm64）**（隔离 `AUTO_INSTALL_STATE_DIR` + `stable-trust.json`）：`plan_8525bc4f74ecb35cf8b860c5a74e43ec` → `state: "succeeded"` → `AUTOTODO_SELF_CHECK_OK version=2.1.1`
4. **收口状态**：本计划与 [PLAN-010](010-auto-todo-release.md) 均已完成并归档至 `docs/plans/archived/`，临时工作树 `D:\autostack\.wt\pacs-011\` 与编译缓存按保护检查清理完毕。
