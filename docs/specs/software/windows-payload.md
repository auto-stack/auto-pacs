# AutoPacs Windows x64 用户级公共载荷规范

本规范定义 AutoPacs 公共打包工具（PLAN-005，SD-01）的输入、登记与准入边界、包内布局、候选记录以及组包与 `-VerifyOnly` 的成功和失败语义。索引字段合同继续由 [官方制品索引 v1](official-release-index.md) 定义，本工具不修改索引 v1，也不授予正式发布资格。

## 1. 职责与边界

- Windows GUI 入口必须启动应用自身的原生桌面界面。不得以 EXE 启动 Vue、本地网站或 WebView 桌面外壳。Linux 同样适用[多平台原生桌面准入规则](../../guides/multi-platform-release-guide.md)。打包及复核拒绝旧网页入口布局，归集新 Windows / Linux 记录须提供与 ZIP 匹配的文件映射，发版前另须做真实窗口与功能验收。

- 产品仓在独立、干净的 Windows x64 环境中构建自包含便携目录并完成自身功能验收；本工具只消费该目录中的发行文件与产品元数据。
- 公共工具负责：产品登记与元数据规则校验、载荷暂存与 ZIP 生成、包内清单、SHA-256 与 v1 单项制品记录生成、外层/内层一致性复核与原子交付。
- 产品登记（`catalog/products.json`）与官方准入（`catalog/approved-repositories.json`）彼此独立。未准入产品可以生成本地候选，但只有仓库 URL 进入白名单并通过 001 索引生成器、下载核验与受控签名后才进入正式渠道。
- `system-installer`（如 AutoInput）不能作为普通用户 ZIP 打包。无远端产品（如尚未配置远端的 Auto Store）只登记产品身份；缺少显式 `repository_url` 或 `tag` 时不生成候选，工具不推断或填造发布 URL。工具不上传、不签名、不部署，终端用户无构建工具依赖。

## 2. 公开命令

从 AutoPacs 仓根调用：

```powershell
pwsh -NoProfile -File scripts/package-windows.ps1 -InputDir $inputDir -Metadata $metadata -OutputDir $out
pwsh -NoProfile -File scripts/package-windows.ps1 -VerifyOnly -Metadata $metadata -OutputDir $out
```

| 参数 | 约定 |
|---|---|
| `-InputDir` | 仅含预定发行文件的目录；非 `-VerifyOnly` 时必填。元数据文件不得位于该目录内。 |
| `-Metadata` | UTF-8 JSON 元数据文件路径，必须在 `InputDir` 之外。 |
| `-OutputDir` | 输出目录，必须与 `InputDir` 分离；打包模式下目标不得已存在（文件或目录均拒绝覆盖），父目录不存在时创建。 |
| `-VerifyOnly` | 只读复核开关；使用时不读取 `InputDir`，不修改 `OutputDir` 或元数据，不执行包内程序。 |
| `-ProductsFile` | 可选，默认 `<仓根>/catalog/products.json`；隔离测试可在独立目录提供测试登记表。 |
| `-ApprovalsFile` | 可选，默认 `<仓根>/catalog/approved-repositories.json`；用于已批准仓库冲突检查和隔离测试白名单。 |
| `-Packager` | 可选，默认 `$env:PACS_PACKAGER`，指向预构建的 A2R `pacs-packager.exe`。缺失时以 `preparation` 阶段错误拒绝。 |

## 3. 输入规则

### 3.1 产品登记表

生产登记表为 `catalog/products.json`。解析后必须为 JSON 对象，满足：

- `schema` 恰为字符串 `auto-pacs-products/1`；`products` 为数组。
- 每个元素是对象：`id` 为非空、长度不超过 100 的小写字母或数字短横线分段（分段非空，与客户端 `is_id` 一致）；`title` 为非空字符串；`delivery` 为 `user-zip` 或 `system-installer` 之一。
- `products` 内 `id` 不得重复，任何未知 `delivery`、坏 ID、空标题均明确拒绝。

待打包 `id` 必须存在于 `products` 中且对应 `delivery` 恰为 `user-zip`。未知 ID、`system-installer`（包括登记的 AutoInput）和其他交付方式均拒绝。

### 3.2 元数据字段

元数据为 JSON 对象，包含以下 9 个字段：

| 字段 | 规则 |
|---|---|
| `id` | 满足 3.1 的有效产品 ID，且已登记为 `user-zip`。 |
| `title` | 非空字符串，且与登记表中该产品的 `title` 完全一致。 |
| `summary` | 非空且去空白后非空的字符串。 |
| `version` | 语义版本 2.0（与 AutoMan 的 `semver::Version::parse` 兼容）：`major.minor.patch` 非负整数、无多余前导零且不超过 `u64` 最大值（`18446744073709551615`），可选 `-预发布`（标识符非空、`[0-9A-Za-z-]`、纯数字标识符无前导零且不超过 `u64` 最大值）与可选 `+构建`（标识符非空、`[0-9A-Za-z-]`，不限制数值上限）。 |
| `source_commit` | 40 位小写十六进制 Git 提交。 |
| `repository_url` | 匹配 `^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$` 且 owner 与仓库名分段均不为 `.` 或 `..` 的仓库 URL。若 `ApprovalsFile` 中存在该 `id` 键，其值必须与 `repository_url` 完全一致，冲突立即拒绝。 |
| `tag` | 非空字符串，仅含 `[A-Za-z0-9_.+-]`，且不等于 `.` 或 `..`（与 `publish-index.mjs` 的 `safeComponent` 一致）。 |
| `entrypoint` | 相对 `InputDir` 的现存 EXE 路径：仅正斜线分隔，不带 `payload/` 前缀，不以 `/` 开头，不含 `\`，通过 3.3 路径规则，最后一个路径段以 `.exe` 结尾（大小写不敏感，基名非空），且精确匹配 `InputDir` 中枚举到的一个文件相对路径。不得等于生成清单路径。 |
| `runtime_requirements` | 数组，可为空。每条为 `{ "id": ..., "name": ... }` 对象：`id` 仅允许 `windows-webview2` 或 `windows-vc-runtime-x64`，`name` 为非空字符串，同一数组内 `id` 不重复。 |

### 3.3 输入文件枚举与路径安全

工具递归枚举 `InputDir` 内全部文件（包含隐藏文件和点开头文件）。遇到任何重解析点（junction、符号链接等，包括目录或文件）立即拒绝，且不跟随进入。

相对路径统一转为 `/` 分隔，每个分段必须满足与 AutoMan `valid_path` 一致的规则：非空、不以 `.` 或空格结尾、不含控制字符（C0/C1）或 `\ : " < > | ? * /`；分段主名（首个 `.` 之前部分，大小写不敏感）不得为 `CON`、`PRN`、`AUX`、`NUL`、`CONIN$`、`CONOUT$`、`COM1`–`COM9`（含 `¹²³`）、`LPT1`–`LPT9`（含 `¹²³`）。`.`/`..` 分段因此一并被拒绝。

此外：

- 相对路径按 Unicode 完整小写折叠（逐字符小写并保留长度展开，语义与客户端 `path.to_lowercase()` 相同；例如 `İ` 折叠为 `i`+U+0307）不得冲突（同时拒绝精确重复）。输入校验与 ZIP 内层复核共用同一 Auto 规则实现，不从调用者提供的折叠键推断。
- 相对 `payload/` 根的位置不得为保留名 `.auto-install.json` 或 `.auto-launch-target`（大小写不敏感）。
- 输入相对路径大小写不敏感地不得等于 `resources/release-manifest.json`（不得覆盖生成清单）。

## 4. 载荷、清单与输出文件

归档以 `payload/` 为唯一根，仅写入文件条目（使用正斜线路径，不额外生成目录条目），采用系统库 ZIP Optimal 压缩；交付后该 ZIP 整体移交，上传不得重新压缩。

包内清单固定为 `payload/resources/release-manifest.json`，JSON 结构：

- `app`：产品 `id`；`version`：元数据 `version`；`source_revision`：元数据 `source_commit`。
- `files`：按相对路径升序稳定排序的对象数组，每项含 `path`（相对 `payload/`、正斜线）、`bytes`（非负整数）、`sha256`（64 位小写十六进制）。必须包含入口及全部非清单输入文件，不得包含清单自身。清单字节长度不超过 4 MiB。

客户端兼容上限：

| 项目 | 上限 |
|---|---|
| ZIP 文件字节数 | 2 GiB（`2,147,483,648` 字节，且不小于 1） |
| 全部文件条目展开字节合计（含清单） | 4 GiB（`4,294,967,296` 字节） |
| 清单字节数 | 4 MiB（`4,194,304` 字节） |
| ZIP 条目总数 | 10,000（输入非清单文件数 + 1 ≤ 10,000） |

交付目录 `$OutputDir` 内恰有以下三个文件（无子目录或多余文件）：

1. `<id>-<version>-windows-x86_64-<source_commit前12位>.zip`。
2. 同名 `.zip.sha256`（即 `<完整zip文件名>.sha256`）：内容为 64 位小写十六进制摘要加换行。
3. `artifact.json`：索引 v1 `artifacts` 中的单个记录对象，字段及顺序与 `catalog/stable-candidate.json` 中 `artifacts` 元素一致（`id, title, summary, version, os, arch, repository_url, release_url, url, source_commit, bytes, sha256, archive, manifest_path, entrypoint, runtime_requirements` 共 16 个字段）。其中 `os="windows"`、`arch="x86_64"`、`archive="zip"`，`manifest_path="payload/resources/release-manifest.json"`，`entrypoint` 为 `payload/<元数据entrypoint>`，`release_url = <repository_url>/releases/tag/<tag>`，`url = <repository_url>/releases/download/<tag>/<zip文件名>`，`bytes` 与 `sha256` 按最终 ZIP 实际字节计算。

URL 表示预期发布地址；未经公开回读与发布核验不得宣称附件已可下载。

## 5. 暂存、提交与失败语义

打包成功后退出码为 `0`，stdout 输出一行结果 JSON；任何失败退出码为 `1`，stderr 以 `package-windows failed:` 开头并指出阶段与具体字段或路径。

1. 先完成 `InputDir`/`Metadata`/`OutputDir` 位置与存在性检查、重解析点检查及输入哈希计算，此阶段失败不创建暂存目录。
2. 在 `$OutputDir` 的父目录（与最终输出同卷）创建独立暂存目录 `.pacs-stage-<guid>`。Auto 打包器校验元数据、登记表和准入冲突并生成清单与计划；暂存文件与压缩均在暂存目录内完成，不改动 `InputDir` 或 `Metadata`。
3. 归档完成后计算 ZIP 长度和 SHA-256，由 Auto 生成 `artifact.json`，随后对暂存输出执行与 `-VerifyOnly` 相同的外层与内层完整复核。
4. 全部核验通过后清理暂存目录中除最终输出目录外的临时数据；清理失败即中止，不提交 `$OutputDir`，并在错误信息中报告遗留暂存位置（`leftover temporary data at: ...`）。
5. 最后通过同卷目录原子重命名（`Directory.Move`）把输出目录移交为 `$OutputDir`。若目标在提交前被外部占用，失败并保留外部已有内容，不合并半套文件，并清理本次暂存。

测试专用的受控故障注入口（普通调用不设置）：环境变量 `PACS_PACKAGE_FAULT` 取 `compress`、`cleanup`、`commit` 时分别注入压缩失败、暂存清理失败和目标目录提交前被占用。

## 6. `-VerifyOnly` 复核语义

`-VerifyOnly` 只读执行两层检查，均不执行包内程序：

- **外层（失败标记 `outer-verify:`）**：确认 `$OutputDir` 存在且只含期望的 3 个文件；用 Auto 打包器核对元数据、登记表、`ApprovalsFile` 冲突及 `artifact.json` 全部字段（含 URL、`bytes` 范围、`sha256` 格式和 `runtime_requirements`）；计算实际 ZIP 的字节长度与 SHA-256 并与 `artifact.json` 比对；核对 `<zip>.sha256` 格式和值与实际 ZIP 摘要一致。
- **内层（失败标记 `inner-verify:`）**：在外层全部通过后打开 ZIP；核对条目数上限、所有文件/目录条目路径合法（目录条目以 `/` 结尾，裁剪末尾 `/` 后须为 `payload` 或以 `payload/` 开头的合法相对路径）且位于 `payload/` 下、无保留路径占用、目录与文件合集中的条目键按 Unicode 折叠无大小写冲突（与客户端 `seen` 集一致）、清单无自引用；逐文件条目读取实际解压流并核对读取字节数与条目声明一致、计算 CRC-32 并与 ZIP 中央目录声明的 CRC-32 字段一致（与客户端 `zip` crate 校验一致）；确认包内恰有一个精确路径的 `release-manifest.json` 且其大小不超过 4 MiB；解析清单 JSON 并核对 `app`、`version`、`source_revision` 与 `artifact.json` 一致；比对清单 `files`（排序、去重、路径合法、非自引用）与 ZIP 内全部非清单文件的 `path`/`bytes`/实测 `sha256` 完全一致；确认入口在 ZIP 与清单中均存在；合计展开字节不超过 4 GiB。

调用者必须先修通外层错误再检查内层内容：当外层摘要未同步更新时，损坏 ZIP 被报为 `outer-verify`；当外层摘要与记录同步更新但包内内容错误时，报为 `inner-verify`。`-VerifyOnly` 只证明本地候选一致性，正式来源仍依赖仓库准入、发布附件下载核验与签名索引。

## 7. A2R 打包器接口与准备

`packager/` 为包级 Auto 工程（`pac.at`、`main.at`、`payload_rules.at`）。规则校验、清单与记录生成和内外层字段比对在 Auto 中实现；PowerShell 负责文件遍历、哈希流计算、ZIP 读写与进程编排。A2R 生成的可执行文件按语言约定以 stdout 末尾 `value:0` 表示成功、打印诊断后输出 `value:1` 表示失败（进程退出码为 0）；PowerShell 只接受精确 `value:0` 并把其余输出转为对应阶段错误。

子命令接口：

| 子命令 | 参数与输出 |
|---|---|
| `prepare` | `<metadata> <products> <approvals> <files.json> <bundle-out.json>`：校验元数据/登记/白名单冲突与输入文件集合，写 `{"manifest":..., "plan":...}`（manifest 为完整清单对象，plan 含除 `bytes`/`sha256` 外的记录字段与 `zip_name`）。 |
| `record` | `<plan.json> <zip-stats.json> <artifact-out.json>`：核对 `bytes`（1..2 GiB）与 `sha256`，生成完整 16 字段 `artifact.json`。 |
| `check-outer` | `<metadata> <products> <approvals> <artifact.json>`：复核外层记录与元数据/登记/白名单一致。 |
| `check-inner` | `<artifact.json> <manifest.json> <zip-entries.json>`：复核包内清单、文件集合、路径、保留名、哈希、大小与入口。 |

构建准备沿用 [README](../../../README.md#准备索引生成器) 的包级 A2R 流程：将 `packager/*.at` 复制到检出外准备目录，设置 `AUTO_RUST_ENGINE=ace` 和 `AUTO_ACE_RUST_PROOF` 执行 `auto trans --path main.at rust`，核验收据 `engine=a2r`、`a2r_dispatches=1`、`legacy_dispatches=0`，再用 `rustc --edition=2021 -Awarnings -C link-args=/STACK:16777216` 链接。Windows MSVC 默认 PE 主线程栈保留仅 1 MiB，多记录索引生成或较深 A2R 调用在 debug 代码下会溢出主栈，因此打包器与多应用索引器均使用 16 MiB 主栈保留（按页按需提交物理内存）。`node scripts/prepare-payload-tools.mjs --out <检出外目录>` 一次完成打包器、索引器 A2R 构建及两个无额外运行时测试样本 EXE 的显式预构建并写 `receipt.json`；日常测试体不调用任何构建工具。
