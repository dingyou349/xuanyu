/**
 * 星阙原版「行星年四档」数据表（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   divination/data/hellenisticData.json  → 键 `planetary_years`
 *   原文件 sha256: 6C66CB64499F3D4CDC109F8314DA8C8CD814F90CA9AA9D3E850D4A3EE629509B
 *   原版导出处: divination/data/hellenisticData.js:11 `export const PLANETARY_YEARS = DATA.planetary_years || {};`
 *   消费处: utils/planetaryAges.js:106-107（行星年龄快照「◆ 行星年四档」子块）
 *
 * ⚠️ 为什么不复用 `renderers/astroClassical/lifespanData.js`：那是**另一张表**（古典寿数口径，
 * 只有 least/mean/greatest 三档且 greatest 语义为「大年」，缺 greater 与极大年 465/427/…）。
 * 两者数值不同，混用会让快照与 UI 四档表错档 → 本文件按原版 `planetary_years` 原样落表。
 * 归一化：0 处（JSON→TS const，键名/数值/大小写与顺序逐字保持）。
 */
export const PLANETARY_YEARS: Record<string, { least: number; mean: number; greater: number; greatest: number }> = {
	Saturn: { least: 30, mean: 43.5, greater: 57, greatest: 465 },
	Jupiter: { least: 12, mean: 45.5, greater: 79, greatest: 427 },
	Mars: { least: 15, mean: 40.5, greater: 66, greatest: 284 },
	Sun: { least: 19, mean: 69.5, greater: 120, greatest: 1461 },
	Venus: { least: 8, mean: 45, greater: 82, greatest: 1151 },
	Mercury: { least: 20, mean: 48, greater: 76, greatest: 480 },
	Moon: { least: 25, mean: 66.5, greater: 108, greatest: 520 },
};
