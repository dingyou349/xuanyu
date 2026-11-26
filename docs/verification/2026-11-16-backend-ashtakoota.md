# 八重合后端原版核对（2026-11-16）

## 行为与入口

`horosa_india::ashtakoota::build_ashtakoota(&Value)` 接收参考端的 `inner`、`outer` 两张盘、可选 `maleSide` 与 `siderealAyanamsa`。它复用印度盘的真实恒星月亮计算，返回原版的八项通行和经典分数、总分、Nadi/Bhakoot 化解条件、两人的宿与星座、男方位置和岁差名称。缺少盘或计算资料时返回错误。

男方缺省为 `inner`；只有精确的 `outer` 切换方向。顶层岁差决定响应的 `ayanamsa` 标签及各盘默认模式，而每张盘的 `indiaAyanamsa`、`ayanamsa` 仍按参考端优先级覆盖该盘。`score(groom_moon, bride_moon)` 对有限黄经提供不建盘的原版纯评分，27 宿使用参考源码的段界容差，足位使用原始取整规则。

库导出在 `rust/horosa-india/src/lib.rs`。服务与 Tauri 入口由集成批次接线，其可达性和信封需要另行验证；本报告不声称它们已经完成。

## 来源与金标

原始参考为 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c` 的 `astropy/websrv/webastroextrasrv.py::ashtakoota` 和 `astropy/astrostudy/india/extra_tables.py::{ashtakoota,build_ashtakoota}`，并复用 `primitives.py::segment_index` 与 `india_chart_kernel.py` 的盘面和岁差规则。录制脚本 `scripts/backend-ashtakoota-record-oracle.py` 直接导入该参考 Python 模块，不启动服务；来源文件的 SHA-256 随夹具保存。

本次录制使用便携 Python 的 Swiss Ephemeris 2.10.03；参考 `sepl_18.se1` SHA-256 为 `ca1393ceab3a44fbc895887cf789c68819ae6a1cbc9b22225872dbe4ccd99a66`，`semo_18.se1` 为 `1ca07bd67c24374d77226180c20a4f9996cba013697894810518e7eb582ca4f7`。`rust/horosa-india/test-data/ashtakoota-original.json.gz` 的 SHA-256 为 `ce0177fb1771af7a5032b6f94c6f259b32501380cf7472977e9c25de3ca78040`。夹具是确定性合成输入，不含用户资料；输出分数、索引和条件按完整 JSON 精确比较。

录制时指定参考根和一个**不存在**的输出路径；脚本拒绝覆盖现有文件：

```powershell
& '.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/python/python.exe' -B scripts/backend-ashtakoota-record-oracle.py '<参考根目录>' '<新输出路径>.json.gz'
```

## 专项验证

2026-11-16 由主代理串行执行 `cargo test -p horosa-india --test ashtakoota_original`：退出码 0，4 项通过，用时 5.98 秒。参考评分覆盖 108×108 组宿足，740 组宿界、座界及跨零点输入各比较两个方向；62 个双盘请求覆盖 47 个岁差模式、别名、缺省、男方切换和单盘岁差覆盖。另检查缺盘和非有限黄经报错。

实现前同一专项在返回错误的骨架上退出码 1：评分、边界及双盘 3 项按预期失败，错误输入 1 项通过。上述结果是本次专项，不代表 HTTP/Tauri 联调或整个工作区测试已通过。

2026-11-17 完整印度 crate 复跑中，本套件再次 **4/4 通过**（5.28 秒）；印度全部库及集成测试合计 **126 项通过，无失败或忽略**。完整日志 `.scratch/backend-technique-completion/contract-ephe-india-kin-full-current.log`。共享参考分发的 HTTP 库测试已通过，实际 TCP 及 Tauri 完整联调仍在后续集成批次验证。
