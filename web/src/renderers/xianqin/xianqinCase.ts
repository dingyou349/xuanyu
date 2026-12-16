// 演禽（xianqin）事盘存档映射层。
//
// 只读复用既有 ArchiveRecord / SavedCalculation 契约：
//   · params  = 真实输入（日期/时间/时区/性别/经纬度；经度纬度是 validateChart 必填项）
//   · result  = 当前实算结果（ft / lunarMonth / cast / mq），带 schema 标记，恢复时原样渲染
//   · settings= 演法设置快照（school + 互锁开关）与当前子页签
// 不写 localStorage 私档、不新增存储键、不扩写 ArchiveRecord 顶层字段。
import {
	DEFAULT_YANQIN_SETTINGS, YANQIN_OPTION_META, YANQIN_PRESETS,
} from "../../platform/yanqin/yanqinSchools.js";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import {
	cloneJson, isObject, validateCalculation,
	type ArchiveMetadata, type ArchiveRecord,
} from "../../archive/types";
import type { Chart } from "../../types";
import type {
	XianQinChartInput, YanqinCast, YanqinMansion, YanqinOptionMetaItem,
	YanqinPresetMeta, YanqinSettings,
} from "./xianqinTypes";

const XIANQIN_CASE_SCHEMA = "xianqin-case-v1";
const PRESETS_MAP = YANQIN_PRESETS as Record<string, YanqinPresetMeta>;
const OPTION_META_LIST = YANQIN_OPTION_META as readonly YanqinOptionMetaItem[];

/** 面板取用时间的真实输入（与 XianQinPanel 内部 Ft 同构）。 */
export interface XianQinFt {
	year: number;
	month: number;
	day: number;
	hour: number;
	hourBranch: number;
	gender: number;
	timeStr: string;
}

/** 已校验、可直接用于渲染的事盘快照（全部来自档案，不重算）。 */
export interface XianQinCaseSnapshot {
	recordId: string;
	name: string;
	ft: XianQinFt;
	lunarMonth: number | null;
	cast: YanqinCast;
	mq: YanqinMansion | null;
	settings: YanqinSettings;
	sub: string;
}

/** 保存时由面板提供的当前状态。 */
export interface XianQinCaseSource {
	chart?: XianQinChartInput;
	dateStr?: string;
	timeStr?: string;
	gender?: unknown;
	ft: XianQinFt | null;
	lunarMonth: number | null;
	cast: YanqinCast | null;
	mq: YanqinMansion | null;
	settings: YanqinSettings | null;
	sub: string;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error ?? "unknown failure");
}

/** 去掉 undefined 等不可持久化值；渲染字段全部是 JSON 值。 */
function jsonSafe<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

function inputOf(source: XianQinCaseSource): { date: string; time: string; raw: Record<string, unknown> } {
	const raw = isObject(source.chart?.params) ? (source.chart.params as Record<string, unknown>) : {};
	const date = String(source.dateStr ?? source.chart?.dateStr ?? raw.date ?? "").trim();
	const time = String(source.timeStr ?? raw.time ?? "").trim();
	return { date, time, raw };
}

function hourOfTime(time: string): number {
	const match = /^\s*(\d{1,2})/.exec(String(time));
	return match ? parseInt(match[1], 10) : NaN;
}

function hourToBranch(hour: number): number {
	return Math.floor(((hour + 1) % 24) / 2);
}

function assertInputMatchesFt(ft: XianQinFt, date: string, time: string, label: string): void {
	const parsed = parseDateParts(date);
	if (!parsed) {
		throw new Error(`${label}的日期无效（需要 YYYY-MM-DD，公元前用负号），无法确认结果来源。`);
	}
	if (parsed.year !== ft.year || parsed.month !== ft.month || parsed.day !== ft.day) {
		throw new Error(`${label}的日期与保存的演禽结果不一致，拒绝使用。`);
	}
	const hour = hourOfTime(time);
	if (!Number.isFinite(hour) || hour !== ft.hour) {
		throw new Error(`${label}的时间与保存的演禽结果不一致，拒绝使用。`);
	}
}

function coordinatesOf(raw: Record<string, unknown>): { latitude: number; longitude: number } {
	const latRaw = raw.latitude ?? raw.lat;
	const lonRaw = raw.longitude ?? raw.lon;
	if (latRaw === undefined || latRaw === null || latRaw === "") {
		throw new Error("缺少真实的纬度（档案契约必填），无法存为事盘。");
	}
	if (lonRaw === undefined || lonRaw === null || lonRaw === "") {
		throw new Error("缺少真实的经度（档案契约必填），无法存为事盘。");
	}
	const latitude = Number(latRaw);
	const longitude = Number(lonRaw);
	if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
		throw new Error("经度/纬度不是有效数值，无法存为事盘。");
	}
	return { latitude, longitude };
}

/** 空结果/输入不合法时返回明确原因；返回空串表示可保存。 */
export function xianqinSaveBlocker(source: XianQinCaseSource): string {
	if (!source.ft) return "暂无数据：缺少有效的日期与时间，无法存为事盘。";
	if (source.cast == null) return "当前没有起禽结果，无法存为事盘。";
	const { date, time, raw } = inputOf(source);
	if (!date || !time) return "缺少日期或时间输入，无法存为事盘。";
	try {
		assertInputMatchesFt(source.ft, date, time, "当前输入");
		coordinatesOf(raw);
	} catch (error) {
		return errorMessage(error);
	}
	return "";
}

function pickFt(ft: XianQinFt): XianQinFt {
	return {
		year: ft.year, month: ft.month, day: ft.day, hour: ft.hour,
		hourBranch: ft.hourBranch, gender: ft.gender, timeStr: ft.timeStr,
	};
}

export function buildXianQinCase(source: XianQinCaseSource): { chart: Chart; metadata: ArchiveMetadata } {
	const blocker = xianqinSaveBlocker(source);
	if (blocker) throw new Error(blocker);
	const ft = source.ft as XianQinFt;
	const { date, time, raw } = inputOf(source);
	const { latitude, longitude } = coordinatesOf(raw);
	const name = `演禽事盘 · ${ft.timeStr}`;
	const params: Chart["params"] & { lunarMonth?: number } = {
		date, time,
		zone: typeof raw.zone === "string" ? raw.zone : "",
		gender: ft.gender ? "male" : "female",
		latitude, longitude,
	};
	if (typeof raw.cityName === "string") params.cityName = raw.cityName;
	if (typeof raw.place === "string") params.place = raw.place;
	if (source.lunarMonth != null) params.lunarMonth = source.lunarMonth;
	const chart: Chart = {
		kind: "xianqin",
		name,
		params,
		coreVersion: typeof source.chart?.coreVersion === "string" && source.chart.coreVersion.trim()
			? source.chart.coreVersion : "xianqin-local-1",
		result: jsonSafe({
			schema: XIANQIN_CASE_SCHEMA,
			ft: pickFt(ft),
			lunarMonth: source.lunarMonth ?? null,
			cast: source.cast,
			mq: source.mq ?? null,
		}),
		calculatedAt: typeof source.chart?.calculatedAt === "string"
			? source.chart.calculatedAt : new Date().toISOString(),
	};
	const settings = jsonSafe({
		schema: XIANQIN_CASE_SCHEMA,
		module: "xianqin",
		yanqin: source.settings ?? DEFAULT_YANQIN_SETTINGS,
		ui: { sub: source.sub || "zeri" },
	});
	return { chart, metadata: { name, recordType: "case", notes: "", settings } };
}

function readFt(value: unknown): XianQinFt {
	if (!isObject(value)) throw new Error("事盘档案缺少演禽取用时间，未载入。");
	const { year, month, day, hour, hourBranch, gender, timeStr } = value;
	if (typeof year !== "number" || !Number.isInteger(year) || year === 0)
		throw new Error("事盘档案的取用年份无效，未载入。");
	if (typeof month !== "number" || !Number.isInteger(month) || month < 1 || month > 12)
		throw new Error("事盘档案的取用月份无效，未载入。");
	if (typeof day !== "number" || !Number.isInteger(day) || day < 1 || day > 31)
		throw new Error("事盘档案的取用日期无效，未载入。");
	if (typeof hour !== "number" || !Number.isInteger(hour) || hour < 0 || hour > 23)
		throw new Error("事盘档案的取用时间无效，未载入。");
	if (typeof hourBranch !== "number" || !Number.isInteger(hourBranch) || hourBranch < 0 || hourBranch > 11
		|| hourBranch !== hourToBranch(hour)) throw new Error("事盘档案的时辰与取用时间不一致，未载入。");
	if (gender !== 0 && gender !== 1) throw new Error("事盘档案的性别取值无效，未载入。");
	if (typeof timeStr !== "string" || !timeStr.trim()) throw new Error("事盘档案缺少取用时间文本，未载入。");
	return { year, month, day, hour, hourBranch, gender, timeStr };
}

function readLunarMonth(value: unknown): number | null {
	if (value === undefined || value === null) return null;
	if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 12) {
		throw new Error("事盘档案的农历月取值无效，未载入。");
	}
	return value;
}

function readMansion(value: unknown, field: string): YanqinMansion {
	if (!isObject(value)) throw new Error(`事盘档案的${field}缺失，未载入。`);
	if (typeof value.name !== "string" || !value.name.trim()) throw new Error(`事盘档案的${field}名称无效，未载入。`);
	if (typeof value.yao !== "string" || !value.yao) throw new Error(`事盘档案的${field}曜属无效，未载入。`);
	if (!Number.isInteger(value.idx) || (value.idx as number) < 1 || (value.idx as number) > 28)
		throw new Error(`事盘档案的${field}宿序无效，未载入。`);
	return cloneJson(value) as unknown as YanqinMansion;
}

function readCast(value: unknown): YanqinCast {
	if (!isObject(value)) throw new Error("事盘档案缺少起禽结果，未载入。");
	if (typeof value.ganzhi !== "string" || value.ganzhi.length !== 2) throw new Error("事盘档案的日干支无效，未载入。");
	if (!Number.isInteger(value.yuan) || (value.yuan as number) < 1 || (value.yuan as number) > 7)
		throw new Error("事盘档案的元值无效，未载入。");
	if (!Number.isInteger(value.jiang) || (value.jiang as number) < 1 || (value.jiang as number) > 4)
		throw new Error("事盘档案的将值无效，未载入。");
	if (!Number.isInteger(value.hourBranch) || (value.hourBranch as number) < 0 || (value.hourBranch as number) > 11)
		throw new Error("事盘档案的时支无效，未载入。");
	if (typeof value.weekday !== "string") throw new Error("事盘档案的星期曜无效，未载入。");
	readMansion(value.yearQin, "年禽");
	readMansion(value.dayQin, "日禽");
	readMansion(value.hourQin, "时禽");
	if (value.ziStart !== undefined && value.ziStart !== null) readMansion(value.ziStart, "子时起禽");
	if (value.fanQin !== undefined && value.fanQin !== null) readMansion(value.fanQin, "翻禽");
	if (value.huoYao !== undefined && value.huoYao !== null) readMansion(value.huoYao, "活曜");
	if (value.daoJiang !== undefined && value.daoJiang !== null) {
		if (!isObject(value.daoJiang)) throw new Error("事盘档案的倒将结构无效，未载入。");
		readMansion(value.daoJiang.zhuJiang, "倒将主将");
		readMansion(value.daoJiang.ciJiang, "倒将次将");
	}
	return cloneJson(value) as unknown as YanqinCast;
}

function readYanqinSettings(value: unknown): YanqinSettings {
	if (!isObject(value) || value.schema !== XIANQIN_CASE_SCHEMA || value.module !== "xianqin") {
		throw new Error("事盘档案缺少演禽演法设置（旧存档不可还原），未载入。");
	}
	const raw = value.yanqin;
	if (!isObject(raw)) throw new Error("事盘档案的演法设置损坏，未载入。");
	const school = raw.school;
	if (typeof school !== "string" || (school !== "custom" && !PRESETS_MAP[school])) {
		throw new Error("事盘档案的流派设置无效，未载入。");
	}
	// 已存 v1 一定含全部开关；缺键按当前默认补齐（仅设置，不补结果）。
	const settings: Record<string, unknown> = { ...(DEFAULT_YANQIN_SETTINGS as YanqinSettings), school };
	if (school === "custom" && typeof raw.schoolBase === "string" && PRESETS_MAP[raw.schoolBase]) {
		settings.schoolBase = raw.schoolBase;
	}
	for (const meta of OPTION_META_LIST) {
		const candidate = raw[meta.key];
		if (candidate === undefined) continue;
		if (!meta.options.some((option) => option.value === candidate)) {
			throw new Error(`事盘档案的演法设置「${meta.label}」取值无效，未载入。`);
		}
		settings[meta.key] = candidate;
	}
	return settings as unknown as YanqinSettings;
}

function readSub(value: unknown): string {
	if (!isObject(value) || !isObject(value.ui) || typeof value.ui.sub !== "string") return "zeri";
	return value.ui.sub;
}

/** 校验档案并把结果转成面板可直接渲染的快照；任何坏档都抛中文原因。 */
export function parseXianQinCase(record: ArchiveRecord): XianQinCaseSnapshot {
	if (!record || record.kind !== "xianqin") throw new Error("这不是演禽事盘档案。");
	const chart = record.chart;
	if (!chart) throw new Error("事盘档案缺少计算结果（旧版/legacy 存档不可还原），未载入。");
	if (chart.kind !== "xianqin") throw new Error("事盘档案的技法不匹配（需要演禽），未载入。");
	try {
		validateCalculation(chart);
	} catch (error) {
		throw new Error(`事盘档案校验失败：${errorMessage(error)}`);
	}
	const result = chart.result;
	if (!isObject(result) || result.schema !== XIANQIN_CASE_SCHEMA) {
		throw new Error("事盘档案缺少可还原的演禽结果（可能是旧存档或空结果），未载入。");
	}
	const ft = readFt(result.ft);
	const cast = readCast(result.cast);
	if (cast.hourBranch !== ft.hourBranch) throw new Error("事盘档案的时支与取用时间不一致，未载入。");
	const lunarMonth = readLunarMonth(result.lunarMonth);
	const mq = result.mq === undefined || result.mq === null ? null : readMansion(result.mq, "月禽");
	assertInputMatchesFt(ft, String(chart.params.date), String(chart.params.time), "事盘档案保存的输入");
	return {
		recordId: record.id,
		name: record.name,
		ft,
		lunarMonth,
		cast,
		mq,
		settings: readYanqinSettings(record.settings),
		sub: readSub(record.settings),
	};
}
