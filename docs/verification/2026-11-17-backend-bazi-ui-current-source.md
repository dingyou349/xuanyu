# 八字本地历法与完整结果的当前来源回放

本批以参考工程当前 `baziLunarLocal.js` 最终 `buildLocalBaziResult` 的实际执行结果维护现有能力套件。来源使用参考工程锁定并安装的 lunar-javascript 1.7.7；`civilCalendar`、日界解析器及其依赖经 esbuild 在内存中加载，参考算法源码未修改。空浏览器存储的全局缺省为 23 点换日、晚子时用次日干，调用方显式提供的 0/false 仍有效。完整结果的当前年份固定为 2026。这是本地 UI 最终函数结果，不标成 Java HTTP 回包。

## 修复依据与行为

- 当前来源缺省 `after23NewDay` 经过统一日界解析，原生历法仍将缺键当作 24 点换日。修复后按当前缺省换日，同时保持两个独立开关的显式选择。
- 来源流日枚举改为真实民用日号。原生旧实现一直按外推格里历计算二月；现在复用公共民用历法校验，1500 年二月有 29 日，1582 年十月跳过 5 至 14 日。
- 真太阳时及平太阳时校正也迁移到统一民用历墙钟轴，修复古代日期的均时差、跨日和改革缺日，并保留小时/分钟的小数参与换算。极大时刻在浮点阶段按来源验证后再转换为整数，避免溢出。

修复前实际回放分别暴露 `days-1500-2` 少一天、缺省晚子时紫微日号差一天、古代太阳时偏差以及小数小时被截断。日志保存在 `.scratch/backend-technique-completion/` 下的 `bazi-current-source-explicit-extensions-red.log`、`bazi-current-source-behavior-first-green.log`（该轮仍失败）与 `bazi-lunar-current-source-red.log`。

## 独立来源及旧资料保留

两个录制器只执行参考实现，不读取 Rust 结果作为期望；旧夹具保持原字节。测试固定新旧 SHA-256，逐一核对全部 ID、输入、选项与年份，且确认 579 个完整农历年表未变化。

| 资料 | SHA-256 |
| --- | --- |
| 旧 `bazi-ui-oracle.json` | `8f29141b6021ed5ae39d60253262c0a7a526e83b5f86345298877a72279768fe` |
| 新 `bazi-ui-current-source-oracle.json` | `366498d0930360babdee4019839995735d13b6a795189bdf26c188559ff3b867` |
| 旧 `bazi-lunar-oracle.json` | `1cf845acb449c53f2abcfc8a6f9bbaec03601783c0b4186e4323d9c9be0cb59e` |
| 新 `bazi-lunar-current-source-oracle.json` | `1bbf73616fa8ed09ea9bcfe18e1059d53c82a52cca1834e9dde463c7c952f658` |

完整 UI 套件保留数值容差 1e-8、全部参考键、列表长度与顺序。原生已经提供的九个共享八字字段、四柱内部 `tianyiSchool` 与每段大运的 `gong12God` 在测试中逐项声明为扩展后投影；不再任意过滤额外对象键，不删除产品扩展。四柱测试同时确认学派扩展与实际请求一致。

## 实际验证

2026-11-17，主代理在主工作区复用 `target/`，`CARGO_INCREMENTAL=0`，依次执行：

```powershell
cargo test -p horosa --test bazi_lunar -- --test-threads=1 --nocapture
cargo test -p horosa --test bazi_ui -- --test-threads=1 --nocapture
```

两次进程均退出 0：

- 历法 5/5，通过全部 958 组请求（869 个主矩阵有效请求、7 个主矩阵错误请求及 82 个公共选项/小数/极值探针）和 579 个完整年份；日志 `bazi-lunar-current-source-green.log`，测试耗时 32.81 秒。
- 完整八字 4/4，通过 393 组完整结果（378 有效、15 错误）、396 组四柱元数据及 48 组辅助函数结果；日志 `bazi-ui-current-source-complete.log`，测试耗时 250.84 秒。

这些专项不替代 Rust workspace、Java 历法接口、WebView IPC 或全量工作流验收。当前来源夹具及来源摘要为测试资料，不作为生产运行时答案输入。


两条 Tauri 包装器的旧来源加载已完成维护：`tests::bazi_` 定向运行退出 0，3/3 通过，测试耗时 33.12 秒（另编译 40.24 秒），日志 `bazi-tauri-current-source-green-2.log`。加载器钉死上述新旧文件 SHA，逐项核对全部 393/396/48 项的 ID、参数、选项和年份，仅替换这两处旧来源及已由新完整结果包含的旧手工神煞投影；比较器、容差及 24 段兼容路径保持原约定。首次 PowerShell 调用参数转发失败发生在编译前，保留在 `bazi-tauri-current-source-green.log`，不计为测试失败或通过。此次 3 项专项闭合了原收尾命令的两条失败，但没有重跑全部 179 项 Tauri 库测试。
