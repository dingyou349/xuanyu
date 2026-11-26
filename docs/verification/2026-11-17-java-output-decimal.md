# Java 数字输出与历法来源复核

最终 HTTP 对照首次执行为 61 条中 51 条通过、10 条失败。失败均为 `chart.objects[*].azimuth` 的十进制尾数：Java 为 `5.6843418860808015e-14`，Rust 默认 JSON 为 `5.684341886080802e-14`。两者解析到同一个 binary64 值 `2^-44`，位模式为 `3d30000000000000`。比较器保留严格十进制值比较，没有扩大容差或改写参考回包。

## 输出边界

从参考安装包使用的 Microsoft JRE `17.0.10+7-LTS` 独立执行 `Double.toString`，保存 7,334 条向量，包括所有二进制指数及相邻值、1,024 个确定性位模式、极值和正负 `1e23`。来源文件为 `rust/horosa-ephe/test-data/java-output-number-source.json`，包含 Java 可执行文件、编译器、探针源码和字节码散列。探针源码直接记录在资料中，可重新编译执行；期望没有使用 Rust 生成。

`horosa_ephe::java_json` 以整数运算实现旧 JRE 的十进制停止区间与取舍规则，并保留 JSON 数字类型。算法参照 [OpenJDK FloatingDecimal 源码](https://github.com/openjdk/jdk8u/blob/master/jdk/src/share/classes/sun/misc/FloatingDecimal.java)，最终依据是上述实际 JRE 输出。只在服务和 Tauri 的 `astro.chart` 输出边界转换已计算的 `chart.objects` 浮点字段，保留计算内核、输入回显、其他结果段及整数类型。

实际回归：两层新用例先因短尾数失败；接入后两层均通过，高精度入参 `12345678901234567890.123456789` 原样回显，MC 的浮点位模式和宫位保持。7,334 条独立向量全部通过。Java 相关联合回归中服务 15 项及星历 3 项通过；Tauri 当时 13 项通过、1 项旧历法显示断言失败，原因与复核如下。原始日志为 `.scratch/backend-technique-completion/java-output-boundary-{red,green,complete}.log`，保留每次真实退出码。

## 历法断言维护

旧 `bazi-calendar-oracle.json` 的生成器用 `floor(seconds + 0.5)` 投影 `basisTime`，该字段没有来自完整 Java 八字回包。原生实现对改革前日期使用 JdnHelper 的实际截断路径；把运算顺序调整为 Java 顺序仍不能消除差异，该尝试已撤回，没有保留推测性产品修改。

新增 `scripts/audit/record-bazi-basis-jdn-current-source.mjs`，沿用 83 条原输入，实际调用参考 `/jdn/num` 和 `/jdn/date`，使用当前八字实录的时间偏移；原服务拒绝的三个兼容输入明确保留旧独立偏移投影来源。`web/src-tauri/test-data/bazi-basis-jdn-source.json.gz` 保存每步请求、状态、原始及解码回包、来源和运行包散列。它只证明八字内部的 JDN 显示链，不标成完整八字最终实录。

实际录制有三项与旧投影相差一秒：公元 1000 年立春前后两条、无公元零年一条，其余 80 项相同。维护后的现有能力测试继续核对全部输入、ID、顺序、四柱、九步大运、时间偏移和当前来源，83 条全部通过，命令退出 0；日志为 `.scratch/backend-technique-completion/bazi-basis-jdn-source-green.log`。旧夹具原字节保留。

重建后的实际 HTTP 严格回放已退出 0：61 条收集、61 条通过，失败、跳过、待办、取消均为 0。完整占星 25 条、历史占星 14 条、JDN 13 条、分析 9 条均按原完整回包比较。报告为 `.scratch/backend-technique-completion/reference-final-java-output-report.json`，实际运行目录为 `.artifacts/reference-test-workflow/runs/2026-11-16T21-09-46.993Z-ec436b62-ead1-4ea9-b9df-c4830bff558d/`，候选可执行文件 SHA-256 为 `eff39df64fbea108778f5d226bf5328a824612a2b5addc558ba8cc4557c6f516`。

该次范围为 `scoped / full` 的 `reference-final` 门，不是完整工作流；61 条也不代表全部技法或 258 个来源锚点。其他门的实际执行结果继续在总验收记录补记。
