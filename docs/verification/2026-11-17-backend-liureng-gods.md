# 六壬神煞课盘参考对照

## 范围与来源

参考 `LiuRengController.gods` 只在同时给出非空 `yue` 和非 null 的 `isDiurnal` 时构造课盘；仅给其中一个时仍返回 `keCuang: null`。`LiuRengHelper.calcKeCuang` 根据时支、月将、日干支与干寄支生成 `downZi`、`upZi`、`yueIndexs`、`houseTianJiang` 和四课。无效月将在两项同时存在时触发原版错误；不能用固定示例盘代替。

`rust/horosa-contract/src/data/liureng.json` 按原始字节复制自参考工程 `astrostudycn/src/main/java/spacex/astrostudycn/helper/liureng.json`，SHA-256 为 `054af6152ace73bfd7c175ad0aca202a72d067af4878bfa8bf68297da1ae09d2`，本实现读取其 `GanJiZi` 表。参考工程声明采用 AGPL-3.0；该声明本身不证明其中各历史资料的独立权利状态。

参考 Java 的 `genHouseTianJiang` 使用 `zi == guizi` 比较字符串引用，前者是支序常量，后者来自 JSON 解析。实测 66 个含课盘的原版响应均保持 `houseidx = 0`，天将均为贵人至天后的正序，昼夜配对一致。因此本实现重现参考运行行为，而不是自行修正为按字符串内容匹配的其他排法。此现象只针对本次参考运行版本；如果上游修复了该比较，需重新录制并复核。

## 金标与测试

`scripts/backend-liureng-gods-record-oracle.mjs` 向已运行的参考 Java `/liureng/gods` 发送 81 组独立合成输入，并保存完整解密响应、请求、源码哈希和运行 jar 哈希至 `rust/horosa-contract/test-data/backend-liureng-gods-original.json.gz`。运行的 `astrostudycn-1.0.0.jar` SHA-256 为 `412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`；源数据哈希见上。样例包括 12 月将与昼夜组合、12 时辰、10 个日干、晚子时开关、无效月将、缺参以及类型转换。实录 73 个成功响应和 8 个错误响应。

`rust/horosa-contract/tests/liureng_gods_ke.rs` 对强类型契约可表示的 71 组作参考对照：69 个成功样例比较 `keCuang` 完整 JSON，2 个无效月将断言出错；另外覆盖单独提供月将或昼夜、空月将等边界。余下 10 组为原 Java 扁平 API 的缺参或数字/字符串类型强制转换，不由该强类型核心测试证明，需要在适配层单独核验。比较范围是课盘对象，不宣称覆盖其余四柱和神煞字段的全部参考回包。

实现前专项 `cargo test --offline -p horosa-contract --test liureng_gods_ke -- --nocapture`：3 项中 1 项通过、2 项失败，分别复现同时提供月将昼夜时课盘为空、无效月将未报错。主代理于 2026-11-17 复测扩充后的套件，5 项通过、退出码 0，用时 32.88 秒。

## 农历时间基准与平面接口

独立平面适配器 `liureng_gods_reference_api::calculate` 对照完整 Java 结果，而不仅是课盘。主代理在 2026-11-17 串行测试 81 组时，73 个成功请求的首个差异均为 `nongli.jdn`；其中默认请求输入 `timeAlg=1`，原版使用钟表时刻的 `2448029.6875`，适配器误用了真太阳时的 `2448029.690023148`。原因是参考 `BaZi.alignNongliWithTimeAlg` 按选择的计算基准重算整份农历，同时保留 `birth` 与 `solarTime` 展示真太阳时。适配器据此使用同一个农历计算层重算直接时间和当地平太阳时间，强类型 kind 沿用原入口。

额外来源夹具 `rust/horosa-contract/test-data/backend-liureng-gods-algorithms-original.json.gz` 的 SHA-256 为 `9b912c4d5fe14b7632d3f4c13139e434268e90d739557275ef0d3a1c49c5711e`。录制脚本使用 `HOROSA_LIURENG_ALGORITHMS=1` 和指定 `HOROSA_LIURENG_OUTPUT` 新建该文件，不覆盖原始 81 组；12 组分别是四种 `timeAlg` 在跨前一日、跨后一日和 1500 年儒略历闰日的完整回包，参考服务均返回 HTTP 200、ResultCode 0。录制器保存运行时 jar 和源码哈希，**该 jar 与仓内 Java 源码的构建对应关系尚未确认**。

平面接口实现前复测为 1 通过、1 失败（29.16 秒），73 个成功响应各有一处以上差异。修复后主代理于 2026-11-17 执行 `cargo test --offline -p horosa-contract --test liureng_gods_reference_api --no-fail-fast -- --test-threads=1 --nocapture`（与其他契约套件同次运行），进程退出码 0；3 项均通过，用时 40.19 秒。测试逐字段比较 81 组原始结果、额外 12 组时间算法及跨日结果，并核对无效请求。以上测试覆盖有限合成输入，不代表全部日期与参数组合。

服务 HTTP、Tauri RPC 与 Web 接线及其端到端验证仍由主代理负责。
