# 参考端测试流程重建验证

本批按参考端的收集完整性与子进程隔离方式重建本项目入口，继续维护原有测试、维护账本和专项选择器。参考源码与借鉴范围见 [测试体系复核](2026-11-17-reference-test-system-review.md)，使用约定见 [测试管理](../agents/testing.md)。

## 已实现行为

- `pnpm test:reference -- collect` 收集活动产品目录内测试，检查孤儿、重复归属、失效登记和空的必需套件；Web 源目录内的测试进入原有 Vitest 分类与维护选择器。
- `pnpm test:reference -- run --profile base|full` 逐门执行，记录真实框架的收集、通过、失败、跳过与完成状态。`--gate` 明确标为 scoped；全跳过、进程异常、输出不完整、输入变化以及缺必需环境均不能给出全量通过。
- Node、Python、Rust、Vitest、Pester、Android 保留原始子进程证据。Rust 收集与实际测试身份相核对；失败或截断仍保留已完成目标的真实计数。Windows 使用既有 owned runner 回收子进程。
- 最终 HTTP 录制校验原文件与解压内容散列、来源快照、原始响应散列、请求与完整计数；回放前后核对候选 PID、启动时间、可执行文件与端口。JSON 比较保留精确十进制数字、字段类型及数组顺序，支持多份录制和多个候选身份。
- `pc-operation-v1` 映射可将 Java `/chart` 和 `/astroextra/analysis` 的原始 JSON 参数字节嵌入现有 PC 操作。除完整 Java 响应外，还严格核对 PC 外层六键、版本、操作、内核版本、原输入及 UTC 接收时间；映射文件必须提供散列。来源继续标为 `java-direct`，不冒充参考 PC BFF。
- PostgreSQL 默认不连接数据库。显式配置后仍需验证临时容器、tmpfs、回环端口及数据库集群身份。Android 启动前核对离线 wrapper 缓存；真实 WebView IPC 与命令包装器测试分开。

## 本次实际运行

所有命令均在主工作区串行运行，复用现有依赖和构建目录；没有新建工作树或 Cargo target。

| 命令或证据 | 真实结果 | 范围 |
| --- | --- | --- |
| 重建前的核心回归 | 19/19 失败，模块缺失 | 确认新增能力尚未实现 |
| 重建后的 workflow 与维护选择器组合 | 70/70 通过 | 后续增加的双录制与 Android 缓存测试另行验证 |
| 包含 typed PC 回放的最新 workflow 与维护选择器组合 | **72/72 通过**，退出 0 | 日志 `reference-workflow-all-run-5.log`；包含双录制、Android 缓存和全部 typed PC 外层反例 |
| 两份录制、两个监听进程的实际回放 | 通过 | 核对请求覆盖、候选身份和完整逐例比较 |
| Android 离线缓存预检专项 | 4/4 通过 | 缺缓存不得让 wrapper 首次下载 |
| `pnpm test:reference -- collect --json …real-collection-2.json` | 2112 个测试文件，0 个孤儿，退出 0 | 静态收集，不是 2112 个文件执行通过 |
| `pnpm test:reference -- run --profile base --gate tools-node --json …reference-workflow-tools-node-summary.json` | **153/153 通过**，退出 0，前后输入指纹一致 | scoped/base；包含全部 workflow Node 回归 |
| 同入口的 `tools-python` | 用例 **155/155 通过**，工作流退出 1 | 运行前输入快照无效、前后指纹未确认一致，不能标为该门完成通过 |
| Web 公共桥接四套件及 `web/src/utils/lunarSolarUtils.test.ts` | **5 个文件、209/209 通过**，退出 0 | 确认此前遗漏的源目录测试实际执行；日志 `web-bridge-and-source-current.log` |

Node 正式门的运行标识为 `2026-11-16T19-28-54.716Z-c6126a8d-b6dc-4c93-ada7-4ae8353514ed`；机器报告在 `.artifacts/reference-test-workflow/runs/` 对应目录。先前失败、修复和真实回放日志保存在 `.scratch/backend-technique-completion/reference-workflow-*.log`。这些路径属于验证资料，未混入用户数据或源码交付。

基础流程已在 `e4cb3d24` 提交并正常推送。随后 typed PC 适配先出现真实 RED（15 项中 14 通过、1 失败），实现后同文件 15/15 通过，再运行上表 72 项组合。静态映射登记现占星 25、历史占星 14、Java 分析 9 条；这些映射尚需对重建后的真实服务回放，测试小服务器通过不能替代该次生产入口对照。

## 待验收范围

全仓 Rust、Web、云端和其他门的完整新流程运行尚未完成。Python 门需要在源码冻结后复跑。PG、真实 WebView IPC 和最终回包覆盖缺环境或输入时会明确 blocked，不能由其他门通过替代。

`full` 的最终回包门登记 61 条当前已知案例：Java JDN 13、现占星 25、历史占星 14，以及 PC BFF 9。它们是样本范围，不等同全部技法；Java 直连中的 PC 输入录制也不能替代真实 PC BFF 录制。运行包与源码的构建关联尚未证明，继续记录为限制。


## 最终执行及当前边界（2026-11-17）

20 门完整执行已结束为 `incomplete`，原始逐门计数、失败及缺环境记录见 [全量验证实测](2026-11-17-backend-full-validation.md)。这替代上文执行前的待办状态，不改写历史运行结果。

源码冻结后的收尾工作流：`tools-node` 155/155、`tools-python` 155/155、`reference-final` 61/61 均退出 0，输入快照未变，三者均为 `scoped/full`。九条分析确认来自实际 Java `/astroextra/analysis`；本机 PC operation 映射核对外层协议，来源仍登记 `java-direct`。上文旧称“PC BFF 9”不应解释为旧 PC BFF 最终回包。

最终 61 条使用本轮重新构建并核对监听身份的服务。相邻 TCP 128/128、Web 十文件 287/287、类型及 Vite 构建已通过；原 full 浏览器失败、全量跳过、云端 todo、PG 和真实 WebView IPC 缺失仍保留。工具和最终回包专项不能替代完整 20 门的重新验收。
