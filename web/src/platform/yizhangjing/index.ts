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

// ── 数据层（逐字随包）────────────────────────────────────────────────────────
/** 原版 utils/data/yizhangjingData.json（条文/格局/互见/旺衰/别名表等）。 */
export const YIZHANGJING_DATA: any = DATA_JSON;
/** 原版 utils/data/yizhangjingLore.json（诗文文献层：月诗/时文/逐日值星/时辰细断/逐星全文）。 */
export const YIZHANGJING_LORE: any = LORE_JSON;
/** 原版 utils/data/yizhangjingShensha.json（神煞合参断语 21×12 表）。 */
export const YIZHANGJING_SHENSHA: any = SHENSHA_JSON;

// ── 常量（与 yizhangjingLocal.js 同源）───────────────────────────────────────
export const BRANCHES: string[] = Local.BRANCHES;
export const ZODIAC: string[] = Local.ZODIAC;
export const STARS: string[] = Local.STARS;
export const DAO: Record<string, string> = Local.DAO;
export const GRADE_UP: string[] = Local.GRADE_UP;
export const GRADE_MID: string[] = Local.GRADE_MID;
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

// ── 类型 ─────────────────────────────────────────────────────────────────────
/** 排盘/显示层选项（原版左栏 opts；全部与 yizhangjingReport 的消费口径一致）。 */
export interface YiZhangJingOpts {
	/** 顺逆规则：'yangNanYinNv'（阳男阴女顺·阴男阳女逆，默认） / 'menShunNvNi'（男顺女逆）。 */
	shunniRule?: "yangNanYinNv" | "menShunNvNi";
	/** 命宫定法：'shiShang'（时上起命，默认） / 'shuZhiMao'（数至卯）。 */
	mingGongMethod?: "shiShang" | "shuZhiMao";
	/** 大限一宫年数：10 或 7（默认 7）。 */
	dayunLength?: number | string;
	/** 大限起运：'mi'（秘传起运，默认） / 'age1'（1 岁连续）。 */
	dayunStartAge?: "mi" | "age1";
	/** 小限起宫：'ri'（日柱宫，默认） / 'yue'（月柱宫）。 */
	xiaoxianStart?: "ri" | "yue";
	/** 流年巡宫十二神组：'A'（默认）/ 'B' / 'C'。 */
	flowShenSet?: "A" | "B" | "C";
	/** 早子时调宫（生时=子且开启时宫±1）。 */
	zaoZiAdjust?: boolean;
	/** 品级分类：'standard'（默认）/ 'variant'（天驛归下品）。 */
	gradeSet?: "standard" | "variant";
	/** 星名系统（显示层）：'A'（默认）/ 'B' / 'C'。 */
	starNaming?: "A" | "B" | "C";
	/** 六道术语（显示层）：'gui'（默认）/ 'edao'（饿鬼道·阿修羅道）。 */
	daoTerm?: "gui" | "edao";
	/** 逐年法互斥：''（并列，默认）/ 'xiaoxian' / 'liunian'。 */
	annualMethod?: "" | "xiaoxian" | "liunian";
	/** 小限方向：'chart'（随盘向，默认）/ 'always'（一律顺行）。 */
	xiaoxianDir?: "chart" | "always";
	/** 重犯口诀组：'alpha'（常见组，默认）/ 'beta'（异传组）。 */
	chongfanKou?: "alpha" | "beta";
	/** 童限显现开关（默认开；false 不产童限）。 */
	tongxianShow?: boolean;
	/** 神煞合参层（默认关；开时 UI/快照出神煞落宫）。 */
	shenshaLayer?: boolean;
	/** 定月法：农历月（默认）/ 'jieqi'（节气月）。 */
	dingYue?: "nongli" | "jieqi";
	/** 闰月归属（仅闰月）：'half'（十五折半，默认）/ 'midnight'（夜半折半）。 */
	leapRule?: "half" | "midnight";
}

/** resolveLunarInput 的产物（一掌经四宫入参，岁首=正月初一）。 */
export interface YiZhangJingLunarInput {
	yearBranch: string;
	month: number;
	lunarMonth: number;
	day: number;
	hourBranch: string;
	gender: "男" | "女";
	monthNote: string;
	leap: boolean;
}

export interface YiZhangJingPillar {
	label: string;
	idx: number;
	branch: string;
	zodiac: string;
	star: string;
	dao: string;
	grade: string;
	hand: string;
	/** 逐柱断语（年=祖上/月=父母事业/日=夫妻/时=子女自身）。 */
	text?: string;
	xiangyi?: string;
	xingxing?: string;
}

export interface YiZhangJingDayunRow {
	from: number;
	to: number;
	idx: number;
	branch: string;
	star: string;
	dao: string;
	grade: string;
	/** 运×时断语（大限口径）。 */
	yunshi?: string;
	/** 各宫支对月令的旺相休囚死。 */
	wuxing?: string;
}

export interface YiZhangJingRenshiRow {
	palace: string;
	idx: number;
	branch: string;
	star: string;
	grade?: string;
	meaning?: string;
	/** 显示层星名（starNaming）。 */
	label?: string;
}

export interface YiZhangJingChart {
	input: { yearBranch: string; month: number; day: number; hourBranch: string; gender: "男" | "女" };
	opts: { rule: string; mgMethod: string; N: number; startMode: string; xiaoStart: string; flowSet: string; earlyZi: boolean; gradeSet: string };
	dir: number;
	dirText: string;
	yinyang: string;
	fourIdx: { year: number; month: number; day: number; time: number };
	pillars: YiZhangJingPillar[];
	timeStar: string;
	startAge: number;
	mingIdx: number;
	mingBranch: string;
	mingStar: string;
	renshi: YiZhangJingRenshiRow[];
	repeats: { star: string; count: number }[];
	gradeCount: { up: number; mid: number; down: number };
	fourPalaceRank: string;
	mingGe: string;
	nineGrade: string;
	dayun: YiZhangJingDayunRow[];
	xiaoStartIdx: number;
	xiaoStartLabel: string;
	monthBranch: string;
}

export interface YiZhangJingModel {
	input: YiZhangJingLunarInput;
	chart: YiZhangJingChart;
	pillars: YiZhangJingPillar[];
	repeats: any[];
	rishi: string;
	zhiye: string;
	liunianZong: string;
	dayun: YiZhangJingDayunRow[];
	renshi: YiZhangJingRenshiRow[];
	shenshaHits: any[];
	timeStar: string;
	dayStar: string;
	monthStar: string;
	shenshaLayer: boolean;
	naming: "A" | "B" | "C";
	daoTerm: "gui" | "edao";
	gradeSet: "standard" | "variant";
	annualMethod: "" | "xiaoxian" | "liunian";
	xiaoDir: "chart" | "always";
	chongfanKou: "alpha" | "beta";
	sishi: { rows: any[]; score: number };
	ninePinExact: { grade: string; level: string; text?: string; matched: boolean; kind: string };
	tongxian: any[];
	xunRoles: any[];
	flowSub: { month: any; day: any; time: any };
	pillarWuxing: any[];
	brothers: { wuxing: string; nums: number[]; low: number; high: number; text: string; note: string } | null;
	polarity: { yang: number; yin: number; judge: string };
	clashes: { hits: any[]; harmTexts: any[] };
	pairHits: any[];
	nianyun: string;
	posQuick: any[];
	pillarQuickHits: any[];
	daoRows: any[];
	liunianYunshi: Record<string, string>;
	aliasMap: Record<string, string>;
	ziSub: { key: string; label: string; range: string } | null;
	hourSub: string;
	hourDetail: any;
	dayStarPick: any;
	hourGroupPick: any;
}

/** calcYizhangjing 入参（农历四宫入参 + opts）。 */
export interface YiZhangJingCalcInput {
	yearBranch: string;
	month: number | string;
	day: number | string;
	hourBranch: string;
	gender: any;
	opts?: YiZhangJingOpts;
}

// ── 引擎（原版 yizhangjingLocal.js）──────────────────────────────────────────
export function mod12(n: number): number { return Local.mod12(n); }
export function branchIndex(branch: string): number { return Local.branchIndex(branch); }
export function starOf(idx: number): string { return Local.starOf(idx); }
export function daoOf(idx: number): string { return Local.daoOf(idx); }
export function gradeOf(star: string, gradeSet?: "standard" | "variant"): string { return Local.gradeOf(star, gradeSet); }
export function yinyang(yearIdx: number): string { return Local.yinyang(yearIdx); }
export function direction(yearIdx: number, gender: any, rule?: string): number { return Local.direction(yearIdx, gender, rule); }
export function fourPalaces(yearIdx: number, month: number, day: number, hourIdx: number, gender: any, rule?: string, earlyZi?: boolean): { d: number; yi: number; mi: number; di: number; ti: number } {
	return Local.fourPalaces(yearIdx, month, day, hourIdx, gender, rule, earlyZi);
}
export function mingGong(ti: number, hourIdx: number, d: number, method?: string): number { return Local.mingGong(ti, hourIdx, d, method); }
export function renshiPalaces(mingIdx: number): YiZhangJingRenshiRow[] { return Local.renshiPalaces(mingIdx); }
export function dayunStartAge(mingStar: string, gender: any, mode?: string): number { return Local.dayunStartAge(mingStar, gender, mode); }
export function dayunList(monthPalaceIdx: number, d: number, N: number, startAge: number, count?: number): YiZhangJingDayunRow[] {
	return Local.dayunList(monthPalaceIdx, d, N, startAge, count);
}
export function xiaoxianStarAt(startPalaceIdx: number, d: number, age: number): string { return Local.xiaoxianStarAt(startPalaceIdx, d, age); }
export function xunShenAt(flowBranchIdx: number, targetIdx: number, setKey?: string): string { return Local.xunShenAt(flowBranchIdx, targetIdx, setKey); }
export function chongfanStat(fourStars: string[]): { star: string; count: number }[] { return Local.chongfanStat(fourStars); }
export function fourPalaceRank(stars: string[], timeStar: string, dayStar: string, gradeSet?: "standard" | "variant"): string {
	return Local.fourPalaceRank(stars, timeStar, dayStar, gradeSet);
}
export function mingGe(stars: string[], timeStar: string, dayStar: string, yearStar: string, monthStar: string, repeats: any[], gradeSet?: "standard" | "variant"): string {
	return Local.mingGe(stars, timeStar, dayStar, yearStar, monthStar, repeats, gradeSet);
}
export function nineGradeEstimate(up: number, mid: number, down: number): string { return Local.nineGradeEstimate(up, mid, down); }
export function wuxingState(monthBranch: string, targetBranch: string): string { return Local.wuxingState(monthBranch, targetBranch); }
export function calcYizhangjing(input: YiZhangJingCalcInput): YiZhangJingChart | null { return Local.calcYizhangjing(input); }
export function pillarWeights(fourStars: string[], gradeSet?: "standard" | "variant"): { rows: any[]; score: number } {
	return Local.pillarWeights(fourStars, gradeSet);
}
export function nineGradeExact(fourStars: string[], gradeSet?: "standard" | "variant"): YiZhangJingModel["ninePinExact"] {
	return Local.nineGradeExact(fourStars, gradeSet);
}
export function tongxianList(mingIdx: number, startAge: number): any[] { return Local.tongxianList(mingIdx, startAge); }
export function xiaoxianStarAtDir(startPalaceIdx: number, d: number, age: number, dirMode?: "chart" | "always"): string {
	return Local.xiaoxianStarAtDir(startPalaceIdx, d, age, dirMode);
}
export function xiaoxianQuick(mingIdx: number, yearIdx: number, flowIdx: number): { num: number; branch: string; star: string } {
	return Local.xiaoxianQuick(mingIdx, yearIdx, flowIdx);
}
export function xunShenRoles(fourIdx: { year: number; month: number; day: number; time: number }, flowIdx: number, setKey?: string): any[] {
	return Local.xunShenRoles(fourIdx, flowIdx, setKey);
}
export function flowSub(flowYearPalaceIdx: number, month: number, day: number, hourIdx: number): { month: any; day: any; time: any } {
	return Local.flowSub(flowYearPalaceIdx, month, day, hourIdx);
}
export function brotherCount(monthBranch: string): YiZhangJingModel["brothers"] { return Local.brotherCount(monthBranch); }
export function starPolarity(fourStars: string[]): { yang: number; yin: number; judge: string } { return Local.starPolarity(fourStars); }
export function branchClash(fourIdx: { year: number; month: number; day: number; time: number }, mingIdx: number): { hits: any[]; harmTexts: any[] } {
	return Local.branchClash(fourIdx, mingIdx);
}
export function pairHits(fourStars: string[]): any[] { return Local.pairHits(fourStars); }
export function pillarWuxing(fourIdx: { year: number; month: number; day: number; time: number }, monthBranchIdx: number, gradeSet?: "standard" | "variant"): any[] {
	return Local.pillarWuxing(fourIdx, monthBranchIdx, gradeSet);
}
export function ziSubPeriod(hh: number | string, mm: number | string): { key: string; label: string; range: string } | null {
	return Local.ziSubPeriod(hh, mm);
}
export function starLabel(star: string, naming?: "A" | "B" | "C"): string { return Local.starLabel(star, naming); }
export function daoLabel(dao: string, term?: "gui" | "edao"): string { return Local.daoLabel(dao, term); }

// ── 报告层（原版 yizhangjingReport.js）───────────────────────────────────────
export function resolveLunarInput(bazi: any, opts?: YiZhangJingOpts): YiZhangJingLunarInput | null {
	return Report.resolveLunarInput(bazi, opts);
}
export function locateShensha(input: any, bazi: any): any[] { return Report.locateShensha(input, bazi); }
export function computeShenshaHits(input: any, bazi: any, renshi: any[]): any[] { return Report.computeShenshaHits(input, bazi, renshi); }
export function buildYizhangjingModel(bazi: any, opts?: YiZhangJingOpts): YiZhangJingModel | null {
	const model: YiZhangJingModel | null = Report.buildYizhangjingModel(bazi, opts);
	if (!model) return null;
	// 原版柱盘称「畜生道」「修羅道」，随包数据表用「畜道」「修罗道」。
	// 只补缺失值，不修改原版数据，也不覆盖模型已有解释。
	const aliases: Record<string, string> = { 畜生道: "畜道", 修羅道: "修罗道" };
	const traits: Record<string, { traits?: string; prevLife?: string[] }> = DATA_JSON.daoTraits;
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
	if (!model || typeof model !== "object" || !(model as any).chart || !(model as any).chart.input) return "";
	return Report.buildYizhangjingSnapshotText(model);
}

export default {
	calcYizhangjing,
	buildYizhangjingModel,
	buildYizhangjingSnapshotText,
	resolveLunarInput,
};
