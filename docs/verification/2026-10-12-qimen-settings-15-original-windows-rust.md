# 2026-10-12 星阙→玄语：奇门暗干、寄宫、旺衰及起局参数 15 源函数集中移植验收

## 实际交付边界

已从星阙未改动 Windows 基线 Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c 的 astrostudyui/src/components/dunjia/DunJiaCalc.js 中移植 **15 个实际公开函数**到 Rust，并将原生设置工作台挂到移动端九宫。15 是原版公开源码函数数量，并不是 15 个独立技法或一级模块。全功能验收不能借此从 0/5 升级。

## 移植的完整源导出

| 原版导出函数 | 对齐范围 |
|---|---|
| qijuMethodUsesJieqiFa | 时家与刻家节气起局判据 |
| qijuMethodOptionsFor | 分家显示原版起局下拉 |
| qijuMethodSelectValue | 年月日时刻盘切换时起局回显 |
| panAnGan | 关闭、八门地盘、时干值使飞布、时干值使转布、满盘飞布五模式 |
| anZhiOf | 按时旬旬首与暗干确定暗支 |
| applyGodsPreset | 白虎玄武与勾陈朱雀切换 |
| resolveJiGong | 恒坤、恒艮、阳艮阴坤、按四立寄四维、按八节寄八宫 |
| buildQimenWangShuai | 九宫星/门/天干/地干/宫的旺相休囚死 |
| computeShuziYongShenGong | 报数各位求和模九，余零为九宫 |
| isKinqimenMode | 时家/综合后端口径 |
| qimenLocalOnlyOverrides | 七组非缺省参数切换本地引擎 |
| isQimenLocalRoute | 计算引擎分流 |
| needJieqiYearSeed | 起局、流派与节气种子预加载判据 |
| jieqiSeedYears | 日家金函补次年，其余前一年/当年 |
| jieqiSeedSignature | 种子异步到达后的重新计算签名 |

## 独立原版 Golden

生成器：scripts/generate-qimen-settings-windows-source.cjs

原版输入盘包含阴阳遁、五暗干模式、五寄宫模式、24 节气、年/月/日/时/刻/综合/金函、不同盘式和起局法、空值与非法项。生成器由 Node/esbuild 实际直接运行原版函数体，**没有调用 Rust 计算或将 Rust 结果当作预期**。

原版旧 DVA/网络接口、配置和六壬依赖无法脱离 PC 宿主，离线原版执行环境只拦截与本次 15 个纯计算导出无关的网络/环境模块，并原封不动执行本批待验源函数；这种隔离不能被解释为原始出生日期→完整 calcDunJia 整链金标。

- web/src-tauri/test-data/qimen-settings-source-windows-oracle.json：**15 个函数，4,247 条原版输入/完整 JSON expected**，记录原始源码 SHA256。
- web/src-tauri/test-data/qimen-settings-source-windows-tables.json：原版选项、五行、旺衰、寄宫、数字用神等不变静态常量；不会按金标 case ID 查询正确答案。
- web/src-tauri/src/qimen_settings_source.rs：实际 Rust 算法 + 15 个严格派发 + 原生 fullSettingsBatch 组合（该批次方法是新组合 RPC，不是假称原版第16函数）。
- web/src-tauri/src/lib.rs：新增 dunjia/settings-source-native 原生 RPC；未知方法严格拒绝。

## 本机 UI / 原生交互

- web/src/renderers/qimen/QiMenSettingsSourceNativePanel.tsx 新工作台从九宫页面显式展开，不覆盖此前原版样式。
- 暗干、寄宫、阴阳遁、24节气、盘家、盘式、起局法、时干、报数及年份均可交互。本地保存和恢复只影响试算专用键，不覆盖原版页面全局设置。
- 输入采用当前真实可见九宫元素；只有提供原始真实九宫 cells 与原始年月日时记录时，旺衰、时旬相关信息才可被解释为真盘来源。缺真实时干禁止计算；没有原始盘不虚构完整旺衰和实盘暗支。
- 切换盘或设置，旧结果清除；旧异步 Rust 结果不会重新覆盖更新后的盘。
- 前端测试：web/tests/qimen-settings-source-native.test.tsx，涵盖真盘数据/设置入参、模式切换、保存恢复、Rust 断开/缺干失败闭合。

## 已验证及未完成

- Node 直接执行星阙 Windows 源：**15/15 方法，4,247 组 Golden**。
- 专项 Rust JSON 对比：**4,247/4,247 完全一致；2/2 定向测试通过**。先前发现种子年份整数与浮点 JSON 表示问题，按原版修正后通过。
- 前端专项联合荀爽 P1-P3 与九宫页面旧回归：**13/13 通过**。
- TypeScript tsc --noEmit：**通过**。
- Rust 全库 cargo test --lib：**346/346 通过，0 失败**（正式全库回归运行 234.89 秒），包括本批 2 个源码专项，以及此前荀爽法 P1-P3 相关回归。
- TypeScript/Vitest 重新复查：tsc --noEmit 无错误，奇门参数试算 + 荀爽 P1-P3 + 九宫页面 **13/13 通过**。
- Vite 生产构建：**最终重新构建通过**，修复 UI 真月/时柱显示拦截后再做最后一轮打包，1583 modules transformed、built in 44.65s。仍有既存的大于 1500kB 输出块警告。
- **本轮再次扩大五板块前端回归：27 个文件、162 个测试，150 通过、12 失败。** 失败与上一批同属三个旧测试文件：astrodata-database.test.tsx 6 项、pc-fenzhi-tarot-fengshui-astro.test.tsx 5 项、test-qimen-all-methods.test.ts 1 项（金函喜神与大吉方向旧 UI）。本批新增 UI 专项 3 项本身全过；12 项失败仍待逐一独立排查，不能写成完整前端全绿，不把 Rust 346/346 当作替代。

**尚未完成**：原始真实出生日期→完整起局→所有参数设置→原版完整八宫格局的端到端独立金标，星阙全 UI 与全局论堂档案互通，以及 Android/Harmony 真机。占星、八字、七政、星运与奇门五优先板块仍为 **0/5 全功能验收**，27 一级入口也仍未全部验收。
