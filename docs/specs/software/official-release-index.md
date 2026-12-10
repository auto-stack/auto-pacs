# AutoPacs 官方制品索引 v1

AutoPacs PLAN-001 的生产者与 PLAN-002 的消费者共用本合同。公开稳定渠道的预定地址为 `https://pac.auto-lang.cn/v1/stable/index.json`。

## 签名封装

HTTPS 响应是一份 UTF-8 JSON 对象，包含四个字段。

| 字段 | 约定 |
|---|---|
| `schema` | `auto-pacs-index-envelope/1` |
| `key_id` | 受信任公钥的 ID。由本地可信配置匹配，响应自身不提供可信公钥。 |
| `payload_b64` | 索引原始 UTF-8 字节的标准 Base64，带正常填充，无换行。 |
| `signature_b64` | Ed25519 签名的 64 个原始字节，经相同 Base64 编码。签名输入是解码后的 `payload_b64` 原始字节。 |

消费方先验证封装，然后用已受信任的公钥验签，再解析索引。签名载荷必须非空。空白和换行属于被签名内容，消费方直接验证解码出的字节。

## 已签名索引

| 字段 | 约定 |
|---|---|
| `schema` | `auto-pacs-index/1` |
| `channel` | 首版为 `stable`。 |
| `sequence` | 1 至 9,007,199,254,740,991 的正整数。每个渠道独立递增。同序号可重复获取相同 payload 字节。 |
| `expires_at` | UTC 时间，格式 `YYYY-MM-DDTHH:MM:SSZ`。当前时间达到该值时不可用于新的安装计划。 |
| `artifacts` | 已审核记录的数组。每条记录描述一个包、版本及目标的制品。 |

制品身份由 `id`、`version`、`os`、`arch` 共同确定。相同身份保留固定摘要，单份索引中只出现一次。首个目标是 `windows` / `x86_64`。另有以下字段。

- `title`、`summary`、`repository_url`、`release_url` 供网页生成可读的目录。
- `source_commit` 是产品仓 40 位小写十六进制 Git 提交。 `url` 是具体 GitHub Release 附件的 HTTPS 地址，绑定 release tag 与文件名。
- `bytes` 是归档字节长度，正整数。 `sha256` 是归档内容的 64 位小写十六进制摘要。
- `archive` 为 `zip`。 `manifest_path`、`entrypoint` 为归档内的相对路径，统一使用斜杠。AutoScape 预览载荷保留 `payload/` 外层目录。
- `runtime_requirements` 为运行时声明数组，每条含稳定 `id` 和可读 `name`。

发布方在替换渠道入口前验证附件长度和摘要，确保候选封装可完整读取并验证。客户端只在变化有效时推进已接受的序号。回滚目录内容时，发布者用更高序号签发；本地应用回滚由 AutoMan 管理。

## 本地互操作

`test/fixtures/v1/` 含公钥、原始 payload 和一个签名快照。使用 `node --test test/index-signature.test.mjs` 复验，测试通过公开的 RFC 8032 向量准备专用测试钥。样例中的 Release 地址用于契约验证，生产索引链接真实发布附件。 [RFC 8032 §7.1](https://www.rfc-editor.org/rfc/rfc8032.html#section-7.1)
