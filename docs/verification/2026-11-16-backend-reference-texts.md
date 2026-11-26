# 紫微规则与策天典籍后端来源

## 契约与资料

紫微 `/ziwei/rules` 无业务参数；参考 `ZiWeiController.rules` 调用 `ZWRulesHelper.getRules`，返回 `ZWRules` 和 `ZWRuleSihua` 两个完整对象。新模块 `astrostudycn::ziwei_rules::rules()` 返回该结果载荷。

策天 `/cetian/texts` 无业务参数；参考 `CeTianSrv.texts` 返回 `{ "texts": YIYU_TEXTS }`。新模块 `horosa_cnyibu::cetian_texts::texts()` 返回该结果载荷，包含参考服务中的 13 篇、78 节及其原顺序。两函数返回的是 `Result` 内的载荷，HTTP 信封由入口负责。

来源为参考工作区 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`：

| 参考路径 | SHA-256（原字节） | 本仓资源 |
| --- | --- | --- |
| `astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/zwrules.json` | `457d74d57f3a436f4eac95110ebf428378e7e1bc05c6f8c9851d70265701a58b` | `rust/astrostudycn/data/zwrules.json`，原字节复制 |
| `astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/zwrulesihua.json` | `dc34feac20b93ade6a52586fdee7e5b9257bfafc7311946cdbae1a79a75f2a0d` | `rust/astrostudycn/data/zwrulesihua.json`，原字节复制 |
| `astropy/astrostudy/cetian_yiyu_texts.py` | `2a1c9fb52881dd12a4f0968c1d62a063a4fc8c3fb82abdba2f46a7d240d9a983` | `rust/horosa-cnyibu/resources/cetian-yiyu-texts-original.json`，JSON SHA-256 `99f1edd5a458bab1586fb02b26617d9d721dfc03b9ad24af2afbce3eaef61135` |

`scripts/backend-reference-texts-extract.py` 复制两份 JSON，并用 `ast.literal_eval` 读取 Python 唯一的 `YIYU_TEXTS` 赋值；不导入或运行参考应用，也不依赖测试回包生成生产资源。可用 `--reference-root` 指定参考目录。

`scripts/backend-reference-texts-record.mjs` 分别请求已运行的参考 Java 和 Python 服务，保存完整解码响应到两个 crate 的 `test-data/backend-*-original.json`。录制时使用的 Java `astrostudycn-1.0.0.jar` SHA-256 为 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`，其中两份规则资源的 SHA-256 分别为 `2453ca8803d0b8dae71448c6246187143c6dd606b162004d70e277bb15cfcf22` 和 `a868226de73d009785174fdb10e5871822668a67c65ee202547fb5b2e9490ac3`。运行的 Python 资料源 SHA-256 为 `abdc59f4b5a1e4211928ff0db2aad73ce41aa6e4ca15266337af9e4374b811ce`。上述运行资源与参考工作区文件逐值相等，规范化换行后字节相同；摘要不同由 CRLF/LF 造成。录制脚本接受 `HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_JAVA`、`HOROSA_REFERENCE_PYTHON`、`HOROSA_REFERENCE_JAVA_ARTIFACT` 和 `HOROSA_REFERENCE_PYTHON_TEXTS`，后两个用于记录实际运行资源摘要。

## 许可与来源边界

本仓工作区包声明 `AGPL-3.0-or-later`；参考工程 `THIRD_PARTY_NOTICES.md` 声称 Horosa 按 AGPL-3.0 分发，并将 `vendor/kinastro` 引擎列为 MIT。所提取的三份文件位于参考工程自身的 `astrostudycn` 和 `astropy` 路径，未找到针对它们各自的明确许可或版权声明，不能将 kinastro 的 MIT 声明直接套用到这三份资料。策天源文件称其正文依据《正命二十八宿移語》的整理精校本录入，未提供整理版本和整理者信息；不据此断言该整理文本的权利状态。

## 验证范围

实现前两项独立测试由主代理分别运行，均以预期的 `not implemented` 返回退出码 1。当前测试比较两个 Rust 函数的完整 JSON 序列化结果与参考服务录制的完整载荷，因启用 `preserve_order` 同时检查对象顺序、数组顺序和正文。两类资料的源文件和运行服务回包还已独立逐值及逐顺序核对。

2026-11-16 由主代理在主工作区串行运行以下专项，均退出码 0：

```powershell
$env:CARGO_INCREMENTAL='0'
cargo test -p astrostudycn --test ziwei_rules -- --nocapture
cargo test -p horosa-cnyibu --test backend_cetian_texts -- --nocapture
```

紫微规则 1/1 通过，策天典籍 1/1 通过；两项均逐字、按顺序比较完整参考响应。JavaScript 录制脚本通过 `node --check`，Python 提取脚本通过 `ast.parse` 语法检查，资源与金标的独立逐值及顺序核对一致。

当前资料测试不覆盖 HTTP、Tauri 或其他 RPC 接入，也不证明全部工作区测试通过。入口集成由主代理继续执行。
