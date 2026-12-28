# AutoPacs 多平台应用发布标准指南（方案 A）

## 发布前必查 · Windows 和 Linux 只发原生桌面应用

适用于新版本、补发平台和架构。Windows 交付目标架构的原生 EXE，Linux 交付有执行权限的原生 ELF。主界面必须由桌面运行时直接绘制，例如 AutoUI 的 Iced 或 AV 桌面通道。允许随包提供必要的原生库、插件和后端。纯命令行工具保留原生 CLI 入口。

1. 从已记录的源码提交构建，核对版本、标签和平台。不能拿旧二进制改版本号。禁止将 Vue、Vite 的 dist、浏览器启动器、本地网页服务或 WebView 包装成桌面 UI。网页可另行发布到 Web 渠道。浏览器产品显示网页、应用内置 HTML 帮助不受影响。
2. 从最终 ZIP 解压到干净目录，在没有源码仓、开发工具链及开发服务器的环境启动。记录入口、窗口所属进程、必要子进程、版本、SHA-256、首屏与至少一个核心操作的结果。确认正常关闭、再次启动及用户数据隔离。单靠扩展名、进程存活或界面截图不能通过验收。
3. 打包与 ZIP 复核拦截旧式 `web/index.html` 等布局。归集新增平台时核对四件套中的文件映射及 ZIP 身份。静态检查无法发现所有内嵌 Web UI，发布人须同时复核构建路径和运行结果。
4. 任一条件未满足时暂停该平台，保留已验证的平台。不得以 Vue 版补位。历史签名记录保持不变，用递增版本纠正旧发行。

优先使用产品的原生构建入口及 `package-payload.mjs`。双端编排需提供适合当前产品的 `scripts/build-release.ps1` 或 `scripts/build-release.sh`，或明确核对默认参数与原生脚本兼容。旧的网页构建回退和只产出三件套的 `package-windows.ps1` 仅用于历史复现，不能用于新增桌面发布。

> 适用对象：Auto 生态全部 `user-zip` 桌面与工具应用（`auto-todo`、`auto-store`、`auto-explorer`、`auto-edit`、`auto-scape` 等）在发布新版本或补齐新平台（`linux/aarch64`、`linux/x86_64`、`windows/x86_64`）时的标准操作流程。
> 若需从 Windows 发布控制机通过 SSH/SCP 远程驱动 Spark 构建并实现单命令双端齐发，详见 [PLAN-011 · Windows-Spark 双端齐发编排方案](../plans/archived/011-windows-spark-dual-platform-release-orchestration.md)。

---

## 1. 核心架构：构建与签发彻底解耦

```text
[构建层 · 无私钥]                           [中转与分发层]              [签发与上线层 · 唯一持私钥]
Linux arm64 (Spark / CI) ──┐
Linux x86_64 (CI Matrix) ──┼─▶ 上传四件套到同一 GitHub Release ──▶ Windows 签名机（一条命令）
Windows x86_64 (本机 / CI) ┘    (.zip / .sha256 / .filemap.json /   1. collect-release.mjs 拉取并校验多平台
                                 <zip>.artifact.json)               2. publish-index.mjs 回读 ZIP + Ed25519 签发
                                                                    3. build-website + deploy-website 上线
```

- **私钥绝不出库**：构建机与 GitHub Actions 不接触生产私钥 `official-20261223`（仅存于受控签名机 `D:/autostack/keys/`）。
- **无需机间搬运**：各平台无需把 ZIP 传给 Windows 签名机；签名机在签发时直接从 GitHub Release 匿名下载并核验每个 ZIP 的字节数与 SHA-256。
- **天然支持分批增量补齐**：可以先发 `linux/aarch64`（或 `windows/x86_64`），后续其他平台验证通过后把四件套补传到**同一个** GitHub Release，再跑一次签发即可自动跳过已发平台、只追加新平台并把 `sequence + 1`。

---

## 2. 新应用首次准入前置（老应用发新版跳过本节）

首次接入 AutoPacs 的应用需完成以下 4 项登记并推送 `auto-pacs/main`：

1. **产品仓 `pac.at` 声明 Atom `pacs` 块**（参考 `auto-todo/pac.at`、`auto-store/pac.at`）：
   ```at
   pacs {
       id: "<product-id>"
       title: "<Display Title>"
       repository: "https://github.com/auto-stack/<repo>"
       delivery: "user-zip"
       release_notes: "<本版亮点，≤2000 字节>"
       keywords: ["...", "..."]
   }
   ```
2. **登记目录与图标**：
   - `catalog/products.at` 新增 `product "<product-id>" { ... }`
   - `catalog/products.json` 同步追加 `{ "id": "<product-id>", "title": "...", "delivery": "user-zip" }`
   - `catalog/approved-repositories.json` 核准官方仓库 URL
   - `catalog/icons/<product-id>.svg` 放入 24×24 矢量图标
3. **验证元数据一致性**：
   ```bash
   bun scripts/atom-metadata.mjs verify-products
   bun scripts/atom-metadata.mjs inspect-pac ../<repo>/pac.at
   ```

---

## 3. 版本发布标准四步法

### 步骤 1 · 冻结版本并打不可变标签（产品仓）

确保测试全绿、更新 `pac.at` 的 `version` 与 `release_notes`、提交并推送带附注标签 `v<X.Y.Z>`：

```bash
git add pac.at ...
git commit -m "release: v<X.Y.Z>"
git pull --rebase origin main
git tag -a v<X.Y.Z> -m "<Product> v<X.Y.Z>"
git push origin main
git push origin v<X.Y.Z>
```

> **不可变原则**：已进入签名索引的 `(id, version, os, arch)` 不可覆盖或篡改；如需修复，请递增版本号重新发版。

---

### 步骤 2 · 各目标平台打包与独立自检（零私钥）

在对应平台（`linux/aarch64`、`linux/x86_64`、`windows/x86_64`）检出标签 `v<X.Y.Z>`：

1. **准备 A2R 打包工具**（每个构建环境做一次，产物放在检出目录外）：
   ```bash
   # Linux / macOS
   bun ../auto-pacs/scripts/prepare-payload-tools.mjs --out /tmp/autopacs-prep
   export PACS_PACKAGER=/tmp/autopacs-prep/build-packager/pacs-packager
   ```
   ```powershell
   # Windows
   node ..\auto-pacs\scripts\prepare-payload-tools.mjs --out D:\autostack\plan-artifacts\payload-prep
   $env:PACS_PACKAGER = "D:\autostack\plan-artifacts\payload-prep\build-packager\pacs-packager.exe"
   ```

2. **生成便携包并复核**。以已完成原生构建的 Windows AutoCalc 2.1.1 为例，脚本内部调用 `verifyPayload`。
   ```bash
   node scripts/package-portable.mjs \
     --native-bin dist/native/auto-calc.exe \
     --output-dir dist/v2.1.1-windows-x86_64 \
     --commit "$(git rev-parse HEAD)" \
     --tag v2.1.1
   ```
   输出目录将包含 4 个平台唯一上传件（**切勿修改文件名或字节**）：
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip`
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip.sha256`
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip.filemap.json`
   - `<id>-<ver>-<os>-<arch>-<sha12>.zip.artifact.json`（供 `collect-release.mjs` 汇总）

3. **解包独立自检**。把 ZIP 解压到干净临时目录，执行入口自检（如 `./payload/auto-calc.exe --self-check`）。按本指南的发布前检查验证窗口、操作和持久化。

---

### 步骤 3 · 上传各平台四件套至同一 GitHub Release（零私钥）

```bash
# 若 Release 尚未创建，先创建（或由产品仓 .github/workflows/release.yml 自动初始化）
gh release create v<X.Y.Z> --repo auto-stack/<repo> --title "<Product> v<X.Y.Z>" --generate-notes

# 各平台分别把自己的四件套上传到同一个 Release
gh release upload v<X.Y.Z> \
  dist/v<X.Y.Z>-<os>-<arch>/<id>-<X.Y.Z>-<os>-<arch>-*.zip \
  dist/v<X.Y.Z>-<os>-<arch>/<id>-<X.Y.Z>-<os>-<arch>-*.zip.sha256 \
  dist/v<X.Y.Z>-<os>-<arch>/<id>-<X.Y.Z>-<os>-<arch>-*.zip.filemap.json \
  dist/v<X.Y.Z>-<os>-<arch>/<id>-<X.Y.Z>-<os>-<arch>-*.zip.artifact.json \
  --repo auto-stack/<repo>
```

> 若某构建机未安装 `gh` CLI，也可以在 GitHub Release 网页直接拖拽上传上述 4 个文件（务必保持原文件名）。

---

### 步骤 4 · 签名机一条命令汇总、验签、发布并部署官网

在持有 `official-20261223` 私钥的 Windows 发布机进入 `auto-pacs` 仓根：

```powershell
# 1. 先做只读 Dry-Run 预演：自动拉取线上最新索引 + 该 Release 下全部平台的 *.artifact.json，
#    校验仓库白名单、ZIP 大小、.sha256、历史记录保留与 sequence 递增
pwsh -NoProfile -File scripts/publish-from-release.ps1 `
  -Product <product-id> -Tag v<X.Y.Z> -DryRun

# 2. 确认无误后正式签发、更新 catalog/stable-candidate.json、构建并原子部署官网 + 公开回读校验
pwsh -NoProfile -File scripts/publish-from-release.ps1 `
  -Product <product-id> -Tag v<X.Y.Z> `
  -Indexer D:\autostack\plan-artifacts\payload-prep\build-indexer\pacs-indexer.exe `
  -PrivateKey D:\autostack\keys\official-20261223.pem `
  -UpdateCatalogCandidate -Deploy
```

最后把更新后的 `catalog/stable-candidate.json` 提交并推送回 `auto-pacs/main`：

```powershell
git add catalog/stable-candidate.json
git commit -m "release(stable): publish <product-id> v<X.Y.Z> (seq<N>)"
git pull --rebase origin main
git push origin main
```

---

## 4. 分批补齐新平台的用法（无需发新版本号）

假设 `v2.1.0` 已先上线 `linux/aarch64`（`seq4`），几天后 `windows/x86_64` 与 `linux/x86_64` 验证通过：

1. 将新平台的四件套上传到**同一个** `v2.1.0` GitHub Release；
2. 在签名机重新运行同一条 `publish-from-release.ps1 -Product <id> -Tag v2.1.0 ...`；
3. `collect-release.mjs` 会自动识别已在线上的 `linux/aarch64` 为幂等跳过（零改动），仅追加新平台记录并签发 `seq5`。

---

## 5. 发布后用户端回读验收

```bash
# 1. 验证公开 HTTPS 签名索引与全部 Release 附件
node scripts/publish-index.mjs verify \
  --url https://pacs.auto-lang.cn/v1/stable/index.json \
  --key-id official-20261223 \
  --public-key catalog/official-public-key.pem

# 2. 目标平台真实安装与启动验收
auto install <product-id>
<product-id> --self-check
```

---

## 6. Atom 版本就绪跟踪与单 Tag 双端齐发（推荐）

为了避免 Spark 与 Windows 各自打 tag 或移动 tag，统一在 `auto-pacs/catalog/releases/<product>.at` 维护轻量 Atom 状态文件（无最外层 `{ }`，换行分隔时可省略逗号，未列出的平台默认未就绪）：

```atom
version: "2.1.2"
platforms: {
    linux_aarch64: { ready: true, commit: "3819d8f02fae" }
}
done: false
```

标准三步协作：

1. **Spark 验证完毕后登记 Linux 就绪（不打 tag）**：
   ```bash
   node scripts/release-tracker.mjs mark-ready \
     --product auto-todo --version 2.1.2 --platform linux_aarch64
   git add catalog/releases/auto-todo.at && git commit -m "chore(release): mark auto-todo 2.1.2 linux_aarch64 ready" && git push
   ```
2. **Windows 验证完毕后登记 Windows 就绪，查看看板**：
   ```powershell
   node scripts/release-tracker.mjs mark-ready `
     --product auto-todo --version 2.1.2 --platform windows_x86_64
   node scripts/release-tracker.mjs status
   ```
3. **Windows 统一打唯一 tag、双端构建上传、签发部署并自动回写 `done: true`**：
   ```powershell
   pwsh -NoProfile -File scripts/release-dual-platform.ps1 `
     -Product auto-todo -UseTracker -CutTag -Deploy
   ```
   `-CutTag` 会先校验工作区干净且各平台记录的 `commit` 与当前 `HEAD` 一致（如因修复另一端改了代码且已确认，可显式加 `-AllowTrackerCommitDrift`）；`-Deploy` 公开上线成功后自动把 `catalog/releases/<product>.at` 置为 `done: true`，与 `catalog/stable-candidate.json` 一并提交即可。

---

## 7. 常用排障速查

| 报错信息 | 原因与处理 |
|---|---|
| `repository is not approved in approved-repositories.json` | 需先在 `catalog/approved-repositories.json`、`catalog/products.at`、`catalog/products.json` 登记该产品 |
| `referenced ZIP asset is missing from GitHub Release` | 只上传了 `.artifact.json` 但漏传同名 `.zip`，补传 `.zip` 即可 |
| `ZIP asset size mismatch` / `SHA-256 mismatch` | Release 上的 ZIP 与 `.artifact.json` / `.sha256` 不是同一批构建，请重新上传同一批四件套 |
| `cannot mutate already-published artifact` | 试图覆盖已签发发布的 `(id, version, os, arch)`；请升版本号（如 `v2.1.1`）重新打包 |
| `no new platform artifacts to add` | 该 Release 的所有平台都已在线上索引中，无需重复签发 |
