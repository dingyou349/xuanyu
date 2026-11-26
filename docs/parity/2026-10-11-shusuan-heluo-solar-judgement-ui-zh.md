# 河洛理数：节气化工及命运判断联动 · 阶段验收（2026-10-11）

## 与前一阶段的连续性

基于 master ee0c570：真实出生信息经 Rust 原版八字历法计算四柱，经 Rust 河洛起命得到先后天卦、十二大限、动态流年月日。本阶段继续补齐已存在的瑞士星历节气、四立土用和河洛命运判断的同一原生结果/UI 接线。沿用项目原有数算页面与 AppleSelect 交互，不建立第二工作台。

## 核心技术事实：拟制流日不等于现实农历日期

直接核查参考星阙源码 .data/pc-build-spike/src/utils/heluoLocal.js：原版 liuYue 产生十二个地支流月；liuRi 对每个流月生成五个连续六日块（共 30 个拟制流日），每块变一爻、块内由初爻走至上爻。

不能把这 30 个原版结果自行截成农历小月 29 日，也不能把源算法的地支流月直接当作公历自然月。当前页面保留所有 30 个原版日期索引、卦、爻辞并标明“拟制”；**真实农历 29/30 日及公历日期至原版流日索引的可靠映射仍未完成**。

## 原生 Rust 新增一体化判断

web/src-tauri/src/shusuan_heluo_birth.rs 继续使用同一份已由 Rust 重算的出生四柱及河洛本命/大限，在 1801..=2398 已源对验年份内调用 shusuan_heluo_solar_term::from_params（Swiss Ephemeris 实算节气与当地日期）再调用 shusuan_heluo_judgement::calculate，输出真实 solarTerm、judgement、analysisStatus：

- 出生节气、三候、四立前 18 天土用、化工与反化工；
- 原版元气/反元气、化工/反化工、得时得体与元堂、数理分类、顺反数；
- 原版命格吉凶、十吉（逐项命中）、三元九运、三个大限判据片段；
- 原版取化工法支持 tuWangKunGen（四立土用补坤艮；反补乾兌）与 siFangBoOnly（仅四方卦），切换后真实重算。

同一出生参数的历法、起命与判断由 Rust 服务连续计算。React 不推演节气/命格，不把本地 Golden 当真实输出。完整九技法仍标记 completeShusuanReportAvailable:false。

原生星历只对 1801..=2398 年且标准 ±HH:MM UTC 时区、规范 YYYY-MM-DD 出生日期启用。其他旧源样本的 BOM 日期、非规范时区，或非验证年份，仍可进行原版八字和动态选运，但**判断结果明确 unavailable 并保持 null**，不以月支近似充当精确节气。

## 原数算页实际交互

web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx 加入“节气取化工法”真实下拉及出生模式原有阴阳令参数透传。在同一面板中展示节气、三候、土用、化工/反化工、数理、命格、原版简断、元气与实际应化、吉凶命中数，展开可查看十吉逐条判断和大限能量片段。切换选项通过 shusuan/heluo-from-birth 重新请求 Rust；React 会清空过期结果并阻止旧 RPC 回包覆盖新结果。不完整原生判断结果被严格拒绝。

## 星阙源原版验收方法

更新 scripts/import-shusuan-heluo-birth-source.cjs，仍以真实星阙 baziLunarLocal.js 的独立源四柱金标输入，在工具中执行真实 heluoLocal.js 的 calculate、daYun、liuNian、liuYue、liuRi、heluoSolarTermOfDate、judge、chartExtras、mingGe、shiJi 等函数，不从 Rust 答案生成金标。

- 已验收八字合法输入 895/895 组原版四柱和时间参数数值吻合；河洛完整出生/选运 94/94 组源逐字段一致。
- 51/51 组同时属于原生节气精确区间，在 Rust 与原版 JS 之间对比全部判断字段（不是仅对比命格摘要）。
- 同样 51/51 组另验备用化工法 siFangBoOnly；其中 14 组原版四立土用分支验证必须产生实际变化。
- 其余 43 组：40 个年份超出验证范围，2 个非规范时区，1 个含 BOM 的日期，精确节气/判断不假装完整。
- 源 Golden 文件及 UI 原版轻量合同可重复生成，SHA-256 精确一致。
- Rust birth 专项、全库回归与前端测试成绩以最终运行和提交记录为准。

## 尚未移植和验收

未做真实农历大小月→原版拟制 30 日的可信映射，未完成九项数算全功能全参数，也未进行 Android/iOS 安装及真机 Tauri IPC 测试。React Tauri 接口 mock 只检查 UI 调用合同；实际算法以源码生成的独立 golden + Rust 算法逐字段对验为准。保护所有其他并行开发未提交的 lib.rs、ShuSuanBoard、App、参评数、塔罗、Android 资产不混入本次 commit。
## 本阶段实际执行的验收记录

- 真实独立星阙 JS 四柱→河洛起命/流年月日：94/94 条源全等。
- 同一出生原版全量命运判断：51/51 条完整判断 JSON 逐字段全等；同一 51/51 条备用化工法的节气、judge、mingGe、shiJi 逐字段全等，含 14 个实际四立土用。
- 另外 43 条旧 JS 边界输入返回明确不可精算状态；不回退原有仅凭月支的近似化工。
- 原生 Rust shusuan_heluo_birth 专项 4/4 全部通过；原版 Bazi 严格出生入口四柱对验 895/895。
- React 河洛自动出生、手工选运及参评数联合 19/19 通过；TypeScript tsc --noEmit 通过；Vite production build 通过（保留项目既有 chunk 过大、混合导入告警）。
- 星阙原版源码二次生成的原版出生-命运黄金文件 SHA-256: 2B98E2847689E4DA745B3D4DC4B029DA4CAA564416AC66D63C9DDDC055873576。
- 对应 UI 轻量源码黄金文件 SHA-256: 7AFD32B6C00EA52E28CB4D6C5919FB1451EE78C2B48B07805086C7FAA1B0BD72。
- Rust 全库 cargo test --lib -- --test-threads=4 **243/243 全通过，零失败**（实际耗时 427 秒）。
- 新增本阶段的 React 3 项节气命格交互测试后，河洛自动出生、原有选运和参评数联合 **19/19 通过**；Rust 河洛出生专项 **4/4 通过**；生产构建通过（保留原有 chunk 告警）。
