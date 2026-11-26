# 八字反查后端对照记录

## 来源与接口

依据参考工程 `CommController.inverseBazi` 的 `/common/inversebazi` 和 `BaZiHelper.getBirthes`。Rust 入口为 `horosa_bazi::inverse_bazi::inverse_bazi(&params)`，输入使用原接口的 `Year`、`Month`、`Date`、`Time`、`Count`、`Desc`、`FromYear`，返回解码后的 `{ "Dates": [...] }` 或错误。年月日时先按六十甲子及月干、时干关系校验。`Count` 默认 1、限制为 1 至 3，`Desc` 默认向过去，`FromYear` 默认本地当前年；查找固定使用东八区、东经 120 度和真太阳时。输出保留原版日期、农历文字和顺序，包括跨公元纪年可能重复的结果。

`rust/horosa-bazi/test-data/backend-inverse-bazi-original.json` 保存对正在运行的参考 Java 服务发出的合成请求和完整解码结果，记录参考源码 SHA-256。录制时所用 `astrostudy-1.0.0.jar` 的 SHA-256 为 `bd9ae8650543a2d683e0e9f0af9922d41b7612688d74c71f9b76211c9573e6d8`；这些源码摘要不单独证明运行包与源码由同次构建产生。`scripts/backend-inverse-bazi-record-oracle.mjs` 只向现有服务发起查询；可用 `HOROSA_REFERENCE_ROOT`、`HOROSA_REFERENCE_JAVA` 和 `HOROSA_REFERENCE_JAVA_ARTIFACT` 指定参考源码、服务地址和运行包。

当前 120 组参考请求覆盖六十个年柱和日柱、十二节气月、十二时辰、早晚子时、立春和惊蛰两侧、升降序及 60 年窗口、个数限制、参数默认和数值字符串、无效柱、儒略历、公元前、起始年为 0、跨纪年重复结果和超过 9999 年的日期；时区及经纬度附加参数也按原版忽略。样本并未穷举所有日期和组合，农历与节气仍依赖随包星历的实际范围，缺失资料或不支持的年份会返回错误。

## 验证

实现前主代理在主工作区运行本专项并确认 3 项测试因 `inverse bazi is not implemented` 失败。随后串行运行：

```powershell
$env:CARGO_INCREMENTAL='0'
cargo test --offline -p horosa-bazi --test inverse_bazi_original -- --test-threads=1 --nocapture
```

首轮 34 组退出码 0，3 项测试通过。扩充到 120 组后首次运行有 1 项失败：1912 年小寒后仍处于农历冬月，原版的农历月与节气组合规则没有切换月柱；Rust 最初按节气月直接判断。按 `NongliHelper.getNongLi` 修正这一判定后，最终运行退出码 0，3 项测试通过，120 组参考候选和错误均匹配，测试耗时约 3.92 秒。

此记录仅针对独立 Rust 模块。`lib.rs` 注册、HTTP / 本机 RPC 路由、调用方参数转换及端到端请求由主代理集成和验证；上述专项不代表入口已可达，也不代替 crate 或工作区全量测试。
