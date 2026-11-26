# 原版资料与目录独立接口

## 行为和来源

`horosa_contract::reference_catalogues::dispatch(endpoint, params)` 返回参考协议 `Result` 的内容；未识别的路径返回 `None`。Java 的 `/common/pithy`、`/common/naying` 无业务参数；`/gua/desc` 和 `/gua/meiyi` 按 `name` 数组逐一查原卦，跳过空名、未知名称返回空值，缺少或为空的 `name` 报 `miss.guanames`。这些接口不计算盘。Java 缺参回包为 HTTP 500、ResultCode 810001，类型错误为 HTTP 500、ResultCode 9999；本函数的 `Err` 保存参考的错误文本，入口需映射状态码及 ResultCode。

Python `/wangji/classic` 根据 `classicKey` 返回完整 `meta / selectedKey / sections`，未知或空键回落第一部；`/wangji/xinyi` 接受 number、datetime、direction、character 及参考的参数默认值和错误行为，失败时为 HTTP 200、ResultCode -1、`xinyi calculation failed`；`/geomancy/catalog` 按 tradition/profile 和 zodiacSystem、numberSystem、namesSystem 返回独立的 16 图及流派目录。心易和地占目录调用现有 Rust 内核的薄封装，不起盘、不产生随机数。

本次参考工作区为 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。`rust/horosa-contract/src/data/reference-catalogues/source-manifest.json` 分别记录 64 个 `astrostudycn/src/main/resources/gua/*.json`、`astrostudy/.../helper/bazipithy.json`、`vendor/kinwangji/kinwangji/data/classics/*.md` 和 MIT LICENSE 的原始 SHA-256 与本仓路径，均按原字节复制。梅易八份数据复用 `rust/horosa-bazi/resources/bazi/meihuayi/*.json`，已与参考工作区逐文件 SHA 对比相同。纳音和六十甲子按参考 `StemBranch.JiaZi/JiaZiNaYing` 生成，并重现其 Java HashMap 序列化顺序。

之前盘面使用的 `WANGJI_CLASSICS_JSON` 有多处原字形被替换，例如“千”“乾”被写为“干”；因此本入口不复用该缓存。三部原 Markdown 按参考 `kinwangji.classics.get_sections` 的标题切分规则解析，已独立与运行参考服务完整 188、9、9 段逐值及顺序核对。该发现不表示已有 `/wangji/pan` 内典籍缓存已同步修复。

`scripts/backend-reference-catalogues-record.py` 从参考目录复制原资源并核对清单，不以响应金标生成生产资料。`scripts/backend-reference-catalogues-record.mjs` 请求已运行的参考 Java/Python 服务，并将完整解密后的原始 JSON 字符串记录到 `rust/horosa-contract/test-data/backend-reference-catalogues-original.json.gz`；不经 JavaScript 对象重序列化，避免整数样式的卦名键被提前排序。`HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_JAVA`、`HOROSA_REFERENCE_PYTHON` 可覆盖参考位置，`HOROSA_REFERENCE_JAVA_ARTIFACT`、`HOROSA_REFERENCE_JAVA_CN_ARTIFACT` 和 `HOROSA_REFERENCE_RUNTIME_ROOT` 用于记录实际运行版本哈希。源码哈希和运行资源哈希保存在金标中。

此次运行 Java 使用 `astrostudy-1.0.0.jar` SHA-256 `bd9ae8650543a2d683e0e9f0af9922d41b7612688d74c71f9b76211c9573e6d8` 和 `astrostudycn-1.0.0.jar` SHA-256 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`；从两个 jar 提取的 73 份卦和 pithy 资源与参考源文件忽略 CRLF/LF 后完全一致。Python 13 份涉及的运行源及资料与参考工作区忽略 CRLF/LF 后完全一致。

## 许可边界

参考工程的 `THIRD_PARTY_NOTICES.md` 声明 Kinwangji 为 MIT，原 MIT 文本已随资源保存在 `rust/horosa-contract/src/data/reference-catalogues/wangji/LICENSE`；Markdown 源称其由随包古籍 TXT 整理而成，单独整理版本的权利状态未被该声明证明。Java 资料位于参考工程自身路径，参考工程声明按 AGPL-3.0 分发，但这不单独证明资料中各引文、整理文本和外部来源的权利状态。地占资料继续复用已有仓内数据，没有本批新迁移。

## 验证和限制

实现前主代理运行 `cargo test -p horosa-contract --test backend_reference_catalogues -- --nocapture`：7 项因 `reference catalogue not implemented` 如预期失败，未知路由 1 项通过。当前金标为 440 个参考请求：pithy 1、naying 1、六十四卦 48、梅易 19、皇极典籍 8、心易 332、地占目录 31；包括所有有效卦别名、多种类型错误、数值起卦的八卦组合及动爻、九个方位、全部小时、古今日期、流派和系统选项。测试逐字段比较整个 JSON 序列化结果，覆盖对象、数组与正文顺序，并比较实际错误文本。

本批资源清单 69 项 SHA 检查通过；Java 255 个有效六十四卦别名及 24 个梅易别名的完整值和字段顺序与参考服务一致；三个 Markdown 的独立切段对照一致；录制脚本 JavaScript 和 Python 语法检查通过。实现后首次 Rust 专项为 6 项通过、2 项卦查询失败，失败源于录制脚本重序列化把 `100000`、`100` 一类键移动到前面；改为保存原始 wire JSON 后，主代理复跑同一专项，退出码 0，8/8 测试通过，440 组参考请求全部对齐，耗时 5.00 秒。参考 `TransData.newResponseMap()` 根据 `HOROSA_JAVA_ORDERED_RESPONSE` 选择 LinkedHashMap 或 HashMap；对象顺序断言记录本次实际运行配置，另一配置可能有不同的对象键序。HTTP、RPC、Tauri 入口验证由主代理串行执行；在记录实际结果前不称其通过。未覆盖全量工作区测试或每一个极端类型、日期及数值的参考行为。
