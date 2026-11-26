# 玄语批量对齐：西洋三类传统时限 Rust 原生计算与星阙真实源验收

日期：2026-10-12。以最新 `master/origin/master` `0f982e7` 为基线，应用新建立的 **3～6 技法一个批次、批次末一次全库** 的验证工作流。本阶段先核查了印度占星 Functional Nature 和 Sensitive Points：源码均已有原生实现，因此没有把它们伪装为新进展。本批选择尚未发现对应 Rust 模块的三个西洋时限体系。

## 实际新增的三种技法

1. **Firdaria 法达星限**：原版 `astropy/astrostudy/firdaria.py::compute`，昼盘与夜盘各自的九组主限轮转、七曜主限的七段子限以及北／南交点单期，按原版 (365.2421904) 天／年连续推进。返回原版 `mainDirect/subDirect/date` 结构，没有偷换为印度大运。
2. **七曜 129 年体系**：原版 `astropy/astrostudy/yearsystem129.py::compute`，按昼盘太阳／夜盘月亮为起始七曜，七曜小年分别为 19、25、30、12、15、8、20（合计 129），每主限等分七子限，返回原版行星、顺序、日期。这套来源自原版代码自身标注的「实验性 succession 序列」，本轮仅对齐星阙当前源码，不宣称源口径是唯一古典体系。
3. **Zodiacal Releasing 黄道释放**：原版 `astropy/astrostudy/zreleasing.py::computeLevel`，实现十二星座不同时间主长度、逐级换座与返回起始日期，并精确保留原版最后一期子级 `truncated=true` 和逐层剔除超界时限的递归行为。本次**独立验收并开放 UI 的是 L1→L2，以及 L2 单独时长**；L3/L4 深层递归和完整百年计算没有声称已获得源真值覆盖。

三个技法复用新 `web/src-tauri/src/western_time_lords.rs` 中的原版儒略日、时区和公历日期推进基础设施，新增 `western/timing/compute` 原生 RPC，所有结果直接由 Rust 运行时计算；返回 `completeWesternTimingAvailable:false`，明确缺乏 L3/L4 整套对齐不能假称整体 100% 完成。

## 原版真值如何取得

新建 `scripts/generate-rust-western-time-lords-oracle.py`，它直接导入星阙 Windows 原版 `firdaria.py`、`yearsystem129.py`、`zreleasing.py` 与其实际 flatlib `Datetime`，**真实执行**这三份 Python 源码；不是 Rust 结果、伪函数或人为拼装期表。原版源文件 SHA-256 随 `web/src-tauri/test-data/western-time-lords-source-oracle.json` 保存。

已生成 **76 组源输出**：Firdaria 8 组（4 个真实冻结起始 JD × 昼夜）、129 年体系 8 组（同样日期与昼夜）、Zodiacal Releasing 60 组（4 个起始日期 × 12 星座 L1→L2，外加 12 星座 L2 叶节点），日期包含闰日、年末边界及偏移 `+05:30/+05:45/-07:00/+00:00`。Rust 测试逐字段比较完整源 JSON：行星及日期字符串、数组顺序、截断标签、空值严格相同；浮点型持续时间公差 `1e-8`。运行时绝不读取源 oracle。

## 移动端已有界面功能对齐

西占 `AstroResultStudio` 原已具有 `firdaria` 「法达星限」切换按钮，但此前没有真正对应的时限明细计算。新增 `WesternTimeLordsPanel` 挂载在原技法面板，允许在 Firdaria／129 年体系／Zodiacal Releasing L1→L2 三个模式间切换，并选择 ZR 起始星座。自动读取实际本命盘 `chart.date.jd`、`utcoffset` 和 `isDiurnal`；**缺真实 JD/时区/昼夜信息时禁止计算，不虚构出生参数**。无原生 Rust、响应缺原版必需字段均拒绝展示伪列表。真实 RPC 结果包含主限/子限/起始日期与末期截断标记。

## 验证与保护

按新脚本 `scripts/verify-technique-batch.ps1`，先只对三个技法的 Rust 单元测试和相关 UI 做 fast/batch，最后在一次 final 中完成 Rust 全库 `cargo test --lib`、本批相关 Vitest 和内置 `tsc --noEmit` 的 Vite 生产构建。不再每移植一个时限就跑一次 200 多秒全库测试。保留其他会话未提交的 Android 星历资源、gradlew、神数正传脚本及 oracle 等文件，不纳入提交。

注意：其他原版西洋占星技法，如主限、昼夜交界、星历上下文、Zodiacal Releasing L3/L4、129 年体系完整界面交互，仍需后续独立验收；本批次三类技法的实际源对齐不意味着整个项目所有技法已经完成。
