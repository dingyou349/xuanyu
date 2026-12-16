/**
 * 星阙原版「黄道星释（Zodiacal Releasing）」快照渲染层（拆自 zrSnapshot.ts，零 explicit any）。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { buildCurrentMomentLines, buildMethodNoteLines } from "./predictiveBase";

type UnknownRecord = Record<string, unknown>;

const astroConstMod = AstroConst as unknown as {
	LIST_SIGNS: string[];
	ZODIACAL: Record<string, string>;
	HouseSys: Record<string, string>;
	PARS_FORTUNA: string;
	PARS_SPIRIT: string;
	PARS_MERCURY: string;
	PARS_VENUS: string;
	PARS_MARS: string;
	PARS_JUPITER: string;
	PARS_SATURN: string;
	ASC: string;
	DESC: string;
	MC: string;
	IC: string;
};

const astroTxtMsg = (AstroText as unknown as { AstroTxtMsg: Record<string, string> }).AstroTxtMsg || {};

export interface ZrNode {
	sign: string;
	date: string;
	days: number;
	level: number;
	isLB?: boolean;
	truncated?: boolean;
	sublevel?: ZrNode[];
	[key: string]: unknown;
}

export interface ZrAiState {
	aiMode?: string;
	aiL1Idx?: number | string;
	aiL2Idx?: number | string;
	aiL3Idx?: number | string;
}

export interface ZrResolvedSelection {
	l1List: ZrNode[];
	l1Idx: number;
	l1: ZrNode | null;
	l2List: ZrNode[];
	l2Idx: number;
	l2: ZrNode | null;
	l3List: ZrNode[];
	l3Idx: number;
	l3: ZrNode | null;
}

function asRecord(value: unknown): UnknownRecord {
	return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

export const AI_MODE_L1_ALL = "l1_all";
export const AI_MODE_L2_IN_L1 = "l2_in_l1";
export const AI_MODE_L3_IN_L2 = "l3_in_l2";
export const AI_MODE_L4_IN_L3 = "l4_in_l3";

export const AI_MODE_ITEMS = [
	{ value: AI_MODE_L1_ALL, label: "输出所有L1（星座+时间）" },
	{ value: AI_MODE_L2_IN_L1, label: "输出某个L1下全部L2" },
	{ value: AI_MODE_L3_IN_L2, label: "输出某个L2下全部L3" },
	{ value: AI_MODE_L4_IN_L3, label: "输出某个L3下全部L4" },
];

function safeIdx(idx: unknown, len: number): number {
	if (!len || len <= 0) return 0;
	const num = Number(idx);
	if (Number.isNaN(num) || num < 0) return 0;
	if (num >= len) return len - 1;
	return num;
}

function signName(sign: unknown): string {
	if (!sign) return "无";
	const key = String(sign);
	return astroTxtMsg[key] || key;
}

export function nodeLine(item: ZrNode | null | undefined): string {
	if (!item) return "无";
	const sign = signName(item.sign);
	const date = item.date || "无";
	const base = item.isLB ? `${sign}-${date}-LB` : `${sign}-${date}`;
	return item.truncated ? `${base}-截` : base;
}

export const ZR_LB_INDEX = 12;

export function zrIsLoosingNode(siblings: ReadonlyArray<ZrNode>, idx: number): boolean {
	if (!Array.isArray(siblings) || idx !== ZR_LB_INDEX || !siblings[0] || !siblings[idx]) {
		return false;
	}
	const listSigns = astroConstMod.LIST_SIGNS;
	const start = listSigns.indexOf(String(siblings[0].sign ?? ""));
	const here = listSigns.indexOf(String(siblings[idx].sign ?? ""));
	return start >= 0 && here >= 0 && (start + 6) % 12 === here;
}

export function markZRSpecialFlags(list: unknown, parentSignIdx: number): ZrNode[] {
	if (!Array.isArray(list) || list.length === 0) return [];
	const listSigns = astroConstMod.LIST_SIGNS;
	const nodes = list as ZrNode[];
	return nodes.map((item, idx) => {
		const sign = item && item.sign ? String(item.sign) : "";
		const level = item && item.level ? Number(item.level) : 0;
		const sigIdx = listSigns.indexOf(sign);
		const isLB = level > 1 && parentSignIdx >= 0 && zrIsLoosingNode(nodes, idx);
		const sublevel = item && Array.isArray(item.sublevel) ? markZRSpecialFlags(item.sublevel, sigIdx) : [];
		return {
			...item,
			isLB,
			sublevel,
		};
	});
}

function modeLabel(mode: unknown): string {
	const target = AI_MODE_ITEMS.find((item) => item.value === mode);
	return target ? target.label : AI_MODE_ITEMS[0].label;
}

export function resolveSelectedNodes(list: unknown, aiState: ZrAiState): ZrResolvedSelection {
	const l1List = Array.isArray(list) ? (list as ZrNode[]) : [];
	const l1Idx = safeIdx(aiState.aiL1Idx, l1List.length);
	const l1 = l1List[l1Idx] || null;

	const l2List = l1 && Array.isArray(l1.sublevel) ? l1.sublevel : [];
	const l2Idx = safeIdx(aiState.aiL2Idx, l2List.length);
	const l2 = l2List[l2Idx] || null;

	const l3List = l2 && Array.isArray(l2.sublevel) ? l2.sublevel : [];
	const l3Idx = safeIdx(aiState.aiL3Idx, l3List.length);
	const l3 = l3List[l3Idx] || null;

	return { l1List, l1Idx, l1, l2List, l2Idx, l2, l3List, l3Idx, l3 };
}

function appendBirthAndChart(lines: string[], chartObj: unknown, params: unknown): void {
	const obj = asRecord(chartObj);
	const chart = asRecord(obj.chart);
	const p = asRecord(params ?? obj.params);
	const nongli = asRecord(chart.nongli);

	lines.push("[起盘信息]");
	if (p.birth) {
		lines.push(`出生时间：${String(p.birth)}${chart.dayofweek ? ` ${String(chart.dayofweek)}` : ""}`);
	}
	if (nongli.birth) {
		lines.push(`真太阳时：${String(nongli.birth)}`);
	}
	if (p.date || p.time) {
		lines.push(`起盘时间：${String(p.date || "")} ${String(p.time || "")}`.trim());
	}
	if (p.lon || p.lat) {
		lines.push(`经纬度：${String(p.lon || "")} ${String(p.lat || "")}`.trim());
	}
	if (p.zone !== undefined && p.zone !== null) {
		lines.push(`时区：${String(p.zone)}`);
	}
	if (p.tradition) {
		lines.push(`历法：${String(p.tradition)}`);
	}

	lines.push("");
	lines.push("[星盘信息]");
	const zodiacalRaw = String(chart.zodiacal || astroConstMod.ZODIACAL[`${p.zodiacal}`] || "");
	if (zodiacalRaw) {
		lines.push(`黄道：${astroTxtMsg[zodiacalRaw] || zodiacalRaw}`);
	}
	const hsys = String(astroConstMod.HouseSys[`${p.hsys}`] || chart.hsys || "");
	if (hsys) {
		lines.push(`宫制：${hsys}`);
	}
	if (chart.isDiurnal !== undefined && chart.isDiurnal !== null) {
		lines.push(`盘型：${chart.isDiurnal ? "日生盘" : "夜生盘"}`);
	}
}

const safeHelperLines = (fn: unknown, ...args: unknown[]): string[] =>
	(typeof fn === "function" ? (fn as (...a: unknown[]) => string[])(...args) : []);

function zrPeriodStartMs(item: ZrNode | null | undefined): number | null {
	const t = Date.parse(`${(item && item.date) || ""}`.trim().replace(/\//g, "-"));
	return Number.isNaN(t) ? null : t;
}

function zrFmtDayUTC(ms: number): string {
	const d = new Date(ms);
	const p2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
	return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}

function zrLocateCurrent(items: unknown, nowMs: number): { item: ZrNode; startText: string; endText: string } | null {
	const list = Array.isArray(items) ? (items as ZrNode[]) : [];
	for (let i = 0; i < list.length; i++) {
		const start = zrPeriodStartMs(list[i]);
		if (start === null) continue;
		const next = i + 1 < list.length ? list[i + 1] : null;
		const nextStart = next ? zrPeriodStartMs(next) : null;
		const days = Number(list[i] && list[i].days);
		const end = nextStart !== null ? nextStart : Number.isFinite(days) ? start + days * 86400000 : null;
		if (end !== null && nowMs >= start && nowMs < end) {
			return {
				item: list[i],
				startText: `${list[i].date}`,
				endText: nextStart !== null && next ? `${next.date}` : zrFmtDayUTC(end),
			};
		}
	}
	return null;
}

function zrCurrentPeriodLine(list: unknown): string {
	const now = Date.now();
	const l1 = zrLocateCurrent(list, now);
	if (!l1) return "";
	let text = `当前所处：L1 ${signName(l1.item.sign)}期（${l1.startText} 至 ${l1.endText}）`;
	const l2 = zrLocateCurrent(l1.item.sublevel, now);
	if (l2) {
		text += ` / L2 ${signName(l2.item.sign)}期（${l2.startText} 至 ${l2.endText}）`;
	}
	return text;
}

export function buildZRAISnapshot(chartObj: unknown, params: unknown, basePoint: unknown, list: unknown, aiState: ZrAiState): string {
	const body = buildZRAISnapshotBody(chartObj, params, basePoint, list, aiState);
	const cur = zrCurrentPeriodLine(list);
	const lines: string[] = [body, ""];
	lines.push(...safeHelperLines(buildCurrentMomentLines, chartObj, cur ? [cur] : []));
	lines.push(...safeHelperLines(buildMethodNoteLines, "zodialrelease"));
	while (lines.length && lines[lines.length - 1] === "") lines.pop();
	return lines.join("\n");
}

export function buildZRAISnapshotBody(chartObj: unknown, params: unknown, basePoint: unknown, list: unknown, aiState: ZrAiState): string {
	const lines: string[] = [];
	appendBirthAndChart(lines, chartObj, params);

	const baseKey = String(basePoint ?? "");
	lines.push("");
	lines.push(`[基于${astroTxtMsg[baseKey] || baseKey}推运]`);
	lines.push(`AI输出模式：${modeLabel(aiState.aiMode)}`);

	const annotated = markZRSpecialFlags(list, -1);
	const selected = resolveSelectedNodes(annotated, aiState);

	if (selected.l1List.length === 0) {
		lines.push("无推运数据");
		return lines.join("\n");
	}

	if (aiState.aiMode === AI_MODE_L1_ALL) {
		selected.l1List.forEach((item, idx) => {
			lines.push(`L1-${idx + 1}：${nodeLine(item)}`);
		});
		return lines.join("\n");
	}

	if (!selected.l1) {
		lines.push("未找到L1数据");
		return lines.join("\n");
	}
	lines.push(`L1-${selected.l1Idx + 1}：${nodeLine(selected.l1)}`);

	if (aiState.aiMode === AI_MODE_L2_IN_L1) {
		if (selected.l2List.length === 0) {
			lines.push("无L2数据");
		} else {
			selected.l2List.forEach((item, idx) => {
				lines.push(`L2-${idx + 1}：${nodeLine(item)}`);
			});
		}
		return lines.join("\n");
	}

	if (!selected.l2) {
		lines.push("未找到L2数据");
		return lines.join("\n");
	}
	lines.push(`L2-${selected.l2Idx + 1}：${nodeLine(selected.l2)}`);

	if (aiState.aiMode === AI_MODE_L3_IN_L2) {
		if (selected.l3List.length === 0) {
			lines.push("无L3数据");
		} else {
			selected.l3List.forEach((item, idx) => {
				lines.push(`L3-${idx + 1}：${nodeLine(item)}`);
			});
		}
		return lines.join("\n");
	}

	if (!selected.l3) {
		lines.push("未找到L3数据");
		return lines.join("\n");
	}
	lines.push(`L3-${selected.l3Idx + 1}：${nodeLine(selected.l3)}`);

	const l4List = selected.l3 && Array.isArray(selected.l3.sublevel) ? selected.l3.sublevel : [];
	if (l4List.length === 0) {
		lines.push("无L4数据");
	} else {
		l4List.forEach((item, idx) => {
			lines.push(`L4-${idx + 1}：${nodeLine(item)}`);
		});
	}

	return lines.join("\n");
}

export const ZR_DEFAULT_OPTS = {
	basePoint: astroConstMod.PARS_FORTUNA,
	aiMode: AI_MODE_L1_ALL,
	aiL1Idx: 0,
	aiL2Idx: 0,
	aiL3Idx: 0,
};

export const ZR_BASE_POINTS: string[] = [
	astroConstMod.PARS_FORTUNA,
	astroConstMod.PARS_SPIRIT,
	astroConstMod.PARS_MERCURY,
	astroConstMod.PARS_VENUS,
	astroConstMod.PARS_MARS,
	astroConstMod.PARS_JUPITER,
	astroConstMod.PARS_SATURN,
	astroConstMod.ASC,
	astroConstMod.DESC,
	astroConstMod.MC,
	astroConstMod.IC,
	...astroConstMod.LIST_SIGNS,
];

export const ZR_AI_MODES = AI_MODE_ITEMS.map((item) => ({ value: item.value, label: item.label }));
