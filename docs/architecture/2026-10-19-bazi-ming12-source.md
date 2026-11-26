# bazi `ming12` / `gong12God` 数据源确认（round 74）

`web/src-tauri/src/auxiliary_gong12.rs` 已提供原版 `/common/gong12gods` 的 Rust 实现：

| 函数 | 用途 |
|---|---|
| `pub fn gong12_query(gz: &str)` | 十二宫查询（可能直接含 zhi/gods/star/gua） |
| `pub fn ming_palace(month_branch, time_branch)` | 命宫起法（月支 + 时支） |
| `pub fn god_of_branch(branch)` | 按支取神煞 |
| `gong12_catalog()` | 星/神煞目录 |

夹具 `fourColumns.ming12 = {zhi:"卯", gods:["太阳","天喜","天空"], star:"天破星", gua:"震-木-东"}`
→ 极可能由 `ming_palace(...)` 得 `卯`，再由 `god_of_branch("卯")` 得 gospels，`star`/`gua` 取自 catalog 的支表。

## 下一步
1. 直接调用 `gong12_query` 与 `ming_palace`（用本命月支/时支），打印输出结构；
2. 若结构已含四字段，接线 `ming12`；若缺 star/gua，则从 `gong12_catalog` 补；
3. 同时把顶层 `gong12God={}` 填上（引擎当前为空对象，夹具也未深入断言，但前端需要）。
