# 下一轮交接：bazi gong12God 组装（可直接照抄实现）

## 输入
- `direction`（Value 数组）：每项含 `mainDirect.ganzi`（大运干支）、`age`、`startYear`；
- `fourColumns`：`year/month/day/time` 各含 `ganzi`（若缺，用 `stem.cell`+`branch.cell` 拼）；
- `ming12.zhi`、`shen.branch.cell`、`tai.branch.cell`。

## 输出（与夹具 direction[0].gong12God 一致）
```
list(10) 每项 = {
  "运": {"干": god_of_stem(大运干), "支": god_entry(大运支)},
  "年": {...}, "月": {...}, "日": {...}, "时": {...},
  "身": {...}, "命": {...}, "胎": {...}
}
```
`god_of_stem/god_entry` 返回 `{name,event,mind}`，即参考核心单维度结构。

## 实现位置
`web/src-tauri/src/bazi_ui.rs`：现有 `for item in arr.iter_mut()` 段落替换为上述组装
（现版本只填了 `gong12_query(branch)["支"]` 的 12 项近似，需删除）。

## 验收
1. 夹具 `web/tests/fixtures/bazi-core-2026-10-19.json` 的 `direction[0].gong12God`；
2. 断言 8 角色 × 2 维 × 3 字段 = 48 项全等；
3. 全 10 大运相等后，重跑递归对拍（当前 total 3091），记录下降值。

## 之后
- `gong12GodDirect`：8 键字典，待抓结构；
- `directTimeJdn/directAge`：Java-only，需反编译 `horosa-core.jar` 或长期标注未取数。
