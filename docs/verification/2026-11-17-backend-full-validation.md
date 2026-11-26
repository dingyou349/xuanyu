# 后端全量验证实测记录

2026-11-17 上海时间，本轮从 2026-11-16T21:13:23.823Z 至 2026-11-16T23:01:02.868Z。进程退出 1，总状态 `incomplete`。全部 20 门均已处理；未以跳过或环境缺失冒充通过。

输入快照前后相同：`d1fb9d826861778a8904abd9288ea11449fe3b64683ca132b60d95cdc7a2e41f`；HEAD 为 `b7cdf2d43a082f83ba79ab6a2f6d148764ca0b1d`，794 个有改动输入。此指纹不包含忽略的依赖、构建产物、用户数据、运行服务或仓外参考源码。

| 门 | 状态 | 收集 | 通过 | 失败 | 跳过 | 待办 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| rust-workspace | failed | 2919 | 2896 | 19 | 4 | 0 |
| tools-node | passed | 155 | 155 | 0 | 0 | 0 |
| tools-python | passed | 155 | 155 | 0 | 0 | 0 |
| registry-python | passed | 29 | 29 | 0 | 0 | 0 |
| audit-node | passed | 4 | 4 | 0 | 0 | 0 |
| smoke-unit | passed | 7 | 7 | 0 | 0 | 0 |
| gateway | passed | 10 | 10 | 0 | 0 | 0 |
| cloud-unit | blocked | 730 | 729 | 0 | 0 | 1 |
| web-unit-ui | failed | 11424 | 11049 | 6 | 369 | 0 |
| site | passed | 2 | 2 | 0 | 0 | 0 |
| user-native | passed | 29 | 29 | 0 | 0 | 0 |
| oracle-selftest | passed | — | — | — | — | — |
| web-browser | failed | 115 | 26 | 33 | 56 | 0 |
| web-proxy-browser | passed | 6 | 6 | 0 | 0 | 0 |
| cloud-postgres | blocked | — | — | — | — | — |
| pester | passed | 4 | 4 | 0 | 0 | 0 |
| android-unit | passed | 18 | 18 | 0 | 0 | 0 |
| contract-static | passed | — | — | — | — | — |
| reference-final | passed | 61 | 61 | 0 | 0 | 0 |
| webview-ipc | blocked | — | — | — | — | — |

完整逐门结果和原始日志：`.artifacts/reference-test-workflow/runs/2026-11-16T21-13-23.820Z-b1cbfc4b-e3e3-4592-a452-cd4372e2433b/summary.json`。该目录为本机测试制品，不重复提交。

61 条最终 Java 来源 HTTP 结果严格回放通过；其来源、实际 PC 操作包装与 Java 直连的区别见 [测试管理](../agents/testing.md)。这不是全部技法或全部输入组合的等价证明。Android 的 18 条离线单元测试通过，不代表设备端 Rust 交叉编译或真实 WebView IPC 已验收。

云端单元实际为 729 通过、1 todo，因此严格 full 最终将其标为 blocked；流式控制台的初步 passed 不是最终裁定。PostgreSQL 缺专用 tmpfs 容器配置，真实 WebView IPC 缺目标运行时证据。

本轮发现 Rust 19 条失败、Web 单元/界面 6 条失败以及浏览器 33 条失败。包括产品计算差异、已发生参考变更但未维护的旧夹具、过期界面机制断言和浏览器夹具错误；逐项修复和复测后在本文件追加，不改写本轮历史结果。


## 修复后专项复测

以下是上述失败后的独立复测，未改变前述全量历史状态。

| 范围 | 结果 | 日志 |
| --- | --- | --- |
| 原生预测、主限和 PC 端点完整金标 | 退出 0，62/62、14/14、39/39；移除旧字段及整例豁免 | `.scratch/backend-technique-completion/current-final-endpoints-product-green.log` |
| 七政快照、业务与 Moira、次级源码核 HTTP | 退出 0，2/2、5/5、2/2；四条 Moira 最终回包均走两种本机 HTTP 分发路径 | `.scratch/backend-technique-completion/service-current-qizheng-and-secondary.log` |
| 八字阴阳历 | 退出 0，5/5；958 例、579 个年份样本 | `.scratch/backend-technique-completion/bazi-lunar-current-source-green.log` |
| 八字界面计算 | 退出 0，4/4；393 例、396 个元数据结果、48 个辅助结果 | `.scratch/backend-technique-completion/bazi-ui-current-source-complete.log` |

端点使用新录制的同输入 Java 最终结果，原金标保留原字节；旧异常登记按[生命周期](../agents/testing.md)归档到 `docs/testing/archive/endpoint-anomalies/`。八字修正及其来源详见 `2026-11-17-backend-bazi-ui-current-source.md`，已提交并推送 `ca36d68e`。这些专项不代替仍待结束的整库与入口验收。

原 full 的四个 ignored 中，`astro_relative::debug_dump_astrology` 与 `astro_predictive::debug_dump_case` 是无比较断言的临时文件输出工具，源注释明确要求诊断结束即删除。当前已有完整 kind/端点/ABI 回放接替手工查看输出的工作；按测试生命周期从活动套件移除两段，原实现可由 Git 历史追溯，不伪造为新增通过用例。其余两个 kinperchart 来源诊断仍待单独核对，不随此删除。

结论冻结件静态对账补充：原 `expected.json` 的春子 b01 `keValue=1` 与其所指原金标 `6` 已不一致，原 `expected-all.json` 同一字段另有共 14 行旧值与原金标相差 5。原始三方文件保留字节及 42 项输入散列。当前测试先逐行核对旧冻结值与旧来源，仅为这 14 个明确 ID 钉死旧值和原金标值，并单独校验旧去重数 5 与原金标 8，再投影当前独立来源；不将其他旧冻结断言无条件替换为当前数据。该维护尚待结论套件实跑。

西方库及推运盘完整专项于上海时间 08:12 结束，命令为 `cargo test --offline -p horosa-western --lib --test directed_figures_v3132 --no-fail-fast -- --test-threads=1 --nocapture`。库测试 1,524 通过、1 失败、0 ignored，运行 1,702.73 秒；推运盘 3/3 通过，运行 11.25 秒。原始日志为 `.scratch/backend-technique-completion/western-current-source-final.log`，进程退出 101。

唯一失败是维护未知主限框架回退测试时，误将内部归一化的 `aspect` 当作必定返回的 `pdFramework` 字段。独立来源 `backend-pd-parameters-original.json` 的 `defaults/unknown-framework` 以及源码均证明未知值回退至 aspect；普通 aspect 结果不暴露该元数据。测试继续保留 release 的 hyleg 与结果独立性，改为比较未知框架与显式 aspect 的**完整输出**。修正后专项退出 0，1/1 通过，日志 `.scratch/backend-technique-completion/western-framework-default-final.log`；这不是修正后的完整库重跑。

天文馆旧桌面入口的新增边界回归先实际得到 2/4 失败：`latitude/longitude` 方向字符串未搬运至 `lat/lon`，返回缺少纬度；非对象 `params` 的 `unwrap` 被异步任务捕获后变成 500。修复仅位于该分支，保留显式 family 源码核分派；四种坐标写法全部按同一实际 Java 最终回包比较完整结果，只排除已有计时字段，非对象五种输入必须 400 且无 Result。复测 4/4 通过、退出 0，日志分别为 `legacy-planetarium-boundary-red.log` 和 `legacy-planetarium-boundary-green.log`。经进程与端口身份核对后使用项目配对脚本停止并恢复 8090、18091，原数据目录不变。

另对剩余两个 ignored 实际使用 `--ignored` 运行，反映点比较已在当前同输入来源下精确通过；公式交叉校验在 Java 后加的 `LifeMasterDeg74.mansion` 失败。源码 `ChartController` 调用 `BaZi.genLifeMasterDeg`，后者复制太阳 DTO 后改变命度经纬度，保留继承的 mansion；该对象不是 Python 查表函数的输出。公式测试仅把这一具名的 `GenericCN` 对象交由已有完整契约回放验证，其他行星与角点的查表断言保留，两个 ignored 均恢复活动。同步移除整盘比较器旧有的 cantiscia `1e-12` 路径豁免，继续精确比较。两份完整套件退出 0，17 + 3 项通过、0 ignored；包括 25 个反映点输入、25 个完整 26 键盘面、899 个对象的 15 键和 775 个公式对象。日志 `kinperchart-ignored-source-audit.log` 保留原失败，`kinperchart-source-lifecycle-green.log` 保存修正后结果。

剩余入口闭环回归中，Tauri 库实际为 177 通过、2 失败、0 ignored（412.20 秒）；两个失败都仍读取旧八字 UI 录制，分别是日数 24/25 与公元前二月天数 28/29。当前完整参考录制与已推送的历法边界修复一致，不能把旧断言失败当作算法应退回旧值的依据。计划仅更换这两处测试的来源加载器，钉死新旧 SHA、393/396/48 项输入身份，保留现有完整字段比较和容差；截至本段记录时尚未应用及复测。

同一串行命令继续执行的八字历法 4/4（10.05 秒）、阴阳历 5/5（32.69 秒）和完整 UI 4/4（248.80 秒）均已通过；四个星历资源路径集成测试也各 1/1 通过。日志为 `.scratch/backend-technique-completion/backend-remaining-closures.log`。后续契约、ABI、BFF 与结论测试尚在运行，本段不是整条命令通过声明。


剩余入口闭环命令现已完整结束，退出 101，91 个测试二进制的汇总为 **645 通过、2 失败、0 ignored**，测试执行时间合计 2,392.74 秒（另有编译时间）。唯一失败目标为 `-p horosa --lib` 的上述两条八字旧夹具测试；其他目标均已执行到结束。这不是完整 workspace 的重跑：Western 库整套及推运盘此前独立执行，service 的完整与入口专项另有日志。

- contract 库 150/150 通过（324.34 秒），其余 contract 集成套件通过；包含国老 5 项、六壬四课 5 项、六壬参考 API、现代关系、预测协议、奇门、历史盘和各挂载能力。
- C ABI 基础 12/12、金标与字节一致性 4/4 通过（后者 231.51 秒）。
- BFF 5/5 通过（225.85 秒），完整回放 39 kind、1,168 例，另拒绝 120/120 非法输入。
- 结论套件 5/5 通过（354.82 秒）：全例 1,168/1,168，5,500 字段、70 哨兵，无状态不符跳过；日志保留规范中 70 个缺失字段统计，未将其当作已有断言覆盖。
- 服务端点金标通过，kinperchart 库及全部集成目标通过；宿界锚点 10,500 项无差异，来源守卫的预期拒绝由测试捕获。星历库 19/19 通过。

上述 ABI/BFF 仍经过历史 `reference_anomalies.rs` 的三条月历星期字段例外，**不能表述为这些字段与当前参考端一致**。当前已找到完整 CalendarController、CalendarHelper、NongliHelper 源码，下一步使用旧月历全部 24 个原输入对当前实际 Java 最终响应重新录制，检查例外是否仍适用；旧金标保持原字节，不能根据公式或本机输出重写参考值。


两条 Tauri 包装器的旧来源加载已完成维护：`tests::bazi_` 定向运行退出 0，3/3 通过，测试耗时 33.12 秒（另编译 40.24 秒），日志 `bazi-tauri-current-source-green-2.log`。加载器钉死上述新旧文件 SHA，逐项核对全部 393/396/48 项的 ID、参数、选项和年份，仅替换这两处旧来源及已由新完整结果包含的旧手工神煞投影；比较器、容差及 24 段兼容路径保持原约定。首次 PowerShell 调用参数转发失败发生在编译前，保留在 `bazi-tauri-current-source-green.log`，不计为测试失败或通过。此次 3 项专项闭合了原收尾命令的两条失败，但没有重跑全部 179 项 Tauri 库测试。


月历来源缺口现已按当前实际 Java 录制闭合：旧金标全部 24 个原始输入的最终 Result 零漂移，两个入口修复前均在同一星期字段失败，移植批量日缓存及月末递归后完整 API 17/17、contract 1/1、C ABI 4/4 与 BFF 4/4 定向通过。三条登记已归档，活动比较器不再跳过其路径。记录含原始来源散列、失败及恢复过程，见 [月历完整 Java 验证](2026-11-17-calendar-final-java.md)。这是受影响能力的复测，不改写原 full 历史状态。


## 最终服务、工具与 Web 收尾

月历修复后按配对脚本恢复 8090、18091，复用 `target/` 构建退出 0。程序 SHA-256 为 `157457f5d6c54f6238cc1ddba5f3e03fa20e1b14c49572221ec1b9dbfdfa0112`，TCP 运行前后核对同一 PID、启动时间、程序路径和摘要。

| 范围 | 最终实际结果 | 原始证据（`.scratch/backend-technique-completion/`） |
| --- | --- | --- |
| 完整真实 TCP | 128/128，退出 0；原 30 个协议和 26 个玄学史，加全部 24 月历各走直连、网关、BFF；全树精确数值及数组顺序比较 | `final-tcp-calendar-report.json`、`final-tcp-calendar.log` |
| `reference-final` 门 | 61/61，退出 0，输入快照未变；13 JDN、25 本命、14 历史、9 分析 | `reference-final-calendar-report.json` |
| `tools-node` 门 | 155/155，退出 0，输入快照未变 | `final-tools-node-report.json` |
| `tools-python` 门 | 155/155，退出 0，输入快照未变 | `final-tools-python-report.json` |
| Web 定向回归 | 10 文件 287/287，退出 0，54.57 秒；含公共桥、玄学史、原生能力、四份旧测试维护、AI 及源目录阴阳历 | `final-web-targeted-report.json`、`final-web-targeted.log` |
| Web TypeScript / Vite | 均退出 0；Vite 34.44 秒，复用 `web/dist/` | `final-web-typecheck.log`、`final-web-build.log` |
| tokens / UI sharing | 均退出 0；新增共享候选 0 | `final-tokens.log`、`final-ui-sharing.log` |

上述工作流执行均为 `scoped/full`。源代码与测试在运行时保持不变；指纹不覆盖依赖、用户数据或外部服务。九条分析来自实际 Java `/astroextra/analysis`，经本机 PC operation 包装核对完整内外层，不是旧参考 PC BFF 实录；同一执行程序上的严格 61 项保留精确十进制 token 和数组顺序。

Web 全量历史六条失败的相关测试本次均通过；AI 用例曾间歇失败，当前无充分证据判定根因，未因定向通过删除历史记录。原 full 的浏览器 33 失败/56 跳过、Web 369 跳过、云端 1 todo、PG 环境与真实 WebView IPC 限制仍在。修复后的完整 workspace 和全部浏览器门没有重跑；本次收尾专项不是新的全门通过声明。


## 收尾清单复核

最终库存仍为 258 个来源锚点（Python 126、Java 132），200 identified、58 out-of-scope，不自动提升 verified。导入与摘要刷新后，库存工具专项 4/4 和源码漂移检查退出 0；测试收集 2,111 文件、归属问题 0。日志为 `.scratch/backend-technique-completion/final-inventory-tools.log`、`final-inventory-source-check.log`、`final-collection.log`。来源锚点、测试文件存在及静态收集不等于全部运行等价。
