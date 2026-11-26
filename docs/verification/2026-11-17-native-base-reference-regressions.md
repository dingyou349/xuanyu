# Native 基础回归：当前参考来源与旧夹具

2026-11-16 的 workspace Rust library 日志中，原生 `tests::` 有八项失败；本记录仅覆盖这些失败及其共同的来源核对。该日志是工作区持续变化期间的历史观察，不能当作当前全量结果。

## 来源、录制和范围

保留以下五份旧夹具的原始字节：`ephemeris-oracle.json`、`western-objects-oracle.json`、`western-lots-oracle.json`、`bazi-calendar-oracle.json` 和 `india-coordinator-oracle.json`。录制脚本逐项读取这些旧输入，不读取 Rust 输出生成期望。当前 Python 参考录制使用 Python 3.11.9 和 Swiss Ephemeris 2.10.03；记录包含参考文件摘要、输入夹具摘要和实际星历路径。Java `/bazi/direct` 录制使用既有本地服务，运行 JAR 的 SHA-256 为 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`；**未证明该 JAR 由当前参考源码构建**。参考 Java 模型与控制器的文件摘要另存于夹具元数据。

`.scratch/backend-technique-completion/native-base-current-full.json` 是完整录制，SHA-256 `460c8f3880506d0152d31dc79a52da4da93c3b131209677d9be8096400c7c68d`。其中 India 的直接导入时钟没有被冻结，**不用于时间相关断言**。另一次完整 India 服务录制冻结服务 `datetime.now` 与 `dashas.now_at_zone` 为各旧用例的 `nowLocal`；`.scratch/backend-technique-completion/native-base-current-india-clock.json` SHA-256 `830915add3c4d128a9ee6dbab4a586f8018dcf435daccc4daedc2bb1123d0f31`。两次录制退出码均为 0，输入及源文件摘要保存在录制数据；每个源响应仍需按所测字段核对。India 运行使用 CherryPy 请求、响应和装饰器替身，实际服务与 `jsonpickle` 逻辑仍执行。

当前源期望保存在 `web/src-tauri/test-data/native-base-current-source-oracle.json.gz`。它由 `scripts/audit/extract-native-base-current-source.py` 从两份录制提取：103 星历、87 对象及两个原拒绝案例、3 个变化的 lots 案例、83 个 Java 请求、31 个冻结时钟的 India 案例。提取器逐行比较输入和旧用例顺序，检查旧输入哈希；它确认另外 710 个 lots 旧断言的数值在原有 `1e-8` 容差内未变。八个重复 lots ID 和一个重复对象 ID 通过顺序与参数逐项核对，不能只按 ID 建立映射。gzip 使用 level 9、mtime 0；当前 gzip SHA-256 `0cec5ec2dab4ffa1d5e0b3051b309e72021f11de90c1a1ac22ee006eae0b5561`，解压 SHA-256 `604db35ec3d712ab9665aff190edc3088162c887c8d8528657422ad036048f48`。旧夹具继续作为输入与未变字段的独立断言。

可复录的当前脚本为 `scripts/audit/native-base-source-probe.py` 和 `scripts/audit/native-base-java-probe.mjs`，只能写新的输出文件。完整录制当时使用的 Python 脚本 SHA-256 为 `37d3c23a847c74451a29607203998318a0a58a794ea1d90bd8b65bf7bcf4f679`；India 修正时钟后的脚本 SHA-256 为 `27ab3bd3344dfbfb8d8aa1974eb182787dc1a89afb2c0d800cecc1ac8d461030`，即当前提交脚本。Java 辅助脚本 SHA-256 为 `3ad3f95bc98339d9e1e7b84f1017e2663fc7c02d149f6f785ca461bd38e964de`。录制会使用传入的 Java 服务，其本地缓存可能写入服务自身目录。

## 差异和原有覆盖

- 星历旧生成器使用恒星制标志计算赤道坐标，当前 `flatlib/ephem/swe.py` 对赤道坐标清除该标志；宫头与轴点使用当前日期的真黄赤交角。旧夹具中 JD、JDN、黄经黄纬及速度、宫头黄经、昼夜、福点、宫制及回退继续检查；物理赤经赤纬、速度和地平坐标按同输入的当前源输出比较，容差不变。并发用例仍覆盖 5 个输入、8 个线程、每线程 10 次。
- 对象选择的 87 个源回包保留原有对象顺序及字段检查。`physical-domain-3004` 以前被旧源拒绝，现在源过滤该物理域对象并成功；`selected-10` 仍被源拒绝。
- 713 个 lots 命令保留全部字段和顺序；只有 `random-21`、`random-41`、`random-46` 的期望及必要的昼夜值切换为同输入当前源。独立 lots 核心的历史用例、240 个人工边界及浮点解析测试没有删除。
- Java 八字的 83 个输入中，源接口对 `late-zi-1-0`、`gps-coordinate-fallback`、`adjust-jieqi-north` 返回错误；它们继续作为内部 helper 的旧成功边界，不能称为成功的接口对照。其余成功响应的四柱、大运、时间偏移与起运年龄比较源字段；`basisTime` 未出现在 `/bazi/direct`，继续对照旧 helper 夹具。四个太阳时在旧儒略历秒数上与当前源不同，三个 BCE 钟表时刻保留输入年份前导零。接口 JAR 构建来源仍未验证。
- India 31 例继续覆盖原来选择的响应和各 Jyotish 模块、D1/分盘、缺失服务及 dasha 子集。当前服务有意不提供旧夹具中合成的 `shadbala` 键；断言其缺失，原 helper 的边界测试保留。`transit-invalid-date` 的参考源码捕获两次内部异常并报告 `partialErrors: ["transitContext"]`，同时缺少 `gochara` 与 `sarvatobhadra`，不能描述为无局部错误。`yogaTable`、`extraTables` 和 `tajaka` 的新字段不在本子集比较范围。
- 两个月交点遇到空星座时，当前 Python `classify_dignity` 在检查行星与星座前先转换度数，null 或非法字符串应报错；度数零仍为 neutral。三个 Python 浮点异常字符串断言继续保留。

## 执行结果

夹具提取退出码 0；源码对照后的原生专项、受影响 Rust 套件及全量复跑结果由主代理统一记录。未取得运行成功前，本文件的来源分析不代表原生测试已经通过。


## 当前来源后的实际复跑

剩余入口闭环命令完整执行了 Tauri 库及相邻集成：库 177 通过、2 失败、0 ignored，唯一两项仍读取旧八字 UI 夹具。星历、对象、lots、印度及本报告其余来源维护已通过；两条八字来源加载器随后定向复跑 `tests::bazi_` 3/3、退出 0，日志 `bazi-tauri-current-source-green-2.log`。原库日志为 `.scratch/backend-technique-completion/backend-remaining-closures.log`，完整统计与范围见 [全量验证记录](2026-11-17-backend-full-validation.md)。

这些是异步命令包装器和领域测试，没有实际 WebView IPC 证据；定向修复后没有再执行整个 Tauri 库。当前来源没有补出本文件已说明的 India 字段子集或 Java JAR 构建来源证明。
