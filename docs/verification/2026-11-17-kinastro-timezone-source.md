# 数术时区及乾卦显示：当前参考核对

本次按已有合成输入核对数术后端的显示输出，保留历史夹具、完整断言和原数值容差。`UTC+08:00` 的格式与 `出乾入坤`、`出乾入巽` 两个卦象用字均有当前参考来源依据；普通“天干”“干支”和“乾淨→干净”保持原义。

## 来源和录制

参考源码提交为 `1f86099610876ae7a4ba6d8c36840a483d57c916`，录制期间所查源码目录的已跟踪文件无变更。HTTP 连接的是既有 Python 服务，**该运行服务与源码检出是否由同一构建产生尚未证实**；输出中分别保存源码、录制器及原始完整响应散列，未使用 Rust 输出生成期望。

| 来源 | 输入和保存位置 | 已复核变化 |
| --- | --- | --- |
| 北极 AI | 旧 AI 夹具中 3 条原输入；`rust/horosa-contract/test-data/ai-kinastro-beiji-current-source.json.gz`，SHA-256 `39a026765c6d25e16597139a4f873fe079af53fd24cf63020708e8ad7badb9d7` | 各 4 处乾宫行；起盘时区由 `UTC+8` 改为 `UTC+08:00`，快照对应 4 处宫名和 1 处时区。录制器发现额外差异故退出 1，完整回包保留后逐项复核，不能将该录制进程称作通过。 |
| 历史民用日 | 旧 v3.12 夹具中邵子、铁板、北极各 2 条；`rust/horosa-contract/test-data/v312-kinastro-civil-current-source.json.gz`，SHA-256 `1b5dc1f881e917af1d057bad96d2801d1bbf2ee558381ce281cb8fd4fb1fcfcf` | 邵子 1 条时位及快照、铁板 2 条九十六刻及快照恢复“乾”；北极各 8 处宫名，以及 `timezoneText`、时区行和快照。录制器因额外时区差异退出 1，完整回包保留后逐项复核。 |
| 其他四种 AI 入口 | 各选 1 条旧夹具输入重放分金、南极、春子、七政；`rust/horosa-contract/test-data/ai-kinastro-timezone-current-source.json.gz`，SHA-256 `da45031cccf5ba040a9636e75e5fe7fe5f2bad6964167acdbf23a8a0d2cae29d` | 四条的时区行与快照均采用 `UTC+08:00`；七政另有三处乾卦术语，以及 JavaScript 比较时区分正负零的两个数值叶子。录制器因这五项退出 1，完整回包保留后复核。 |
| 共同格式函数 | `rust/horosa-contract/test-data/kinastro-timezone-helper-current-source.json`，SHA-256 `893a8a7bdb91819a14ff0bd798c6e888ede4447920fdfeddad181e24a2224e2b` | 直接执行当前 Python 来源中的原函数定义，9 条包含半小时、负半小时、负零、53 分、45 分及边界时区；核对北极、分金、南极、春子、七政均调用该函数。脚本退出 0；这不是 9 个完整 HTTP 录制。 |

三个录制脚本按旧夹具重建原输入，独占新输出路径；第四个脚本从参考源码 AST 直接执行未经修改的四个格式函数，并核验五个入口的导入和调用点。JSON 数字 `8` 和 `8.0` 的比较采用有限 `f64` 严格等值，数组顺序、对象字段和文本逐项严格核对，不新增数值容差。

## 测试维护范围

北极 3 条 AI 旧输入及历史日 6 条，通过受限助手核验夹具散列、请求身份、参考响应和每个修改前后值；修订后的整个旧投影仍必须等于对应完整来源回包。原本完整 section、snapshot 及历史盘比较继续执行。测试失败诊断不再将结果写入用户的 `.data/`。

其他四个入口各有 1 条同输入的完整参考 HTTP 记录。其余 AI 旧输入和历史日用例只在 `+08:00` 的既有时区字段、相同行和快照中的唯一时区片段采用共享来源函数投影，其他内容继续按旧断言比较。这些其他输入没有重新录制完整 HTTP 回包。七政额外的格局 92 与断语 410 只按已录制源对象身份、全部其他字段及原值核验后投影；其他样例的这两项是来源规则投影，不是逐例重新录制。第 0 条七政原输入另作参考响应的完整既有投影比较，先对三处乾术语作独立断言。

五个原 BFF 单元金标合计 117 条原有成功输入（各 24 条、七政 21 条）同样只投影三个时区显示字段；先校验各原始夹具 SHA-256、按序 ID、输入技法、时区数值、原文和快照唯一行。其 7 种既有整点时区按当前来源共同函数的 `UTC±HH:MM` 规则逐项推导；七政继续按来源表项身份投影格局 92 和断语 410，所有其他内容保留原精确比较。其中七政两条再与下述实际 HTTP 回包完整结果核对，其余 **115 条仍是来源规则投影，不是逐条同输入 HTTP 实录**。

后续七政 `b09` 的断语 410 同时出现在张果断语行和快照；`b17` 的断语 86、262、324 均含“出乾入坤”，分别出现在断语对象、对应行和快照。参考源码 `vendor/kinastro/astro/data/zhangguo_star_in_branch.json` 中的四项原文及编号已核对，文件与本项目随包表的 SHA-256 均为 `2a0487b5b8d3d61d0f968e0ee951bfe5bc874192a191b7cd57772ca2d18ba64c`。参考 `horosa_engine_common.py` 的 `_QIAN_DRY_RE` 与 `_keep_qian` 对这些内容保留“乾”，`webqizhengkinsrv.py` 从已转换断语生成行和快照；410 的该断语在前述实际 HTTP 回包中另有直接记录。历史金标新增的受限投影逐项校验源表散列、编号、原始繁体字串、旧简体字串、行标签和唯一的完整快照行，然后只改对应“干”为“乾”；尤其不会替换断语子串，因为 86 是 324 的后缀。

为核实运行端结果，`scripts/audit/record-qizhengkin-reading-final.mjs` 已录制 `b09`、`b17` 两个历史 BFF 输入的参考 UI 原始 HTTP 端点：重建旧 BFF 布尔性别和度分坐标，额外显式固定 `qizhengKinCurrentYear=2026` 与原回放年一致，逐条保存完整请求、HTTP 状态、原始响应字节及解析包。参考服务 PID 2000、父进程 21700、启动时间 `2026-11-15 04:12:49` 已由主代理核验；脚本仍将 `sourceBuildVerified=false` 与 `processArtifactIdentityVerified=false` 保留为证据边界。JSONL SHA-256 为 `490eb9efea659b653730e64f60b12586a1bb1dcbd46a1f840e57f950db595ef1`，日志 SHA-256 为 `5112c9ca5338ab1fb4e7c53ca44282054e0988f446a5bb0ec9110fac7d467803`；两条均 HTTP 200、ResultCode 0，原始响应分别 150034 和 143262 字节，逐字节 SHA-256 分别为 `5a819324913e64dbc4e60fd8a0e00115175a7a3082112fcc7426a45a4b102099` 与 `e4ff3a7b6e73be51ccf901ea1a916b118013d1e8c7a6bd9fc871d5b715a6188b`。离线审计确认 Base64 解码字节、记录 body、以及两份完整 `Result` 与受控投影逐字段相等；四条断语对象、行与唯一完整快照行均为“乾”。此直连 Python 端点属于参考 UI 的最终后端接口，不能称作旧 Spring BFF 的完整回包。

## 执行记录

主代理在修复前串行运行相关专项，日志 `.scratch/backend-technique-completion/kinastro-timezone-red-2.log` 显示，源码助手校验后真实产品比较仍失败：AI 入口首先出现 `UTC+8` 与 `UTC+08:00` 的差异，七政独立参考用例出现“出干入坤”与“出乾入坤”的差异；历史日和时区边界用例也报告旧格式。此红灯记录不代表修复后的结果。

共享时区显示改为按分钟、银行家舍入和负零正号；文本转换仅增加两处录得的“出乾入坤／巽”上下文保护。主代理在完整契约库串行运行中确认 AI 北极 **1/1** 和 AI 七政 **3/3** 通过；之后发现五种原 BFF 单元金标仍需维护。首次接入来源投影后，主代理复测日志 `.scratch/backend-technique-completion/eastern-five-current-source-green.log`：北极、春子、分金、南极各 **24/24** 通过，七政 **19/21**，上述 `b09`、`b17` 术语差异仍失败，命令退出 101。窄投影接入后主代理复测 `.scratch/backend-technique-completion/qizhengkin-and-shared-current-run.log`：七政测试 **1/1**、内部 **21/21** 通过；同一命令的 shared 套件另有失败，不能混报为七政通过。两条当前最终 HTTP 回包的完整结果守卫随后才接入，尚待重新执行该项测试。本记录不代表全项目、HTTP TCP、桌面 IPC 或 Android 已通过。


后续服务快照测试已复用同一带哈希、输入和来源守卫的投影助手：`rust/horosa-service/tests/ai_qizhengkin_mount_v313.rs` 维护原有快照及真实当前时钟测试。2026-11-17 运行服务专项，2/2 通过，日志 `.scratch/backend-technique-completion/service-current-qizheng-and-secondary.log`。助手的 SHA 格式改为逐字节十六进制，兼容本项目同时使用的 sha2 0.10/0.11；散列内容和固定值没有改变。本次没有增加七政快照的逐例参考 HTTP 录制范围。
