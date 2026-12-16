/**
 * 星阙原版「黄道星释（Zodiacal Releasing / 黄道释放）」AI 快照入口与取数层。
 * 渲染纯函数拆至 ./zrSnapshotRender，保持原有导出与逐字节语义完全一致。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import { invokeUniversalBackendRpc } from "../../../platform/tauriBridge";
import {
	AI_MODE_ITEMS,
	AI_MODE_L1_ALL,
	ZR_DEFAULT_OPTS,
	ZR_BASE_POINTS,
	ZR_AI_MODES,
	ZR_LB_INDEX,
	nodeLine,
	zrIsLoosingNode,
	markZRSpecialFlags,
	resolveSelectedNodes,
	buildZRAISnapshot,
	buildZRAISnapshotBody,
	type ZrNode,
	type ZrAiState,
	type ZrResolvedSelection,
} from "./zrSnapshotRender";

export {
	ZR_DEFAULT_OPTS,
	ZR_BASE_POINTS,
	ZR_AI_MODES,
	ZR_LB_INDEX,
	nodeLine,
	zrIsLoosingNode,
	markZRSpecialFlags,
	resolveSelectedNodes,
	buildZRAISnapshot,
	buildZRAISnapshotBody,
	type ZrNode,
	type ZrAiState,
	type ZrResolvedSelection,
};

type UnknownRecord = Record<string, unknown>;

const astroConstMod = AstroConst as unknown as {
	LIST_SIGNS: string[];
	PARS_FORTUNA: string;
};

function asRecord(value: unknown): UnknownRecord {
	return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

const ZR_NATAL_STOP_LEVEL_IDX = 3;
export const ZR_TOTAL_DAYS = 36524.21904;
const ZR_MAX_L1_PERIODS = 64;

function zrNatalParamsStandalone(chartObj: unknown, startSign: string | null | undefined): UnknownRecord {
	const rec = asRecord(chartObj);
	const qp = asRecord(rec.params);
	let date = qp.date;
	let time = qp.time;
	if (qp.birth) {
		const parts = `${qp.birth}`.split(" ");
		date = date || parts[0];
		time = time || parts[1];
	}
	return {
		date,
		time,
		zone: qp.zone,
		lon: qp.lon,
		lat: qp.lat,
		hsys: qp.hsys,
		tradition: qp.tradition,
		birth: qp.birth,
		zodiacal: qp.zodiacal,
		siderealAyanamsa: qp.siderealAyanamsa,
		startSign: startSign !== undefined ? startSign : null,
		stopLevelIdx: ZR_NATAL_STOP_LEVEL_IDX,
	};
}

export interface ZrLevelParams {
	sign: string;
	jd: number;
	zone: string;
	levelIdx: number;
	stopLevelIdx: number;
}

export type ZrLevelCaller = (params: ZrLevelParams) => Promise<ZrNode | unknown>;

export function nativeZrLevelCaller(): ZrLevelCaller {
	return async (params: ZrLevelParams) => {
		const response = await invokeUniversalBackendRpc<{
			ResultCode?: number;
			completeWesternTimingAvailable?: boolean;
			Result?: ZrNode;
		}>("western/timing/compute", {
			method: "zr-level",
			...params,
		});
		if (!response || response.ResultCode !== 0 || response.completeWesternTimingAvailable !== false) {
			throw new Error("原生黄道释放端点信封异常（拒绝以非真实结果产快照）。");
		}
		return response.Result;
	};
}

export async function buildZrL1List(
	call: ZrLevelCaller,
	opts: { sign: string; jd: number; zone: string; stopLevelIdx: number },
): Promise<ZrNode[]> {
	const signs = astroConstMod.LIST_SIGNS;
	const signidx = signs.indexOf(opts.sign);
	if (signidx < 0) {
		throw new Error(`未知黄道释放起始星座：${opts.sign}`);
	}
	if (!Number.isFinite(opts.jd)) {
		throw new Error("黄道释放缺少真实儒略日");
	}
	const totaldays = ZR_TOTAL_DAYS;
	let cnt = 0;
	let idx = signidx;
	let nextJd = opts.jd;
	const zr: ZrNode[] = [];
	while (cnt < totaldays) {
		const sign = signs[idx];
		const rawLevel = await call({
			sign,
			jd: nextJd,
			zone: opts.zone,
			levelIdx: 0,
			stopLevelIdx: opts.stopLevelIdx,
		});
		const level = rawLevel && typeof rawLevel === "object" ? (rawLevel as ZrNode) : null;
		if (
			!level ||
			level.sign !== sign ||
			typeof level.date !== "string" ||
			!level.date ||
			typeof level.days !== "number" ||
			!Number.isFinite(level.days) ||
			level.days <= 0
		) {
			throw new Error("原生 zr-level 结果缺少原版字段（sign/date/days），拒绝拼装期表。");
		}
		zr.push(level);
		cnt += level.days;
		nextJd += level.days;
		idx = (idx + 1) % 12;
		if (zr.length > ZR_MAX_L1_PERIODS) {
			throw new Error("原生 zr-level 期数异常（超过原版 100 儒略年应有的期数）。");
		}
	}
	return zr;
}

export interface ZrChartObjectLike {
	id?: string;
	sign?: string;
	[key: string]: unknown;
}

export function zrGetObject(chartObj: unknown, objid: string): ZrChartObjectLike | null | undefined {
	if (chartObj === undefined || chartObj === null || typeof chartObj !== "object") {
		return null;
	}
	const rec = chartObj as {
		err?: unknown;
		objectMap?: Record<string, ZrChartObjectLike>;
		chart?: { objects?: ZrChartObjectLike[] };
		lots?: ZrChartObjectLike[];
	};
	if (rec.err) return null;
	if (rec.objectMap) return rec.objectMap[objid];
	rec.objectMap = {};
	const objects = rec.chart?.objects ?? [];
	for (let i = 0; i < objects.length; i++) {
		const obj = objects[i];
		if (obj?.id) rec.objectMap[obj.id] = obj;
	}
	if (rec.lots) {
		for (let i = 0; i < rec.lots.length; i++) {
			const obj = rec.lots[i];
			if (obj?.id) rec.objectMap[obj.id] = obj;
		}
	}
	return rec.objectMap[objid];
}

export interface ZrNatalContext {
	jd: number;
	zone: string;
}

export function zrNatalContext(chartObj: unknown): ZrNatalContext | null {
	const obj = asRecord(chartObj);
	const chart = asRecord(obj.chart);
	const chartDate = asRecord(chart.date);
	const result = asRecord(obj.result);
	const resultChart = asRecord(result.chart);
	const resultChartDate = asRecord(resultChart.date);
	const qp = asRecord(obj.params);
	const jdCandidates = [chartDate.jd, obj.jd, result.jd, resultChartDate.jd];
	const jd = jdCandidates.find((v): v is number => typeof v === "number" && Number.isFinite(v));
	if (typeof jd !== "number") return null;

	const utcOffset = asRecord(chartDate.utcoffset);
	const zoneCandidates = [qp.zone, utcOffset.value];
	let zone = "";
	for (const candidate of zoneCandidates) {
		if (typeof candidate === "string" && /^[+-]\d{2}:\d{2}$/.test(candidate)) {
			zone = candidate;
			break;
		}
		if (typeof candidate === "number" && Number.isFinite(candidate)) {
			zone = zrZoneFromHours(candidate);
			break;
		}
	}
	if (!zone) return null;
	return { jd, zone };
}

function zrZoneFromHours(hours: number): string {
	const sign = hours < 0 ? "-" : "+";
	const abs = Math.abs(hours);
	const hh = Math.floor(abs);
	const mm = Math.round((abs - hh) * 60);
	const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
	return `${sign}${pad2(hh)}:${pad2(mm % 60)}`;
}

export async function buildZodialReleaseSnapshotText(chartObj: unknown, opts?: Record<string, unknown>): Promise<string> {
	return buildZodialReleaseSnapshotTextWith(chartObj, opts, nativeZrLevelCaller());
}

export async function buildZodialReleaseSnapshotTextWith(
	chartObj: unknown,
	opts: Record<string, unknown> | null | undefined,
	call: ZrLevelCaller,
): Promise<string> {
	if (!chartObj) return "";
	try {
		const o: Record<string, unknown> = { ...ZR_DEFAULT_OPTS, ...(opts && typeof opts === "object" ? opts : {}) };
		const basePoint =
			typeof o.basePoint === "string" && ZR_BASE_POINTS.indexOf(o.basePoint) >= 0
				? o.basePoint
				: astroConstMod.PARS_FORTUNA;
		const aiMode =
			typeof o.aiMode === "string" && AI_MODE_ITEMS.some((m) => m.value === o.aiMode)
				? o.aiMode
				: AI_MODE_L1_ALL;
		let startSign: string | null = null;
		const signs = astroConstMod.LIST_SIGNS;
		if (basePoint !== astroConstMod.PARS_FORTUNA) {
			if (signs.indexOf(basePoint) >= 0) {
				startSign = basePoint;
			} else {
				const pnt = zrGetObject(chartObj, basePoint);
				startSign = pnt?.sign ?? null;
			}
		} else {
			const pnt = zrGetObject(chartObj, basePoint);
			startSign = pnt?.sign ?? null;
		}
		if (!startSign || signs.indexOf(startSign) < 0) return "";
		const params = zrNatalParamsStandalone(chartObj, startSign);
		const natal = zrNatalContext(chartObj);
		if (!natal) return "";
		const list = await buildZrL1List(call, {
			sign: startSign,
			jd: natal.jd,
			zone: natal.zone,
			stopLevelIdx: ZR_NATAL_STOP_LEVEL_IDX,
		});
		if (!list.length) return "";
		return (
			buildZRAISnapshot(chartObj, params, basePoint, list, {
				aiMode,
				aiL1Idx: Number(o.aiL1Idx) || 0,
				aiL2Idx: Number(o.aiL2Idx) || 0,
				aiL3Idx: Number(o.aiL3Idx) || 0,
			}) || ""
		);
	} catch {
		return "";
	}
}
