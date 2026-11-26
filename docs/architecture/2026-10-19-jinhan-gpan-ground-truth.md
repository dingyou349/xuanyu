# 金函 gpan 真值（星阙端 vendored kinqimen 离线执行）

参考实现：`.runtime/core/90269b7e…/project/vendor/kinqimen/kinqimen.py`
执行环境：core 自带 python（含 bidict 等依赖），离线直接调用 `Qimen(1990,1,1,12,0).gpan()`。

## 实测真值（1990-01-01 12:00）

- `局`：陽遁丙寅日（与金标 `qimen-core-golden.json` 一致）
- `鶴神`：16 个「天」（与金标一致）
- `星`：巽=招搖、坎=太乙（与金标一致）
- `門`/`神`：9 宫 / 12 支（与金标同构）

→ **金标夹具完全可由 vendored kinqimen 复现**；此前"手工推表不一致"是我推导错误，不是版本漂移。

## crane_god 的真实规则（已实测）

```python
crane_god = dict(zip(new_list(jiazi(), "庚申"), [
    ["巽"]*6, ["離"]*5, ["坤"]*6, ["兌"]*5,
    ["乾"]*6, ["坎"]*5, ["天"]*16, ["艮"]*6,
]))
```

注意：`zip(60 甲子, 8 组)` **只产生 8 个键**（庚申、辛酉、壬戌、癸亥、甲子、乙丑、丙寅、丁卯），
即只有「庚申～丁卯」这 8 个日干支有鶴神，其余日干支 `get()` 为 None（金函原版行为，非缺失）。
1990-01-01 日柱丙寅 → 第 7 个键 → 「天」组（16 个）。

## Rust 移植规格（下一步）

```
fn crane_god(dgz: &str) -> Option<Vec<&'static str>> {
    const ROT: [&str;8] = ["庚申","辛酉","壬戌","癸亥","甲子","乙丑","丙寅","丁卯"];
    const GROUPS: [( &str, usize ); 8] = [("巽",6),("離",5),("坤",6),("兌",5),("乾",6),("坎",5),("天",16),("艮",6)];
    ROT.iter().position(|g| *g==dgz).map(|i| vec![GROUPS[i].0; GROUPS[i].1])
}
```
- `局 = 阴阳遁 + dgz + "日"`；
- `年家`：`selected["年家"] = ypan()`（golden 模式）；
- 输出映射：Rust `pan.jinhan` 与 `selected` 需补 `鶴神/年家/局`。

## 验收

- 用 `.artifacts/env/kinqimen-gpan-1990.json`（离线真值）与金标夹具双基准；
- 断言：局=陽遁丙寅日、鶴神=16×天、星巽=招搖、星坎=太乙、年家=陰七局。
