// 一掌经（yizhangjing）事盘存档映射层。
//
// 只读复用既有 ArchiveRecord / SavedCalculation 契约：
//   · params  = 真实输入（生时/性别/经度/时法/时区/日界/晚子时 + 档案必填经纬度）
//   · result  = buildYizhangjingModel 的完整模型（schema 标记），恢复时原样渲染、不重算
//   · settings= 排盘/显示 opts 与当前页签、流年支
// 不写 localStorage 私档、不新增存储键、不扩写 ArchiveRecord 顶层字段。
import { isObject, validateCalculation, type ArchiveMetadata, type ArchiveRecord } from "../../archive/types";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { BRANCHES, type YiZhangJingModel, type YiZhangJingOpts } from "../../platform/yizhangjing";
import type { Chart, OptionValue } from "../../types";
import type { YiZhangJingChartInput, YiZhangJingSavedOpts } from "./yizhangjingTypes";

const YIZHANGJING_CASE_SCHEMA = "yizhangjing-case-v1";

/** 面板输入（props 原样；时间地点也接受 chart.params 回退，同演禽面板口径）。 */
export interface YiZhangJingInputProps {
	chart?: YiZhangJingChartInput;
	dateStr?: string;
	timeStr?: string;
	gender?: unknown;
	lon?: number | string;
	timeAlg?: number | string;
	zone?: string;
	after23NewDay?: number | string;
	lateZiHourUseNextDay?: number | string;
	opts?: YiZhangJingSavedOpts;
}

/** 面板实际用于排盘的解析值（显式 props 优先，回退 chart.params，再回退原版缺省）。 */
export interface YiZhangJingResolvedInputs {
	date?: string;
	time?: string;
	gender: unknown;
	lon: number | string;
	timeAlg: number | string;
	zone: string;
	after23NewDay: number | string;
	lateZiHourUseNextDay: number | string;
	opts: YiZhangJingSavedOpts;
}

export interface YiZhangJingCaseSnapshot {
	recordId: string;
	name: string;
	model: YiZhangJingModel;
	opts: YiZhangJingSavedOpts;
	tab: string;
	flowYearIdx: number | null;
}

export interface YiZhangJingCaseSource {
	chart?: YiZhangJingChartInput;
	inputs: YiZhangJingResolvedInputs;
	model: YiZhangJingModel | null;
	tab: string;
	flowYearIdx: number | null;
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error ?? "unknown failure");
}

function jsonSafe<T>(value: T): T {
	return JSON.parse(JSON.stringify(value)) as T;
}

/** 性别→1(男)/0(女)：原版同式（'0'/'女'/'Female'/'female'/'F'/0 皆判女，防真值误判）。 */
export function genderBit(g: unknown): 0 | 1 {
	if (g === undefined || g === null || g === "") return 1; // 原版缺省：男
	if (g === 1 || g === "1" || g === true) return 1;
	if (g === 0 || g === "0" || g === false) return 0;
	const s = String(g).trim().toLowerCase();
	if (s === "female" || s === "女" || s === "坤造" || s === "f") return 0;
	return 1;
}

function pickNumOrStr(value: unknown, fallback: number | string): number | string {
	if (value === undefined || value === null || value === "") return fallback;
	return typeof value === "number" || typeof value === "string" ? value : String(value);
}

export function resolveYiZhangJingInputs(props: YiZhangJingInputProps): YiZhangJingResolvedInputs {
	const chart = props.chart;
	const params = isObject(chart?.params) ? (chart.params as Record<string, unknown>) : {};
	const dateRaw = props.dateStr ?? chart?.dateStr ?? params.date;
	const timeRaw = props.timeStr ?? params.time;
	const gender = props.gender !== undefined && props.gender !== null && props.gender !== ""
		? props.gender : params.gender;
	const lonRaw = props.lon !== undefined && props.lon !== null && props.lon !== ""
		? props.lon : (params.lon !== undefined && params.lon !== null && params.lon !== "" ? params.lon : params.longitude);
	const lon = pickNumOrStr(lonRaw, 120);
	const timeAlg = pickNumOrStr(props.timeAlg !== undefined ? props.timeAlg : params.timeAlg, 1);
	const zone = props.zone !== undefined && props.zone !== null
		? props.zone : (typeof params.zone === "string" ? params.zone : "");
	const after23NewDay = pickNumOrStr(props.after23NewDay !== undefined ? props.after23NewDay : params.after23NewDay, 1);
	const lateZiHourUseNextDay = pickNumOrStr(
		props.lateZiHourUseNextDay !== undefined ? props.lateZiHourUseNextDay : params.lateZiHourUseNextDay, 1,
	);
	const opts = (props.opts ?? (isObject(params.options) ? params.options : {})) as YiZhangJingSavedOpts;
	return {
		date: dateRaw === undefined || dateRaw === null ? undefined : String(dateRaw),
		time: timeRaw === undefined || timeRaw === null ? undefined : String(timeRaw),
		gender, lon, timeAlg, zone, after23NewDay, lateZiHourUseNextDay, opts,
	};
}

function hourOfTime(time: string): number {
	const match = /^\s*(\d{1,2})/.exec(String(time));
	return match ? parseInt(match[1], 10) : NaN;
}

function archiveLatitude(chart: YiZhangJingChartInput | undefined): number | null {
	const params = isObject(chart?.params) ? (chart.params as Record<string, unknown>) : {};
	const raw = params.latitude ?? params.lat;
	if (raw === undefined || raw === null || raw === "") return null;
	const value = Number(raw);
	return Number.isFinite(value) ? value : null;
}

/** 空结果/输入不合法时返回明确原因；返回空串表示可保存。 */
export function yizhangjingSaveBlocker(source: YiZhangJingCaseSource): string {
	if (!source.model) return "暂无数据：缺少一掌经结果（需出生日期、时间或已排命盘），无法存为事盘。";
	const { date, time, lon, timeAlg, after23NewDay, lateZiHourUseNextDay, gender } = source.inputs;
	if (!date || !time) return "缺少出生日期或时间输入，无法存为事盘。";
	if (!parseDateParts(date)) return "出生日期无效，无法存为事盘。";
	const hour = hourOfTime(time);
	if (!Number.isFinite(hour) || hour < 0 || hour > 23) return "出生时间无效，无法存为事盘。";
	if (archiveLatitude(source.chart) == null) return "缺少真实的纬度（档案契约必填），无法存为事盘。";
	if (!Number.isFinite(Number(lon))) return "经度输入无效，无法存为事盘。";
	if (!Number.isFinite(Number(timeAlg))) return "时法设置无效，无法存为事盘。";
	if (!Number.isFinite(Number(after23NewDay))) return "日界设置无效，无法存为事盘。";
	if (!Number.isFinite(Number(lateZiHourUseNextDay))) return "晚子时设置无效，无法存为事盘。";
	// 性别 0（女）是合法值；仅确认解析路径不抛错。
	genderBit(gender);
	return "";
}

export function buildYiZhangJingCase(source: YiZhangJingCaseSource): { chart: Chart; metadata: ArchiveMetadata } {
	const blocker = yizhangjingSaveBlocker(source);
	if (blocker) throw new Error(blocker);
	const model = source.model as YiZhangJingModel;
	const { date, time, zone, lon, timeAlg, after23NewDay, lateZiHourUseNextDay, gender, opts } = source.inputs;
	const chartParams = isObject(source.chart?.params) ? (source.chart.params as Record<string, unknown>) : {};
	const latitude = archiveLatitude(source.chart) as number;
	const longitude = Number(lon);
	const name = `一掌经事盘 · ${date} ${time}`;
	const optionValues = jsonSafe(opts || {});
	const optionRecord = optionValues as Record<string, OptionValue>;
	const paramsOut: Chart["params"] & { timeAlg: number; after23NewDay: number; lateZiHourUseNextDay: number } = {
		date: String(date), time: String(time), zone,
		gender: genderBit(gender) ? "male" : "female",
		latitude, longitude,
		lon: longitude,
		timeAlg: Number(timeAlg),
		after23NewDay: Number(after23NewDay),
		lateZiHourUseNextDay: Number(lateZiHourUseNextDay),
		...(Object.keys(optionRecord).length ? { options: optionRecord } : {}),
		...(typeof chartParams.cityName === "string" ? { cityName: chartParams.cityName } : {}),
		...(typeof chartParams.place === "string" ? { place: chartParams.place } : {}),
	};
	const chart: Chart = {
		kind: "yizhangjing",
		name,
		params: paramsOut,
		coreVersion: typeof source.chart?.coreVersion === "string" && source.chart.coreVersion.trim()
			? source.chart.coreVersion : "yizhangjing-local-1",
		result: jsonSafe({ schema: YIZHANGJING_CASE_SCHEMA, model }),
		calculatedAt: typeof source.chart?.calculatedAt === "string"
			? source.chart.calculatedAt : new Date().toISOString(),
	};
	const settings = jsonSafe({
		schema: YIZHANGJING_CASE_SCHEMA,
		module: "yizhangjing",
		opts: optionValues,
		ui: { tab: source.tab || "overview", flowYearIdx: source.flowYearIdx },
	});
	return { chart, metadata: { name, recordType: "case", notes: "", settings } };
}

function readModel(value: unknown): YiZhangJingModel {
	if (!isObject(value)) throw new Error("事盘档案缺少一掌经模型，未载入。");
	const chart = value.chart;
	if (!isObject(chart)) throw new Error("事盘档案的一掌经命盘结构损坏，未载入。");
	const input = chart.input;
	if (!isObject(input)) throw new Error("事盘档案缺少起盘输入，未载入。");
	if (typeof input.gender !== "string" || !BRANCHES.includes(input.yearBranch as string)
		|| !BRANCHES.includes(input.hourBranch as string)) {
		throw new Error("事盘档案的起盘干支无效，未载入。");
	}
	// calcYizhangjing 的 chart.input 用 month（排定后的农历月）；顶层 model.input 另含 lunarMonth。
	const rawMonth = input.month ?? input.lunarMonth;
	if (typeof rawMonth !== "number" || !Number.isInteger(rawMonth) || rawMonth < 1 || rawMonth > 12
		|| typeof input.day !== "number" || !Number.isInteger(input.day) || input.day < 1 || input.day > 31) {
		throw new Error("事盘档案的农历月日无效，未载入。");
	}
	if (!Array.isArray(chart.pillars) || chart.pillars.length !== 4) {
		throw new Error("事盘档案的四柱结构损坏，未载入。");
	}
	for (const pillar of chart.pillars) {
		if (!isObject(pillar) || typeof pillar.star !== "string" || typeof pillar.branch !== "string"
			|| typeof pillar.dao !== "string" || typeof pillar.grade !== "string") {
			throw new Error("事盘档案的四柱星曜损坏，未载入。");
		}
	}
	if (!Number.isInteger(chart.mingIdx) || (chart.mingIdx as number) < 0 || (chart.mingIdx as number) > 11) {
		throw new Error("事盘档案的命宫位置无效，未载入。");
	}
	for (const key of ["mingStar", "mingBranch", "yinyang", "dirText", "fourPalaceRank", "mingGe"]) {
		if (typeof chart[key] !== "string") throw new Error("事盘档案的命宫信息损坏，未载入。");
	}
	if (!isObject(chart.opts) || !Number.isFinite(chart.opts.N) || typeof chart.opts.flowSet !== "string") {
		throw new Error("事盘档案的排盘设置损坏，未载入。");
	}
	const fourIdx = chart.fourIdx;
	if (!isObject(fourIdx)
		|| !["year", "month", "day", "time"].every((key) => Number.isInteger(fourIdx[key]))) {
		throw new Error("事盘档案的四柱宫位损坏，未载入。");
	}
	const gradeCount = chart.gradeCount;
	if (!isObject(gradeCount)
		|| !["up", "mid", "down"].every((key) => Number.isFinite(gradeCount[key]))) {
		throw new Error("事盘档案的品级分布损坏，未载入。");
	}
	if (!Array.isArray(value.pillars) || value.pillars.length !== 4) {
		throw new Error("事盘档案的逐柱断语结构损坏，未载入。");
	}
	if (!Array.isArray(value.dayun) || !Array.isArray(value.renshi) || !Array.isArray(value.repeats)
		|| !Array.isArray(value.shenshaHits)) {
		throw new Error("事盘档案的运限/十二宫结构损坏，未载入。");
	}
	if (!isObject(value.clashes) || !isObject(value.polarity)
		|| !Number.isFinite(value.polarity.yang) || !Number.isFinite(value.polarity.yin)) {
		throw new Error("事盘档案的断法结构损坏，未载入。");
	}
	if (!Array.isArray(value.daoRows) || !isObject(value.liunianYunshi)) {
		throw new Error("事盘档案的六道/流年结构损坏，未载入。");
	}
	return jsonSafe(value) as unknown as YiZhangJingModel;
}

function readSettings(value: unknown): { opts: YiZhangJingSavedOpts; tab: string; flowYearIdx: number | null } {
	if (!isObject(value) || value.schema !== YIZHANGJING_CASE_SCHEMA || value.module !== "yizhangjing") {
		throw new Error("事盘档案缺少一掌经排盘设置（旧存档不可还原），未载入。");
	}
	const opts = isObject(value.opts) ? value.opts : {};
	const ui = isObject(value.ui) ? value.ui : {};
	const tab = typeof ui.tab === "string" ? ui.tab : "overview";
	const flow = ui.flowYearIdx;
	const flowYearIdx = Number.isInteger(flow) && (flow as number) >= 0 && (flow as number) <= 11
		? flow as number : null;
	return { opts: jsonSafe(opts) as YiZhangJingSavedOpts, tab, flowYearIdx };
}

/** 校验档案并把结果转成面板可直接渲染的快照；任何坏档都抛中文原因。 */
export function parseYiZhangJingCase(record: ArchiveRecord): YiZhangJingCaseSnapshot {
	if (!record || record.kind !== "yizhangjing") throw new Error("这不是一掌经事盘档案。");
	const chart = record.chart;
	if (!chart) throw new Error("事盘档案缺少计算结果（旧版/legacy 存档不可还原），未载入。");
	if (chart.kind !== "yizhangjing") throw new Error("事盘档案的技法不匹配（需要一掌经），未载入。");
	try {
		validateCalculation(chart);
	} catch (error) {
		throw new Error(`事盘档案校验失败：${errorMessage(error)}`);
	}
	const result = chart.result;
	if (!isObject(result) || result.schema !== YIZHANGJING_CASE_SCHEMA) {
		throw new Error("事盘档案缺少可还原的一掌经结果（可能是旧存档或空结果），未载入。");
	}
	const settings = readSettings(record.settings);
	return {
		recordId: record.id,
		name: record.name,
		model: readModel(result.model),
		opts: settings.opts,
		tab: settings.tab,
		flowYearIdx: settings.flowYearIdx,
	};
}
