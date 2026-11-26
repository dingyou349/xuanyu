# bazi direction.gong12God / gong12GodDirect 实现规格（round 79）

来源：`auxiliary_gong12.rs::gong12_query(gz)`（原版 `/common/gong12gods` 的 Rust 移植）

```rust
gong12_query(gz) -> {
  "basis": base,            // 干寄支后的基准支
  "干": [10 星],            // 十天干对应十二宫星
  "支": [12 星],            // 十二地支对应十二宫星  ← gong12God 候选
  "干苏": [10 星宿],
  "支苏": [12 星宿],
}
```

夹具：
- `direction[i].gong12God` = **12 项 list** → 对应 `gong12_query(大运干支)["支"]`（或 干/支 组合，需一次比对确认）；
- `direction[i].gong12GodDirect` = **dict 8 键**（运/年/日/时/月/身/命/胎）→ 各键取对应宫位星（运=大运、年=年支、日=日支、时=时支、月=月支、身=身宫、命=命宫、胎=胎元支）。

## 下一步（可直接实现）
1. 在 `flows::directions` 生成每个大运条目时调用 `gong12_query(大运干支)`；
2. `gong12God` 先取 `["支"]`，与夹具 `direction[0].gong12God` 比对；若不符改取 `["干"]` 或合并；
3. `gong12GodDirect` 按 8 个角色取宫：命宫用 `ming12.zhi`，身宫用 `shen` 支，胎元用 `tai` 支，年月日时用四柱支，运=大运支；
4. 复跑对拍，观察 `direction` 差异下降。
