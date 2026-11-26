# v3.12 厂商技法历史日期迁移验证

日期：2026-10-29。范围：纯子、鬼谷分定经、南极、七政四余、邵子、铁板、北极、万化仙禽，以及后续真实请求发现的五兆、王极。没有提交或改写现代金标为 Rust 输出。

## 来源与复现

唯一参考为完整 v3.12.0 源码，提交 `e31e684315804409818fcc9a89f7e7d714b03b19`，运行目录 `.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。重点核对 `astropy/websrv/horosa_engine_common.py`、`astropy/websrv/kentang/kinastro_common.py`、各技法 websrv，以及 `vendor/kin_year_domain.py`、七政、五兆、王极的实际算法。

原始 HTTP 审计 `.artifacts/v312-civil-live/report.json` 复现：七政 `1500-02-29` 与参考差 964 项，儒略日偏 9 天；负年七政报时间非法，邵子报参数不正确。新录制的完整上游结果进一步证明同一日期分割错误影响多家，并发现铁板静默回落 2025 年及负年输出宽度问题。

## 修复

- `shusuan_kinastro::split_datetime` 复用历史民用历解析，保留负年份、儒略闰日及改历规则；铁板独立解析器优先走同一入口，避免负年误判后回落固定年份。
- 权威四柱改接 v3.12 `kin_year_domain.extreme_pillars` 的 Rust 实现，保留时区及原有日界设置。鬼谷、南极等在 BCE 域使用其上游明确的四柱回退，不再调用 UI 农历的正年域路径。
- 七政新增民用日期→同一天的外推格里历天文日期桥接，再调用原有 vendor 天文算法。择日与流时结果的日期标签转换回民用历；`same/custom` 流时也经同一桥接。对外本命计算入口接受历史民用日期，内部 vendor 入口明确采用格里历天文年。
- 邵子及铁板完整出生时间按符号加四位年份输出，`-44` 显示为 `-0044`。万化仙禽将内部连续天文年和对外历史年分开：BCE 44 年内部为 -43，对外仍为 -44，连带胎宫、宫干与快照一致。
- 五兆在 BCE 域直接使用上游极端年份四柱及分柱算法；现代分钟节气路径保持原语义，历史日期使用对应源节气接口。王极保留负年解析，历史域的节气、四柱与分柱按源实现；重复四柱计算归并到同一函数。
- 区分两种真实源农历口径：仙禽、纯子对应 Java 历法回退，在本例为一月廿六；五兆、王极直接调用源 `sxtwl.fromSolar`，在本例为二月十五。两条接口分开，避免修复一家的日期时改变另一家源结果。

## 独立整盘金标

`scripts/audit/record-v312-kinastro-civil.mjs` 通过运行中的固定版本参考服务录制完整 `Result`，没有读取 Rust 输出生成期望值。

| 新金标 | 内容 |
|---|---|
| `rust/horosa-contract/tests/data/v312-kinastro-civil.json.gz` | 八家各 `1500-02-29`、`-0044-03-15`；七政增加两日期的 same/custom 流时，共 20 个完整结果 |
| `rust/horosa-contract/tests/data/v312-wuzhao-wangji-civil.json.gz` | 五兆、王极各两日期，共 4 个完整结果 |

`release_v312_kinastro_civil.rs` 逐字段核对完整对象、数组、字符串与数字；8 与 8.0 作为同一 JSON 数值比较，不设置浮点容差。缺失字段与 `null` 分开判定，来源版本和每家至少两个独立用例同时校验。

先失败再实现的日志为 `.data/v312-kin-civil-red.log`、`.data/v312-wuzhao-wangji-red.log`。最终 `.data/v312-wuzhao-wangji-green3.log`：10 个技法测试、24 个完整上游结果全部一致，包含分节正文与 AI 快照。七政原 964 项差异已归零。

## 回归

- `cargo test -p horosa-contract --lib kinds::b_vendor_python`：28 项通过，日志 `.data/v312-vendor-all-final.log`。包含六家既有源金标及北极、仙禽、王极、五兆。既有成功例数分别为纯子 24、鬼谷 24、南极 24、七政 21、邵子 24、铁板 24、北极 24、仙禽 21、王极 18、五兆 38；五兆另有两条 400 参数契约仍由契约层验证。
- `cargo test -p horosa-qizheng --lib`：38 项通过，日志 `.data/v312-kin-qizheng-regression.log`。
- `cargo test -p kinwuzhao -p kintieban`：12 项通过，日志 `.data/v312-wuzhao-tieban-crate-final2.log`，包含五兆四种测试阶段及铁板原有算法测试。
- 扩跑发现五兆旧测试仍假定 32 条成功记录，而现有金标已是 40 条（38 成功、2 无效）。先在 `.data/v312-wuzhao-harness-red.log` 复现，再更新成功记录筛选和计数；原始金标内容没有改动。
- 修改范围 `git diff --check` 通过。服务重新构建后的全站历史日期 HTTP 总审计由主任务统一记录。
