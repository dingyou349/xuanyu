/**
 * 星阙原版「法达星限（Firdaria）」AI 快照（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/direction/AstroDirectMain.js
 *     :443-491  buildFirdariaSnapshotText
 *     :85-88    AI_EXPORT_PLANET_INFO
 *     :66       safeHelperLines
 *     :120-127  msgWithHouse
 *     :264-298  appendBirthAndChartInfo
 *   原文件 sha256: 54DBF645278112DB3212B9CA6745695773EE34D9BD678B025B7961B7ADA05122
 *   utils/firdariaInterp.js 全文 37 行（getFirdariaInterp / FIRDARIA_MAIN_SIGS）
 *   原文件 sha256: EBC6E6EED7F9A85A8A73D068D354BE00D9D60BDDCFE1EB87A76F9E8A0B53C963
 *   落库处: AstroDirectMain.js:1314-1347 `saveModuleAISnapshot('firdaria', …)`
 *   数据源: chartObj.predictives.firdaria（`[{mainDirect, subDirect:[{subDirect,date}]}]`，原生 9 行表）
 *
 * 归一化声明（0 处语义变更）：
 *   1. `../../constants/AstroConst|AstroText` → 本仓 vendored 逐字件
 *      `renderers/astroClassical/astroConst.js` / `astroText.js`（导出名一致）。
 *   2. `../../utils/astroAiSnapshot` 的 buildCurrentMomentLines/buildMethodNoteLines、
 *      `../../utils/planetHouseInfo` 的 appendPlanetHouseInfoById、`astroAiSnapshot.msg`
 *      → task-14 逐字移植件 `../astro/astroAiSnapshot` / `../astro/planetHouseInfo`。
 *   3. `../../utils/firdariaInterp` → 本目录 `firdariaInterp.ts`（同一文件的逐字移植）。
 *   4. 三个同文件私有 helper（safeHelperLines / msgWithHouse / appendBirthAndChartInfo）逐字节照抄，
 *      未做任何改写（仅补 TS 类型标注）。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { buildCurrentMomentLines, buildMethodNoteLines } from "../astro/astroAiSnapshot";
import { msg } from "./snapshotMsg";
import { appendPlanetHouseInfoById } from "../astro/planetHouseInfo";
import { getFirdariaInterp } from "./firdariaInterp";

type UnknownRecord = Record<string, unknown>;

const astroConstMod = AstroConst as unknown as {
	ZODIACAL: Record<string, string>;
	SIDEREAL: string;
	HouseSys: Record<string, string>;
};
const astroTxtMsg = (AstroText as unknown as { AstroTxtMsg?: Record<string, string> }).AstroTxtMsg || {};

function asRecord(value: unknown): UnknownRecord {
	return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : {};
}

interface FirdariaSubRow {
	subDirect?: unknown;
	date?: unknown;
}

interface FirdariaMainRow {
	mainDirect?: unknown;
	subDirect?: FirdariaSubRow[];
}

const AI_EXPORT_PLANET_INFO = {
	showHouse: 1,
	showRuler: 1,
};

// [YB v42] 补厚 helper 容错：缺失导出经 import 拿到 undefined 时返回 []，不炸整个 builder。
const safeHelperLines = (fn: unknown, ...args: unknown[]): string[] =>
	(typeof fn === 'function' ? (fn as (...a: unknown[]) => string[])(...args) : []);

function msgWithHouse(chartObj: unknown, id: unknown): string {
	return appendPlanetHouseInfoById(
		msg(id),
		chartObj,
		id,
		AI_EXPORT_PLANET_INFO
	);
}

function appendBirthAndChartInfo(lines: string[], chartObj: unknown): void {
	const obj = asRecord(chartObj);
	const params = asRecord(obj.params);
	const chart = asRecord(obj.chart);
	const nongli = asRecord(chart.nongli);
	lines.push('[出生时间]');
	if (params.birth) {
		lines.push(`出生时间：${String(params.birth)}${chart.dayofweek ? ` ${String(chart.dayofweek)}` : ''}`);
	} else {
		lines.push('出生时间：无');
	}
	if (nongli.birth) {
		lines.push(`真太阳时：${String(nongli.birth)}`);
	}

	lines.push('');
	lines.push('[星盘信息]');
	if (params.lon || params.lat) {
		lines.push(`经纬度：${String(params.lon || '')} ${String(params.lat || '')}`.trim());
	}
	if (params.zone !== undefined && params.zone !== null) {
		lines.push(`时区：${String(params.zone)}`);
	}
	const zodiacalRaw = String(chart.zodiacal || astroConstMod.ZODIACAL[`${params.zodiacal}`] || '');
	const zodiacal = zodiacalRaw === astroConstMod.SIDEREAL ? (astroTxtMsg[astroConstMod.SIDEREAL] || zodiacalRaw) : zodiacalRaw;
	if (zodiacal) {
		lines.push(`黄道：${zodiacal}`);
	}
	const hsys = String(astroConstMod.HouseSys[`${params.hsys}`] || chart.hsys || '');
	if (hsys) {
		lines.push(`宫制：${hsys}`);
	}
	if (chart.isDiurnal !== undefined && chart.isDiurnal !== null) {
		lines.push(`盘型：${chart.isDiurnal ? '日生盘' : '夜生盘'}`);
	}
}

export function buildFirdariaSnapshotText(chartObj: unknown): string {
	const lines: string[] = [];
	const obj = asRecord(chartObj);
	const predictives = asRecord(obj.predictives);
	const firdaria = Array.isArray(predictives.firdaria) ? (predictives.firdaria as FirdariaMainRow[]) : [];
	appendBirthAndChartInfo(lines, obj);

	lines.push('');
	lines.push('[法达星限表格]');
	lines.push('| 主限 | 子限 | 日期 |');
	lines.push('| --- | --- | --- |');
	if (firdaria.length === 0) {
		lines.push('| 无 | 无 | 无 |');
	} else {
		let rowCount = 0;
		firdaria.forEach((main) => {
			const mainDirect = msgWithHouse(obj, main && main.mainDirect);
			const subs = main && Array.isArray(main.subDirect) ? main.subDirect : [];
			if (subs.length === 0) {
				lines.push(`| ${mainDirect || '无'} | 无 | 无 |`);
				rowCount += 1;
				return;
			}
			subs.forEach((sub) => {
				const subDirect = msgWithHouse(obj, sub && sub.subDirect);
				const date = sub && sub.date ? `${sub.date}` : '';
				lines.push(`| ${mainDirect || '无'} | ${subDirect || '无'} | ${date || '无'} |`);
				rowCount += 1;
			});
		});
		if (rowCount === 0) {
			lines.push('| 无 | 无 | 无 |');
		}
	}
	// 法达解读层：逐主限时段主题（并入「法达星限表格」段，无需新增预设段）。
	if (firdaria.length) {
		lines.push('');
		lines.push('解读：');
		firdaria.forEach((main) => {
			const interp = getFirdariaInterp(main && main.mainDirect);
			if (interp) { lines.push(`· ${interp.mainShort}主限 — ${interp.mainTheme}`); }
		});
	}
	// [独立复核修] v42 preset 已声明 当前时点/方法说明——D/E 组补厚唯独漏接 firdaria(死段:勾了导不出)。
	lines.push('');
	lines.push(...safeHelperLines(buildCurrentMomentLines, obj, []));
	lines.push(...safeHelperLines(buildMethodNoteLines, 'firdaria'));
	while (lines.length && lines[lines.length - 1] === '') { lines.pop(); }
	return lines.join('\n');
}
