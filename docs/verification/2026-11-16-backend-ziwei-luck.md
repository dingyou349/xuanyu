# 紫微运限后端对照记录

## 来源与接口

依据参考工程 `astrostudycn/controller/ZiWeiController.java` 的 `/ziwei/luck` 和 `astrostudycn/model/ZiWeiLuck.java`。`astrostudycn::ziwei_luck::legacy(&natal_args, target)` 返回原接口的 `{ "layers": ... }`；出生信息使用已有 Java 口径农历、紫微宫位和星曜引擎。流日农历按选定的钟表时或真太阳时计算，流限四化与参考代码一致使用默认 `GanSihuaStars`，即使请求提供自定义命盘四化。

`rust/astrostudycn/test-data/backend-ziwei-luck-original.json` 保存正在运行的参考 Java `/ziwei/luck` 对合成请求的完整解码结果，以及参考源码和数据表 SHA-256。录制时提供服务所属 `astrostudycn-1.0.0.jar`，其 SHA-256 为 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`；源码摘要标识所对照的工作区文件，并不单凭摘要证明它们与运行包由同一次构建产生。复录脚本是 `scripts/backend-ziwei-luck-record-oracle.mjs`；设置 `HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_JAVA` 及可选的 `HOROSA_REFERENCE_JAVA_ARTIFACT` 可指定参考工程、已运行服务及对应 JAR。

47 组输入覆盖六层组合，12 个大限宫和流年、全部十个出生年干、男女性别、小限起止与年龄循环、闰月、时区、历史日期、负年份流年、钟表时和真太阳时跨日、晚子时两个开关的四种组合及子时支、日期缺省时分、字符串数字、自定义四化表、无目标和参考接口忽略的目标范围。日期无效或目标非对象另有错误断言。样本不是穷举；历史农历和极端年份仍依赖已有历法引擎的支持范围。

## 验证

2026-11-16 由主代理在主工作区串行运行：

```powershell
$env:CARGO_INCREMENTAL='0'
cargo test -p astrostudycn --test ziwei_luck -- --nocapture
```

结果：退出码 0，2 项测试通过；第一项逐字段比较 47 组参考回包，第二项检查无效目标及公历日期返回错误，耗时约 4.6 秒。实现前曾运行同文件首个测试，返回预期的 `ziwei luck: not implemented` 错误并以退出码 1 失败；该次为先期 34 组样本。后续新增样本和改进差异输出后执行了上述完整对照。

此记录仅验证独立 Rust 模块。`lib.rs` 注册、HTTP / 本机 RPC 路由、调用方参数转换及端到端请求仍由主代理集成和验证；上述专项通过不代表这些入口已可达，也不代替 crate 或工作区全量测试。

2026-11-17 独立复核发现性别参数不遵循 Java 控制器的 `ConvertUtility.getValueAsBool(..., true)`。新增 28 条正在运行 Java 服务完整 layers 回包（`backend-ziwei-luck-gender-original.json`），覆盖布尔、数字、N/NO/否/OFF、Y/YES/是/ON、0.0/1.0 字符串、未知值、空值及带空格值。来源表明 `female`、`f` 和带空格的 ` false ` 属于未知值，应使用默认 true。原 47 条来源夹具未改。录制脚本支持 `HOROSA_ZIWEI_LUCK_CASESET=gender` 和 `HOROSA_ZIWEI_LUCK_OUTPUT`，输出使用排他创建，拒绝覆盖；运行 JAR 与源码是否同次构建的限制仍适用。

新增完整结果测试实测先以 21 条差异失败（`ziwei-gender-red.log`）；修复复用出生八字已有 Java 布尔转换，测试改为真实库入口。随后主工作区执行 `cargo test --offline -p astrostudycn --test ziwei_luck -- --test-threads=1 --nocapture`，退出码 0，3/3 通过，耗时 8.68 秒；日志 `.scratch/backend-technique-completion/ziwei-gender-green.log`。此轮未将专项通过当作全部 HTTP、原生 IPC 或整个工作区通过。
