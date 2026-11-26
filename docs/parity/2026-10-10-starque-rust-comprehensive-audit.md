# 星阙 → horosa-mobile Rust 后端：全技法对齐审计与修复账本

审计基准：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows`，已注册的星阙源码快照 `Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`。
目标：生产环境使用原生 Rust 实时计算；输入相同参数时，与星阙原始 Python / Java 规则逐字段、逐数值一致，不以静态夹具代替算法。

## 最新对齐结果（按技法分别验收）
### Cartomancy／Sibilla 52 张完整排盘与中文报告（master 阶段）

新增 `tarot_oracle52_report.rs`：真实原生 Rust 计算 52 张牌的完整18字段对象和牌阵综览、逐牌详解、综合断语、定局、相邻／镜像／桥接、计数链、计时、按需澄清牌、出生流年与单张尾句。**720/720** 组原版真实 JavaScript `buildReading` 完整对象及 `buildReadingText` 全文逐字一致；专项 Rust **2/2**、原生 RPC **1/1**；全库 Rust **206/206**、前端定向 **39/39**、TypeScript 检查通过。保留原版 Cartomancy 可用凯尔特十字、Sibilla 不可用的限制；异构牌系占星显示「—」，不虚构 Sibilla 独立历史场景义。新端点 `tarot/oracle52-full-report`，能力仅限完整52张确定性报告；移动端 UI／导出和整体塔罗尚未完成。中文验收见 `docs/parity/2026-10-11-tarot-cartomancy-sibilla52-full-report-source-golden-zh.md`。


### Lenormand／Kipper 36 张原版完整排盘与「组合读法」报告

新增 `tarot_oracle36_report.rs`：对真实 Rust 的雷诺曼和 Kipper 36 张洗牌、九宫与 Grand Tableau 运行完整18字段排盘、动态摘要、逐牌解读、出生／流年和专属组合段。**320/320** 组原版 JavaScript `buildReading` 结构及完整 `buildReadingText` 文字严格相同；专项 **2/2**、原生 RPC **1/1**，Rust 全库 **203/203**、前端定向 **39/39**、TypeScript 检查通过。修复原 native 36 牌的全逆／三指定逆位及尊位注入与 Grand Tableau 计算顺序。端点 `tarot/oracle36-full-report` 明确限定 `completeOracle36ReportAvailable=true`；全局塔罗、导出和移动端 UI 未完成。详见 `docs/parity/2026-10-11-tarot-lenormand-kipper-full-report-source-golden.md`。


### 核心78张塔罗整篇确定性报告、生命牌、开钥与单张尾句（master）

新增 `tarot_report_tail_engine.rs`：通过本次出生日期动态归约人格／灵魂／流年牌，从真实 `reading.ook` 生成金色黎明／托特五操作开钥摘要，按真实抽牌数量添加单张尾句。原版 `buildReadingText` 的 **1440/1440** 个完整报告全文逐字一致，含 1176 例生命牌、144 例开钥和 736 例单张尾句；另有原生 RPC 集成 1/1 通过；最终 Rust 全库 **200/200**、前端定向 **39/39**、TypeScript 检查通过。`tarot/complete-core-reading` 返回 `reportTail`、完整 `reportPreview`、限定四核心牌组的 `completeCoreReportAvailable=true`。全局完整塔罗、其他神谕牌组、AI/PDF 导出和移动端 UI 仍 pending。详情见 `docs/parity/2026-10-11-tarot-core-full-report-tail-source-golden.md`。


### 四大核心牌组「定局＋对读」完整文本原版对齐（master 阶段）

新增 `tarot_report_verdict_pair_engine.rs`：根据本次真实 Rust 排盘动态生成 Yes/No 八法、精华牌/愚人22、相邻/镜像/桥接、按需澄清牌、三张分组数值加法、计数链、组合征象及护栏、五计时方法、宫廷伴牌指认和马赛对读全文；同时把原版合法 `verdictMode` 八模式白名单修回统一 settings。原版 JavaScript `buildReadingText` 真实运行生成 **2016/2016** 组报表、每组含有效设置逐字段及全文字节对照（1928组有定局、1490组有对读）；专项 Rust **2/2**、原生 RPC **1/1**，最终 Rust 全库 **197/197**、前端定向 **39/39**、TypeScript 检查通过。端点 `tarot/complete-core-reading` 增加 `reportVerdictPairs` 并更新 `reportPreview`。完整生命牌、开钥、雷诺曼、导出/前端仍为 pending，详见 `docs/parity/2026-10-11-tarot-report-verdict-pair-source-golden.md`。


### 四大核心牌组「逐牌详解」「综合断语」报告源码对齐（master 阶段）

新增 `tarot_report_detail_engine.rs`：按星阙原始 `reportText.js` 实时生成逐牌位义、原始牌名及对应、三轨牌义/十三逆位模式、交叉/尊位和大牌加盖，并按 native summary 计算花色、元素、阴阳、重复数字、三态、行星与星座聚集等「综合断语」全文；上一阶段统一排盘对象同时补齐真实 overlay 数据链。**768/768** 个原版报告正文字符串与加盖对象严格相等（其中4组真实加盖）；专项 Rust **2/2**、原生 RPC **1/1** 通过；最终 Rust 全库 **194/194**、前端定向 **39/39**、TypeScript 检查通过。端点 `tarot/complete-core-reading` 增加 `reportDetail` / `reportPreview`；完整定局/对读/生命牌/导出/UI 仍 pending。详见 `docs/parity/2026-10-11-tarot-report-detail-synthesis-source-golden.md`。


### 四大核心78张牌的完整排盘对象与报告「牌阵综览」（master 阶段）

新增 `tarot_reading_envelope.rs`：原生 Rust 动态组装星阙 `buildReading` 的完整18字段（含完整抽牌卡对象、全部有效设置、摘要、对读、开钥、指示牌、底牌/切牌），并生成原始 `reportText.js` 的「牌阵综览」全文。**576/576** 组真正原版排盘完整对象与综览字符串逐字段一致，专项 **2/2**、RPC 端到端 **1/1** 通过，最终 Rust 全库 **191/191**、前端定向 **39/39**、TypeScript 检查通过。原生端点 `tarot/complete-core-reading` 明确报告 `completeReportAvailable=false`，不能误认为逐牌详解、定局、导出 UI 已实现。详情见 `docs/parity/2026-10-11-tarot-full-reading-overview-source-golden.md`。


### Visconti-Sforza／Minchiate 历史扩展牌原生 Rust 移植（master 新阶段）

新增 `tarot_historical_engine.rs`：真实保留原版 Visconti 78 张和 Minchiate 97 张的专用 `*_trump` / `minchiate_minor` 类型、原始牌库/五种牌阵，Rust 动态洗牌、横牌、逆位、尊位、牌底/切牌、大牌加盖及马赛两牌对读。通过原版 JavaScript `buildReading` 冻结的 **720/720** 组真实排盘逐字段校验，所有塔罗子模块回归 **42/42**、原生 RPC **1/1**；最终 Rust 全库 **188/188**、前端定向 **39/39**、TypeScript 检查通过。同时修复 `tarot_pair_engine.rs` 对 Minchiate `number:null` 的 JavaScript 数值强转语义，不影响原 6,241 双牌 golden。完整报告详见 `docs/parity/2026-10-11-tarot-historical-visconti-minchiate-source-golden.md`。原历史 Dummett A/B 实际洗牌、存世 74 张实物牌复原、完整塔罗总入口仍未完成。


### Etteilla 埃特拉 78 张创世周与双指示牌源码对齐（master 阶段）

新增 `tarot_etteilla_engine.rs`：保留原版78张 etteillaNumber、前8创世周 etteillaWeek、男 Card1 / 女 Card8 原版 etteillaSig；使用已验证的 native Rust 洗牌、7牌阵、第一逆位、双指示牌剔除、元素尊位、底牌/切牌、大牌加盖与动态 pair 关系。**462/462** 星阙原始 `buildReading` 全结构逐字段完全对齐；专项 3/3、原生 RPC 1/1；最终 Rust 全库 **184/184**、前端定向 **39/39**、TypeScript 均通过。局部接口 tarot/etteilla-reading 已接入；全塔罗仍 pending。源文件 SHA 和复现见 `docs/parity/2026-10-10-tarot-etteilla-source-golden.md`。


### 维尔特／BOTA／埃及式大陆派真实 Rust 对齐（master 独立阶段）

新增 `tarot_continental_engine.rs`：分别使用 Wirth 22 张、BOTA 78张（可选第79空白牌）、Egyptian 22张原版结构和支持的牌阵；实现动态洗牌、三指定逆位/全逆/首张逆位、人物指示牌（英文星座键严格区分大小写）、交叉横置、牌底/切牌、22大牌子集、大牌加盖和马赛两两对读。由星阙 `reading.buildReading` 真正运行冻结 **1080/1080** 排盘并逐字段比对；专项 3/3、原生 RPC 1/1 通过，最终 Rust 全库 **180/180**、TypeScript 通过、前端定向 **39/39**；完整 tarot 主入口仍 pending。详见 `docs/parity/2026-10-10-tarot-continental-source-golden.md`。


### 扑克占卜／Sibilla 52 张真实源排盘（master 阶段）

新增 `tarot_oracle52_engine.rs`：采用星阙原版的扑克 4 花色×13 及 Sibilla 52张扑克同构定义，原生 Rust 52张洗牌、逆位/三指定/全逆、凯尔特交叉横置、完整牌位置、底牌、切牌、剩余序列。由真正的 `reading.buildReading` 生成并逐字段核对 **378/378** 条真实排盘（含两副 104 张完整卡对象）；专项 3/3 和原生 RPC 1/1 已通过；最终 Rust 全库 **176/176**、前端定向 **39/39**、TypeScript 通过。其他历史牌组及完整 tarot 继续保持 pending。详见 `docs/parity/2026-10-10-tarot-cartomancy-sibilla52-source-golden.md`。


### 雷诺曼／Kipper 36 张双神谕牌源代码真实对齐（已在 master 验证）

新增 `tarot_oracle36_engine.rs`：两副各36张原始牌、洗牌及4种适用牌阵，牌阵成句、九宫盒和 Grand Tableau 的宫位、男女指示牌、行列/过去未来、镜像、跳马与四角。Kipper 按自身 01/02 主牌和编号宫位，未套用雷诺曼 28/29 本人牌和36宫名；112组真实原版抽牌、20组 GT、10组边界均逐字段一致；Rust 专项 4/4、RPC 1/1，最终 Rust 全库 **172/172**、前端定向 **39/39**、TypeScript 通过。详细结果见 `docs/parity/2026-10-10-tarot-lenormand-kipper36-source-golden.md`。按现行要求提交到 `master` 并推送 `origin/master`。完整塔罗仍保持 pending。


### 2026-10-10 新增：马赛对读完整计算核心

完成 tarot_pair_engine.rs 的十进对、和21补牌、7组配偶、数字度进化/退行/共振与原版牌面视线互动，正确处理马赛 VIII/ XI 力量正义互换及 79 张含空白牌。星阙原版函数生成 **6241/6241 全有序双牌 + 11 多牌组 + 192 组真实 buildReading** 源输出均逐字段一致；原生路由 tarot/marseille-pairs 接入 Rust 动态 reading-core。专项 4/4 及原生 RPC 1/1 通过；最终 Rust 全库 167/167、前端定向 39/39、TypeScript 均通过。完整 tarot 仍保留 pending。详见 docs/parity/2026-10-10-tarot-marseille-pair-source-golden.md。


### 2026-10-10 新阶段：塔罗五种计时法 Rust 源码对齐（独立提交）

继开钥法后，新增 `tarot_timing_engine.rs`：花色单位、大牌数字、大牌星座、旬星全谱、翻至王牌五法。由星阙原始 `timingMethods.js` 及 `buildReading` 动态生成并核对 **640 组牌阵、79 张单牌与 18 组王牌抽取**，Rust 五法专项 4/4、原生 RPC 1/1 通过；最终全库 Rust **162/162**、TypeScript 通过、前端定向 **39/39** 通过；完整塔罗主入口仍保持未完成。详细复现与范围见 `docs/parity/2026-10-10-tarot-timing-five-methods-source-golden.md`。自此每个阶段独立提交并推送 `origin/codex/rust-backend-parity`，避免再次积压工作区。



### 2026-10-10 最新进展：塔罗 Opening of the Key 完整五操作 Rust 核心

继续按单技法对齐，最新完成：Golden Dawn / Thoth 的 Opening of the Key 五操作纯 Rust，真实独立四次洗牌、4/12/36/10 分堆、指示牌定位、标准/质点双计数表、正逆位朝向环形计数与首尾配对、源第五操作总结。源代码自行运行得到 **140 组标准 + 24 组 79 张空白牌** 独立源输出、**24 组原 buildReading 联动**；Rust 专项 4/4 通过，另有原生 RPC 端到端守卫 1/1 通过；新增 7 组非法指示牌原版边界。严格边界修订后的最终 Rust 全库回归 **157/157 通过、0 失败**；TypeScript tsc --noEmit 通过、既有前端 39/39 通过（非全量前端）。整套 tarot 仍有其他未实现内容而继续禁用。

详情见 docs/parity/2026-10-10-tarot-opening-of-key-source-golden.md。下方提及“尚缺开钥”的文句为较早阶段审计，不应被当作最新状态。

新增已核实完成：**灵棋经**整套 125 卦，真实 Rust 起卦 + 星阙原始文本；原版 125 棋数组合及 126 种子对照全匹配、移动端不再返回固定演示卦辞，且已覆盖手动精确棋面和原文繁简、注家、附注、双断诗。

**塔罗已推进到真实 Rust 抽牌 + 逐牌义 + 定局核心**：除 319 组洗牌、429 组原始 71 牌阵和 2,560 组抽牌/元素尊位/结构统计外，新增原版 79 张牌（含可选空白牌）× 三轨 × 十三逆位及两种回退 × 正逆 = **7,110/7,110 条真实源牌义**完全一致；再以原版程序生成的 800 组真实牌阵验收八种 Yes/No、精华牌与三张组合，以及 reading-core 实际释义/定局链 **800/800** 全等。Rust 全库 **152/152**，TypeScript 及前端定向 **39/39** 通过。开钥全五操作现已单独通过源输出验收；仍缺其他牌系、特殊计时/进阶读法、报告与设备端验证；完整 tarot 排盘入口仍明确未实现，不能宣称全技法完成。

详见 `docs/parity/2026-10-10-lingqi-tarot-source-golden.md`、`docs/parity/2026-10-10-tarot-reading-core-source-golden.md` 及**最新** `docs/parity/2026-10-10-tarot-meaning-verdict-source-golden.md`，包含原始源码 SHA-256、独立 oracle 生成命令、验收范围及仍未完成项。**本文件下文“初始审计基线”是历史缺陷记录，不能作为当前实时状态。**

## 本轮已落地

| 子系统 | 已做工作 | 验证 |
| --- | --- | --- |
| Tauri 调用 | 印度占星改走 `calculate_chart` Rust；原生异常原样返回、不静默改用 TS 近似 | `native-india-routing.test.ts` |
| 印度分盘 | 选择 D2–D60 触发 Rust 重算；不在前端倍乘 D1 黄经；暂显示真正已算分盘标签 | `native-vedic-varga.test.tsx` |
| 分宫制 | 将旧 W/S/P 字符串菜单改为原版数字编码，完整 24 种；对旧快照做 UI 层兼容转换 | `vedic-original-settings-parity.test.ts` |
| 岁差制 | 源码对应 47 种；纠正 `true_chitra` → `true_citra`；移除源端不支持的 `tropical` 岁差选项 | 同上 |
| 大运流派 | 从原版 `dasha_variants.py` 提取 22 项变体，保留完整默认值及合法候选，UI 只将非默认覆写传为 `dashaVariants` | `vedic-dasha-variants-ui.test.tsx`，Rust `india_dasha` 测试 |
| 实际结果 | Shadbala BPHS、KP 子主、SAV、宫头、D60 神祇及大运改读 Rust 返回对象；Chara 与 Naisargika 使用各自真正源字段，缺失日期不伪造 | `native-vedic-dasha-display.test.tsx` |
| Rust 数值边界 | 修正超大整数 float 错误、4300 位 Python 整数解析回退及 Python 字符串索引错误 | Rust 全库测试 |
| 瑞士星历 | 相同数据目录重复初始化幂等；不同目录仍拒绝复写 | Rust 全库测试 |

## 实测（非总体合格声明）

- `cd web/src-tauri && cargo test --lib`：118 项通过、0 项失败。
- `cd web/src-tauri && cargo test --lib india`：68 项通过、0 项失败。
- 新增 Vedic / 参数测试：已经执行通过（路由、分盘、47 岁差、24 分宫、22 流派变体、D60、Chara、Naisargika）。
- `cd web && tsc --noEmit`：通过。
- `cd web && vitest run`：本轮全量跑过一次，89 文件中 75 通过、14 失败；975 项中 907 通过、68 失败。玄学史天象模块出现 27,196 条基准与实际仅 4 条的差异，另有 UI/时限失败。不可宣称全量绿色。需以单测定位和独立原版数据核对，不应通过篡改预期消灭失败。

## 初始审计基线（后续已修复的条目见更新日志）

### P0：非印度传统术数大量仍是示例数据，并非原生算法

- `web/src-tauri/src/metaphysics_engine.rs::compute_traditional`：
  - `guazhan`、`tarot`、`fengshui`、`fenzhi`、`lingqijing`、`planetarium` 返回硬编码/局部时间字符串生成数据。
  - 其他多种技法读取 `web/tests/fixtures/module-results.json` 的静态基准，再覆写日期/性别等显示字段；这不等于根据出生时空重新排盘。
- **初查发现**：`qimen` 曾在 Tauri 内强制使用 TypeScript 旧引擎。**本轮已移除该例外**，目前统一走 Rust 且未移植时明确失败；真实奇门起局算法仍需单独迁移。
- 必须逐技法迁移并测试：奇门、六壬、太乙、金口诀、六爻、皇极、灵棋、七政四余、术数家族、风水、分至、星空视图等，拒绝静态夹具冒充动态算法。
- 应为这些结果添加来源透明标注，在完成原生计算前不能标记“100% 已对齐”。

### P0：印度附加端点、Prashna 与 Tajaka 年盘

- `web/src-tauri/src/india_prashna.rs` 当前是明确的 `None`/`Err(pending)` 占位，且未注册进 `lib.rs` 编译模块；文件中的 3 个测试没有进入 118 项主库测试。
- `india_engine.rs` 的 `prasna` 目前只是 KP 249 分段表，不是完整问时排盘。
- `india_annual.rs` 已有核心计算，但 `universal_backend_rpc` 只暴露 `india/chart`，未核对原版完整 Tajaka/Varshaphala、校时、年盘各子端点。
- `india_engine.rs` 多个 block 计算失败转 `null` 并记录 `partialErrors`，须核对哪些数据已完备，不能以有键视为功能完成。
- 应引入原版 `prashna.py`、`webindiasrv.py` 与校时测试数据，先 RED 后实现、再注册公开命令，避免未测占位混入通过统计。

### P1：西占、八字、紫微与跨技法参数链

- 西占使用 `astro_engine.rs`、Swiss 数据，但独立的宫位、岁差、恒星、各类推运、相位容差、显示选项仍需逐参数与原版直接比对。
- 八字有 Rust `bazi_ui` 和历算/柱运/分析模块，但 `compute_java_bazi` 注明旧 Java 服务的完整 birth/direct envelopes 尚未迁移。
- 紫微使用 `ziwei_engine.rs`，尚需分盘流派、节气闰月、四化、大限流年等原版矩阵测试。
- 对所有技法建立三维数据集：**技法 × 参数候选 × 时空边界**；分别校验请求、计算结果、面板消费与打包资源。

### P1：跨平台运行时星历数据

- `lib.rs` 在 Tauri `.setup()` 中调用 `app.path().resource_dir()?.join("ephe")`，`tauri.conf.json` 打包了 `resources/ephe`。
- Windows 实际运行、Android 安装包中资源是否具备真实文件路径，尚无已记录的端到端证据；不能仅凭 `cargo test` 判定打包成功。
- 完成 Windows 开发/安装包、Android 真机和冷启动/连续计算测试，确认时区、星历加载与 sidereal state 不串扰。

## 对齐验收标准

1. **输入**：参考端原始参数值、默认、别名、嵌套选项、流派规则、合法与非法边界完整复刻。
2. **算法**：所有生产返回值由即时输入计算，不使用静态示例的后修饰。
3. **精度**：宫头、天体黄经、角度、日历/JD、分盘、时间段有独立源输出及误差阈值；JSON 结构与源端一致。
4. **调用链**：前端所有选项都能真正触发 Rust 重算；界面不可用/数据缺失必须显式提示。
5. **错误/边界**：超大输入、无效日期、BC 日期、极区日出、星历中断，遵循原版兼容逻辑，不伪造成功。
6. **平台**：Windows 和移动端打包后可完全离线运行，真实资源加载经实机验证。
7. **回归**：先修本轮前端 68 个全套失败，再执行全面跨语言样例矩阵。

## 2026-10-10 续修：实际迁移与风险隔离

本节追加本轮实作记录；不得用“测试全部通过”代替逐技法验收。

### 已落地 Rust 算法与服务

- 新建 `src-tauri/src/india_prashna_rules.rs`：KP 249 问数段定位、中点、分宫归属、事项宫组与阻碍宫组裁决、升点求根，依据源端 `prashna.py`。独立测试 4 项通过，按源 oracle 覆盖约 589 个纯规则案例。完整问时服务仍未迁移。
- 已将先前未编译的 `india_tajaka_pure.rs` 纳入 `lib.rs`，该模块独立测试通过，源 corpus 有 4,674 个纯规则案例；通过 `india_annual::compute_india_annual_basis` 和 `build_tajaka` 接入印度主协调器、`tripataki` 继续仅显式请求时计算。提供 `india/tajaka` 原生 RPC。
- 新增 `india/prashna/segment` 与 `india/prashna/judge` RPC；不将这两个纯函数端点虚称为完整 Prashna 问时盘。
- 新建 `src-tauri/src/traditional_solar_terms.rs`，独立 Swiss 太阳黄经求根，动态推得 24 节气 JD、地方钟表时间；3 项边界测试通过，仅该几何层完备，`fenzhi` 原完整判词/附注 envelope 尚未复刻。
- `metaphysics_engine::compute_traditional` 不再编译测试 fixture、拼接日期后假装动态运算，不再为六爻、奇门、太乙、金口诀、塔罗、风水等生成固定结果。未迁移技法以显式 `Err(not yet implemented)` 返回，`allowedcharts` 以及 `get_backend_info` 声明真实完成范围；这保护输出正确性，但不是恢复全部功能。
- 新增 `parity_matrix.rs` 三项参数敏感性测试：西占 zodiacal/house、八字 time/timeAlg、紫微 sex/hour/year，独立执行 3/3 通过。这是参数影响性烟测，并非跨语言逐数值同构认证。
- 修正已废止的“固定样例盘返回成功”旧 Rust 测试，不改真实算法验收；保障相关错误契约有单独回归。
- 修正 3 个玄学史前端测试的静态资源 URL 处理，使用 URL pathname 查找 `public/data/xuanshi/` 的真文件，而不是错误拼接整段 `http://` URL。测试数据文件本身存在，`all_celestial.json` 约 30 MB、`celestial_summary.json` 约 25 KB。针对性复测 27/29 通过，剩 2 个 UI 导航/详情断言仍失败。

### 本轮已得到的验证证据

- `cargo test --lib india_prashna_rules`: 4/4 通过。
- `cargo test --lib india_tajaka_pure`: 1/1 通过。
- `cargo test --lib traditional_solar_terms`: 3/3 通过。
- `cargo test --lib parity_matrix`: 3/3 通过。
- `cargo test --lib` 全库第一次：127/128，通过 127，旧 Qimen 固定盘断言失败；已移除这个错误预期并替换成 fail-closed 验证，**全库复跑完成结果尚须单独填入**。
- `tsc --noEmit`：通过；`vite build`：通过 (1524 modules transformed，体积较大但构建成功)。
- 前端全量 `vitest run --reporter=json` 的阶段性结果：923/999 通过、76 失败，失败分布于 14 个测试文件，另有大量通过；包括 34 个 archive-ui 和 12 个 ai 等。该全量扫描发生于 3 个 URL 修正之前，不能当作修正后状态。
- Android `aarch64-linux-android` 原生 Rust `libhorosa_lib.so` 已成功编译；首次 Gradle 8.9 因默认 JDK25（major version 69）失败，已使用 JDK21 重新触发 APK 调试构建。Android 真机目前 ADB 无设备，设备验收仍不可宣称完成。

### 仍存在的硬缺口

1. Prashna 完整请求（问时星盘、249 问数起升、判定链及应期）、Tithi 年盘、Tripataki、校时扫描和副接口尚未以端到端参照 oracle 全验收。
2. 六爻、奇门、太乙、金口诀、王极、塔罗、风水、七政等的真实 Rust 后端尚未移植完成；现阶段显式不支持不等于功能完成。`qimen` 的旧 TypeScript 例外现已移除；完整 Rust 起局算法仍需专门迁移。
3. 西占、八字、紫微的完整源端参数与所有流派组合还缺多维 oracle，仅验证了部分参数会影响输出。
4. 前端全量测试失败尚存，需逐根因修正；移动端资源是否能从 APK 读取依赖实际打包和安装测定。无真机设备。

## 2026-10-10 后续执行：Prashna 835 源样例、主路由与平台验证

### 新增完成事项

- `india_prashna_rules.rs`：添加真实问时 Vimshottari 5 级路径和源端 CPython microsecond `timedelta` 日期行为。独立 `cargo test --lib india_prashna_rules` **6/6 通过**，逐字段对照 `india-prashna-oracle.json` 所含所有纯规则案例：`horary_segment` 260、`horary_target_lon` 249、`horary_vimshottari_path` 246、`judge_matter` 56、`solve_asc_jd` 24，合计 **835 例**；另验证宫头分界、原版应期得分/稳定排序。
- 新增原生 `india/prashna/timing` 调用：输入真实问事时刻、月亮黄经、年长、RP、事项宫与行星所主宫，返回大运分支和排序应期窗口；单独 RPC 自动测试通过。本入口是输入解析后的规则组合，**尚非完整自动推盘**。
- 西占/Bazi/紫微：参数敏感性 Rust 三项通过，标识为最小覆盖，不能推定全部流派或源规则对齐。
- `ResultPanel.tsx` 元数据条新增真实 `coreVersion` 显示，供排盘结果用户核实计算引擎版本；原有前端归档测试经此修复已推进到“打开历史档案”步骤，但该环节当前仍失败，不能声明归档测试全绿。
- 真实 `all_celestial.json`、`celestial_summary.json` 静态资产存在；修复 3 个测试环境资源 URL 到 pathname 的定位代码后玄学史定向回归 27/29 通过，2 项 UI 导航残留。
- Android 初次 JDK25/Gradle8.9 不兼容，JDK21 重试 Debug 到 Rust/Gradle 阶段但失败于 Tauri 仅 Debug 所需临时 server addr 文件；已发起 JDK21 aarch64 Release APK 实构建，最终判定以构建命令退出码和实际 APK 存在为准。ADB 未连接设备，不得伪称真机验收。

### 尚须达成的真正全量要求

- Prashna KP 自动起问时星盘（含 Placidus 反解/极区降级/RP/CSL/Parashari/Tajika）与全套源码复合输出。
- 所有列出的传统术数：目前静态/硬编码假结果已移除，但 **Rust 主算法没有实现的项目仍会明确抛出 not implemented**。这不能算完成移植。
- 西占/八字/紫微的完整源码参数矩阵及逐字段源输出、前端各显示项和全量失败测试。
- Android Release APK 构建完成、压缩包星历路径确认、Windows 安装包与 Android 真机验证。

## 当前本轮最终验证状态（以本节为准）

- **Rust**：`cargo test --lib` **134/134 通过**；包括原生问事时段接口和约 835 个 Prashna 源纯规则案例。全部已注册测试通过，不意味着所有源码模块/边缘算法已经注册或全面通过。
- **前端**：Tauri 原生路由专项 **30/30 通过**，Vedic 工作台专项 **8/8 通过**；`tsc --noEmit` 与生产 `vite build` 通过。全量 Vitest 再跑 **911/999 通过、88 失败**，涉及归档、AI、UI、会话隔离等。曾有另一次 923/999 阶段性结果，显示测试组与资源负载影响，须逐文件隔离定位。
- **原生能力路由**：`web/src/api.ts` 取消奇门 TypeScript 例外，所有 Tauri 排盘调 Rust；`metaphysics_engine` 真实算法未移植的传统术数不返回静态成功，而是明确报错。此为防止误算，**不是功能移植完成**。
- **Android**：JDK21 可将目标 `aarch64-linux-android` release Rust 动态库编译成 `libhorosa_lib.so`（约 84 MB）。APK Gradle 阶段发现嵌套 `cargo tauri` 为 2.0.0-rc.3，而外层 npm `@tauri-apps/cli` 为 2.12.1，旧 CLI 查找不存在的 `com.horosa.mobile-server-addr`。已在 `%TEMP%/horosa-tauri-cli-proxy` 编译非侵入式 CLI 匹配代理，经版本检查 `cargo tauri --version` 为 2.12.1；采用同版本代理复建 APK，是否打包成功须以构建日志和真实文件确认。没有连接的 ADB 设备，真机启动不可验收。
- **不能宣布完成**：全体其他传统技法 Rust 原算法、完整问事/校时、全部西占/八字/紫微规则参数矩阵、所有 UI 回归及真机验证。

## 下阶段先后顺序

1. 将原版 Prashna、Tajaka/annual 与 rectification 补进 Rust 主调度和独立源 oracle；不要把未编译测试计入合格率。
2. 对星阙西占、八字、紫微补齐源码级映射和端到端命令测试。
3. 消除 `metaphysics_engine::compute_traditional` 的每一条 fixture-only 生产支路（按技法分别迁移，而非直接禁用整个应用）。
4. 修复前端全量失败，最后做打包部署与实际交互验收。

> 保护要求：工作区存在大量历史未提交修改，所有变更必须以小范围编辑和独立回归进行，不覆盖此前他人工作，不把测试静态夹具计为算法完成。
