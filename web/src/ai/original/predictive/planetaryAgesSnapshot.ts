/**
 * 星阙原版「行星年龄（Ages of Man）」AI 快照（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   utils/planetaryAges.js 与 utils/civilMoment.js（参考端 v312）
 *   调用处: components/astro/AstroPlanetaryAges.js:117-118 `saveModuleAISnapshot('planetaryages', …)`
 *   共享 helper: utils/astroAiSnapshot.js:1956-2146（本仓 `./predictiveBase`）
 *
 * 归一化声明（无语义变更，逐条可核）：
 *   1. `import moment from 'moment'` → 本仓无 moment，改为对应民用历及 moment 月差算法的最小实现。
 *      `buildCurrentMomentLines` 的年龄行仍用原版 Date.parse/365.2425 公式（未改）。
 *   2. `PLANETARY_YEARS` 由原版 `divination/data/hellenisticData.json#planetary_years` → 本目录
 *      `hellenisticYears.ts`（逐字原表：least/mean/greater/greatest 四档）。
 *   3. `AstroConst` / `AstroText` → `renderers/astroClassical/astroConst.js` / `astroText.js`（vendored 原件）。
 *   4. JS→TS 仅补类型标注，函数体逐字不动。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { PLANETARY_YEARS } from "./hellenisticYears";
import {civilBirthLocalDate,civilMomentYearDiff} from "../../../platform/calendar/civilBirthMoment";
import {
	buildCurrentMomentLines,
	buildMethodNoteLines,
	buildPredictiveBirthHeaderLines,
} from "./predictiveBase";

// 四档表迦勒底序(土→月),与 UI AstroPlanetaryAges.YEAR_BAND_ORDER 同序(组件引本文件,不可反向 import,故本地复述)。
const YEAR_BAND_ORDER = [
	(AstroConst as any).SATURN,
	(AstroConst as any).JUPITER,
	(AstroConst as any).MARS,
	(AstroConst as any).SUN,
	(AstroConst as any).VENUS,
	(AstroConst as any).MERCURY,
	(AstroConst as any).MOON,
];

// 托勒密「人生七阶」（Ages of Man）：固定年龄带，各由一颗古典行星主管（迦勒底序入年龄轴）。
export const PLANETARY_AGES = [
	{ planet: (AstroConst as any).MOON, from: 0, to: 4 },
	{ planet: (AstroConst as any).MERCURY, from: 4, to: 14 },
	{ planet: (AstroConst as any).VENUS, from: 14, to: 22 },
	{ planet: (AstroConst as any).SUN, from: 22, to: 41 },
	{ planet: (AstroConst as any).MARS, from: 41, to: 56 },
	{ planet: (AstroConst as any).JUPITER, from: 56, to: 68 },
	{ planet: (AstroConst as any).SATURN, from: 68, to: Infinity },
];

// 计算各年龄带 + 当前年龄；叠加该带主星的本命落座（仅展示，缺则留空）。
export function buildPlanetaryAges(chartObj: any, asOf?: any): { bands: any[]; curAge: number | null } {
	const birth = civilBirthLocalDate(chartObj);
	let curAge: number | null = null;
	if (birth) {
		const now = asOf ? new Date(asOf) : new Date();
		if (Number.isFinite(now.getTime())) curAge = civilMomentYearDiff(birth, now);
	}
	const chart = (chartObj && chartObj.chart) ? chartObj.chart : {};
	const objects = Array.isArray(chart.objects) ? chart.objects : [];
	const findObj = (id: any) => objects.find((o: any) => o.id === id) || null;
	const bands = PLANETARY_AGES.map((b) => {
		const active = curAge !== null && curAge >= b.from && (b.to === Infinity ? true : curAge < b.to);
		const o = findObj(b.planet);
		return {
			planet: b.planet,
			from: b.from,
			to: b.to,
			active,
			sign: o ? o.sign : null,
			signlon: (o && o.signlon !== undefined && o.signlon !== null) ? o.signlon : null,
		};
	});
	return { bands, curAge };
}

function planetTxt(id: any): string {
	if (id === undefined || id === null || id === '') { return '-'; }
	return (AstroText as any).AstroTxtMsg[id] || `${id}`;
}

// AI 快照（同步，读本命盘）。无数据返回 ''（挂载显示「缺失」）。
export function buildPlanetaryAgesSnapshotText(chartObj: any): string {
	if (!chartObj) { return ''; }
	const { bands, curAge } = buildPlanetaryAges(chartObj);
	if (!bands || !bands.length) { return ''; }
	const lines: string[] = [];
	// [YB] 头部盘主生辰([起盘信息];无数据 helper 自返 [],不产空段头)。
	lines.push(...buildPredictiveBirthHeaderLines(chartObj));
	lines.push('[行星年龄（Ages of Man）]');
	lines.push('托勒密人生七阶：各年龄带由一颗古典行星主管，当前年龄所落之带为主运行星。');
	if (curAge !== null) {
		lines.push(`当前年龄：约 ${Math.floor(curAge)} 岁`);
	}
	lines.push('');
	lines.push('| 年龄带 | 主管 | 本命落座 | 当前 |');
	lines.push('| --- | --- | --- | --- |');
	bands.forEach((b) => {
		const range = b.to === Infinity ? `${b.from}+岁` : `${b.from}-${b.to}岁`;
		const pos = b.sign ? `${planetTxt(b.sign)}${(b.signlon !== null) ? (' ' + Math.floor(b.signlon) + '°') : ''}` : '-';
		lines.push(`| ${range} | ${planetTxt(b.planet)} | ${pos} | ${b.active ? '●' : ''} |`);
	});
	// bug 修:UI「行星年四档」表(小年/中年/大年/极大年,数据源 PLANETARY_YEARS)此前整块缺;
	// 值同 UI 口径(Number.isFinite ? 原值 : '-'),序同 UI 迦勒底序(土→月),并入本段尾 ◆ 子块。
	const fmtYear = (n: any) => (Number.isFinite(n) ? `${n}` : '-');
	lines.push('');
	lines.push('◆ 行星年四档（小年/中年/大年/极大年）');
	lines.push('七政各有四档通用年数：小年为传统定数（七政小年之和为 129），中年为小年与大年之平均，大年为五星各自所辖界度数之和（日取 120、月取 108），极大年为传统极数。');
	YEAR_BAND_ORDER.forEach((id) => {
		const y = (PLANETARY_YEARS as any)[`${id}`] || {};
		lines.push(`${planetTxt(id)}：小年 ${fmtYear(y.least)} · 中年 ${fmtYear(y.mean)} · 大年 ${fmtYear(y.greater)} · 极大年 ${fmtYear(y.greatest)}`);
	});
	// [YB] 尾部 [当前时点]+[方法说明];定位行=当前年龄所落主政带(bands.active 已算好)。
	const extraLines: string[] = [];
	const activeBand = bands.find((b) => b.active);
	if (activeBand) {
		const range = activeBand.to === Infinity ? `${activeBand.from}+岁` : `${activeBand.from}-${activeBand.to}岁`;
		extraLines.push(`当前主政：${planetTxt(activeBand.planet)}（${range}）`);
	}
	const tail = [...buildCurrentMomentLines(chartObj, extraLines), ...buildMethodNoteLines('planetaryages')];
	if (tail.length) {
		lines.push('');
		lines.push(...tail);
	}
	return lines.join('\n');
}
