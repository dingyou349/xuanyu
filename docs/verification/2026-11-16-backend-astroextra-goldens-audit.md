# AstroExtra 旧金标差异调查

## 观察范围

2026-11-16 主代理运行的 workspace Rust library 日志 `.scratch/backend-technique-completion/workspace-lib.log` 中，`web/src-tauri/src/astroextra_goldens.rs` 的四项失败：

- `astroextra_analysis_extra_lots_match` 和 `astroextra_analysis_all_blocks_and_value_count` 各报告 529 个叶值不符。日志前 25 项均为 `extraLots[22]`（`Pars Eros`）的经度、星座或座内度；两项测试复用同一组 182 条 analysis 结果，因此这不是两次独立偏差统计。日志只展示前 25 个叶值，尚不能据此断言全部 529 项均为 Eros。
- `astroextra_ephemeris_ingresses_stations_phases_match` 有 3 个 `stations[1].direction` 差异：旧夹具为 `Retrograde`，运行结果为 `Direct`，分别见 `range2m`、`eclipseSyzygy`、`dailyTruncated400d`。
- `astroextra_ephemeris_rise_set_phenomena_heliacal_match` 在 `southHighLatitude` 有 8 个日期/日期时间差异，均属于 Sun、Venus 升或落的 `retflag: -2`、`jd: 0` 哨兵：旧夹具显示 `-4713-11-24 01:00:00`，Rust 显示 `-4713-01-01 01:00:00`。

这些数字来自当次日志，并非本调查重新运行的结果。当前未改写旧夹具或降低断言覆盖；上述失败仍待以当前参考源运行结果核对。

## 来源与根因线索

旧夹具 `web/src-tauri/test-data/astroextra-original-source-oracle.json` 的元数据记录的是原单文件 `astropy/astrostudy/astroextra.py` SHA-256 `be1390bb70b4132a3c1b24496b6002e96c2de70aeeb263e8be140b232fef377b`，Python 3.11.9、Swiss Ephemeris 2.10.03。这个摘要只标识当时 facade 文件，不能单独证明 flatlib、星历文件及其他依赖版本。当前参考工作区的 `astroextra.py` 已拆为 facade 与 `astroextra_parts/*`，其 facade SHA-256 为 `3febf450c2fe34c434a640c72a88b77618c11c1e8f8b354d32036807c490abd5`；当前工作区源码不等于旧夹具标识的文件。Rust 中 `ASTROEXTRA_ENGINE_SOURCE_SHA256` 仍是旧值，现有 SHA 测试只能证明该常量与旧夹具元数据相等，不能证明当前参考源一致。

当前参考 `flatlib-ctrad2/flatlib/tools/arabicparts.py:211-218` 将默认爱欲点定义为昼 `Asc + Venus - Spirit`、夜反之，与金星点同式；`rust/horosa-western/src/western_lots.rs:288-293` 使用同一组式。仓库提交 `a04573d9` 将 Rust 的 Eros 默认三元组从 `[Venus, Spirit, Asc]` 反转为 `[Spirit, Venus, Asc]`，并更新独立 western-lots 测试与样本；旧 AstroExtra 夹具没有随之更新。旧 182 个用例均未显式配置 `erosConstruction`、`hermeticLotsReversal` 或 `lotProjection`，其中 Eros 与同夹具 Venus 的经度 182/182 不等，符合旧公式差异的线索。不能单凭此静态关系把 Venus 数值复制成新金标。

当前参考 `astropy/astrostudy/astroextra_parts/ephemeris.py:66-95` 根据留点前后的速度变化 `speed > prev_speed` 判断方向；`rust/horosa-western/src/astroextra_engine.rs:2522-2557` 根据穿越后速度判断。提交 `042abc91` 把 Rust 从根处接近零的 `hit_speed` 符号改为穿越方向。三个旧记录的第二个留点分别为 2024-01-27 天王、2024-04-25 水星和 2024-11-15 土星，夹具中根速度为约 -3e-9 至 -5e-9。当前源码与旧金标的方向口径已经不同；是否所有输入边界一致仍需实际源输出验证。

当前参考 `astroextra_parts/common.py:154-163` 调用 `civil_calendar.py` 的本地民用历：1582 年之前使用儒略历并显示历史纪年；Rust `horosa-ephe/src/civil_calendar.rs:8-9,32-35,75-79` 采用对应规则。旧版本 `astroextra` 使用格里历反算；JD 零又是 Swiss 升落返回 `-2` 时的哨兵，不是真实的公元前升落事件。当前参考如何序列化这一哨兵仍须复录，不能仅因为日期看起来异常就删掉断言。

## 独立复录与未决事项

新增 `scripts/record-astroextra-current-source-samples.py`，设计为从只读参考源码直接执行 6 个旧输入的完整 `analyze_chart`，并分别执行 3 个旧区间的 `calc_stations` 和 1 个南半球高纬 `calc_rise_set`。脚本记录输入、完整相关数组、Python/Swiss 模块信息、实际星历路径和可用文件摘要、旧夹具摘要、关键源码及依赖摘要；输出必须是参考树之外不存在的文件。未从 Rust 读取或生成期望。

2026-11-17 主代理排队运行小样本，便携 Python 完成计算后创建输出文件遭 `EACCES`；用 `C:/Users/mi/AppData/Local/Programs/Python/Python311/python.exe` 和相同输入、输出路径重跑，退出码 0。成功结果记录的 Python 为 3.11.9、Swiss Ephemeris 2.10.03；模块 SHA-256 为 `b2b3277b7fb4b96b2ada7207b1362becbc9a4653903ba92878999558cce23b9e`，读取当前参考树的 `sepl_18.se1`、`semo_18.se1`，哈希分别为 `ca1393ceab3a44fbc895887cf789c68819ae6a1cbc9b22225872dbe4ccd99a66`、`1ca07bd67c24374d77226180c20a4f9996cba013697894810518e7eb582ca4f7`。小样本是直接执行该源码的函数，不能称作便携 Python 的运行结果。

六个 analysis 样本的当前参考 Eros 与 Venus 经度相同，第一组 Eros 为 `291.69266961190544`，与上述 Rust 日志实际值相同，旧夹具为 `65.214663428`；其余五组各自的 Rust 实际值没有出现在截断的旧日志中，因此只能确认当前参考 Eros 与旧 Venus（九位精度）相差小于 `1.3e-10`，尚不能声称这五组已与 Rust 对齐。三个当前参考留点方向均为 `Direct`，与旧 Rust 日志相同。四个 `retflag: -2` 的升落时间当前参考均为 `-4713-01-01 01:00:00`，与 Rust 日志相同；涉及 8 个日期及日期时间叶值。当前参考结果保存在 `.scratch/backend-technique-completion/astroextra-current-source-samples.json`，包含原始输入、完整相关数组及来源信息。

六个 analysis 样本不能替代全部 182 例的来源核验；留点及升落函数样本也绕过了完整 `build_ephemeris` 的其他步骤。为此脚本新增 `--all` 模式：对全部旧输入直接运行完整当前参考 `analyze_chart` 和 `build_ephemeris`，另写新文件并保留旧夹具。主代理 2026-11-17 使用同一系统 Python 3.11.9 执行该模式，退出码 0，182 个 analysis 与 8 个 ephemeris 全部生成，录制内部耗时 13.938 秒；源文件与旧夹具在录制前后哈希一致。原始输出 `.scratch/backend-technique-completion/astroextra-current-source-full.json` 的 SHA-256 为 `b16c1933aa87bb58d0a6a5acc5f47940bafff79e520f7a8c5098eb3a5de0283c`，旧 fixture SHA-256 仍为 `68958773409ad9489487fb255cb5256525bfc291515528e98c539bed486a3a49`。当前参考 facade、关键拆分模块、flatlib、Swiss 模块与星历文件摘要均保存在录制输出中。

将两个独立参考录制按用例索引比对，182+8 个输入及变体逐一相同；以原测试数值容差 `1.50005e-9` 比较旧输出全部字段并检查新字段、数组长度：analysis 的 156266 个叶值中恰有 529 个变化，全部是第 22 项 `Pars Eros` 的经度 182、座内度 182、星座 165；ephemeris 的 30031 个叶值有 11 个变化，即 3 个留点方向和 8 个 JD 零哨兵日期/日期时间。没有新增或缺失字段、数组长度差异。这些变化与前述当前源码分支及版本变更一致；未依据 Rust 输出改写期望。

原生测试迁至 `web/src-tauri/test-data/astroextra-current-source-oracle.json.gz`，其解压字节与当前参考完整原始录制逐字相同。旧原生 fixture 保留不变；测试还验证两份来源摘要及全部 190 个输入/变体一致，并继续按原先块及完整字段比较。映射、压缩方式和源摘要见 [夹具 README](../../web/src-tauri/test-data/astroextra-oracles-README.md)。Web UI 测试引用的旧 fixture 是独立副本，当前保留；它作为 mock 输入的迁移应在其对应 UI 套件中核对。本次未修改生产算法。原生专项复跑结果尚待主代理统一执行。
