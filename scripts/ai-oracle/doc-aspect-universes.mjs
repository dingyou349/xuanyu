/** 把「aspects 三张表的候选 body 集合」确定性结论写入 rust/kinperchart/src/lib.rs 文件头（可重入）。 */
import { readFileSync, writeFileSync } from "node:fs";

const path = new URL("../../rust/kinperchart/src/lib.rs", import.meta.url);
let text = readFileSync(path, "utf8");

const marker = "//! ### aspects 三张表的候选 body 集合（确定性推导，非按金标倒推数值）";
if (text.includes(marker)) {
  console.log("[skip] already present");
  process.exit(0);
}

const block = [
  marker,
  "//! 依据（全部源码行号可复核）：",
  "//! - `perchart.py:1078-1096`：`objlists = LIST_OBJECTS`（凯龙域内 → 全表；域外按 `objectsForJD` 筛）；若 `data['objlists']` 存在则整表替换；随后补 Moon/Sun。",
  "//! - `perchart.py:1149-1150`：Saturn/Mars/Jupiter/Venus 都在 `objset` 时 `objlists.extend(LIST_MIDDLE_POINTS)`。",
  "//! - `flatlib/const.py:473-479 LIST_OBJECTS`（24 项）+ `:507 LIST_MIDDLE_POINTS`（MoonSun/SaturnMars/JupiterVenus）→ 本仓默认域内 **objlists = 27 项**。",
  "//! - `flatlib/const.py:489-492 LIST_VIRTUAL_POINTS`（Dark Moon/Purple Clouds/North Node/South Node/Pars Fortuna/Syzygy/MC/IC/Asc/Desc）。",
  "//! - `perchart.py:2374-2420 getAspects`：候选 = `objlists`（tradition==false）+ `LIST_ANGLES` + `LIST_PARS` + `LIST_MIDDLE_POINTS`；`virtualPointReceiveAsp==false`（默认）时跳过 `virPoints = LIST_VIRTUAL_POINTS + LIST_PARS`，并跳过 `OBJ_ARABIC_PART` 类型 → **候选 21 项**；每条相位再按 `aspectsByCat` 结果分桶，另拼 `Obvious`（Exact ∪ 各桶 orb≤MAX_MINOR_ASP_ORB）。",
  "//! - `perchart.py:2323-2341 getImmediateAspects`：候选同上，但 `immediateAspects()` 返回的两端任一为 None 即不入表 → **数据子集**（19 个金标用例并集 15 项）。",
  "//! - `perchart.py:3001-3008 getSignAspects`：候选 = `LIST_SEVEN_PLANETS`，非传统盘再加 Uranus/Neptune/Pluto = **10 项**；`res[objA]` 恒先置空数组 → **逐用例集合相等**。",
  "//! - 金标 `astrology.json.gz` 19 个 200 用例确定性核对结果：",
  "//!   `normalAsp` 全部键 ⊆ 21 候选（19/19），且并集恰好 = 21（集合相等）；",
  "//!   `immediateAsp` 全部键 ⊆ 21 候选（19/19，数据子集）；",
  "//!   `signAsp` 与 10 行星列表 **逐用例集合相等 19/19**。",
  "//! - 结论：**三张表不是同一 LIST** —— normalAsp/immediateAsp 共用「objlists − virtualPoints = 21」候选；signAsp 用「七政+三王 = 10」。",
  "//! - 另：`params` 缺 `strongRecption` 时按 Java BFF 缺省补 `false`（见上文口径判定表），否则 `getReceptions`/`_computeMutuals` 会漏项。",
  "//!",
];

const anchor = "//!\n//! ## 当前里程碑（按 Lead 排期）";
if (!text.includes(anchor)) {
  console.error("[miss] anchor not found");
  process.exit(1);
}
text = text.replace(anchor, `${block.join("\n")}\n${anchor}`);
writeFileSync(path, text);
console.log("[ok] aspects universes documented");
