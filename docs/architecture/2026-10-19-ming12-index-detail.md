# 命宫与 ming12 的取数细节（round 75）

`auxiliary_gong12.rs`：

```rust
pub fn ming_palace(month_branch, time_branch) -> Value {
    let midx = palace_index(month_branch)?;  // 月支→宫序
    let tidx = palace_index(time_branch)?;   // 时支→宫序
    let mut idx = (24 - (midx + tidx)) % 12;
    if idx == 0 { idx = 12; }
    gods(source)?.get((idx - 1) as usize)      // ← 直接返回「神煞/星/卦」条目
}

pub fn god_of_branch(branch) -> Value {
    gods(source)?.get(palace_index(branch)? - 1) // 支→该宫条目
}
```

→ `gods` 表条目即含 `gods[] / star / gua`（夹具 `ming12` 的 3 个字段）；
`zhi` 需由 `(24 - (midx+tidx)) % 12` 反推（或 `palace_index` 逆映射）。

## 下一步
1. 打印 `gods` 表一条与 `palace_index` 映射（确认宫序起点：子=1 或 0）；
2. 由公式得 `zhi`，与夹具 `卯` 校验；
3. `ming12 = {zhi, ...godEntry}`，接线 `bazi_ui`；
4. 复跑深层对拍。
