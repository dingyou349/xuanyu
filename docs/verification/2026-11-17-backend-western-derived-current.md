# 西占派生盘旧回归与当前来源复核

## 来源与范围

2026-11-17 01:03（北京时间）独立执行当前参考源码，复录既有西占派生盘失败回归的原始输入。实际参考 Git HEAD 是 `1f86099610876ae7a4ba6d8c36840a483d57c916`。通过 CherryPy 传输替身调用原版 `WebChartSrv.chart12/chart13`、`AstroExtraSrv.harmonic/draconic/relocation/relative`，使用原版 jsonpickle 序列化；没有读取 Rust 的输出作为期望，也没有运行 Java 控制器或完整 HTTP 协议。

录制器 `scripts/audit/record-western-derived-current-source.py` 保留请求、副作用前的原生参数、源参数、完整源响应、源错误、标准输出和标准错误。12 套历史派生夹具共 571 条，另含关系评分旧例 1 条及调波/龙盘内联输入 2 条，共 **574 条来源用例**；完全相同的入口和源参数去重后执行 **409 次**。其中 v3.12 辰宿用例同时保留 `su28Mode` 原生请求与历史录制的 `doubingSu28` 源适配，不能把两者混同。历史文件逐个核对 SHA-256 且未覆盖。

原始完整录制 `.scratch/backend-technique-completion/western-derived-current-source.json.gz` 为 10,903,269 字节，SHA-256 `7773ace0e71074ac9721fa6b7bc6bc34c66a1e01ce47389a78f15af7b58d25ad`；源调用 409 次，报告 0 个源错误，录制主体耗时 50.671 秒，进程退出 0。全部源响应供审计留在本机；`scripts/audit/extract-western-derived-current-source.py` 仅从该录制提取原套件断言所需完整字段、数组顺序、存在性及全部输入，输出 `rust/horosa-western/test-data/backend-derived-current-source.json.gz`，911,773 字节，SHA-256 `40cdfc6f9a41c99135dd444ff3d073107fbfc823e08dda05658fd2b65e6f01f4`。调波、龙盘内联输入和评分输入的完整回包也保留在精简夹具中。提取器验证源版本、录制器散列、历史夹具散列、全部请求身份与数量、零源错误，并拒绝覆盖既有输出。

录制环境 Python 3.11.7、Swiss Ephemeris 2.10.03（模块 SHA-256 `b2b3277b7fb4b96b2ada7207b1362becbc9a4653903ba92878999558cce23b9e`）、jsonpickle 4.1.1（模块 SHA-256 `2df9fb71e35e002bef911412e3c17fef8d3f8395f2eda4df7ee0ef3b227bcfe3`），Swiss 模式 `SWIEPH`，使用参考树内的 `flatlib/resources/swefiles`。录制前后核对 1,077 个参考 Python 文件和该路径 157 个星历/目录文件的散列；录制保存完整清单及 102 个实际导入参考模块散列。

部分关键源散列：

- `websrv/webchartsrv.py`: `f9724af234aab31a7722ae5489fe398157976013d337873c36ceb936e04918a0`
- `websrv/webastroextrasrv.py`: `ab6cb197de539aee0a4380e7d1dd671bc8fe02f2c8f8c06ab16a160789192a6b`
- `astrostudy/astroextra_parts/relative.py`: `19ab9ee411cd1532c2bd7269dafa4c8f4422aee145164204a0ceeaa47bfb6ffd`
- `astrostudy/astroextra_parts/progressions.py`: `f134570336289182f3e5faf76776673e5d85bcdcef8e759228ae4ee90b3fff06`
- `astrostudy/thirteenthchart.py`: `2162713bbd8d429e91286ec179810ad73f96ccaa011a904cf1914d7a62eb8782`
- `astrostudy/perchart.py`: `1175253cd35bbb5244b44dfbe3260fa3ec4c347b520463e672539cc2754ae63d`
- `flatlib/ephem/swe.py`: `fd00311f1ba5ce282422d441ec87baedddc33ba4abfe5e4c4e30e62bf201c1b5`

## 差异及测试维护

旧来源与当前来源逐条比较的诊断保存在 `.scratch/backend-technique-completion/western-derived-source-drift.json`，只说明参考端变化，**不是** Rust 已通过的证据。按历史套件分别有：辅助盘 2/4、重初始化 48/48、宿界 50/84、郭守敬宿界 17/17、辰宿 3/3、状态 41/41、相位 5/26、度数 1/28、尊贵 4/69、极星 27/51、关系表 145/145、完整宿界字段 13/55 条存在至少一处来源差异。变化包含 Eros 构造、恒星坐标、派生盘地平标志、反平行关系和分盘 Purple Clouds 等；每条首五个差异可在报告定位。

测试继续读取全部原有输入，通过新加载器核对 group、索引、ID、方法、原生请求与实际源请求，再替换内存中的期望字段。原来的数字容差、字段、行顺序、用例数量与历史夹具保留；调波/龙盘原平行和反平行数量、关系评分改为同输入当前源结果，其他硬编码与未涉及的套件保持。`scripts/tests/test_western_derived_current_source.py` 对输入去重身份、字段顺序及 null/缺失区分提供纯合成数据检查。

2026-11-17 录制前的 5-filter Rust 诊断退出 101、0/5；原始日志 `.scratch/backend-technique-completion/western-derived-resume-diagnostic.log`。同输入当前源确认了纽约恒星盘 chart13 的 Purple Clouds 黄经 `193.47872423112042`、模式 0 恒星盘虚宿赤纬 `29.035741594895487`、调波平行组数 `7`、关系评分 `59.9`，它们与当次原生首差值一致，旧值属于来源变更。`ptolemy-day-chart13` 的旧源福点经度为 `130.3376753685177`，当前源和当次原生均为 `125.88546158017162`；该测试的 `assert_reference(expected, actual)` 日志先输出期望，后输出实际值。

当前源映射后的 5 个 Rust 测试均通过（37.06 秒，日志 `.scratch/backend-technique-completion/western-derived-current-red.log`）；其中运行期间仅修正了两处测试来源注释，测试逻辑未变，但工作区输入指纹变化，仍需在稳定输入上复核。纯 Python 工具测试 5/5 通过（0.167 秒，日志 `.scratch/backend-technique-completion/western-derived-tool-tests.log`）。完整 Western suite、HTTP/Java 信封和未录入的其他参数不在此证据范围。
