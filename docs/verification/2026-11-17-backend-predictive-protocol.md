# PD、TD 与 ZR 参考参数协议

参考源码为 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c` 工作目录中当前的 `PredictiveController.java`、`TransData.java`、`ConvertUtility.java`、`webpredictsrv.py` 和 `perchart.py`。Git HEAD 是来源定位，具体文件仍以录制夹具中的 SHA-256 为准。Python 夹具 `rust/horosa-service/test-data/backend-predictive-protocol-python-original.json.gz` 由 `scripts/backend-predictive-protocol-python-record-oracle.py` 执行原版 `PredictSrv` 与 Swiss 录制，CherryPy 与 JSON 编码仅作传输替身。旧 PD、极点、TD 和 ZR 夹具的内容及原有比较容差未更改。

| 项目 | 原版 Python handler | 原版 Java 控制器 |
| --- | --- | --- |
| 入口 | `/predict/pd`、`/predict/td`、`/predict/zr` 分别调用 `PerChart(data)` | `PredictiveController` 暴露 `/predict/pd` 和 `/predict/zr`，没有 `/predict/td` 方法；两个方法均先执行相同的 `getParams()` |
| 请求层次 | 出生参数和选项从顶层读取；`options`、`pd` 内的同名键不会提升 | 必需参数和白名单键从顶层读取；不转发 `options`、`pd` 和未登记键。`TransData` 对请求键做大小写兼容，`containsParam` 对 null 的值视为缺失 |
| 必需参数 | `date`、`time`、`zone`、`lat`、`lon` 由 `PerChart` 使用，缺失或错误由 handler 返回 `err` | 上述五项由 `getParams()` 要求存在；`latitude` 和 `longitude` 无法替代 `lat` 和 `lon`。`lat`、`lon` 原值转发 |
| GPS 检查 | 请求有 `gpsLat` / `gpsLon` 时先由 Python `validate_geo` 检查 | 控制器没有转发 `gpsLat` / `gpsLon`，因此这些键不能影响 Python guard |
| `ad` | 仅键存在时执行 Python `int(ad)`；结果等于 1 为正年，其他整数将正日期改为负年；日期本身带负号时仍为负年 | 非 null 值先经 `ConvertUtility.getValueAsInt(ad, 1)`；布尔值转 0/1，数字与十进制字符串截断到整数，无法解析回退 1；转发得到的整数并在不等于 1 时给未带负号的日期加负号。null 由 `containsParam` 视为缺失；日期已有负号时即使 `ad` 缺失也转发 `-1` |
| 字符串与浮点 `ad` 的区别 | `0.0` / `0.9` 以数值给出时 `int` 为 0；`1.9` 数值为 1；`"0.0"`、`"1.9"` 和 null 报错，`" +1 "` 可转为 1 | 小数字符串由 Java `BigDecimal` 截断；无效字符串回退 1；null 当作未提供。Python 不应直接套用 Java 的小数字符串规则 |
| PD 年数 | 默认 100；顶层 `pdYears` 先 `float` 再偶数取整，限制 1–3000；某些非法值回退 100，溢出异常最终返回 `err` | 非 null 顶层 `pdYears` 原值透传给 Python；嵌套值不透传 |
| PD 相位 | 顶层非空列表原样使用；空列表或非列表回落主相位。来源 PD 与 TD 原有安全上限是本机附加限制 | `pdaspects` 若为字符串，Java 先调用 `JsonUtility.decodeList(..., String.class)`；其他非 null 值原样透传 |
| `zodiacal` | `PerChart` 在该值与数值 1 相等（包含 Python 的 true、1.0）或精确等于 `"Sidereal"` 时使用恒星黄道；其他值默认回归热带黄道 | 非 null 的顶层值原样转发给 Python，处理规则相同；大小写变化和字符串 `"1"` 不能按本机工作台的便利别名处理 |
| TD 方向 | 顶层 `clockwise` 缺省为 true；显式值交由 Python 真值规则解释，例如 null、空列表为 false，非空字符串 `"false"` 为 true | 无此方法，不能将它描述为 Java 控制器端点 |
| ZR 起点 | 顶层 `startSign` 缺省或 null 时使用本命福点；显式值按星座名使用；handler 强制 `predictive = False` | 非 null 的 `startSign` 透传，null 按缺失处理 |
| ZR 层级 | 缺省为 3，数值在 `[0, 4)` 内直接传递，其余数值回落 3；Python bool 是数值，字符串及 null 的比较报错 | 非 null 的 `stopLevelIdx` 原值透传，null 按缺失处理，所以 Java null 与 Python 显式 null 不同 |

独立 Python 实录 38 例：每个技法覆盖负日期、bool、浮点、可转整数的字符串、不能转整数的小数字符串和 null；另覆盖 PD 嵌套项、TD/ZR 嵌套盘参数。相同出生参数下，默认 PD 表与仅有 `options.pdYears=1`、仅有 `pd.pdYears=1` 的表均为 74 行，顶层 `pdYears=1` 的表为 0 行。这些数据来自来源 handler，不是根据本机实现生成。

`scripts/backend-predictive-protocol-java-record-oracle.py` 使用当前 Java 源码编译 `PredictiveController`、`TransData`、`ConvertUtility` 和线协议常量，反射调用真实 `getParams()`，把其投影交给原版 Python handler；安装 JAR 仅提供其余编译和运行依赖，不推断 JAR 与源码同版。该脚本运行前拒绝覆盖目标夹具，编译使用自动回收的临时目录。主代理使用匹配的 JDK 21 执行成功，29 例保存在 `rust/horosa-service/test-data/backend-predictive-protocol-java-original.json.gz`；当前参考 HEAD 是 `1f86099610876ae7a4ba6d8c36840a483d57c916`。录制确认 Java 的 `"0.0"` 转为 BCE、`"1.9"` 转为 CE、null 按缺省处理，而对应原始 Python 请求会报错。后续 RED/GREEN 状态以测试日志为准，不由上述来源录制代替。

`scripts/backend-predictive-zodiacal-python-record-oracle.py` 补充上述黄道模式值，复用原版 handler 与相同传输替身。主代理录制的 27 例保存在 `rust/horosa-service/test-data/backend-predictive-zodiacal-python-original.json.gz`；以 TD 为例，数值 1、1.0、true 和精确 `"Sidereal"` 返回相同的 335 行，缺省、`"1"`、小写 `"sidereal"`、未知值和 null 返回相同的 302 行。ZR 缺省福点的来源输出也区分两种模式。后续测试状态须以相应日志为准。

本地 `/predict/pd` 与 Tauri `predict_pd_native` 是已有工作台兼容入口，允许嵌套参数和原有经纬度别名；Python 原版通过 `predict/python/pd` 提供，Java 原版通过 `predict/java/pd` 提供。ZR 的 Java 原版通过 `predict/zr` 提供，Python 原版通过 `predict/python/zr` 提供；TD 的 Python 原版通过 `predict/td` 提供。`astro_predictive_native`、旧夹具和现有精度约束须继续覆盖。

补充线协议实录由 `scripts/backend-predictive-wire-java-record-oracle.py` 将同一真实控制器投影接原版 Python handler，记录 15 例完整回包，涵盖大小写、JSON 相位列表、Java 非法列表错误、原始精度经纬度及白名单。在服务回归中，29 条原始 Java 投影和这 15 条补充投影逐键、逐值核对（来源抛错时断言本机拒绝），PD 结果仍以事件标识分组、弧度容差 `1e-7` 和完整日期比较，ZR/TD 逐字段使用 `1e-8`。夹具均保留来源文件 SHA-256，未按本机结果重录。

2026-11-17 本机运行 `cargo test --offline -p horosa-service --lib --no-fail-fast -- --test-threads=1 --nocapture`，最终退出码 0，109/109 通过（146.97 秒；`service-full-current-2.log`）。其中 `predictive_protocol_reference_tests` 的 14 项均通过，包括 Python 的 AD/平铺参数/黄道值、Java PD/ZR 响应、全部 44 个控制器投影和 15 条补充线协议；同次 HTTP 和原生命令的 15 例协议分流测试也通过。另一个 contract 来源专项 `contract-protocol-current-green.log` 中 predictive 7/7 通过。该覆盖不声明所有参数组合都已穷举，也不改变工作台旧兼容入口；Tauri 原生完整套件未在本次运行中执行。
