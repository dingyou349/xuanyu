# bazi `season` 字段还原依据（2026-10-19）

夹具：`season = {"金":"王","水":"相","木":"死","火":"囚","土":"王"}`

Rust 侧已有同源数据：
- `bazi_interpretation.rs:202-208`：
  ```rust
  let season = if day_el == "Earth" && has(&wx["KU_ZHI"], mon) { ... } else { text(&wx["BRANCH_SEASON"][mon]) };
  let state = text(&wx["SEASON_STATE"][season][day_el]);
  let got = state == "旺" || state == "相";
  ```
  → 说明 `BRANCH_SEASON`（月支→季节）与 `SEASON_STATE`（季节×五行→旺/相/休/囚/死）两张表已经在 Rust 数据层。

## 还原方案（下一轮）
1. 在 `bazi_interpretation` 暴露 `pub fn season_states(month_branch: &str) -> Option<Value>`：
   - season = `BRANCH_SEASON[month_branch]`（含土旺特例，按第 202 行同款判断）；
   - 对五行金木水火土逐个取 `SEASON_STATE[season][element]`；
   - 键名映射为夹具的「金/水/木/火/土」，值保留「王/相/死/囚/休」（注意夹具用「王」而非「旺」，需按参考统一字形）。
2. `bazi_ui` 中 `"season": season_states(four中月支)`。
3. 用夹具逐键断言（5/5 相等）。

## 注意
- 参考值使用「王」，Rust 表内为「旺」：需确认参考实现是否输出「王」（可能是繁体/古写差异），以夹具为准做字形映射，但不得改变语义。
