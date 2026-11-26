# 河洛理数：真实农历日历和拟制流日分离 · 中文验收（2026-10-11）

## 参考星阙源码核对

星阙 HeLuoMain.js 和 heluoLocal.js 的流月使用十二地支卦序，流日固定为五组六日（30个拟制日）。原版没有完整提供任意公历日或真实农历日映射到河洛拟制流月/流日的规则。不能擅自把小月删掉“第30日”，不能自行设计闰月变卦。

## 实施变更

- 复用 Rust bazi_lunar::compute_ui_calendar 及 compute_lunar_year（对齐星阙所使用的 lunar-javascript 1.7.7）。在 shusuan_heluo_birth.rs 中加入 inspect_lunar_date，通过本地正午查询真实农历年、月、日、闰月、中文日期及本月29/30天实际长度。月份表严格按 lunarYear、带负号的闰月 month 精确定位，不近似推算。
- 严格验证公历 YYYY-MM-DD、日期存在性及明确 UTC ±HH:MM 时区；缺失、无效日期或月长失败关闭。新增日期查询由现有 shusuan/heluo-from-birth 的可选 inspectionDate 驱动，结果以 lunarInspection 返回；heLuoIndexMapped 恒为 false。未附带该参数时沿用原生旧接口。
- 现有数算单页的 HeluoNativePeriodPanel 增加日期输入及独立真实农历查询展示；没有新增工作台。查询变化不替代原版 30 个拟制流日，也不改变本命、流年月日、节气、命格。原生回包校验拒绝虚报已经映射河洛日索引及不合法的农历月长/日数。
- 跨界设置改变仍执行真实 Rust RPC，旧请求 epoch 保护、非 Tauri 不模拟输出。手工四柱模式仍独立可用。

## 源验收

- 独立源生成器 scripts/import-shusuan-heluo-lunar-civil-source.cjs 直接运行星阙同款锁定 lunar-javascript 1.7.7 Solar/LunarYear，绝不读取 Rust 输出制造金标。
- 金标 web/src-tauri/test-data/shusuan-heluo-lunar-civil-original-oracle.json 包含135个日期（33闰月、41普通小月、61普通大月；闰月优先分类），覆盖2023闰二月、跨月跨年等，逐字段源精确。
- Rust 新增2项：135/135真实农历月长和闰月原版对验；查询公历日期变化不会改写河洛本命、30拟制流日、节气、命格，且拒绝无效日期和时区。
- React 测试新增2项，覆盖闰二月小月、跨真实农历月但原版流日选运保持原样。已有数算、参评数联合测试和生产构建需一并通过。

## 未完成/不夸大

**真实公历/农历日期→河洛原版拟制流日的权威对应算法仍不可证实，没有实施。** 此次实现的是独立农历日期元信息，而不是完整九项数算、全部流运参数或真机 IPC。所有并行工作区未提交的 lib.rs、ShuSuanBoard、App、参评数、塔罗及 Android 改动均保护不混入本阶段提交。

## 本阶段真实验收记录

- 锁定原版农历 1.7.7 独立源计算真实公历日期135组；Rust逐字段 **135/135** 对拍，并对检验日期改变不应修改河洛原版 reading/selected/solarTerm/judgement 的不变量验收。
- Rust 河洛出生专项 **6/6 通过**，覆盖原版四柱严格输入895组以及原始河洛起命94组、两种化工法51组对拍（继承前一阶段验收）。
- React 河洛自动出生、动态选运及参评数的联合 **22/22 通过**；TypeScript tsc --noEmit 通过；Vite 生产构建通过（仅原有 chunk 及导入类型告警）。
- 源生成器两次独立重生校验 SHA-256：EB7DA21FFBD13F3CA7F53D55082AC402B6C642C7FB9190A40F3D929759EBEF8B。
- 保留工作区其余并行开发文件；本阶段共6个独立目标文件纳入 Git 提交。

- **Rust 全库最终验收：245/245 通过，0 失败**；执行 cargo test --lib -- --test-threads=4，包含印度占星、塔罗、河洛及其他已有技法的回归。
- **河洛出生专项：6/6 通过**；真实源公历-农历细项135/135，原河洛出生源94/94，严格八字参数源895/895。
- **河洛/参评数前端联合：22/22 通过**；TypeScript 编译通过，Vite 生产构建通过（现有 chunk 大小与混合导入告警未消除）。
- **独立金标重生校验 SHA-256：EB7DA21FFBD13F3CA7F53D55082AC402B6C642C7FB9190A40F3D929759EBEF8B**。
