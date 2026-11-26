# 太乙金标函数面（round 135，346 cases / 25 fns）

`taiyi-original-source-oracle.json` 每条 case = `{fn, args, expected}`，可直接驱动逐函数断言。

| 函数 | 用例数 | 说明 |
|---|---|---|
| `findCal` | 144 | 历法/计式基线（最优先） |
| `calcTaiyiPan` | 88 | 太乙排盘主函数 |
| `applyTaiyiSchool` | 8 | 流派应用 |
| `getWufu` / `getBigYo` / `getSmallYo` | 7 each | 五福/大游/小游 |
| `getTaiyiStyleLabel` / `getTaiyiAccumLabel` / `getTaiyiMethodSource` | 7 each | 文案/风格标签 |
| `buildPalaceMarks` / `buildTaiyiSnapshotLines` | 4 each | 九宫标记/快照 |
| `computeSanyuan` / `computeTaisuiAlias` / `computeShenSuan` / `computeFenye` | 4 each | 三元/太岁/神算/分野 |

→ 前三函数覆盖 **240/346（69%）**，是阶段 1 的明确边界。

## 阶段 1 实施顺序
1. Rust `taiyi_engine::find_cal(args)` → 断言 144 cases；
2. `calc_taiyi_pan` → 断言 88 cases；
3. `apply_taiyi_school` → 8 cases；
4. 其余 22 个函数按用例逐个补齐；
5. 全部通过后接入 `compute_traditional` + `server-rs`。

> **状态（2026-10-19 更新）：阶段 1 已完成，346/346 全绿。**
> 移植源改用前端 JS（金标同源，见 `2026-10-19-taiyi-dual-reference.md`），
> Rust 模块映射、验证链与已知偏差见 `2026-10-19-taiyi-stage1-rust.md`。

参考实现：`vendor/kintaiyi/src/kintaiyi/kintaiyi.py`（96KB）+ `config.py`。
