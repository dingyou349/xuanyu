# 后端技法补全：集成验收记录

本批补齐参考技法的 Rust 内核、Java/Python 协议适配及 HTTP/Tauri 入口，并以同输入参考来源维护旧回归。当前清单有 258 个 Java/Python 来源锚点：200 项找到实现、入口、测试源及报告，58 项为账户、存储、权限等范围外能力。锚点不等于独立算法；`identified` 不等于运行等价，库存没有自动提升为 `verified`。

主工作区为 `master`，复用 `target/` 和 `web/dist/`，Rust 构建使用 `CARGO_INCREMENTAL=0`。本轮没有新建工作树、仓库副本或构建目录，没有整体清理 `.data/`。计算、构建和测试由主代理串行执行。

## 实现与来源

七政择日完整扫描、玄学史 26 个真实只读查询、八字/紫微/策天和印度坐标已分批提交。其后补齐历法、六壬、奇门、典籍检索、坐标转换、天文馆、Chart3D、现代关系、小限/日弧/主限/法达等参考入口，并修复本命/历史盘、恒星黄道物理坐标、Java 数字序列化及月历批量缓存。共享领域库由 service 和 Tauri 包装调用，Web 公共桥登记 44 个参考端点名称。

参考录制保留完整请求、状态、原始及解码结果、源码与运行包摘要，旧夹具保留原字节。当前 Java 运行包的构建来源尚未证实，继续标记 `sourceBuildVerified=false`；Python 直连和源码投影分别标注，不能冒充 Java 最终回包。来源、失败及恢复过程见各专项报告和 [全量验证实测记录](2026-11-17-backend-full-validation.md)。

## 最终收尾执行

以下均由实际进程退出及报告取得；专项通过不改写此前 full 的历史结果。

| 范围 | 实际结果 | 日志或报告（`.scratch/backend-technique-completion/`） |
| --- | --- | --- |
| Rust 剩余入口闭环，91 个二进制 | 645 通过、2 失败、0 ignored；两条 Tauri 旧八字来源随后定向 3/3 通过 | `backend-remaining-closures.log`、`bazi-tauri-current-source-green-2.log` |
| Western 完整库及推运盘 | 库 1,524 通过、1 失败；修正未知框架的来源断言后该项 1/1 通过；推运盘 3/3 | `western-current-source-final.log`、`western-framework-default-final.log` |
| 月历完整 Java 对照与入口 | 旧 24 个输入最终 Result 零漂移；API 17/17、contract 1/1、ABI 4/4、BFF 4/4；移除三条活动字段豁免 | `calendar-final-java-green.log` 及 [月历报告](2026-11-17-calendar-final-java.md) |
| 新服务真实 TCP | 128/128，退出 0；30 个协议、26 个玄学史、24 个月历输入各走直连/网关/BFF | `final-tcp-calendar-report.json` |
| 严格最终回包工作流门 | 61/61，退出 0，输入指纹不变；JDN 13、本命 25、历史 14、分析 9 | `reference-final-calendar-report.json` |
| 工具工作流门 | Node 155/155、Python 155/155，均退出 0，输入指纹不变 | `final-tools-node-report.json`、`final-tools-python-report.json` |
| Web 收尾回归 | 10 文件、287/287，退出 0 | `final-web-targeted-report.json`、`final-web-targeted.log` |
| Web 类型及 Vite 构建 | 均退出 0，Vite 34.44 秒，复用 `web/dist/` | `final-web-typecheck.log`、`final-web-build.log` |
| 主题令牌及共享 UI 静态守卫 | 均退出 0，新增共享候选 0 | `final-tokens.log`、`final-ui-sharing.log` |

TCP 使用重新构建的 `target/debug/horosa-service.exe`，SHA-256 为 `157457f5d6c54f6238cc1ddba5f3e03fa20e1b14c49572221ec1b9dbfdfa0112`。端口 8090 和 18091 经配对脚本停止、重建和恢复，保留原数据目录；运行前后核对监听 PID、启动时间、路径及程序摘要。持续服务保持运行，未干预参考端或其他端口。

## 提交记录

| 提交 | 范围 | 状态 |
| --- | --- | --- |
| `01d70ad1` | 七政择日内核和参考适配 | 已推送 |
| `cff857b5` | 玄学史真实数据、26 查询及两端入口 | 已推送 |
| `01173ed5` | 八字、紫微和策天历法 | 已推送 |
| `af8475fb` | 八重合与印度物理坐标 | 已推送 |
| `f9f8b5e7`、`f6b9a2fd` | 最终 HTTP 回包与来源录制 | 已推送 |
| `e4cb3d24`、`b7cdf2d4` | 分层工作流、PC 完整回包重放 | 已推送 |
| `ca36d68e` | 八字日界及历史民用历 | 已推送 |

收尾代码已分为 `e5493037`（完整参考录制）、`244a79af`（Rust 内核、协议与共享入口）、`877ec4cc`（Web 公共桥及玄学史驱动）三个提交。本记录与库存、测试生命周期和旧界面断言维护归入最后的验证批次；正常推送后核对 origin/master。

## 验收限制

20 门 full 实跑最终为 `incomplete`，不能称为全仓通过。后续专项已闭合当时 Rust 的失败，未再执行修复后的整个 workspace；Web 六条失败所在范围本次定向通过，其中一条 AI 用例此前间歇失败的根因仍未证实。浏览器门的 33 失败、56 跳过，以及全量 Web 的 369 跳过继续保留，未由这次专项关闭。云端有 1 todo，PostgreSQL 缺专用环境，真实 WebView IPC 缺运行时证据。

Java/Python 分入口的默认值和错误协议分别验证；PC 严格 schema 与直接参考端点不同。Tauri 包装器测试不代表实际 WebView 或设备验收。HTTP/BFF 比较仅排除各专项事先约定的动态时间/版本字段；天文馆排除 `meta.timingMs.total`，主限既有领域比较按身份分组排序，不能据此声称原始顺序逐字相同。61 条严格最终回包及 128 条 TCP 均是明确样本范围，不能推广为所有技法与参数组合完全一致。

## 库存与收集收尾

库存导入保持全部 258 个来源锚点，刷新引用文件摘要后，工具专项 4/4 及源码检查均退出 0；Python 126、Java 132。最终收集 2,111 个测试文件，归属问题 0。精确路径暂存检查排除了任务外未跟踪文件，归档按原始 SHA 验证；参考数据保留上游字节，空白格式例外仅作用于两组来源资源路径。两份大参考资料的索引内容已核对为 Git LFS 指针。
