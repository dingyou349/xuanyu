/**
 * task-25 接线：suzhan / xianqin / yizhangjing 三键在面板拿到真实结果后 saveTechniqueSnapshot。
 * 均为「已有逐字随包 builder + 面板真实文本」的最小改动，幂等。
 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../web/src/", import.meta.url);

function patch(file, pairs) {
  const url = new URL(file, root);
  let text = readFileSync(url, "utf8");
  let changed = 0;
  for (const [from, to] of pairs) {
    if (text.includes(to)) { console.log(`[skip] ${file}`); continue; }
    if (!text.includes(from)) { console.error(`[miss] ${file} → ${from.slice(0, 60).replace(/\n/g, "\\n")}`); continue; }
    text = text.split(from).join(to);
    changed += 1;
  }
  if (changed) writeFileSync(url, text);
  console.log(`[ok] ${file}: ${changed}`);
}

// ── 1) 宿占 suzhan（正文已是逐字随包 buildSuzhanSnapshotText 的真值文本） ──
patch("renderers/SuZhanPanel.tsx", [
  [
    'import { registerAiSnapshot } from "../ai/snapshotRegistry";',
    'import { registerAiSnapshot } from "../ai/snapshotRegistry";\nimport { saveTechniqueSnapshot } from "../ai/techniqueSnapshots";',
  ],
  [
    `  useEffect(() => {
    if (!ready || !snapshotText || snapshotText.startsWith("未取数")) return undefined;
    return registerAiSnapshot("suzhan.pan", () => ({`,
    `  useEffect(() => {
    if (!ready || !snapshotText || snapshotText.startsWith("未取数")) return undefined;
    // 持久化模块快照（原版 SuZhanMain.saveModuleAISnapshot('suzhan')）：真实判读文本才写，空/未取数不写。
    saveTechniqueSnapshot("suzhan", snapshotText, { tab: "pan", builder: "buildSuzhanSnapshotText" });
    return registerAiSnapshot("suzhan.pan", () => ({`,
  ],
]);

// ── 2) 演禽 xianqin（原版 YanQinMain 把演法快照并入 xianqin 挂载快照） ──
patch("renderers/xianqin/XianQinPanel.tsx", [
  [
    'import { registerAiSnapshot } from "../../ai/snapshotRegistry";',
    'import { registerAiSnapshot } from "../../ai/snapshotRegistry";\nimport { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";',
  ],
  [
    `    return registerAiSnapshot("xianqin.yanfa", () => {
      const text = buildYanqinYanfaSnapshot({
        year: ft.year, month: ft.month, day: ft.day, hour: ft.hour, lunarMonth,
      });
      if (!text) { return null; }
      return { id: "xianqin.yanfa", title: \`演法快照（万化仙禽 · \${ft.timeStr}）\`, text };
    });`,
    `    // 正文 = 本仓逐字随包的 platform/yanqin/yanqinSnapshot.js buildYanqinYanfaSnapshot；
    // 真实起禽 + 农历月真值在握才写（域外出空 → 不写、不覆盖旧快照）。
    const text = buildYanqinYanfaSnapshot({
      year: ft.year, month: ft.month, day: ft.day, hour: ft.hour, lunarMonth,
    });
    if (text && text.trim()) {
      saveTechniqueSnapshot("xianqin", text, { tab: "yanfa", builder: "buildYanqinYanfaSnapshot" });
    }
    return registerAiSnapshot("xianqin.yanfa", () => {
      if (!text) { return null; }
      return { id: "xianqin.yanfa", title: \`演法快照（万化仙禽 · \${ft.timeStr}）\`, text };
    });`,
  ],
]);

// ── 3) 一掌经 yizhangjing（原版 YiZhangJingMain.saveModuleAISnapshot('yizhangjing')） ──
patch("renderers/yizhangjing/YiZhangJingPanel.tsx", [
  [
    'import { useMemo, useState } from "react";',
    'import { useEffect, useMemo, useState } from "react";',
  ],
  [
    `	}, [chart, dateStr, timeStr, gender, lon, timeAlg, zone, after23NewDay, lateZiHourUseNextDay, opts]);

	const [tab, setTab] = useState("overview");`,
    `	}, [chart, dateStr, timeStr, gender, lon, timeAlg, zone, after23NewDay, lateZiHourUseNextDay, opts]);

	// AI 模块快照落库（原版 YiZhangJingMain.saveModuleAISnapshot('yizhangjing')）：
	// 正文 = 本仓逐字随包的 platform/yizhangjing buildYizhangjingSnapshotText(model)；
	// 无模型（缺八字/域外）不写，空不覆盖旧值。
	const snapModel = model;
	useEffect(() => {
		if (!snapModel) return;
		try {
			const text = buildYizhangjingSnapshotText(snapModel);
			if (text && \`\${text}\`.trim()) {
				saveTechniqueSnapshot("yizhangjing", text, { builder: "buildYizhangjingSnapshotText" });
			}
		} catch { /* 快照失败不阻断页面 */ }
	}, [snapModel]);

	const [tab, setTab] = useState("overview");`,
  ],
]);
