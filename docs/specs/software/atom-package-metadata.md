# AutoPacs Atom 包元数据与统一图标规范

本规范定义 Auto 应用工程 `pac.at`、`auto-pacs/catalog/products.at`、托管图标资产与线上索引（`auto-pacs-index/1`）、客户端核心（`auto.install/1`）之间的单一真相源合同。

## 1. 设计目标

1. **一份元数据，多处消费**：应用仓只需在自身的 Atom 包配置文件 `pac.at` 中维护身份、版本、展示名、图标、分类和关键词；`auto-pacs` 打包器、官网、`auto-man`、`auto-launcher` 与 `auto-store` 共享同一事实，不再各自手写重复 JSON 或硬编码图标。
2. **向后兼容 v1**：新增展示字段（`icon`、`title_zh`、`category`、`keywords`）在 `auto-pacs-index/1`、`artifact.json` 及 `auto.install/1` 中均为**可选增量字段**；缺失时省略，不破坏既有已签名基线或旧版客户端。
3. **双层图标体系**：既提供立即可用、离线安全的语义 Lucide 图标名（`icon`），也允许托管经审核的 SVG 图标资产（`catalog/icons/<id>.svg`），兼顾 AutoUI 原生桌面与 Web 目录。

## 2. 应用仓 `pac.at` 合同

应用仓继续保留既有顶层字段（供 AutoOS 桌面、构建系统和启动器消费）：

```auto
name: "file-manager"          // 工程/桌面历史 ID（可与 AutoPacs 分发 ID 不同）
version: "0.1.0"              // 语义版本 2.0
title: "File Manager"         // 默认标题
title_zh: "文件管理器"         // 中文展示名（可选）
description: "Dual-pane file browser & manager"
icon: "folder"                // 语义 Lucide 图标名（小写 kebab-case）
category: "system"            // 分类 slug（小写 kebab-case）
opens: ".md,.ad"              // 可选：文件关联扩展名
```

新增可选的 `pacs { ... }` 块，用于声明 AutoPacs 分发专属覆盖值（缺省字段自动回退到顶层对应键）：

```auto
pacs {
    id: "auto-explorer"                                     // AutoPacs 官方包 ID（回退 top-level name）
    title: "AutoExplorer"                                   // 展示名（回退 top-level title）
    title_zh: "文件管理器"                                   // 可选，回退 top-level title_zh
    summary: "Dual-pane file browser & manager"             // 回退 top-level description
    delivery: "user-zip"                                    // user-zip | system-installer
    repository: "https://github.com/auto-stack/auto-explorer"
    icon: "folder"                                          // 可选，回退 top-level icon
    icon_asset: "assets/icon.svg"                           // 可选，包内图标相对路径
    category: "system"                                      // 可选，回退 top-level category
    keywords: ["files", "explorer", "文件管理器"]            // 可选，搜索关键词数组
}
```

### 字段解析优先级

| 打包/索引字段 | 解析顺序 |
|---|---|
| `id` | `pacs.id` → 顶层 `name` |
| `title` | `pacs.title` → 顶层 `title` → `id` |
| `title_zh` | `pacs.title_zh` → 顶层 `title_zh`（可选） |
| `summary` | `pacs.summary` → 顶层 `description` |
| `version` | 顶层 `version` |
| `repository_url` | CLI `--repository` → `pacs.repository` |
| `icon` | `pacs.icon` → 顶层 `icon`（可选，校验 `^[a-z0-9]+(?:-[a-z0-9]+)*$`） |
| `category` | `pacs.category` → 顶层 `category`（可选，校验 `^[a-z0-9]+(?:-[a-z0-9]+)*$`） |
| `keywords` | `pacs.keywords`（可选，非空字符串数组） |

> `os`、`arch`、`source_commit`、`tag`、`entrypoint` 属于**本次构建产物事实**，不写入源码 `pac.at`，在打包时由构建/CI 参数显式传入。

## 3. 官方产品目录 `catalog/products.at`

`auto-pacs` 在 `catalog/products.at` 中以 Atom 格式统一登记官方产品身份、准入仓库与托管图标：

```auto
schema: "auto-pacs-products/2"

product "auto-explorer" {
    title: "AutoExplorer"
    title_zh: "文件管理器"
    summary: "Dual-pane file browser & manager"
    delivery: "user-zip"
    repository: "https://github.com/auto-stack/auto-explorer"
    category: "system"
    icon: "folder"
    icon_file: "catalog/icons/auto-explorer.svg"
    keywords: ["files", "explorer", "文件管理器"]
}
```

规则：
- `schema` 必须为 `"auto-pacs-products/2"`；
- 每个 `product "<id>"` 的 `id` 全局唯一且满足 `^[a-z0-9]+(?:-[a-z0-9]+)*$`；
- `delivery` 为 `"user-zip"` 或 `"system-installer"`；
- `icon` 与 `category`（若声明）必须为小写 kebab-case；
- `icon_file`（若声明）必须指向 `catalog/icons/` 下的有效 SVG 文件；
- 过渡期内 `catalog/products.json` 与 `catalog/approved-repositories.json` 保留只读兼容，由测试校对二者与 `catalog/products.at` 的一致性。

## 4. 图标规范

- **语义图标名（`icon`）**：使用 Lucide 图标名（如 `globe`、`file-code`、`folder`、`book-open`、`keyboard`、`package`、`terminal`、`settings`、`wrench`、`app-window`）。
  - `auto-pacs` 官网缺失时回退到 `"app-window"`；
  - `auto-store` 缺失时回退到 `"package"`。
- **SVG 资产（`catalog/icons/<id>.svg`）**：推荐 `viewBox="0 0 24 24"`、简洁矢量描边、无外链脚本/资源。后续扩展 `icon_url` + `icon_sha256` 时可直接复用同一批文件并随静态站点发布。

## 5. 协议透传与消费链路

1. **打包输出（`package-payload.mjs`）**：
   - 支持直接读取应用 `pac.at` 和 `catalog/products.at`：
     ```bash
     bun scripts/package-payload.mjs \
       --pac ../auto-explorer/pac.at \
       --products catalog/products.at \
       --input-dir "$DIST_DIR" \
       --output-dir "$OUT_DIR" \
       --os linux --arch aarch64 \
       --commit "$COMMIT" --tag "v0.1.0" \
       --entrypoint auto-explorer
     ```
   - `artifact.json` 保留 16 个核心字段，并在元数据提供时附加可选字段 `title_zh`、`icon`、`category`、`keywords`。
2. **索引校验（`indexer/release_index.at`）**：
   - 存在 `icon` / `title_zh` / `category` 时要求非空；存在 `keywords` 时要求为非空字符串数组。
3. **官网构建（`scripts/prepare-website.mjs`）**：
   - 优先使用制品记录中的展示字段，缺失时回退到 `catalog/products.at` 中的登记值，渲染列表和详情页图标。
4. **客户端（`auto-man` → `auto-store`）**：
   - `auto-man` 在 `Artifact`、`CatalogItem`、`CatalogEntry` 中解析、校验并透传可选的 `title_zh`、`icon`、`category`（以及 `keywords` 参与搜索匹配，`title_zh` 与 `category` 同样参与 `catalog_view` 搜索）。
   - `auto-store` 的 `bridge` 将缺失的 `icon` 回退为 `"package"`，前端通过 `AppIcon` 组件在精选横幅、发现卡片和详情页渲染对应图标，并在存在时展示 `category` 标签与中文副标题 `title_zh`。
