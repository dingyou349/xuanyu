# 逐技法参考环境与最终结果验收

此项接续 `95f2c736`，目标是逐项补齐全部技法的测试环境和同输入真实最终回包，处理剩余失败并完成严格 full。实施计划见 `docs/superpowers/plans/2026-11-17-reference-technique-validation.md`；原 full 的历史结果不改写。

## 逐项证据检查

新增 `scripts/audit/reference-technique-coverage.py` 与 `reference-technique-coverage.json`。清单逐项绑定参考源码锚点、Java/Python 来源种类、实际参考端点、本机入口、输入场景、录制索引和完整比较规则。录制完整性与候选实际执行分开检查，静态来源登记不自动升级 verified。

检查器拒绝来源缺失/重复/范围外、helper 或跨语言来源冒充、端点和源码漂移、录制/请求/原始及解码响应散列错误、场景遗漏、整树忽略及全局放宽容差。实际执行还必须绑定同一输入、参考回包、比较规则摘要，核对完整计数、候选前后身份和不变的输入快照；只有成功计数或全跳过报告不足以通过。

当前 coverage 清单已登记 **157 个来源、3750 条真实 HTTP 录制**，仍缺 43 个范围内源码锚点。清单不表示其余历史录制不存在，既有 61 条最终回包和其他真实录制继续保留。须逐份审阅来源层级、默认/非默认/边界/非法输入后接入，不能把旧夹具存在视为已完成。

2026-11-17 实际执行：

- 新模块缺失时观察 RED，日志 `.scratch/reference-technique-validation/coverage-red.log`；新增执行完整性回归还观察到输入快照变化未被拒绝的真实失败，保留 `coverage-red-integrity.log`。
- 修正后新增 9 项覆盖检查与既有 4 项库存回归全部通过，退出 0；日志 `coverage-green-2.log`。
- 最初逐项清单 CLI 退出 1，明确列出当时 200 个尚未接入的来源；基线报告 `source-gap-baseline-cli.json` 保留。
- 新测试已进入既有 tools-python 收集范围；统一 collect 退出 0，详细计数保留 `collection-baseline.json`。

## 首批真实 HTTP 对照

新增参考专用录制器 `scripts/audit/record-technique-http.mjs`，只向已经运行的参考端发送审阅后的请求；逐例保存原始请求、状态码、响应字节、解码 JSON 和 SHA-256。录制前后核对参考源码、进程、可执行文件及计划输入；Java 加密响应保留原始与解码两份散列。参考进程身份与源码分别核对，**运行包与源码构建关联仍未证实**，依赖和加载源码身份也不作保证。

新 `reference-techniques` 是 full 的必需门，接入统一 CLI 的 `--technique-plan`。独立诊断入口为 `scripts/audit/replay-technique-http.mjs --plan <计划> --output <新目录>`。重放先审计覆盖清单和所有录制哈希，再核对候选进程；按完整原始请求调用实际 HTTP，比较状态、完整所选 JSON、精确十进制数值和数组顺序，最后再次核对进程与证据输入。其他来源缺失会让总门保持 incomplete，已登记案例仍可执行并报告差异。

| 参考录制 | 条数 | 来源范围 |
| --- | ---: | --- |
| `technique-http-python-calendar-calc-catalog.json.gz` | 419 | 皇极经典/新义、地占目录、Python 节气/生时/农历及坐标计算 |
| `technique-http-java-calendar-calc-catalog.json.gz` | 138 | 八字批语/纳音、卦辞/梅花易、Java 节气/农历/月历及坐标计算 |
| `technique-http-java-calendar-required.json.gz` | 22 | Java 年节气、农历、月历的必填字段缺失与 null |

三份录制均完成、faults=0，参考源码、进程和输入快照前后一致。输入复用现有独立能力套件，并补充必填字段、坐标极点和错误类型。批语和纳音是无参数静态目录，只要求完整默认输出；其他来源分别登记默认、非默认、边界和非法输入。Python 皇极及地占目录自身已带 `ResultCode/Result`，必须比较整层；Python 日历与坐标原始结果则映射到本机 `/Result`。此映射差异不修改参考数据。

实际对照首先得到 557 条中 149 通过、408 失败。其中 371 条属于上述目录信封映射错误；其余揭示 Java 错误 HTTP 状态/错误码、Python 日历错误值，以及 Java 农历起运儒略日的一个 binary64 ULP 差异。产品修复保留 Java 控制器的缺失/null 检查及错误码、Python 的 HTTP 200 错误对象，并按 Java `DateTimeUtility` 的运算顺序重建该起运时间。没有放宽数值容差、删字段或重排数组。

新增来源回归先实际失败，再完成最小修复；22 条缺失/null 样本也观察到失败后修复。旧日历非法输入断言按真实 Python HTTP 行为同步接受非空 `Result.err`，非对象请求仍要求 400。

当前源码验证：

- Rust 服务 lib 完整 **117/117 通过、0 ignored**；日志 `.scratch/reference-technique-validation/service-calendar-batch-full-green.log`。
- 相邻日历契约完整 **17/17 通过、0 ignored**，覆盖历史日期、月历完整结果、类型转换及全部时间算法；日志 `contract-calendar-regression-green.log`。初次命令的参数转发错误保留在 `contract-calendar-regression.log`。
- 停止并核对 8090/18091 两个原受管实例及端口释放，复用 `target/` 离线重建，按原数据目录恢复两实例，健康检查通过。没有清理用户数据。
- 新构建的实际 HTTP 对照 **579/579 通过、0 failed/skipped/todo/cancelled**；候选身份前后核实且输入快照未变。机器报告为 `reference-technique-execution-calendar-catalog.json`，原始逐例请求/响应保留在 `.scratch/reference-technique-validation/candidate-calendar-final/`。
- 完整工具门 Node **163/163**、Python **164/164** 通过，前后输入指纹未变；静态 collect **2113 文件、0 归属问题**。日志分别为 tools-node-calendar-batch.log、tools-python-calendar-batch.log，收集报告 collection-calendar-batch.json。
- **该门总体仍为 incomplete，退出 1**：183 个来源尚未接入；17 个来源的通过不能视为所有技法或 full 验收通过。

后续继续补齐其余来源、消费者、浏览器、PostgreSQL、真实 WebView IPC 及 full 的未执行范围。

## 玄学史只读查询

参考端 `/xuanshi/*` 的全部 26 个来源入口新增 181 条实际 HTTP 录制，文件为 `rust/horosa-contract/test-data/technique-http-python-xuanshi.json.gz`。107 条输入取自现有独立核心、编辑、天象和事件能力套件，仅复用输入；另外逐项录制默认请求、空/零/null 边界、错误字段类型或不存在的标识。参考端对这些字段常返回默认值、空结果或 null，完整保留其实际语义。概览与十年征兆汇总忽略全部参数，只要求完整默认结果，并在清单解释原因。

录制覆盖筛选、分页、简繁检索与显式别名、详情、人物网络、时间线、编辑内容、今日推送及完整微年表。默认微年表响应 **27,815,300 字节**，实际比较全部记录和字段，没有仅比较前几行。非对象和过大传输仍由既有独立能力测试验证本机拒绝边界。

参考源码、两份参考 SQLite 和录制输入在采集前后保持一致；faults=0。两份本机只读 SQLite 资源还分别与参考目录核对为逐字节相同：`public_data.sqlite` 为 `decc8d5a84cbc65481146092f68ccc72b06cf8cb0578382e59598548cf30d36d`，`editorial.sqlite` 为 `19fa6d960efdf7ebec19350f6740446bd05d8637c2d8d2ef7453ab68a0fdcf94`。这次文件核对不证明外部 Python 进程加载的源码/数据库路径，也不取消运行包构建来源未证实的限制。

本机通过实际 `/api/v1/xuanshi/*` 返回原始 JSON；比较规则无字段排除、无数值容差，并保留所有数组顺序。新增 181 条全部精确匹配，连同前批 **760/760 通过、0 failed/skipped/todo/cancelled**。候选身份前后核实、覆盖清单与录制输入快照不变；机器报告 `reference-technique-execution-xuanshi.json`，逐例请求/响应在 `.scratch/reference-technique-validation/candidate-xuanshi-red/`。`red` 目录名表示首次诊断，结果本身没有产品失败，因此本批没有更改产品代码。

前端 `xuanshiBackendEngine.ts` 的显式 `rust-service` 驱动经 `tauriBridge.ts::invokeXuanShiService` 使用此 HTTP 路径，清单保存两个消费者文件的摘要。页面默认 `local-fast` TypeScript 驱动与 `tauri-rust` 是另外的执行路径；本批通过不能代替这些驱动或真实 WebView IPC 验证。消费者摘要当前用于审阅，尚无独立的逐调用自动完整性门。

覆盖审计只有 **157 项 SOURCE_COVERAGE_MISSING**，没有其他完整性问题。因此总门仍为 **incomplete、退出 1**，尚未达到全技法或 full 完成条件。

## AstroExtra 的 Java/Python 最终协议

新增 56 个独立来源入口及 402 条严格比较样本，涵盖分析、合盘评分、谐波/龙首/迁移盘、定向图、时主、细节表、周期、推运、返照、食相、诸方、变换盘、黄道系统和印度过境表。Java 控制器白名单、默认值、类型转换和错误信封与 Python 原始对象分别适配，原工作台及 PC 参数合同继续独立维护。库存登记仍为 `identified`，实际执行证据由覆盖门单独核对。

六份新录制 `technique-http-{java,python}-astroextra{,-fixed-target,-details-fixed-target}.json.gz` 全部完成、faults=0，源码、参考进程、运行包和输入摘要前后一致。原始两份共 274 条观察中，有 24 条定向图/时主/细节表默认或边界输入隐式读取参考端当前时间；原字节全部保留，并以相同计算选项、显式 `targetDate/targetTime` 的 24 条独立补录替代其严格重放身份。计算选项的默认场景允许这一固定时钟上下文，不将实时观察伪装为可重现结果。连同旧 `backend-full-repair-java-final.json.gz` 的 128 条相关真实回包，本批严格比较共 402 条。

初次缺路由、完整协议接入后的 79 条失败、补充投影后的 54 条失败，以及旧样本中的 7 条实际差异均保留诊断日志。按真实参考端和源码定位后修复：

- 补全原始辅助盘/合盘的完整返回字典及定向图重新初始化，恢复遗漏的关系、宿、状态和时间表；保留工作台额外诊断与原始协议的边界。
- 宫头按参考端从第十宫起逐次归一化生成，保留原宫制标签；谐波盘变换前恢复输入对象顺序，避免节点同黄经时的排序差异。
- 反映点、跨盘接触和两宿赤经修正保持参考运算顺序；天体能量表使用相同 Swiss 坐标转换。分析沿用已有请求级快速星历策略。
- Java 边界复用既有数值格式器处理计算所得对象和反映点，修复 `2^-44` 的 Java 十进制输出差异。请求小数、无关数值类型和原始录制不改写。

没有放宽容差、删除计算字段或任意重排数组。新增服务测试按精确十进制数值、完整对象键和数组顺序比较；24 条不可重放的原时钟观察另行保留计数。

本批验证记录位于 `.scratch/reference-technique-validation/`：

| 验证 | 实际结果 | 证据 |
| --- | --- | --- |
| 服务 lib 完整回归 | 118 通过，0 失败/忽略 | `service-astroextra-batch-full-green.log` |
| 追加的 56 个显式 HTTP/native 路由对象边界 | 原能力测试 1 通过 | `astroextra-explicit-route-boundaries.log` |
| 星历库完整 lib | 19 通过，含 7334 个 JRE 数值样本及请求隔离 | `ephe-astroextra-adjacent-green.log` |
| 西占共享计算的两组能力回归 | 37 + 54 通过，0 失败/忽略 | `western-astroextra-adjacent.log`、`western-derived-astroextra-adjacent.log` |
| 星盘封装完整 lib / 现代合盘协议 | 28 / 7 通过 | `kinperchart-astroextra-adjacent.log`、`contract-modern-astroextra-adjacent.log` |
| 前端相关能力 | 18 文件、454 用例全部通过，0 跳过 | `web-astroextra-adjacent.json` |
| 前端类型检查 | 退出 0 | `web-astroextra-typecheck.log` |
| 库存工具 | 5 通过；校验 Java `prenatalSyzygy` 方法与下划线端点的区别 | `inventory-astroextra-anchor-green.log` |
| 完整工具门 / 收集 | Node 163、Python 165 全部通过；输入指纹不变；2113 文件无归属问题 | `tools-{node,python}-astroextra-batch.json`、`collection-astroextra-batch.json` |
| 新构建实际 TCP HTTP | 402/402 通过，0 失败/跳过/todo/cancelled | `candidate-astroextra-fixed-final/report.json` |

重建前核实 8090/18091 的进程、启动时间、程序散列、父进程、托管记录和数据目录；配对停止后确认四个进程及两个端口释放，再复用 `target/` 离线构建并按原配置恢复两实例，健康检查通过。候选身份为新构建的实际监听进程，比较前后再次核实，输入快照未变。

累计登记的 99 个来源、1162 条样本实际重放 **1162/1162 通过，0 失败/跳过/todo/cancelled**，候选前后身份与输入快照一致。机器结果保存在 `reference-technique-execution-astroextra.json`，完整逐例证据保存在 `.scratch/reference-technique-validation/candidate-astroextra-cumulative/`；计数来自实际执行，不以相加代替重放。其余 **101 个来源仍未接入，因此总门继续 incomplete、退出 1**，仅有这些 `SOURCE_COVERAGE_MISSING`，没有其他完整性问题，不能称为全技法或 full 验收通过。

前端公共桥显式开放并验证这 56 个协议名；工作台页面继续使用各自的输入映射，本批相邻回归包含派生盘、定向图、细节表、AI 和合盘消费者。桥接单元测试中的命令替身不是真实 WebView IPC；后者、浏览器全套、PostgreSQL 和其他未执行范围仍待后续完成。

运行包与源码的构建关联仍未证实。新录制列出处理器、主实现、AstroExtra 分片与运行包摘要，但初次录制没有逐项包含 `perchart_parts` 和 `chart_details_more.py`；不得据此证明外部进程加载了所有相关源码。这些来源身份限制与实际回包相等分别记录，旧录制没有事后补写采集时的身份。


## JDN、现代合盘与天空状态的最终协议

新增 12 个来源的 295 条独立真实 HTTP 录制：Python 131 条、Java 131 条和补足 Java 必填条件的 33 条。三份文件为 `technique-http-{python,java}-sky-relative.json.gz` 和 `technique-http-java-sky-relative-required.json.gz`。记录保持完整请求、原始及解码响应、源码/进程/运行包和前后输入摘要；complete=true、faults=0。补录的 Java JDN 使用其要求的连字符日期，3D 输入补齐日期、时间、时区和经纬度；共同输入中原有的失败响应仍保留，不用其充当成功默认场景。

现有工作台接口的项目错误信封继续保留。新增显式 `reference/{java,python}/{jdn/date,jdn/num,germany/midpoint,modern/relative,chart3d/state,planetarium/state}` 协议名复用计算内核，分别保留 Java 缺失/null 错误码、嵌套对象类型异常及 JSON 相位列表解码，和 Python 的 HTTP 200 err 值。只有这十二个命名入口接受来源协议的非对象错误请求；其他原生入口继续拒绝。

初次真实 TCP 对照为 195/295 通过，暴露缺路由、错误状态/信封、Java 数字文本及南半球宫头坐标差异。新入口不存在时的持久回归实际为 590/590 失败；接线后 586/590 通过，剩余四项均是同一个南半球宫位缓存坐标问题。参考 House.relocate 保留翻转前的赤经/赤纬，本机此前从翻转后的黄经再换算造成 binary64 末位变化；修复后完整 295 条录制分别经直接路由和网关共 590 次请求全部严格通过。Java 原始轴点也使用既有 JRE 数字格式器；请求精确小数保持原样。

数值按精确十进制比较，完整对象字段和数组顺序不变。仅排除天文馆 `meta/timingMs/total` 的实测运行耗时，其他元数据和计算图层完整比较。原始 RED 清单、映射和报告保持原字节，最终新入口使用单独的重放计划。

浏览器公共桥新增测试先观察 24 个拒绝入口失败，再登记十二个命名入口；310 项完整能力测试随后全部通过。该命令替身验证不是真实 WebView IPC。新增回归日志为 `sky-protocol-test-red-run.log`、`sky-protocol-first-fix.log`、`sky-protocol-green.log` 与 `sky-bridge-{red,green}.log`，均位于 `.scratch/reference-technique-validation/`。

本批后续验证实际完成：

| 验证 | 实际结果 | 证据（均位于 `.scratch/reference-technique-validation/`） |
| --- | --- | --- |
| 服务整包回归 | 119 库测试、54 集成测试通过，0 失败/忽略 | `sky-service-package-full.stdout.log` |
| 原生命令包装 | 先复现 Java 详细错误丢失；修复后完整 11 项通过 | `sky-native-errors-red.log`、`sky-native-wrapper-green.log` |
| 星历完整 lib | 19 通过，含既有 JRE 数字及请求精度边界 | `sky-ephe-adjacent.log` |
| 3D / 天文馆 / 星盘封装 | 8 / 4 / 17 通过，0 失败/忽略 | `sky-western-adjacent.log`、`sky-kin-adjacent.log` |
| 库存工具 | 6 通过，258 个源码锚点检查通过 | `sky-inventory-tools.log` |
| 新构建实际 TCP HTTP | 295/295 通过，0 失败/跳过/todo/cancelled | `candidate-sky-relative-final/report.json` |

重建前核实两个既有受管实例的 PID、启动时间、程序散列、父进程、托管记录及数据目录；配对停止后确认进程和端口释放，复用 `target/` 离线构建，再按原配置恢复 8090/18091。两端健康检查通过，新候选进程的身份前后核实，重放输入快照未变。没有清理用户数据。

桌面原生命令此前将这些 Java 错误压成通用提示；仅为显式 `reference/` 来源入口保存 `{httpStatus, body}` 完整错误，既有工作台错误行为继续保留。包装测试不能代替真实 WebView IPC。

十二个来源和 295 条录制已合入正式覆盖清单；累计 111 个来源、1457 条样本实际重放 **1457/1457 通过，0 失败/跳过/todo/cancelled**。候选身份前后核实，输入快照未变；机器结果 `reference-technique-execution-sky-relative.json`，完整逐例证据在 `.scratch/reference-technique-validation/candidate-sky-relative-cumulative/`。总门仍为 **incomplete、退出 1**，仅列出 89 项 `SOURCE_COVERAGE_MISSING`，没有其他完整性问题。其余来源及其他 full 门仍未完成，参考运行包与源码的构建关联仍未证明。

本批完整工具门 Node **163/163**、Python **166/166** 通过，前后输入指纹不变；静态收集 **2113 文件、0 归属问题**，前端类型检查退出 0。证据为 `.scratch/reference-technique-validation/tools-{node,python}-sky-batch.json`、`collection-sky-batch.json` 和 `web-sky-typecheck.log`。这些专项与命令包装结果不代替后续浏览器、PostgreSQL、实际 WebView IPC 和全项目 full。

## 术数、八字、紫微与三式的最终协议

本批新增 33 个显式来源协议：22 个 Python 入口覆盖数算、太乙、吴照、奇门、策天及七政择日，11 个 Java 入口覆盖八字、生时四柱、紫微、生年行年、六壬、七政 Moira 和十二宫资料。工作台合同与 `reference/{java,python}/...` 来源协议分别验证；Java 必填字段、原始错误状态和错误信封，以及 Python 根参数、默认值和原始类型回显均保留。

六份独立最终录制为 `technique-http-{python,java}-mancy-final.json.gz`、`technique-http-python-mancy-options.json.gz`、`technique-http-java-mancy-components.json.gz`、`technique-http-python-mancy-controlled.json.gz` 和 `technique-http-python-mancy-boundaries.json.gz`。均 complete=true、faults=0，录制前后参考源码、进程、运行包及输入摘要不变。录制只调用参考端，旧录制没有覆盖；Java 大型最终录制使用 Git LFS 保存原字节。源码与运行包的构建关联仍未证实，也不据此证明外部进程加载的全部依赖和数据路径。

严格回放登记 1226 条确定输入，比较完整最终信封、HTTP 状态、全部对象字段、精确十进制数值和数组顺序，没有字段排除。原有一条畸形随机种子请求无法按同输入重现其随机抽取，原始观察仍保留；服务能力套件单独验证该随机契约，同时以独立参考固定种子的完整抽取记录验证计算和所有返回字段，不把随机观察计入确定性通过数。策天条文、紫微规则和十二宫神目录忽略参数，仅要求完整默认结果；其余入口均核对默认、非默认、边界和非法输入，失败的默认形状请求归为非法输入。

实际 RED 及分阶段修复记录保存在 `mancy-protocol-rerun*.log`、`mancy-all-boundaries.log` 和相应 diagnostics JSON。先观察完整结果差异，再依处理器及领域源码修复：

- 原始 Python 入口直接读取根选项并忽略嵌套工作台选项；保留数字、布尔、空值和日期/时间原始类型的回显，计算时间与展示时间分别处理。
- 皇极和吴照的两个 23 点开关按各自来源语义传入年、月、日、时及递归卦计算；独立补录 24 条闰日夜、立春前夜和普通正午的四种开关组合。皇极经典使用现有逐字节参考资源，历史工作台资料继续保留。
- 八字直排按 Java 控制器转换参数并使用来源农历及节气窗口；紫微接受部分四化表并合并未提供的默认干，直时紫微农历与独立四柱中的真太阳时分别构造，避免共用错误的生时。
- 原始数算展示保留参考端的乾卦与音乐徵字规则，普通干燥/征兆用词继续按来源转换。请求级格式模式在嵌套、错误及异常展开后恢复，旧工作台格式由原金标继续验证。

当前已实际完成的回归如下，日志均在 `.scratch/reference-technique-validation/`：

| 验证 | 实际结果 | 证据 |
| --- | --- | --- |
| 服务整包 | 120 库测试、54 集成测试通过，0 失败/忽略 | `mancy-service-package-full-owned.stdout.log` |
| 全部确定性来源经直接路由及网关 | 1226 条观察、2452 次请求完整匹配；随机契约另计 1 条，诊断差异为空 | `mancy-service-package-full-owned.stderr.log`、`mancy-service-full-diagnostics.json` |
| 合同库完整 lib | 150/150 通过，0 忽略；包含格式模式的错误/异常恢复 | `mancy-contract-lib.log` |
| 八字/紫微与吴照模块 | 46/46 通过，0 忽略 | `mancy-eastern-packages.log` |
| 奇门/策天/目录协议 | 18/18 通过，0 忽略 | `mancy-contract-protocol-adjacent.log` |
| 原生命令包装能力 | 11/11 通过，0 忽略；169 个其他库用例不在此次筛选内 | `mancy-native-wrapper.log` |
| 前端公共桥 | 先观察 66 个入口拒绝失败，修复后 409/409 通过 | `mancy-web-bridge-red.log`、`mancy-web-bridge-green.log` |
| 前端消费者 | 12 文件、92/92 通过，0 跳过/todo | `mancy-web-consumers.json` |
| 数算页面与 AI 快照 | 11 文件、27/27 通过，0 跳过/todo；覆盖皇极、吴照、太玄、神易数、惊觉及四个数算工作台 | `mancy-web-workbenches.json` |
| 前端类型检查 | 退出 0 | `mancy-web-typecheck.log` |

重建前核实两个既有受管实例的 PID、启动时间、程序散列、父进程、托管记录及数据目录；配对停止后确认原四个进程和 8090/18091 均释放，复用 `target/` 离线构建，再按原数据目录恢复两实例，健康检查通过。最初被运行中程序占用的构建失败日志保留为 `mancy-service-package-full.log`，纠正进程生命周期后完成上述整包验证和构建，没有清理用户数据。

本批真实 TCP 回放 **1226/1226 通过，0 失败/跳过/todo/cancelled**，候选身份前后核实、输入摘要未变；逐例证据在 `.scratch/reference-technique-validation/candidate-mancy-final/`。33 个来源合入正式清单后，累计 144 个来源、2683 条样本再次实际执行，结果为 **2683/2683 通过，0 失败/跳过/todo/cancelled**，身份与输入摘要仍前后一致。机器报告 `reference-technique-execution-mancy.json` 保留实际报告原字节，完整逐例证据在 `.scratch/reference-technique-validation/candidate-mancy-cumulative/`。计数来自两次完整执行，没有用相加代替累计重放。

总门继续 **incomplete、退出 1**，仅有 56 个 `SOURCE_COVERAGE_MISSING`，没有其他完整性问题。未接入来源为推运 31、地图 6、印度 4、三类扫描 9 及主星盘 6 个入口。命令包装与前端替身测试不等于实际 WebView IPC，浏览器整套、PostgreSQL、其他来源及全项目 full 仍需独立完成。

本批工具专项 Node **163/163** 通过且输入指纹不变。Python **166/166** 用例通过、0 跳过，但执行期间共享工作区的主题文件发生变化，整体输入指纹改变，因此该次专项总结果正确保留为 **incomplete、退出 1**，不能记为完整稳定通过。日志和机器报告分别为 `.scratch/reference-technique-validation/tools-{node,python}-mancy-batch.{log,json}`；后续源码稳定后仍需重新执行受影响门。静态收集 **2114 文件、0 归属问题**，证据为 `collection-mancy-batch.json`。本批由作者逐项复核差异，没有独立审查代理。

## 西占、印度与七政择日扫描

新增九个 `reference/python/{electionscan,indiaelectionscan,qizhengelectionscan}/{scan,explain,conditiontypes}` 显式来源协议。独立参考 HTTP 录制保留为 `technique-http-python-scans-final.json.gz`（657 条）及 `technique-http-python-scans-historical-types.json.gz`（84 条），共 **741 条**：西占 272、印度 173、七政 296。两份均 complete、faults=0，采集前后源码、运行包及进程、输入摘要不变；来源与运行包的构建关联仍未证实。

输入保留原能力矩阵，再补各服务默认选项、完整目录、ping、非对象请求、类型转换、非法字段、公元前、儒略历闰日、改历缺口、五位年份及解释文本空白。目录是无参数完整文档；其他成功默认场景和错误场景分别登记。完整比较包括所有字段、数值、区间端点与顺序、采样统计和错误信封，没有全局容差或字段排除。

实际 RED 依次揭示缺路由的 1314 次请求失败、接入引擎后的 25 条差异，以及边界修订后剩余 18、14 条差异。最小修复如下：

- 印度宿、瑜伽与宿足使用参考的分段边界；夜间 Choghadia 按五步循环；Panchaka 恢复单次求和模九，并分别定位各组成量的转换点后合并，保留短时段。
- 历史民用输入及输出使用参考的儒略／格里历切换，日出和星期计算使用格里历天文年；保持 Python `datetime.date` 的 1–9999 年边界。
- 三服务保留纪元字段求值和错误捕获顺序；西占解释按参考拆分空格，分钟输出仅移除秒段，避免截断负年或五位年。
- 新薄协议层保留非对象转空字典、解析前 ping、完整根信封和按方法隐藏的内部异常；工作台旧入口继续独立维护。

补录 84 条后再次观察 **14 条观察／28 次双入口比较失败**（`scans-historical-types-red.log`），定位为变宽年份、零年文案、日期分量求值顺序、空纪元容器及印度上界年份。修复后 **741 条观察经直接路由和网关共 1482 次严格比较全部通过**，诊断为空；日志 `scans-historical-types-green-2.log`。第一次 GREEN 的编译错误及修正也保留，没有重写录制期望。

原印度 117 个能力输入和旧 oracle 字节全部保留，旧文件 SHA-256 为 `7da29f8b4f8549ad342acbc550ce2d0221f67493320b9696809476c77ae556eb`。仅 13 个扫描、2 个解释的已核对来源变化在加载时叠加独立最终录制结果；加载器核对该录制 SHA-256、完整状态及每个原请求。其余旧断言继续执行，没有从本机引擎构造预期。

本批源码验证（日志均在 `.scratch/reference-technique-validation/`）：

| 验证 | 实际结果 | 证据 |
| --- | --- | --- |
| 印度／七政完整 lib | 114 / 45 通过，0 失败／忽略 | `scans-engine-historical-green.log` |
| 原西占扫描全部能力矩阵 | 5 通过，0 失败／忽略 | `scans-native-engine-green.log` |
| 西占历史日期相邻回归 | 1 通过，0 失败／忽略 | `scans-western-historical-affected.log` |
| 注册原生命令包装器 | 12 通过，含九协议的 24 条独立完整回包 | `scans-native-wrapper-final-green.log` |
| 前端公共桥及择日消费者 | 8 文件、505 用例通过，0 跳过／todo | `scans-web-consumers.json` |
| 前端类型检查 | 退出 0 | `scans-web-typecheck.log` |
| 库存与逐项覆盖专项 | 实际 RED 后 16 项通过，0 跳过 | `scans-inventory-{red,green}.log` |

服务整包此前实际通过 **175 项**（121 lib + 54 集成，0 失败／忽略），输出 `scans-service-package-full.stdout.log`。该整包执行早于补录后的日期／类型修订；最新修订已执行上表的完整受影响 crate、741 条严格协议与命令／页面回归，最终全项目门仍需重新运行。西占完整 1525 项此前因本轮后续推运／地图还将变更而有意中断，其余未执行范围不记通过，留待来源冻结后的最终 full。

两次重建都先核实 8090／18091 的 PID、启动时间、程序散列、父进程、托管记录与数据目录，配对停止并确认端口和进程释放，复用 `target/` 离线构建，再按原目录恢复并核对 ready。第二次最终构建退出 0（`scans-final-service-build.exit`），新服务实际监听 8090 PID 14020／托管器 41292、18091 PID 21680／托管器 58224，程序 SHA-256 `39f45f95ae1d3d0d3d00eac76881c77d760649337f8f8d28edf2f11614268b01`。没有清理用户数据。第一次整包后外层 PowerShell 管道句柄未释放，仅在核实身份和子命令退出 0 后终止该包装进程，原日志和进程退出状态分别保留。

消费者来源单独登记：西占／印度页面仍经 `zeri/shims/electionScan.js` 使用旧工作台入口；七政页面使用不同的 `qizheng/election/{explain-at,scan-partial}`。显式最终协议相等不证明七政部分引擎已具备同等覆盖。上述 UI 测试核对其真实参数链、结果、错误和快照，替身或命令包装器仍不能代替实际 WebView IPC。

累计正式清单中的 **153 个来源、3424 条样本** 已在最终构建上完整执行真实 TCP 重放：**3424/3424 通过，0 失败／跳过／todo／cancelled**。候选进程身份前后核实，覆盖／库存／录制输入快照未变。机器报告 `reference-technique-execution-scans.json` 保存执行报告原字节，全部逐例请求和响应保留在 `.scratch/reference-technique-validation/candidate-scans-cumulative/`。总门仍为 **incomplete、退出 1**，仅有剩余 **47 个 SOURCE_COVERAGE_MISSING**，没有其他完整性问题；推运 31、地图 6、印度 4、主星盘 6 个来源以及其余 full 门继续实施。

本批最终工具门 **Node 163/163、Python 167/167 全部通过**，0 失败／跳过／todo，前后输入指纹均未变；静态收集 **2115 文件、0 归属问题**，退出码均为 0。证据为 `.scratch/reference-technique-validation/tools-{node,python}-scans-batch.{json,log}` 与 `collection-scans-batch.json`。九来源库存映射在实际 RED 后修正，保留原始能力及两份最终录制；258 个源码锚点检查通过。总体验收仍按上述未接入来源与其他门继续，未将专项合称 full。

## 印度星盘与生时校正的最终协议

新增四个 `reference/{java,python}/india/{chart,rectify}` 显式来源入口。六份独立 HTTP 录制为 `technique-http-{java,python}-india-final.json.gz`（各 148 条）、`-india-stability.json.gz`（各 4 条）及 `-india-events.json.gz`（各 11 条），共 **326 条**，均 complete=true、faults=0，录制前后源码、参考进程、运行包和输入摘要不变。星盘固定 `transitDate=2026-11-17` 后重复采集默认计算选项；校时默认选项也重复采集，完整结果除实测耗时外稳定。来源与运行包的构建关联仍未证明。

Java 适配器保留五项必填校验、白名单、宫制及岁差别名、纪元、GPS 回显、事件 JSON 解码错误、HTTP 状态和完整错误信封；Python 入口按根参数计算，不将嵌套工作台选项提升为根选项。原工作台输入合同继续独立验证。

实际 RED 及逐次修复证据保留在 `india-*-red*.log`、`india-first-dispatch.log`、`india-current-dispatch-run.log` 和相应 diagnostics JSON。根据参考端回包与源码修复：

- 校时复用既有方向经纬度解析器，逐候选使用前一次日出确定日主及相关评分，保留参考端极区拒绝和原宫制标注。
- 事件时间轴改用民用历整数 JDN 与微秒，匹配 Python 日期加减和舍入；正确处理儒略历闰日、公元前、改历缺口及完整无效事件诊断。
- 按 Python 真值及字符串表示处理 RP、卜问流派与事件容器；非对象事件列表项按来源拒绝整个请求。Java 的空文本、对象文本及原始列表分别保留其解码与下游边界。
- 只对成功校时增加命名耗时策略：参考端与候选的 `elapsedMs` 均须为有限非负 JSON 数值，再单独排除此实测耗时。策略仅允许两个校时来源和确切路径；其他字段、数值及数组顺序仍严格比较，星盘和错误回包没有此排除。

事件补录先观察 **30 次／44 次双入口请求失败**，修复后 44 次全部通过，诊断为空（`india-events-{red,green}.log`）。完整 **326 条观察经直接路由和 HTTP 网关共 652 次请求全部匹配**；新增测试沿用既有服务能力套件。

旧 78 例完整校时 oracle 保持原字节，SHA-256 为 `7dc991f8a958d397b29966bf6c048a214a7c08f7371540eb5a7fd6e4ce925559`。加载器核对独立最终录制的文件 SHA、来源、用例身份及原请求，只对已逐树审阅的日出、日主、事件诊断及相应评分变化叠加新来源值，其余旧断言继续执行。改历缺口案例按真实来源拒绝，没有删除案例或从本机结果构造预期；审阅记录 `india-rectification-source-review.json`。

本批已完成的验证（日志位于 `.scratch/reference-technique-validation/`）：

| 验证 | 实际结果 | 证据 |
| --- | --- | --- |
| 印度完整 crate | 126 通过，0 失败／忽略；末次事件类型修订后另跑全部 9 项受影响校时能力 | `india-domain-full-current.log`、`india-rectification-final-regression.log` |
| 最终服务整包 | 177 通过（123 lib + 54 集成），0 失败／忽略，含上述 652 次协议请求 | `india-service-full.{stdout,stderr}.log`、`india-service-full.exit` |
| 注册原生命令包装器 | 完整 13 项通过，含四入口的 24 条独立录制回包 | `india-native-wrapper.log` |
| 前端公共桥及印度消费者 | 先观察 8 个入口拒绝失败；修复后 8 文件、484 用例通过，0 跳过／todo | `india-bridge-red.log`、`india-web-consumers-green.json` |
| 前端类型检查 | 退出 0 | `india-web-typecheck.log` |
| 耗时比较及库存专项 | 观察实际 RED 后通过；完整工具门结果另行记录 | `india-measurement-*-{red,green}.log`、`india-inventory-{red,green}.log` |

重建前核实 8090／18091 两个受管实例的 PID、启动时间、程序散列、父进程、托管记录和数据目录，配对停止后确认原进程与端口释放，复用 `target/` 离线构建，再按原目录恢复并核对 health／ready。最终构建退出 0，新监听进程分别为 52140／32092，托管器为 35972／45900，程序 SHA-256 为 `db73ce22c7b8e8e0a28c8821a3d2c965c89eab384e548588fecade6118c5e62b`。内层测试和构建成功后，外层 PowerShell 仍持有管道句柄；仅在核实其 PID、启动时间和完整命令后终止该已结束工作内容的包装进程，未终止恢复后的服务。证据 `india-service-lifecycle.log`、`india-finished-wrapper-identity.json` 保留，没有清理用户数据。

累计正式清单的 **157 个来源、3750 条样本** 已在上述最终构建上实际执行完整 TCP 重放：**3750/3750 通过，0 失败／跳过／todo／cancelled**。候选进程身份前后核实，库存、覆盖、录制和比较器共 36 个证据输入的前后摘要完全一致。机器报告 `reference-technique-execution-india.json` 保持实际执行报告原字节，逐例完整请求及回包位于 `.scratch/reference-technique-validation/candidate-india-cumulative/`。

总门继续 **incomplete、退出 1**，只列出剩余 **43 个 SOURCE_COVERAGE_MISSING**，没有其他完整性问题。推运 31、地图 6、主星盘 6 个来源，以及消费者完整性、浏览器、PostgreSQL、真实 WebView IPC 和最终 full 仍需继续完成。前端替身和命令包装器通过不代表实际 WebView IPC 已验收。

本批完整工具门 **Node 165/165、Python 169/169 全部通过**，0 失败／跳过／todo，前后输入指纹均未变；静态收集退出 0，详细计数见 `collection-india-batch.json`。机器报告和日志为 `.scratch/reference-technique-validation/tools-{node,python}-india-batch.{json,log}`。Java 完整录制约 65 MB，沿用仓库 Git LFS 保存原字节；其他五份新增录制和旧能力资料分别保留。
