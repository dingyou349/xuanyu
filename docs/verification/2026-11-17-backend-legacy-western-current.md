# 返照与西占历史回归的当前来源复核

## 来源和范围

2026-11-17 02:18–02:20（北京时间）串行调用当前参考 Python 原始 handler；参考 Git HEAD 为 `1f86099610876ae7a4ba6d8c36840a483d57c916`，录制前后该参考树无已跟踪改动。请求来自现有测试输入，按核对过的 Java 控制器规则投影；只替换 CherryPy 传输，实际未运行 Java 控制器、HTTP/BFF 或 Rust，不能将这份录制称为完整 Java 端到端结果。录制保留源请求、完整回包、错误及源码、控制器、旧夹具、依赖和星历文件的散列；未覆盖旧夹具。

- `scripts/audit/record-return-adapter-current-source.py`：原 6 项 native adapter 测试的 14 次调用，以及 `ai_return_decimal_reference` 的 6 次原始输入，合计 **20/20 源调用成功**。完整录制 `rust/horosa-contract/test-data/backend-return-adapter-current-source.json.gz`，SHA-256 `df33458a360bfdcf2c1036d90f9ff9c32c6d612f31a590c1be94da672e882209`；日志 `.scratch/backend-technique-completion/return-adapter-current-source.log`。小数字符串照旧夹具直接传入，未转换为分或使用 Rust 输出。
- `scripts/audit/record-western-civil-current-source.py`：`release_v312_western_civil` 原有 5 类各 2 次历史日期调用，**10/10 源调用成功**。完整录制 `rust/horosa-contract/test-data/western-civil-current-source.json.gz`，SHA-256 `ebf1daa81e39a7cf6d294bf43871abec29ab69c93ebc8bd2e7030e505afbe800`；日志 `.scratch/backend-technique-completion/western-civil-current-source.log`。原来的 574 例派生盘录制不含这两个历史日期，不能借用近似输入。

两次使用 Python 3.11.7、Swiss Ephemeris 2.10.03、jsonpickle 4.1.1 和 `SWIEPH`；返照录制使用工作区 `web/src-tauri/resources/ephe`，历史盘使用参考树 `flatlib/resources/swefiles`。两次星历目录各自的完整散列记录在录制元数据中，因此不应把它们视为完全相同的运行环境。调用成功只证明参考响应被采集，不证明本地实现通过。

## 已确认的首差及测试维护

前次 `contract-ephe-india-kin-full-current.log` 中六个返照单测的首个失败值均与本次同输入源值一致：例如地点返照日期为 `2025-12-31 16:47:00`，异地希腊法为 `2025-12-24 17:52:31`，恒星黄道 Lahiri 太阳返照为 `2026-01-01 17:35:21`，历史太阳返照为 `-0043-01-02 23:11:49`。三个小数返照测试的首差也与当前源一致；1500 年龙盘首宫赤纬源值 `23.50522154237353` 与该次原生首差相同。其他字段是否仍有生产差异，须由完整原断言复测判断。

`scripts/audit/extract-legacy-western-current-source.py` 将 6 个小数返照和 10 个历史盘旧输入与源响应逐字段对照，产出 `backend-legacy-western-current-source-overlays.json.gz`，SHA-256 `91bed1c27adb84c69c47ab87b31507751656b5c59555fa6fddcb377668723b9c`。提取器限定字段范围、保留每个旧值及新值、数组顺序和对象 ID；它校验两份完整录制、旧夹具、旧测试来源和请求身份，完整重建 16 个参考响应后才创建新文件。小数样例包括返回时刻相差一秒导致的下游数值变化；两例 3D 盘没有差异。旧夹具保持原字节。

`legacy_western_current.rs` 在测试中核对上述哈希、输入、ID 与每个旧值后应用差异。小数返照仍递归比较完整键集合、数组和数值，沿用 `<1e-8`；历史盘仍递归精确比较，原 v3.13.2 Eros 和日出日落两秒检查保留。原测试用 Uranus 证明返照黄纬改变宫位；当前来源的同输入返照时间变化后 Uranus 不再跨宫，故保留它的两种模式源值检查，并以源中跨宫的 Venus 验证原有「对象宫位变化、宫内行星列表沿用经度归属」语义。native adapter 的旧字面值在辅助函数中保留并核验，结果按同输入当前源比较。

`record-return-adapter-current-source.py` 的原有测试源码散列守卫对应录制前状态；现行测试经本次维护后，直接重录需要先审阅并更新该守卫，不得把新测试输出作为来源。此次纯 Python 提取与身份/旧值/排序负向检查通过；Rust 源文件仅做语法解析，本批专项 Cargo 测试待串行运行。当前不能宣称整套通过，也不能假设所有本地差异均为来源变化。
