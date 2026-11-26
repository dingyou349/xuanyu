# `/calc/azimuth` 与 `/calc/cotrans` 来源核对

参考工程提交 `55c75c5b088252fbd718afeffa6d5bcb59254a0c` 的 `astropy/websrv/webcalc.py` 和 Java `CalcController`。Rust 入口为 `horosa_western::calc_coordinates::{azimuth,cotrans}`：方位角按 `jdn`、观测经纬度、`height`、`temp`、`press` 和坐标系/坐标调用 Swiss；`cotrans` 按参考常量 ±23.44° 转换。输出字段与原版一致；缺少必要参数、非数字和非有限结果返回错误。

`scripts/backend-calc-coordinates-record-oracle.py` 在进程内调用未改动的参考 `WebCalcSrv` 方法，仅替换 CherryPy 请求/响应及 JSON 编码传输；Java 控制器参数转换在录制脚本中执行。`rust/horosa-western/test-data/backend-calc-coordinates-original.json` 保存源码与 pyswisseph 2.10.03 校验值及 26 组实际结果，覆盖两种坐标系、类型默认/转换、地平线折射、气压与海拔、历史日期及坐标边界。

2026-11-16，主工作区由主代理串行运行 `$env:CARGO_INCREMENTAL='0'; cargo test -p horosa-western --test calc_coordinates`，退出码 0，3 项测试通过，其中来源金标逐字段核对 26 例；缺参和非数字参数、Swiss 非有限输出另有错误测试。RED 阶段同命令退出码 1，来源金标在临时未实现入口按预期失败。

本记录覆盖 Rust 计算入口及来源数据；HTTP、本机 RPC 的路由接入与端到端调用需在集成验证中另行确认。
