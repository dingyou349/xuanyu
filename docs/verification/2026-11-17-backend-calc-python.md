# Calc 原始 Python 协议核对

`/calc/cotrans` 和 `/calc/azimuth` 的历史 Rust 入口模拟 Java `CalcController` 先进行的默认值和数值转换；原始 Python `WebCalcSrv` 直接读取请求字段并交给 pyswisseph。新增 `cotrans_python`、`azimuth_python` 分别模拟 Python 入口，原有 Java 入口及其 26 组来源夹具保留。

当前参考 Git HEAD 为 `1f86099610876ae7a4ba6d8c36840a483d57c916`。`scripts/audit/record-backend-calc-python-original.py` 只替换 CherryPy 传输，在进程内直接调用参考 `webcalc.py` 和实际 jsonpickle、pyswisseph；没有执行 Java 控制器，也没有用 Rust 输出生成期望。`rust/horosa-western/test-data/backend-calc-python-original.json` 保留原始请求、完整响应、异常堆栈、运行环境及源码散列。20 例中有 12 个成功响应、8 个来源参数错误响应，录制器退出 0，未出现未处理异常；原始日志为 `.scratch/backend-technique-completion/calc-python-source.log`。夹具 SHA-256 为 `110cdfc7701ce6769a64613853d9dfd268bc0aebef364d7c6d3f90c57188ca26`；录制器 SHA-256 为 `df8f85b9b5b19b26c461ba3addd9a8a73801f368837db87f2d9ae25bd140f0e0`。录制环境为 Python 3.11.7、pyswisseph 2.10.03、jsonpickle 4.1.1。

来源 `cotrans` 必须有 `type`，直接按 Python 值与 `-1` 比较：数字 `-1`、`-1.0` 采用负黄赤交角，字符串 `"-1"`、`-1.9`、`null` 和空数组采用另一方向；缺失则返回 `{"err":"param error"}`。`azimuth` 必须有 `coordType`，样本中的布尔和 C 整数有效，浮点、字符串、缺失及超出 i32 的整数返回该错误。两种方法的样本均接受坐标布尔值、拒绝数值字符串。方法异常由 Python 捕获并返回错误对象；新入口将该对象作为结果返回，由现有服务外层信封包装。

2026-11-17 的真实 RED 日志 `.scratch/backend-technique-completion/western-raw-protocol-red.log` 中，旧 Java 三项测试通过，新增原始 Python 金标测试在 `negative-integer-type` 的未实现占位处失败。随后依来源行为实现原始入口，并在现有套件追加各必需坐标缺失及非法类型的边界。主代理串行执行 `cargo-task.ps1 test --offline -p horosa-western --test calc_coordinates --test planetarium_state_oracle --no-fail-fast -- --test-threads=1 --nocapture`，退出码 0；Calc 五项全部通过，耗时 0.02 秒，包括原 Java 26 组、原始 Python 20 组及必需字段边界。完整输出为 `.scratch/backend-technique-completion/western-raw-protocol-green.log`。

来源样本只覆盖所列有限数值；非有限计算结果仍受现有 Rust 输出保护，未声称与 Python 的非标准 JSON 表示完全一致。服务 HTTP、本机 RPC 及 Web 接线、外层错误信封与其他输入范围须另行验证。
