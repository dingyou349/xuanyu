# `/bazi/birth` 原版对照

## 来源与协议

- 参考项目：`Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。
- 服务：本机运行的原版 Java `BaZiBirthController.birth`，请求为合成数据。已确认监听进程为 Horosa Desktop 的 `java.exe`，使用原请求签名与客户端 RSA 解码；不更改参考服务。
- `rust/astrostudycn/test-data/backend-bazi-birth-original.json.gz` 保存 38 组完整解码结果与错误、源码 SHA-256 及服务实际 `astrostudycn-1.0.0.jar` SHA-256（`412902d0a20cbe57da4916845b4c78c8c2dc9c888447a1905f73959cf0e8b986`）。
- 重新录制：先启动参考 Java 服务，指定可选环境变量 `HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_JAVA` 和 `HOROSA_REFERENCE_JAVA_ARTIFACT`，执行 `node scripts/backend-bazi-birth-record-oracle.mjs`。
- 成功响应的 `Result` 为 `{"bazi": <基础命盘>, "gender": "Male"|"Female"}`。基础命盘不含 `direction`、`smallDirection`、`directTime`、`directAge` 或 `directTimeJdn`；这些属于 `/bazi/direct`。

## 实现

`astrostudycn::bazi_birth::legacy(&serde_json::Value) -> Result<Value, String>` 分别调用历法、四柱、神煞、农历等共享计算，组装独立的基础命盘，不调用 `/bazi/direct` 计算。主代理已在 `lib.rs` 注册该模块并将既有时干校验开放为 `pub(crate)`。原 `/bazi/direct` 逻辑未改变。

节气窗口按原版先生成出生时刻两侧至少各四项、再应用纬度偏移，并在太阳时越界时重建窗口。农历按时间算法使用真太阳时或所选基准时刻，展示的 `birth` 与 `solarTime` 仍是真太阳时；农历节气不套用命盘的纬度调整和南半球月柱对冲。儒略历日期按 Java 的儒略日算术顺序进行时刻转换，保留参考端的秒级截断。

测试请求覆盖默认参数、性别、四种时间算法及未知值、东西时区、真太阳时跨日、晚子四种切换、节气边界、公元前两种输入、儒略历和公历闰日、节气纬度调整、南半球月令、命宫、神煞与五行选项。七个错误用例覆盖五个必填项、晚子时干不一致和纬度调整下节气窗口不足。

## 验证状态

- RED：主代理执行 `cargo test -p astrostudycn --test backend_bazi_birth -- --nocapture`，退出码 1；38 组全部因 `not implemented` 或其错误文本不匹配而失败，符合骨架预期。
- GREEN：主代理于 2026-11-16 执行相同命令，退出码 0；1 项测试通过，逐字段比较全部 38 组原版回包及错误，用时 13.19 秒。JSON 数字按数值精确比较，允许 `0` 与 `0.0` 的等价表示，不对近似值设容差。
- 最后一次复跑包含极端纬度窗口错误、时区和真太阳时跨日、晚子独立开关、公元前及儒略历 1500 年闰日的一秒边界。38 组样本不是所有可能输入的穷举。
- 服务 HTTP 与 Tauri 路由、发布集成、完整 crate 回归均由主代理负责，尚未在此专项验证。共享 `java_lunar` 的其他来源视图仍由日历协议专项验证。
