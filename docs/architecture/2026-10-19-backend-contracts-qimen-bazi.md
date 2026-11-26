# 星阙后端字段级契约（奇门/八字）— Rust 还原基准

参考源（只读）：`.runtime/core/90269b7e…/project/astropy/websrv/webqimensrv.py`、`webqizhengkinsrv.py`、Java `horosa-core.jar`。

## 奇门 `/qimen/pan`（Python 核心，实测参数）
请求字段（`data.get` 实采）：
`date, time, year, month, day, hour, minute, qimenMode, qijuMethod, option, school, realSunTime, jiedelta, lateZiHourUseNextDay`
返回（本仓 BFF 实测，与桌面端同构）：
`source, engine, mode, modeLabel, dateStr, timeStr, realSunTime, jiedelta, qijuMethod, option, school, selected, raw, allRaw, sections, capabilities`
- `selected`：盘面字段（干支/旬首/旬空/局日/排局/節氣/值符值使/天乙/天盤/地盤/門/星/神/馬星/長生運）
- `allRaw`：各家族完整字段（金函玉鏡/年家/刻家/月家…）
- `sections`：起盘/值符值使/九宫/马星/长生运/金函玉镜/刻家奇门/年家

## 八字 `/bazi/direct`（Java 核心）
本仓实测 `result.bazi` 字段：
`timeOffset, timeOffsetJDN, nongliMonth, timezi, ad, adjustJieqi, nongli, season, fourColumns, tiaohou, gong12God, gender, directTime, directTimeJdn, directAge, direction, smallDirection`
- `nongli`：year/month/day/monthGanZi/dayGanZi/time/birth/solarTime/clockTime/jiedelta/chef/…
- `fourColumns`：year/month/day/time（stem/branch/god/hiddenStems…）、tai/ming/shen/…
- 前端派生（桌面端由前端计算，Rust 需同样实现）：五行力量、格局用神、月令分野。

## Rust 还原验收（每技法）
1. 固定输入夹具 → Rust `calculate(kind, name, params)`；
2. 与仓库内金标 fixture 逐字段相等；
3. `server-rs` `/api/v1/charts/calculate` 返回 Chart 形状且 `coreVersion=rust-engine`；
4. 未实现技法 501（不回落 Java/Python）。
