/**
 * task-25 收尾：canping / heluo 两键落库 + ShuSuanBoard 公共层「汇总模型」出口（zhengchuan）。
 * 最小改动：只加 import + 一个 effect + 一个只读导出函数，不改任何面板算法。
 */
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../web/src/", import.meta.url);

function patch(file, pairs) {
  const url = new URL(file, root);
  let text = readFileSync(url, "utf8");
  let changed = 0;
  for (const [from, to] of pairs) {
    if (text.includes(to)) { continue; }
    if (!text.includes(from)) { console.error(`[miss] ${file} → ${from.slice(0, 70).replace(/\n/g, "\\n")}`); continue; }
    text = text.split(from).join(to);
    changed += 1;
  }
  if (changed) writeFileSync(url, text);
  console.log(`[ok] ${file}: ${changed}`);
}

/* ── 1) ShuSuanBoard：canping 落库 + zhengchuan 汇总出口 ── */
patch("renderers/ShuSuanBoard.tsx", [
  [
    'import { ShuSuanBottomQuickDock } from "./shusuan/ShuSuanBottomQuickDock";',
    `import { ShuSuanBottomQuickDock } from "./shusuan/ShuSuanBottomQuickDock";
import {
  canpingSnapshotFromNative,
  canpingModelFromNative,
  saveShusuanBSnapshot,
  zhengchuanModelFromSchools,
  zhengchuanSnapshotFromSchools,
} from "../ai/original/shusuan/adapters-b";`,
  ],
  [
    `export type { ShuSuanSchool, ShuSuanInfoTab, ShuSuanBoardProps };`,
    `export type { ShuSuanSchool, ShuSuanInfoTab, ShuSuanBoardProps };

/**
 * 数术族「汇总模型」只读出口（task-25，原版 ZhengChuanMain.getModel 的对应物）。
 *
 * 只做汇总，不改各校面板算法：把各校已算出的真实模型按原版键收拢，
 * 交 ai/original/shusuan/adapters-b 判定是否足以产出原版快照。
 * 返回 null 表示「真实模型不齐」→ 调用方不写键（不补造）。
 */
export function buildShuSuanSnapshotModels(input: {
  canping?: Record<string, any> | null;
  schools?: Record<string, Record<string, any>> | null;
}): {
  canping: Record<string, any> | null;
  zhengchuan: Record<string, any> | null;
} {
  return {
    canping: canpingModelFromNative(input.canping || null),
    zhengchuan: zhengchuanModelFromSchools(input.schools || null),
  };
}`,
  ],
  [
    `  const verifiedSchool = activeSchool === "canping" && nativeCanping !== null;`,
    `  const verifiedSchool = activeSchool === "canping" && nativeCanping !== null;

  // ── 数术族 B 模块快照（task-25）──────────────────────────────
  // canping：原生参评盘就是原版完整模型（benming/element/dayun/fourPillars…）→ 直接用原版
  // buildSnapshotText 产正文；模型不齐（缺本命顺逆辞/日宫支/命宫/大运/起运岁）→ 不写键。
  useEffect(() => {
    if (!nativeCanping) return;
    const text = canpingSnapshotFromNative(nativeCanping as Record<string, any>);
    if (text) {
      saveShusuanBSnapshot("canping", text, { tab: "canping", method: canpingMethod, dayunRule: canpingDayun });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nativeCanping, canpingMethod, canpingDayun]);

  // zhengchuan：汇总出口只在「各校真实模型齐（input.pillars + benming）」时产文本；否则不写。
  // 目前各校面板尚未提供原版包装模型 → 本 effect 实际不写（如实，不补造）。
  useEffect(() => {
    const summary = buildShuSuanSnapshotModels({ canping: nativeCanping, schools: null });
    const text = zhengchuanSnapshotFromSchools(
      summary.zhengchuan ? { tieban: summary.zhengchuan } : null,
    );
    if (text) saveShusuanBSnapshot("zhengchuan", text, { tab: "zhengchuan" });
  }, [nativeCanping]);`,
  ],
]);

/* ── 2) HeluoNativePeriodPanel：heluo 落库（原生结果 → 原版 chart/jg/dy） ── */
patch("renderers/shusuan/HeluoNativePeriodPanel.tsx", [
  [
    'import {copyToClipboard,isTauri,invokeChartRpc} from "../../platform/tauriBridge";',
    `import {copyToClipboard,isTauri,invokeChartRpc} from "../../platform/tauriBridge";
import {heluoSnapshotFromNative,saveShusuanBSnapshot} from "../../ai/original/shusuan/adapters-b";`,
  ],
]);
