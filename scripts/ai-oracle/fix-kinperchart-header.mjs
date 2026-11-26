/** 修复 rust/kinperchart/src/lib.rs 头部「口径判定表」被 PowerShell 反引号转义弄坏的一段。 */
import { readFileSync, writeFileSync } from "node:fs";

const path = new URL("../../rust/kinperchart/src/lib.rs", import.meta.url);
const lines = readFileSync(path, "utf8").split("\n");

// 定位「口径判定表」标题行与「当前里程碑」标题行之间的区块，整体替换。
const start = lines.findIndex((l) => l.includes("口径判定表"));
const end = lines.findIndex((l) => l.includes("## 当前里程碑"));
if (start < 0 || end <= start) {
  console.error("block not found", start, end);
  process.exit(1);
}

const block = [
  "//! ## 口径判定表（审计留痕；2026-10-19 经 `audit-frontend-parity` 复核、Lead 采纳）",
  "//! | 段 | 我们的实现 | 与 Python 的关系 | 金标实测 |",
  "//! |---|---|---|---|",
  "//! | receptions | 直传本命盘 receptions（`web/src-tauri/src/astro_engine.rs:803` → `western_original_receptions::receptions_mutuals`，该文件头写明是 Windows PerChart.getReceptions/_computeMutuals 的逐字移植） | **已是 Python getReceptions() 口径**（`{normal,abnormal}`），不是近似 | 与 astrology 金标逐字段相等 |",
  "//! | declParallel | 直传本命盘 declParallel | 已是 Python getParallel() 口径（`{parallel:[[ids]],contraParallel:[[ids]]}`） | 与 astrology 金标逐字段相等 |",
  "//! | mutuals | **本 crate 新移植**：flatlib `Chart.getMutuals` / `perchart.py:2245 _computeMutuals`，依赖本 crate `dignities` 模块的 flatlib 必然尊贵表 | 金标 mutuals 是**同盘互容**；Windows 侧 `_computeMutuals` 是**合盘**口径 → 不能直传，必须自算 | 与 astrology 金标逐字段相等 |",
  "//! | aspects / immediateAsp / signAsp | 待移植（`flatlib/tools/chartdynamics.py` + `flatlib/aspects.py`） | 金标是**按 body 分组**的 dict（`Applicative/Separative/Exact/None/Obvious`），引擎现给数组 → 不能直传 | 未完成 |",
  "//!",
];

const next = [...lines.slice(0, start), ...block, ...lines.slice(end)];
writeFileSync(path, next.join("\n"));
console.log("patched block", start + 1, "..", end);
