# 历史占星：最终 Java 回包对照

本记录覆盖 12 条既有 BCE 请求和 2 条既有 shared astrology 请求。`reference-final-historical-astrology-all.jsonl.gz` 保存这 14 条实际 `/chart` 调用的请求、原始回包和解码结果：14 条均 HTTP 200、ResultCode 0，录制完成前后参考快照一致。压缩文件 SHA-256 为 `fec5d12b373627127ed699b9cd3ad902b4de34958cef48f78408410cbbe187f8`，解压内容 SHA-256 为 `15069c7b87a21bcf61f53ef196ccec20514b83d4020df51d4bb9c3076b0c3da2`。这些记录未验证运行进程的构建产物与源码的对应关系；两条 shared 旧请求也未保存历史动态缓存字段，录制使用了可恢复的 `sourceRequest`。

主代理运行旧预期的 BCE 测试时，保存了 12 条完整 Rust 实际结果。离线比较显示：前 10 条与本次 Java 结果整树相等；`actual-factory-nondefault-custom-signed` 和 `actual-marked-record-default-reset` 分别有 249、226 处数值差异，最大绝对差约 `6.704e-8`，无键、文本或数组差异。命主度及 `eastPointLon` 在这两条 Rust 结果中均与 Java 回包一致。完整逐路径报告是 `.scratch/backend-technique-completion/historical-bce-rust-vs-final-java.json`。这次比较不涉及 shared 的 Rust 实际结果。

`scripts/audit/extract-final-historical-astrology-java.py` 从既有旧夹具、3.13.2 补充和当前 Python 来源 overlay 重建完整预期，校验两份原始文件、原请求、发送请求、HTTP 响应散列和来源散列，再从本次 Java 结果生成受控补丁。它验证 14 棵补丁后完整结果逐字段相等：每条移除一项 `yearsystem129`，另对上述两条自定义请求保留 Java 的命主度字段和所有对应数值差异。生成的 `release-historical-astrology-final-java-overlays.json.gz` SHA-256 为 `4d1d7554c62b89bcb5e1e2518c006f937e47eb32c3b305e8ddea22e691edd55e`。

两套既有历史测试接入此层，并继续先应用原有来源层。新层核对原请求、样本索引、对象 ID、所有补丁旧值，以及补丁前完整预期树的散列，包含数组长度与顺序。BCE 测试原有日出日落两秒规则仍先执行；完整树散列使用补充记录中的字面时间，其余输出保留逐字段精确比较。主代理已串行执行提取器 `--check`，退出 0，14 棵结果树复核通过；随后运行两个既有 Rust 测试，shared 测试覆盖全部 kind 并通过 1/1，BCE 测试 0/1 失败：前 10 条完全一致，两条自定义请求的精确数值差异与上述 249、226 处离线结果一致。完整日志为 `.scratch/backend-technique-completion/historical-final-java-post-overlay-red.log`。此前基线守卫与编译均未失败；该结果不是整个契约 crate 通过。原测试夹具、原有来源文件和最终 Java 完整录制均保留。


## 两条自定义请求的星历模式核对

主代理在各自的新 Python 进程中，按相同顺序执行相同两条真实 Java 请求映射后的 `WebChartSrv.index` / `PerChart` 完整源码链，分别设置 `HOROSA_EPHE_PATH_FASTPATH=0` 与 `1`。没有人工预热 JD。两次载入的参考源码、已导入模块、157 个星历资源、Swiss 和 jsonpickle 散列相同；逐字核对两份录制脚本，除了模式参数、状态检查及相应输出前缀外无差异。源码执行输出分别为 `.scratch/backend-technique-completion/historical-marked-fresh-fastpath-0.json.gz`（SHA-256 `f4a7cbaa2dccdfc19fbb24adf0f9991e90d417b6f1df9db31b1f1e177bcd2293`）与 `historical-marked-fresh-fastpath-1.json.gz`（SHA-256 `8ff719431f69395da2a924c97cac5e9952bb172574d9a6fca17f1d7d070e4b29`），各 2/2 调用成功；初次 Python 直接创建输出因 ACL 拒绝而退出，之后主代理通过 stdout 传回压缩数据，以 PowerShell 新建文件并校验内容与散列。

离线全树对照仅从最终 Java 结果移除经身份核对的 Java 自有 `predict`、`nongli`、四个参数字段和 `LifeMasterDeg74` 对象；其余所有键、文本、数组顺序与数字均精确比较。两条 fresh0 输出分别与原 14 请求录制的对应 source0 完全一致；fresh1 分别与对应 Java 全树完全一致。fresh0→fresh1 与 fresh0→Java 分别恰为同一组 249/226 数值差异，每一处路径、原值和新值一致，最大绝对差约 `6.704e-8`。差异涉及普通相位、反照点、北斗、北极、纳刹特拉、盘面天体、恒星和两希腊点等字段。此前 Rust 实际结果去除相同 Java 自有部分后与 source0 也完全一致。逐路径原值保存在 `.scratch/backend-technique-completion/historical-marked-fresh-mode-comparison.json`；源码与运行包构建关系仍未证实。该对照为这两条输入确定了星历 fastpath 模式与结果的对应关系，不代表其他请求已全覆盖。

## 源调用链修复后的实际绿色复验

随后完成 Fast 作用域、Fortuna 源调用顺序、setupPhasis 偕日查询，以及模式 0 虚宿原始赤纬和北极星缓存复用修复。最后运行两个既有历史测试：BCE 1/1、shared 1/1，退出 0；12 + 2 条占星输入通过既有完整比较。日志 `.scratch/backend-technique-completion/historical-final-focused.log`。前述失败日志作为修复前证据保留；原比较器、日出日落规则和输入未放宽。调用链及锁的范围见[星历请求作用域报告](2026-11-17-reference-ephemeris-policy.md)。本结果仍不是候选服务真实 HTTP 回放或整个 workspace 通过。
