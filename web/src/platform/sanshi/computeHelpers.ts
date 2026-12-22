/**
 * 三式合一基础类型、历法四柱与节气种子辅助层（拆自 sanshi/compute.ts，零 explicit any）。
 */
import { Solar } from "lunar-javascript";
import { buildLocalJieqiYearSeed } from "../qimen/DunJiaCalc.js";
import type { QimenCalendarSource } from "../qimen/qimenAdapter";
import { buildLocalNongliLite } from "../zeri/baziLunarLocal.js";
import { parseBaziLongitude } from "../baziOfflineCivilOriginal";
import type { SanshiZiweiChart } from "./ziweiSihua";

export type UnknownRecord = Record<string, unknown>;

export interface SanshiNongli {
	year: string;
	yearJieqi: string;
	monthGanZi: string;
	dayGanZi: string;
	time: string;
	month: string;
	day: string;
	monthInt: number;
	dayInt: number;
	leap: boolean;
	jieqi: string;
	jiedelta: string;
	birth: string;
	[key: string]: unknown;
}

export interface SanshiChartObjectLike {
	id?: string;
	sign?: string;
	lon?: number;
	[key: string]: unknown;
}

export interface SanshiAstroChartLike {
	objects?: SanshiChartObjectLike[];
	isDiurnal?: boolean;
	nongli?: unknown;
	[key: string]: unknown;
}

export interface SanshiChartInputLike {
	result?: { chart?: SanshiAstroChartLike; [key: string]: unknown };
	chart?: SanshiAstroChartLike;
	objects?: SanshiChartObjectLike[];
	isDiurnal?: boolean;
	params?: { gender?: unknown; [key: string]: unknown };
	[key: string]: unknown;
}

export interface SanshiComputeParams {
	date?: string;
	time?: string;
	zone?: string;
	lon?: number | string;
	lat?: number | string;
	question?: string;
	options?: Record<string, unknown>;
	chart?: SanshiChartInputLike | unknown;
	nongli?: SanshiNongli;
	qimenCalendar?: QimenCalendarSource;
	outerCoord?: "ecliptic" | "equatorial";
	gender?: string;
	taiyiBackendPan?: unknown;
	preferBackendTaiyi?: boolean;
	taiyiUnavailable?: string;
	ziweiBackendChart?: SanshiZiweiChart | null;
}

export interface SanshiSnapshotData {
	date: string;
	time: string;
	zone?: string;
	lon?: number | string;
	lat?: number | string;
	options: Record<string, unknown>;
	displaySolarTime: string;
	guirengType: number;
	taiyiUnavailable?: string;
	liurengChartForLr: UnknownRecord | null;
	lrCastOverride: unknown;
	lrCastOpts: unknown;
	missingSolar: boolean;
	solarFallback: boolean;
	[key: string]: unknown;
}

export interface SanshiComputeResult {
	ok: boolean;
	error?: string;
	engine: "sanshi-original-source";
	nongli?: SanshiNongli;
	dunjia?: (UnknownRecord & {
		ganzhi?: Record<string, string>;
		realSunTime?: string;
		faRelatedPeople?: unknown[];
		options?: { chartCategory?: string; [key: string]: unknown };
	}) | null;
	taiyi?: (UnknownRecord & {
		ganzhi?: { year?: string; month?: string; day?: string; time?: string; [key: string]: unknown };
		options?: UnknownRecord;
	}) | null;
	taiyiUnavailable?: string;
	taiyiSource?: "backend" | "local" | "none";
	liureng?: UnknownRecord;
	lrLayout?: (UnknownRecord & {
		yue?: string;
		timezi?: string;
		guizi?: string;
		downZi?: string[];
		upZi?: string[];
		houseTianJiang?: string[];
	}) | null;
	keData?: (UnknownRecord & { raw?: string[][] }) | null;
	sanChuan?: (UnknownRecord & { cuang?: string[] }) | null;
	liurengRefBundle?: UnknownRecord | null;
	outerData?: UnknownRecord | null;
	yuejiangSource: "chart" | "zhongqi" | "none";
	snapshot: string;
	snapshotData?: SanshiSnapshotData;
	unavailable: string[];
	ziweiSihua?: { chart: SanshiZiweiChart; daxianIdx: number; liunianIdx: number } | null;
}

const FA_RELATED_GAN = "甲乙丙丁戊己庚辛壬癸";
const SANSHI_GAN_OF: Record<string, string> = {
	jia: "甲", yi: "乙", bing: "丙", ding: "丁", wu: "戊",
	ji: "己", geng: "庚", xin: "辛", ren: "壬", gui: "癸",
};

interface LunarRuntimeLike {
	getPrevJieQi?: (wholeDay?: boolean) => { getSolar?: () => unknown; getName?: () => string } | null;
	getPrevJie?: () => { getSolar?: () => unknown; getName?: () => string } | null;
	getMonth: () => number;
	getDay?: () => number;
	getYearInGanZhi: () => string;
	getYearInGanZhiByLiChun?: () => string;
	getMonthInGanZhi: () => string;
	getDayInGanZhi: () => string;
	getTimeInGanZhi: () => string;
	getDayInChinese?: () => string;
}

interface SolarRuntimeLike {
	getLunar: () => LunarRuntimeLike;
	subtract?: (other: unknown) => number;
}

/** 公历 → 农历四柱（与原版后端 /nongli 同字段；lunar-javascript 与原版 PC 同库）。 */
export function buildSanshiNongli(date: string, time: string): SanshiNongli | null {
	const [y, m, d] = String(date || "").replace(/\//g, "-").split("-").map(Number);
	const [hh, mm, ss] = String(time || "00:00:00").split(":").map(Number);
	if (!y || !m || !d || !Number.isFinite(y)) return null;
	const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0) as unknown as SolarRuntimeLike;
	const lunar = solar.getLunar();
	const prev = lunar.getPrevJieQi ? lunar.getPrevJieQi(false) : lunar.getPrevJie?.() ?? null;
	const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
	const dayDiff = prevSolar && solar.subtract ? solar.subtract(prevSolar) : 0;
	const monthIndex = Math.abs(lunar.getMonth());
	const MONTH_CN = ["", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
	return {
		year: lunar.getYearInGanZhi(),
		yearJieqi: lunar.getYearInGanZhiByLiChun ? lunar.getYearInGanZhiByLiChun() : lunar.getYearInGanZhi(),
		monthGanZi: lunar.getMonthInGanZhi(),
		dayGanZi: lunar.getDayInGanZhi(),
		time: lunar.getTimeInGanZhi(),
		month: `${MONTH_CN[monthIndex] || monthIndex}月`,
		day: lunar.getDayInChinese ? lunar.getDayInChinese() : "",
		monthInt: monthIndex,
		dayInt: lunar.getDay ? lunar.getDay() : 1,
		leap: lunar.getMonth() < 0,
		jieqi: prev && prev.getName ? prev.getName() : "",
		jiedelta: prev && prev.getName ? `${prev.getName()}后第${Math.max(1, dayDiff + 1)}天` : "",
		birth: `${date} ${time}`,
	};
}

/** 本地四柱口径同时供奇门和太乙使用；两盘可选择不同的时间基准。 */
export function buildAdjustedNongli(params: SanshiComputeParams, timeAlg: number, after23: number, lateZi: number): SanshiNongli {
	const lite = buildLocalNongliLite({
		date: params.date,
		time: params.time,
		zone: normalizedZoneHours(params.zone) ?? params.zone,
		lon: params.lon,
		lat: params.lat,
		gender: 1,
		timeAlg,
		after23NewDay: after23,
		lateZiHourUseNextDay: lateZi,
	}) as { bazi?: { nongli?: Record<string, unknown>; fourColumns?: Record<string, { ganzi?: string; ganZhi?: string }> } } | null;
	const bazi = lite?.bazi;
	const lunar = bazi?.nongli;
	const columns = bazi?.fourColumns;
	const pillar = (key: string) => String(columns?.[key]?.ganzi || columns?.[key]?.ganZhi || "");
	if (!lunar || !columns || !pillar("year") || !pillar("month") || !pillar("day") || !pillar("time")) {
		throw new Error("农历四柱未取到");
	}
	return {
		year: String(lunar.yearGZByLunar || pillar("year")),
		yearJieqi: pillar("year"),
		monthGanZi: pillar("month"),
		dayGanZi: pillar("day"),
		time: pillar("time"),
		month: String(lunar.month || ""),
		day: String(lunar.day || ""),
		leap: Boolean(lunar.leap),
		monthInt: Number(lunar.monthNum ?? 0),
		dayInt: Number(lunar.dayNum ?? 0),
		monthNum: lunar.monthNum,
		dayNum: lunar.dayNum,
		jieqi: String(lunar.jieqi || ""),
		jiedelta: String(lunar.jiedelta || ""),
		birth: String(lunar.birth || ""),
		bazi,
	};
}

export function optionBit(value: unknown, fallback: number): number {
	if (value === 0 || value === "0" || value === false) return 0;
	if (value === 1 || value === "1" || value === true) return 1;
	return fallback;
}

/** 将已校验的时区转为数值小时，避免底层把小数时区截成整数小时。 */
export function normalizedZoneHours(zone: unknown): number | null {
	if (zone === undefined || zone === null || zone === "") return null;
	if (typeof zone === "number") return Number.isFinite(zone) && Math.abs(zone) <= 14 ? zone : null;
	const text = String(zone).trim();
	if (/^[+-]?\d{1,2}\.\d+$/.test(text)) {
		const hours = Number(text);
		return Number.isFinite(hours) && Math.abs(hours) <= 14 ? hours : null;
	}
	const match = /^([+-]?)(\d{1,2})(?::?(\d{2}))?$/.exec(text);
	if (!match) return null;
	const hour = Number(match[2]);
	const minute = Number(match[3] || 0);
	if (minute >= 60 || hour > 14 || (hour === 14 && minute !== 0)) return null;
	return (match[1] === "-" ? -1 : 1) * (hour + minute / 60);
}

/** 真太阳时必须有可用的时区和经度；不能把钟表时间标成已校正。 */
export function hasSolarLocation(zone: unknown, lon: unknown): boolean {
	return parseBaziLongitude(lon) !== null && normalizedZoneHours(zone) !== null;
}

let localTermWindow: { year: number; zone: string; seeds: Record<number, unknown> } | undefined;
export function sanshiJieqiSeeds(year: number, zone: string) {
	if (localTermWindow?.year === year && localTermWindow.zone === zone) return localTermWindow.seeds;
	const seeds: Record<number, unknown> = {};
	for (const seedYear of [year - 1, year, year + 1]) {
		const seed = buildLocalJieqiYearSeed(seedYear, zone);
		if (seed) seeds[seedYear] = seed;
	}
	if (Object.keys(seeds).length === 3) localTermWindow = { year, zone, seeds };
	return seeds;
}

/** 原版 fields 形状（fmtDirect/fmtSolar 只读 date/time 的 format）。 */
export function buildFields(date: string, time: string) {
	const format = (fmt: string) => {
		if (fmt === "YYYY-MM-DD") return date;
		if (fmt === "HH:mm:ss") return time;
		if (fmt === "HH:mm") return time.slice(0, 5);
		if (fmt === "YYYY") return date.slice(0, 4);
		return `${date} ${time}`;
	};
	return { date: { value: { format } }, time: { value: { format } } };
}

/** 法奇门相关人员：原版组件 applySanshiFaRelated 同语义（逗号/空格分隔生年天干；亦支持拼音 Jia/Bing）。 */
export function applyFaRelated<T extends UnknownRecord | null | undefined>(pan: T, faRelatedPeople: unknown): T {
	if (!pan) return pan;
	const raw = `${faRelatedPeople || ""}`;
	const gans = raw
		.split(/[\s,，、]+/)
		.map((x) => SANSHI_GAN_OF[x.trim().toLowerCase()] || x.trim())
		.filter((x) => x.length === 1 && FA_RELATED_GAN.indexOf(x) >= 0);
	pan.faRelatedPeople = gans.map((yearGan, index) => ({
		name: gans.length > 1 ? `相关人员${index + 1}` : "",
		yearGan,
	}));
	return pan;
}
