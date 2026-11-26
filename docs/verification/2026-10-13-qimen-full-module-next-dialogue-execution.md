# 奇门遁甲一级模块：下一对话一次性全功能收口执行书（取消跨端实机测试）

> 核查日期：2026-10-13。当前已核实 master 与 origin/master 同步，基线提交 f2086a9；下一次必须重新核对实际最新 master，不要固定使用旧 SHA。
>
> **用户最新决策：跨端实机测试正式退出本模块交付验收范围。** 不再要求 Android/Harmony/Windows 各设备真机、实机像素逐屏或跨设备数据迁移实测。但 Rust/TypeScript/组件交互/完整源 Golden/生产 Web 构建仍必须实测。未做设备测试不能说“已通过设备测试”。
>
> 交付对象是整个奇门遁甲一级模块，用户要求下一次对话集中完成所有剩余非设备功能。不得再以金函、某个子技法、某批辅助函数为交付单位。目标可以一次性集中实施，但实际未验证前不得保证或宣称完成。

## 1. 已有资产，不得重复拆散开发

**独立 Windows 源金标：**
- scripts/generate-qimen-all-families-original-module.cjs 直接执行未修改星阙 Windows DunJiaCalc.js 的 calcDunJia 及 buildDunJiaSnapshotText，产出 web/src-tauri/test-data/qimen-all-families-original-module-oracle.json.gz 和 qimen-original-native-nine-planes.json，记录原版 SHA256。
- 共 1,837 组真实原版完整 pan 和全文快照：年家0=330，月家1=495，日家2=330，时家3=165，刻家4=330，隐藏综合5=165，金函6=22。现有 web/tests/qimen-entire-original-module-parity.test.ts 已验证移动 JavaScript 对全部 1,837 个原版 JSON/全文快照源真值一致。
- **原版公开模式仅 0/1/2/3/4/6**。模式5为原版注明未校准且未公开的内部综合盘，保持源兼容金标，严禁虚构成公开已完成模式。

**真正已实现的 Rust：**
- web/src-tauri/src/qimen_native_planes.rs：全部三式转盘、飞盘、混合盘，天地人神四盘、九宫完整 cells、值符值使、暗干暗支、空亡驿马及凶格等；源全字段金标 1,815/1,815。
- qimen_native_yuanju.rs：年/月/日定局；qimen_native_shike.rs：时家置闰/无闰/拆补/茅山/数字与刻家刻序、分遁、子正换时。五家定局加九宫源金标 1,650/1,650。
- qimen_native_birth.rs：真实公历、时区、经纬度（适用时）、Rust lunar-js 同系历法四柱/24节气起局到九宫；原版真实生辰金标 1,370/1,370。
- qimen_jinhan_native.rs：古籍金函60甲子×阴阳×两门派原生九宫和独立真实公历；此前有240传本盘、322出生盘源 Goldens。独立特殊盘，不得套用普通三盘。
- qimen_fa_p1_original.rs、qimen_fa_p3_original.rs、qimen_settings_source.rs：原版荀爽法和各项配置的 Rust 源计算；应接入整个模块，不应把单函数通过视为一级模块完成。

**页面与既有存档：**
- web/src/renderers/QiMenNinePalaceBoard.tsx 和 web/src/renderers/qimen/ 中 QiMenSettingsSidebar、QiMenCustomSettingsModal、QiMenLensSidebar、QiMenHeroStrip、QiMenMatrixView、QiMenStreamView、QiMenFaP1NativePanel、QiMenSettingsSourceNativePanel、QiMenJinhanNativeBoard。
- 当前已有完整排盘设置、九宫展示、金函完整盘和本地案例存档雏形、独立原版分析组件。必须逐项核销真实数据／设置效果，不能只凭按钮存在即称通过。

## 2. 尚缺的四项**整个模块级**交付工作：下一次必须全部实施

### A. Rust 完整 pan 顶层字段、原典长篇判词和全文快照

目前非金函原生 RPC 主要交付原生定局、四柱、九宫和 sourceCalendar；**不是原版完整 pan 和原版全文快照**。对照未修改 Windows astrostudyui/src/components/dunjia/DunJiaCalc.js 的完整 calcDunJia 和 buildDunJiaSnapshotText（文件现有约2662、3001行附近，实际定位为准）。

1. 自动梳理返回 pan 的全部 JSON 字段、嵌套 options、cells 及 source snapshot 逐行文本；实现原版差异字段自动报告清单，不只摘几个字段。
2. 真正用 Rust 计算缺失字段，包括原版标签/定局元局、jiXingPalaces、ruMuPalaces、liuYiJiXing、qiYiRuMu、menPo、kongWangDesc/Palaces、yiMa、shenSha、isDiurnal、shuziInfo、fengJu、四盘数组、xunkong、选项的所有 Label、boardTag、dingFaLabel、太阴盘用神、旺衰/判词/格局和长篇原典等，**以原版全部实际键为最终集合，而非本举例封顶**。
3. 完整快照 Markdown/纯文本需要复刻源构造规则，并对原版字符串逐字比较换行、顺序、数值格式，不能以宽松包含断言替代，也不能改 Golden 来掩盖算法差异。
4. 用未修改原版 1837 组（公开五家1650 + 隐藏综合165 + 金函22）所有完整 pan JSON 及源文本逐对象对齐；增加高覆盖原版设置边界（子正、交节、真太阳时、数字用神、四层飞转、五档起局），源输出永远独立执行。隐藏模式 5 仅作为内部反向兼容测试，不必对外发布。

### B. 正式生产 Tauri calculate_chart("qimen") 多模式真路由

**2026-10-13 核实代码实际仍是：**

web/src/api.ts -> calculateChartNative -> web/src-tauri/src/lib.rs:calculate_chart （约278行）-> metaphysics_engine::compute_traditional("qimen") （约226行）-> qimen_jinhan_native::calculate_chart，后者仅支持 paiPanType=6，非金函依然被拒绝。

目前五家在独立诊断 RPC：
- dunjia/native-five-families-from-birth -> qimen_native_birth::calculate_birth
- dunjia/native-five-families-composed -> qimen_native_planes::from_source_calendar
- dunjia/native-nine-planes 等

下次在 **完整 pan 和判词输出通过 A 的源验收后**，真正统一 dispatch 官方公开模式 0/1/2/3/4/6；5 明确 fail closed。正式 POST /charts/calculate 的 Rust result 必须包含前端需要的 pan / selected / ninePalaces / ju / qijuMethod 等原版结构和真正全文，不得让部分宫格正常但右侧分析空白。所有合法日期、选项、历史案例都通过生产 calculate_chart 路由，保留项目已用的标准 envelope；离线 JavaScript 不能假扮 Tauri 原生成功。

新增六公开家正式入口端到端测试：五家 x 三盘式 x 重要起局法 + 金函两门派，跨节气/日界/时区/经度真太阳时；失败输入必须诚实报错，不允许静态示例返回。

### C. 原版所有 UI 参数、分析右栏、保存恢复和 AI/导出

按星阙 Windows DunJiaMain.js / DunJiaCalc.js / DunJiaBaGongRules.js / DunJiaFaCalc.js / 其它实际右栏源程序，以及现有玄语 QiMen* 组件，制作完整原版控件与交互矩阵。覆盖年/月/日/时/刻/金函，各定局、转飞混四层、阴阳及变体、移星、暗干暗支、寄宫、值使、空亡、驿马、中门、中宫、晚子时/子正、真太阳时、报数，证实选项进入实际 Rust 结果。

逐宫点击/高亮/方阵和流式卡、值符值使、局法标签、旺衰、神煞、八宫、解化、用神、荀爽法、AI/分析入口、长篇判词、全文导出必须使用真实 pan/selected，禁止硬编码回退“离宫”等假结果。

存档：用户自定义名称、命局/事局、真实经纬时间/时区、原始全部设置、真实 pan/快照、历史案例，支持保存→卸载重新打开→参数回显→正式 Rust 重算→与原文相等，旧 school='阴盘' 存盘迁移到 qijuMethod='shuzi'，打开/修改/再次保存/删除均有明确行为，错误和缺资料 fail closed。可使用浏览器组件测试；**不做跨设备持久层实机验证**。

### D. 一次性模块级自动验收、中文终验及 Git

真正全部通过下列门槛才允许称 “奇门遁甲一级模块全功能（明确不含跨端实机）验收完成”：

- [ ] 原版公开全部六家 0/1/2/3/4/6 的每个公开选项及参数组合可通过**正式 Rust** 路由，而不是仅能由诊断 RPC 排盘；原版未开放的 5 继续隐藏。
- [ ] 源 pan **全部顶层和嵌套 JSON 字段**与完整快照原文的 1837 组独立 Windows Golden 对齐，新增源实际边界金标，0 漏项/0 差异/0 用 fixture 伪造返回。
- [ ] 所有原版已存在奇门页面、右栏与保存恢复、历史案例、原典/AI/全文导出功能及选项操作均通过组件与集成测试；计算及重新起盘使用正式生产 Rust。
- [ ] Rust 所有本批专项、一次统一 cargo test --lib 全库、tsc --noEmit、全部奇门 Vitest、Vite build、python scripts/audit-technique-parity-coverage.py --check、git diff --check 都实际通过。
- [ ] 中文逐项验收文档列出原版函数哈希、全部排盘家/所有选项/所有交互、源 pan 全 JSON/文字金标和测试真实数量及失败日志；只允许实证达标后标完成。
- [ ] 仅提交本模块相干代码、原版 Golden、中文版说明到 master 并推送 origin/master；保持所有现有其他脏文件（例如 android/gradlew 与数算脚本）原样；确认 ahead/behind 0/0。

**本次用户明确从验收中移除**：Android/Harmony/Windows 实体设备测试、跨端实机测试、像素逐屏实机对比、跨设备存档迁移实测。这些非交付门槛，不可误写成“已通过”。

## 3. 下一对话单次集中执行方式（避免无尽按函数分批）

1. 先检查 git status、最新 master/origin，读取本文件、docs/verification/2026-10-13-qimen-five-public-native-shike-birth-1370.md 和 docs/verification/2026-10-13-qimen-entire-module-audit-and-parity.md 及 docs/parity/2026-10-12-technique-coverage.md。
2. 自动枚举每个源 pan 字段和每个原版 UI / 右栏菜单，产生真实缺口列表；然后一次性集中补齐 A+B+C 的相关源码和测试。不要再次以某独立技法或 5 个函数为交付结论。
3. 最后统一执行 Rust 全库一次，避免多任务同时使用同一 Windows Cargo 链接 target 导致锁/文件占用；跑 TS、UI 和 Vite；输出最终 D 的每条验收证据。
4. Windows PowerShell：Rust 在 web/src-tauri：& "$env:USERPROFILE\.cargo\bin\cargo.exe" test --lib；前端在 web：& ".\node_modules\.bin\tsc.cmd" --noEmit；& ".\node_modules\.bin\vitest.cmd" run tests/qimen-entire-original-module-parity.test.ts tests/qimen-all-mode-settings-source.test.tsx tests/test-qimen-all-methods.test.ts tests/qimen-jinhan-complete-workflow.test.tsx tests/qimen-settings-source-native.test.tsx；& ".\node_modules\.bin\vite.cmd" build。根目录：python scripts/audit-technique-parity-coverage.py --check。
5. 绝不将 fixture 复制回生产计算输出，绝不以原版 JavaScript 浏览器结果冒充完整 Rust 计算；不破坏已验证的 Jinhan 特殊盘及已有出生日真实历法。
6. 如无法一次全做完，必须如实记录剩余阻塞，不得无证据宣称全功能完成。用户目标是集中全部完成，而非空口保证完成。

## 4. 下一对话直接粘贴的指令

@WebCodex 继续我的本地项目 agent:chaoneng-pc-3e0a53909bb74629:horosa-mobile-0d2db7c6，先读取最新 master 和 docs/verification/2026-10-13-qimen-full-module-next-dialogue-execution.md。严格以**整个奇门遁甲一级模块一次性完成剩余全功能对齐**为目标，不要拆成仅交付金函/某子技法/几个函数。**取消所有跨端实机测试**（Android、Harmony、Windows设备），但保留所有软件端到端自动测试。把已有的五家真实 Rust 公历→定局→九宫计算和金函独立盘扩展到与未修改星阙 Windows 主函数 **完整 pan 全字段、全部判读、全文快照逐字**一致，正式接入 Tauri calculate_chart("qimen") 为全部公开家 0/1/2/3/4/6 生成完整 result，原版隐藏综合5继续不对外开放；补齐原版所有参数、右侧各分析面板、存档与重算恢复、旧盘迁移、原典导出及 AI 数据链。集中一次性补代码后统一跑真正原版源 Golden、Cargo Rust 全库、前端交互回归、TS和 Vite、覆盖审查与中文逐项验收，最后仅提交奇门相干代码和中文说明并推送 master。严禁 fixture 伪造输出和把离线 JS 当原生 Rust。若任何功能仍无法实证达到一致必须明确列出未完成项，不得无条件承诺100%。
