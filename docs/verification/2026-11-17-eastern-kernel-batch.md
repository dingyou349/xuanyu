# 东方计算内核批次验证

本批在主工作区 `master` 复用 `target/`，补齐出生八字、逆推八字、紫微运限与规则、策天文本和历史历法，以及六壬行年的来源实现。原始来源夹具保留；源码、运行包身份和各项覆盖边界分别见同目录的 `backend-bazi-birth`、`backend-inverse-bazi`、`backend-ziwei-luck`、`backend-reference-texts`、`backend-cetian-calendar` 和 `backend-liureng-runyear` 记录。Java 运行包与所对照源码是否同次构建尚未证实。

2026-11-17 主代理串行执行：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-bazi -p astrostudycn -p horosa-cnyibu --no-fail-fast '--' --test-threads=1 --nocapture
```

命令退出码 0。三个包的单元、全部集成和文档测试共 20 个目标结束，119 项通过，0 失败、0 忽略；各目标报告的测试耗时合计 115.55 秒，不包含编译时间。日志为 `.scratch/backend-technique-completion/eastern-kernels-full-green.log`。其中出生八字覆盖 38 条原 Java 回包，紫微运限包含原 47 条和新增 28 条性别转换输入，逆推八字包含 120 条原 Java 成功或错误输入；策天现代、历史经典、历史 sxtwl 和六壬行年来源专项均通过。测试项数量与夹具中的请求数量不同。

紫微性别转换先由新增完整来源测试复现 21 条差异，再复用已有 Java 布尔转换修复；未知字符串与带空格值按 Java 控制器默认值处理。公元前年份的钟表时间回显保留原输入宽度，历法计算仍采用原验证后的日期。来源规则资源按原字节保留，未用 Rust 输出生成期望。

此批验证计算库。它不代表完整 HTTP、桌面 IPC、Android 构建或整个工作区通过；原始策天 `pan` 完整返回、其他来源协议适配与总验收继续单独处理。既有 AI-mount 的三段来源验证不被当作原始 `pan` 全响应验证。
