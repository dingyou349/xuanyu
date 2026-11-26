# 数算九技法本地对齐：神数正传·大定的真实出生至自动流年链（2026-10-11）

## 这次实施的真实范围

按用户当前决策，本项目仅推进**本地原版技法算法、全部相关参数和已有界面交互**，不安排 AI 挂载、跨模块报告工作流、Android/iOS 真机或云端服务对接。此前已将星阙 `.data/pc-build-spike/src/utils/zhengchuanDadingLocal.js` 原版大定策数、死年七位、月时扫描等完整纯函数移植至 `web/src-tauri/src/shusuan_zhengchuan_dading.rs`，并通过独立原版实际 JS 计算的 5,220 组金标逐字段验收。本轮是**追加真正的出生→八字运程→所推年七位链**，不是重复套用人造的大运。

## 原版逻辑核对

权威源为 `baziLunarLocal.js::buildLocalBaziResult(params).bazi` 和 `zhengchuanDadingLocal.js::deriveDadingYearPillars(bazi,yearInput)`：

- 原版先用 `smallDirection.find(x => Number(x.year)===Y)` 取所推年的**虚岁、当年小运、`yearGanzi.ganzi` 岁君**；表外、0、无效年份返回空结果 `{}`。
- 再从 `mainDirection.filter(x => Number(x.startYear)<=Y).pop()` 取当年大运；尚未起运时该大运干支为空，不可声称已经进入十年大运，返回 `beforeQiYun:true`。
- 源上层 `zhengchuan` 大定七位计算在尚未起运时以**出生月柱**回落作为大运位置，这个回落行为在 `yearChain` 中显式实现，`derived.dayun` 仍缺失，`beforeQiYun=true`，不伪造十年运。
- 原版 `smallDirection.yearGanzi` 的岁君不是 `daYun.getLiuNian()` 同年字符串！真实源码由出生真太阳时间所在的**月、日周年日期**构造 `safeSolarAtYear(targetYear,birthSolar)`，遇 2 月 29 日非闰年回落 28 日，再使用 `getYearInGanZhiByLiChun()`。此 API 按**立春历日**而不是精确交节秒判年，不能简单使用八字本命「精确立春秒」口径；本轮专门将这两种口径分开，源对验中出现 2026-02-04 的实际边界差异，修复后与原版逐字段一致。

## 真正的 Rust 实施

扩展已有 `shusuan_zhengchuan_dading.rs`：
- `operation="yearFromBirth"` 接受 `birth:{date,time,zone,gender,timeAlg,after23NewDay,lateZiHourUseNextDay,...}` 和 `targetYear:1..9999`。
- 核心从 `crate::bazi_lunar::compute_ui_calendar(birth)` 获取**实际 Rust 算出的四柱及运程表**，不信任调用者直接传来的虚岁、大运、小运、岁君、四柱数值，也不调用 JS 算法充当生产输出。
- 在已源对验的原生 `yun.directions` 取原版大小运；原生周年函数使用原出生经时差/真太阳时转换后的 `apparentParts.month/day`，针对生日 2 月29日做闰年回退，并按原版立春历日求岁君；按源原样输出 `derived`。
- 有有效的小运及岁君才调用已经通过 5,220 组原版参数验收的 Rust `death_year`，产生全部七个干支策数、每一步公式文字及阶段余数；表外必须 `yearChain:null` 而不能补假结果。起运前以月柱占大运位置，并明确展示这个事实。
- 保持已有 `chart_rpc("shusuan/zhengchuan-dading",{params:{operation:"yearFromBirth",...}})`，响应 `fullZhengchuanAvailable:false`，不得借这个已实现的子链冒充正传的铁板、六亲、心易等流派已完整迁移。

## 独立原版计算真值

新增 `scripts/import-shusuan-zhengchuan-dading-birth-year-source.cjs`，**真正 esbuild 加载并执行星阙未改过的** `baziLunarLocal.js::buildLocalBaziResult` 和 `zhengchuanDadingLocal.js::deriveDadingYearPillars/dadingDeathYear`。使用 12 组真实出生和特殊时间，包括：
- 1990年晚子时男女/两种换日；
- 2026年2月4日立春交节前后秒级差；
- 2034年1月，2020年跨时区、2000年2月29日；
- 2023年闰月附近、1988年末晚子时、2025高偏移时区、1996年初。

每个真实出生盘从原始大小运表选择目标年份：起运前、起运交界前后、十年大运换运、最后小运一年、表外、0及99999非法年，共 **161 组原版生成记录**。其中 **137 组合法域** Rust 与原版 `derived` 对象、原生四柱和原版七位大定 `yearChain` 全部逐字段等值，**113 组有完整七位链、29 组明确起运前**；24 个 0/99999 等源边界年份须由 Rust 显式拒绝，不能生成超出本地历法可靠域的虚假结果。源金标 `web/src-tauri/test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json` 可重生，固定 SHA-256：
`3C02F2184C68499359DA593715244D48A0AA2726ABD3F3A6C24D499E26CFA1F8`。

## 原有页面交互

不新建平行工作台。在现有 `ShuSuanBoard` 的「神数正传→正传流派→大定神数正传」选项接入 `DadingNativeYearPanel`：用户填写目标公历年并确认出生时区，出生日期、时间、性别及原有真/平太阳时、晚子时换日和地理参数沿用数算当前设置。只有原生 Rust Tauri RPC 成功后才显示源结果；无后端、错误参数、缺少完整七位结构时，不显示伪结果。

新增前端独立测试 `web/tests/shusuan-zhengchuan-dading-native-ui.test.tsx`，直接用原始 JS 金标模拟**接口结果（只在测试进程中）**核查参数调用、逐步公式展示、表外年份不编假盘、无原生后端不冒充成功、伪结构拒绝显示。生产运行不读取 golden 或 mocks。

## 尚未完成

- 用户当前没有要求 AI 挂载、原版报告全局导出、真机测试，所以这些部分不在短期验收门槛。
- 本阶段大定**出生到自动流年**有完整源对验，但尚非神数正传全流派完整版。后续应优先正传铁板、六亲考刻、心易查询分支，与独立邵子/铁板/鬼谷/北极/南极/蠢子服务端原算法对齐。
- 原版用“死亡年/月/时”作传统技法字段，这里仅复刻史料中确定性公式，不对人的寿命作医学或科学预测。
- `ShuSuanBoard.tsx` 以及 `lib.rs` 有**其他并行会话**大量未提交变更，严格从 Git HEAD 针对自己两处 UI import/branch 建立 index 暂存，保护别人的其他更改。不实施任何重置/清理其他开发者 dirty 文件。

## 本轮最终测试及提交

将按实际执行的 Rust 专项/全库、React/Vitest、TypeScript、Vite 和 Git 推送日志填写，不提前申报未跑通的结果。

## 最终实际执行验收结果（真实日志）

- 12个真实出生资料 × 目标年份组合，由**星阙未修改的** `baziLunarLocal.js::buildLocalBaziResult` 和 `zhengchuanDadingLocal.js::deriveDadingYearPillars/dadingDeathYear` 实际生成总 **161组** 源 oracle。Rust **137/137** 合法所推年中的 `birthPillars`、`derived`、`yearChain` 完整 JSON 逐字段全等，**113组**拥有完整七位推算，**29组**命中“未起运”；另外 **24组** 0 / 99999 越界年确实被原生后端拒绝。
- 原版唯一来源金标 `shusuan-zhengchuan-dading-year-from-birth-original-oracle.json` 二次重生 SHA-256 完全相同：`3C02F2184C68499359DA593715244D48A0AA2726ABD3F3A6C24D499E26CFA1F8`，共161个源记录；先前上一阶段的5,220大定纯函数金标亦在本轮 Rust 回归中持续通过。
- Rust `cargo test --lib -- --test-threads=4` **253/253通过，零失败**。收紧明确的合法/越界/起运前样本计数断言后，又在全库测试结束时**单独重新运行** `shusuan_zhengchuan_dading` 专项，**5/5通过**，包括真实原版出生一整条链与 Rust chart_rpc 测试。
- React `vitest` 大定新界面+已有河洛/参评数的联合 **32/32通过，零失败**；无原生后端以及伪完整输出都无法显示为成功命盘。 `tsc --noEmit` **通过**、Vite 正式生产构建 **通过**；仍有项目既有的分包/混合静态导入告警。
- 测试阶段同一台 Windows 机器并行执行两个 `cargo test` 曾造成 **LNK1104 共享测试 exe 链接锁占用**，这不是源码计算错误；在全库链接/测试结束后单独重跑专项已 **5/5通过**。不隐去该历史失败，也不将其当成未修复的代码问题。
- 选择性暂存本阶段新增脚本、Rust 原算法扩展、161组真实源金标、新同页大定面板、Vitest 测试及中文文档共7个文件；在 `web/src/renderers/ShuSuanBoard.tsx` 严格依据**提交前 HEAD** 只暂存了2处自有接线（import 与 dading 分支），其他并行开发会话在数算页面的代码全部保留为未暂存状态。`lib.rs` 中其他并行 actor 的改动也未被暂存或修改。
- 当前用户明确排除 AI 挂载、全局跨模块报告流程与手机真机测试，这些不进入本阶段任务或下一阶段短期路线。下一阶段优先**神数正传的铁板/六亲/心易真实分支**以及其余独立数算服务原算法源可追溯移植。
