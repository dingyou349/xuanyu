/**
 * 一掌经（yizhangjing）· 星阙原版逐字移植入口。
 *
 * 本目录为 Windows 原版 astrostudyui/src 的**逐字随包**：
 * - `yizhangjingLocal.js`  = 原版 utils/yizhangjingLocal.js（纯前端排盘引擎，零后端）；
 * - `yizhangjingReport.js` = 原版 utils/yizhangjingReport.js（模型装配 + AI 快照文本 + 神煞合参层）；
 * - `dayBoundary.js`       = 原版 utils/dayBoundary.js（日界口径农历 lunarByDayBoundary 单一入口）；
 * - `data/*.json`          = 原版 utils/data/yizhangjing{Data,Lore,Shensha}.json（逐字随包）。
 * 逐字性由 `web/tests/yizhangjing-engine.golden.test.ts`（LF 归一 sha256 对照夹具）钉死；
 * 算法正确性由 `web/scripts/generate-yizhangjing-oracle.cjs` 直接执行原版代码产出的
 * 223 组金标（tests/fixtures/yizhangjing-oracle.json）逐字段比对，六道两项补全单独校验。
 *
 * .js 引擎保持原版函数体/数据表/分支/注释不变；本入口另补齐原版六道名称与数据键的映射。
 */
import * as Local from "./yizhangjingLocal.js";
import * as Report from "./yizhangjingReport.js";
import DATA_JSON from "./data/yizhangjingData.json";
import LORE_JSON from "./data/yizhangjingLore.json";
import SHENSHA_JSON from "./data/yizhangjingShensha.json";
import type {
	YiZhangJingCalcInput,
	YiZhangJingChart,
	YiZhangJingClashHit,
	YiZhangJingDaoRow,
	YiZhangJingDaoTraitEntry,
	YiZhangJingData,
	YiZhangJingDayStarPick,
	YiZhangJingDayunRow,
	YiZhangJingFlowSubPoint,
	YiZhangJingHarmText,
	YiZhangJingHourDetail,
	YiZhangJingHourGroupPick,
	YiZhangJingLore,
	YiZhangJingLunarInput,
	YiZhangJingModel,
	YiZhangJingOpts,
	YiZhangJingPairHit,
	YiZhangJingPillar,
	YiZhangJingPillarQuickHit,
	YiZhangJingPillarWuxingRow,
	YiZhangJingPosQuickItem,
	YiZhangJingRenshiRow,
	YiZhangJingRepeatRow,
	YiZhangJingShenshaData,
	YiZhangJingShenshaHit,
	YiZhangJingShenshaLocated,
	YiZhangJingSishiRow,
	YiZhangJingTongxianRow,
	YiZhangJingXunRole,
} from "./yizhangjingTypes";

export type {
	YiZhangJingCalcInput,
	YiZhangJingChart,
	YiZhangJingClashHit,
	YiZhangJingDaoRow,
	YiZhangJingDaoTraitEntry,
	YiZhangJingData,
	YiZhangJingDayStarPick,
	YiZhangJingDayunRow,
	YiZhangJingFlowSubPoint,
	YiZhangJingHarmText,
	YiZhangJingHourDetail,
	YiZhangJingHourGroupPick,
	YiZhangJingLore,
	YiZhangJingLunarInput,
	YiZhangJingModel,
	YiZhangJingOpts,
	YiZhangJingPairHit,
	YiZhangJingPillar,
	YiZhangJingPillarQuickHit,
	YiZhangJingPillarWuxingRow,
	YiZhangJingPosQuickItem,
	YiZhangJingRenshiRow,
	YiZhangJingRepeatRow,
	YiZhangJingShenshaData,
	YiZhangJingShenshaHit,
	YiZhangJingShenshaLocated,
	YiZhangJingSishiRow,
	YiZhangJingTongxianRow,
	YiZhangJingXunRole,
};

// ── 数据层（逐字随包）────────────────────────────────────────────────────────
/** 原版 utils/data/yizhangjingData.json（条文/格局/互见/旺衰/别名表等）。 */
export const YIZHANGJING_DATA: YiZhangJingData = DATA_JSON as unknown as YiZhangJingData;
/** 原版 utils/data/yizhangjingLore.json（诗文文献层：月诗/时文/逐日值星/时辰细断/逐星全文）。 */
export const YIZHANGJING_LORE: YiZhangJingLore = LORE_JSON as unknown as YiZhangJingLore;
/** 原版 utils/data/yizhangjingShensha.json（神煞合参断语 21×12 表）。 */
export const YIZHANGJING_SHENSHA: YiZhangJingShenshaData = SHENSHA_JSON as unknown as YiZhangJingShenshaData;

// ── 常量（与 yizhangjingLocal.js 同源）───────────────────────────────────────
export const BRANCHES: string[] = Local.BRANCHES;
export const ZODIAC: string[] = Local.ZODIAC;
export const STARS: string[] = Local.STARS;
export const DAO: Record<string, string> = Local.DAO;
export const GRADE_UP: string[] = Local.GRADE_UP;
export const GRADE_MID: string[] = Local.STARS.filter(
	(star: string) => !Local.GRADE_UP.includes(star) && !Local.GRADE_DOWN.includes(star),
);
export const GRADE_DOWN: string[] = Local.GRADE_DOWN;
export const HAND_POS: string[] = Local.HAND_POS;
export const PALACES: string[] = Local.PALACES;
export const FLOW_SETS: Record<string, string[]> = Local.FLOW_SETS;
export const SHISHI_WEIGHTS: number[] = Local.SHISHI_WEIGHTS;
export const SHISHI_LABELS: string[] = Local.SHISHI_LABELS;
export const SHISHI_AGE: string[] = Local.SHISHI_AGE;
export const XUN_ROLES: string[] = Local.XUN_ROLES;
export const STAR_YANG: string[] = Local.STAR_YANG;
export const STAR_YIN: string[] = Local.STAR_YIN;

// ── 引擎（原版 yizhangjingLocal.js）──────────────────────────────────────────
export function mod12(n: number): number { return Local.mod12(n); }
export function branchIndex(branch: string): number { return Local.branchIndex(branch); }
export function starOf(idx: number): string { return Local.starOf(idx); }
export function daoOf(idx: number): string { return Local.daoOf(idx); }
export function gradeOf(star: string, gradeSet?: "standard" | "variant"): string { return Local.gradeOf(star, gradeSet); }
export function yinyang(yearIdx: number): string { return Local.yinyang(yearIdx); }
export function direction(yearIdx: number, gender: unknown, rule?: string): number { return Local.direction(yearIdx, gender, rule); }
export function fourPalaces(yearIdx: number, month: number, day: number, hourIdx: number, gender: unknown, rule?: string, earlyZi?: boolean): { d: number; yi: number; mi: number; di: number; ti: number } {
	return Local.fourPalaces(yearIdx, month, day, hourIdx, gender, rule, earlyZi);
}
export function mingGong(ti: number, hourIdx: number, d: number, method?: string): number { return Local.mingGong(ti, hourIdx, d, method); }
export function renshiPalaces(mingIdx: number): YiZhangJingRenshiRow[] { return Local.renshiPalaces(mingIdx); }
export function dayunStartAge(mingStar: string, gender: unknown, mode?: string): number { return Local.dayunStartAge(mingStar, gender, mode); }
export function dayunList(monthPalaceIdx: number, d: number, N: number, startAge: number, count?: number): YiZhangJingDayunRow[] {
	return Local.dayunList(monthPalaceIdx, d, N, startAge, count);
}
export function xiaoxianStarAt(startPalaceIdx: number, d: number, age: number): string { return Local.xiaoxianStarAt(startPalaceIdx, d, age); }
export function xunShenAt(flowBranchIdx: number, targetIdx: number, setKey?: string): string { return Local.xunShenAt(flowBranchIdx, targetIdx, setKey); }
export function chongfanStat(fourStars: string[]): { star: string; count: number }[] { return Local.chongfanStat(fourStars); }
export function fourPalaceRank(stars: string[], timeStar: string, dayStar: string, gradeSet?: "standard" | "variant"): string {
	return Local.fourPalaceRank(stars, timeStar, dayStar, gradeSet);
}
export function mingGe(stars: string[], timeStar: string, dayStar: string, yearStar: string, monthStar: string, repeats: ReadonlyArray<{ star: string; count?: number }>, gradeSet?: "standard" | "variant"): string {
	return Local.mingGe(stars, timeStar, dayStar, yearStar, monthStar, repeats, gradeSet);
}
export function nineGradeEstimate(up: number, mid: number, down: number): string { return Local.nineGradeEstimate(up, mid, down); }
export function wuxingState(monthBranch: string, targetBranch: string): string { return Local.wuxingState(monthBranch, targetBranch); }
export function calcYizhangjing(input: YiZhangJingCalcInput): YiZhangJingChart | null { return Local.calcYizhangjing(input); }
export function pillarWeights(fourStars: string[], gradeSet?: "standard" | "variant"): { rows: YiZhangJingSishiRow[]; score: number } {
	return Local.pillarWeights(fourStars, gradeSet);
}
export function nineGradeExact(fourStars: string[], gradeSet?: "standard" | "variant"): YiZhangJingModel["ninePinExact"] {
	return Local.nineGradeExact(fourStars, gradeSet);
}
export function tongxianList(mingIdx: number, startAge: number): YiZhangJingTongxianRow[] { return Local.tongxianList(mingIdx, startAge); }
export function xiaoxianStarAtDir(startPalaceIdx: number, d: number, age: number, dirMode?: "chart" | "always"): string {
	return Local.xiaoxianStarAtDir(startPalaceIdx, d, age, dirMode);
}
export function xiaoxianQuick(mingIdx: number, yearIdx: number, flowIdx: number): { num: number; branch: string; star: string } {
	return Local.xiaoxianQuick(mingIdx, yearIdx, flowIdx);
}
export function xunShenRoles(fourIdx: { year: number; month: number; day: number; time: number }, flowIdx: number, setKey?: string): YiZhangJingXunRole[] {
	return Local.xunShenRoles(fourIdx, flowIdx, setKey);
}
export function flowSub(flowYearPalaceIdx: number, month: number, day: number, hourIdx: number): { month: YiZhangJingFlowSubPoint; day: YiZhangJingFlowSubPoint; time: YiZhangJingFlowSubPoint } {
	return Local.flowSub(flowYearPalaceIdx, month, day, hourIdx);
}
export function brotherCount(monthBranch: string): YiZhangJingModel["brothers"] { return Local.brotherCount(monthBranch); }
export function starPolarity(fourStars: string[]): { yang: number; yin: number; judge: string } { return Local.starPolarity(fourStars); }
export function branchClash(fourIdx: { year: number; month: number; day: number; time: number }, mingIdx: number): { hits: YiZhangJingClashHit[]; harmTexts: YiZhangJingHarmText[] } {
	return Local.branchClash(fourIdx, mingIdx);
}
export function pairHits(fourStars: string[]): YiZhangJingPairHit[] { return Local.pairHits(fourStars); }
export function pillarWuxing(fourIdx: { year: number; month: number; day: number; time: number }, monthBranchIdx: number, gradeSet?: "standard" | "variant"): YiZhangJingPillarWuxingRow[] {
	return Local.pillarWuxing(fourIdx, monthBranchIdx, gradeSet);
}
export function ziSubPeriod(hh: number | string, mm: number | string): { key: string; label: string; range: string } | null {
	return Local.ziSubPeriod(hh, mm);
}
export function starLabel(star: string, naming?: "A" | "B" | "C"): string { return Local.starLabel(star, naming); }
export function daoLabel(dao: string, term?: "gui" | "edao"): string { return Local.daoLabel(dao, term); }

// ── 报告层（原版 yizhangjingReport.js）───────────────────────────────────────
export function resolveLunarInput(bazi: unknown, opts?: YiZhangJingOpts): YiZhangJingLunarInput | null {
	return Report.resolveLunarInput(bazi, opts);
}
export function locateShensha(input: unknown, bazi: unknown): YiZhangJingShenshaLocated[] { return Report.locateShensha(input, bazi); }
export function computeShenshaHits(input: unknown, bazi: unknown, renshi: ReadonlyArray<YiZhangJingRenshiRow> | null | undefined): YiZhangJingShenshaHit[] {
	return Report.computeShenshaHits(input, bazi, renshi);
}
export function buildYizhangjingModel(bazi: unknown, opts?: YiZhangJingOpts): YiZhangJingModel | null {
	const model: YiZhangJingModel | null = Report.buildYizhangjingModel(bazi, opts);
	if (!model) return null;
	// 原版柱盘称「畜生道」「修羅道」，随包数据表用「畜道」「修罗道」。
	// 只补缺失值，不修改原版数据，也不覆盖模型已有解释。
	const aliases: Record<string, string> = { 畜生道: "畜道", 修羅道: "修罗道" };
	const traits: Record<string, YiZhangJingDaoTraitEntry> = YIZHANGJING_DATA.daoTraits;
	return {
		...model,
		daoRows: model.daoRows.map((row) => {
			const entry = traits[aliases[row.dao]];
			if (!entry) return row;
			return {
				...row,
				traits: row.traits || entry.traits || "",
				prevLife: row.prevLife?.length ? row.prevLife : [...(entry.prevLife || [])],
			};
		}),
	};
}
export function shenshaForPalace(shenshaName: string, palaceName: string): string { return Report.shenshaForPalace(shenshaName, palaceName); }
export function listShensha(): string[] { return Report.listShensha(); }
export function buildYizhangjingSnapshotText(model: YiZhangJingModel | null | undefined): string {
	// 空/非模型输入不产出（原版入口仅防 null；此处 fail-closed 到空串：不抛错、绝不补造示例值）。
	if (!model || typeof model !== "object" || !model.chart || !model.chart.input) return "";
	return Report.buildYizhangjingSnapshotText(model);
}

export default {
	calcYizhangjing,
	buildYizhangjingModel,
	buildYizhangjingSnapshotText,
	resolveLunarInput,
};
