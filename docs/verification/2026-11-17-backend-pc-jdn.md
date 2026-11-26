# PC 分析与儒略日协议分流

## 已确认的行为差异

PC 的 `astro.analysis` 在 HTTP 已有实现，在 Tauri `pc_operation` 缺失。五项独立来源专项首先实际得到 4 项失败、1 项通过，进程退出 1：分析操作不支持、PC 日期及旧 `jdn/date` 返回 `2000-01-01 11:59:59` 而 Java BFF 来源为 `12:00:00`、显式 Python 日期别名不支持；儒略日数值转换通过。日志 `.scratch/backend-technique-completion/pc-reference-native-red.log`。

新增的 HTTP 日期来源测试先实际得到 404，日志 `jdn-service-red.log`，退出 1；Web 三个端点分别验证普通请求及带 `method/params` 的业务对象，6 项实际失败，日志 `jdn-web-red.log`，退出 1。这些测试在生产路由接线前执行。

Java `AstroExtraController.getBaseParams` 的 141 个可选键不含 `fixedStarOrbMode`，`AstroHelper.getAstroExtraAnalysis` 最后覆盖 `_v=cls1`。直接 Python 则读取 `fixedStarOrbMode`。现有 182 条当前来源记录中，`base` 与 `byMagnitude` 的请求仅差此键，完整结果分别有 7 和 44 条 `fixedStarHits`。HTTP 与原生 PC 的边界测试先校验直接 Python 完整结果，再要求 PC 使用 Java 投影；第二次运行在两端实际均得到 44 而非 7，退出 1，日志 `pc-analysis-boundary-red-2.log`。第一次尝试因测试助手的 `sha2 0.11` 摘要格式化编译失败，不算有效 RED；已改用逐字节十六进制格式化。

## 实现

`horosa-western::astroextra_java::analyze_chart` 共用一次 Java 参数投影，保留五个必填字段、按 `java_parameters::integer` 转换的宫制、141 个可选字段及强制缓存盐。空值按 TransData 缺省处理，无冲突的大小写拼写按原名及小写查找。HTTP 和 Tauri 的 PC 操作均调用该适配器，信封仍回显调用者原始输入；直接 `astroextra/analysis` 保持 Python 请求语义。

`reference_techniques` 同时为 HTTP 和 Tauri 提供 Java `jdn/date`、Python `jdn/python/date` 与 Java `jdn/num`。Java 数值字符串、无冲突的字段大小写、缺省时间、内嵌时间、时区分钟及运算顺序独立处理；Python 原有日期/数值函数与 PC `calendar.jdn-num` 保持原口径。PC `calendar.jdn-date` 单独检查有限数字、小写字段、禁止额外字段及有符号 `HH:MM` 时区。Web 公共桥登记同名端点并保持原参数。旧 Tauri 日期分支删除，避免与共享分发重复；全范围差异仍须按下面的限制逐项验证。

## 来源与测试维护

九条旧 PC 分析请求不在已有 182 条 AstroExtra 或 31 条基础分析记录中。`record-pc-analysis-current-source.py` 单独录制了九条直接 Python 和重建 Java 转发参数后的完整 Python 响应，四个不同转发请求单独计算，五个相同请求复用结果。新记录 SHA-256 为 `0589dc734767c9cb94a89da9bee7fbbd39d0e808e3ee626332ac258e54bcfd2a`。九条直接与转发后的 Python 结果完整相同；相比旧来源，仅前六条 `Pars Eros` 的经度、星座和星座内度数改变，后三条完整回包未变。测试助手只应用这 18 个叶子并检查原值、ID、请求、来源及旧夹具散列，继续使用原完整树比较器及数值政策。

旧 PC 来源 `controlled-J2000-UTC` 和 `controlled-Julian-last-day` 仍作为 PC 日期期望；Python 日期和 PC 数值原有期望来自 `horosa-bazi/test-data/calendar-oracle.json`。原有日期字符串完整比较，原有儒略日数值保留 `1e-9` 绝对容差。新 Java 直接接口另用下述实际录制，完整比较状态、信封、字段和数值，数值零容差，允许相同数值的 JSON 整数与小数表达。

## 验证状态与限制

本次修复前的 PC/JDN 相关筛选曾通过 Tauri 30 项、服务 8 项，共 38 项，日志 `.scratch/backend-technique-completion/pc-jdn-protocol-green.log`。该次在新 JDN 录制测试及本次修复之前，不能作为本次改动后的验证。新 JDN 两项专项在服务与 Tauri 各通过 2 项，共 **4/4**，见下节。完整服务、Tauri、Web 和实际 TCP 验证另记，不能由这些筛选结果推断通过。

上述九条分析来源执行的是当前 Python，Java controller/helper 的参数转发由已核对源码重建；该组 Python 录制本身不是 Java/BFF 的调用。边界样例原日期含斜杠，证明当前 Rust PC 分发及 Java 参数投影，不证明它能通过旧 Spring PC 的连字符日期格式验证。

## Java JDN 最终响应专项（2026-11-17）

`rust/horosa-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl` 的 SHA-256 是 `2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701`。录制汇总 25 条全部开始、返回、解码，错误数为零；其中 13 条为 JDN Java HTTP 请求，既不是 Python 的新录制，也不是 PC 外层操作的新录制。录制器标明 `sourceBuildVerified=false`、`processArtifactIdentityVerified=false`，因此当前运行服务与所核对源码及候选 JAR 的构建对应关系未获证实。

六条 `/jdn/date` 请求覆盖数字、数字文本、无冲突的大写键、儒略历日期，以及大写查询参数配合空对象正文；均返回 200，日期字段逐字比较。七条 `/jdn/num` 请求覆盖正常中午、缺时间落午夜、日期内嵌时间优先于单独时间、斜杠日期、单段时区、带秒时区和 BCE 极值。斜杠日期与单段时区分别实际返回 HTTP 500、`ResultCode: 9999` 和各自完整错误文本；带秒时区的 Java 计算只使用时和分。其余成功值逐数比较，含 BCE 情形的浮点运算顺序。

修复前有效 RED 在两包各 2 项失败，共 **0/4**，日志 `.scratch/backend-technique-completion/jdn-final-reference-red.log`。修复后同一批专项在 Tauri 2/2、服务 2/2 通过，共 **4/4**，退出 0，日志 `.scratch/backend-technique-completion/jdn-final-reference-green.log`。服务测试在进程内 Router 比较全部 13 条 HTTP 请求，以及其中 12 条非 query 请求的原生网关；Tauri 单元测试比较这 12 条对象请求，并按现有 `Err(String)` 包装比较录制的原始错误文本。查询字符串是 HTTP 传输形式，只在 HTTP 测试中覆盖。PC 非法输入测试来自 `operations.v1.json` 合同和旧 PC 样例的派生输入，不冒充本次 Java 实录。

本专项没有核验实际 TCP 路由、WebView IPC、冲突大小写键、全部 Java 错误情况或当前 Python 的最终 HTTP 回包；不能由 13 个输入推广为完整 Java/Python 协议等同。完整包复测仍待主代理执行。
