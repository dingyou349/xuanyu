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

const astroConstMod = AstroConst as unknown as {
	SATURN: string;
	JUPITER: string;
	MARS: string;
	SUN: string;
	VENUS: string;
	MERCURY: string;
	MOON: string;
};
const astroTxtMsg = (AstroText as unknown as { AstroTxtMsg?: Record<string, string> }).AstroTxtMsg || {};
const planetaryYearsTable = PLANETARY_YEARS as Record<string, { least?: number; mean?: number; greater?: number; greatest?: number }>;

export interface PlanetaryAgeBand {
	planet: string;
	from: number;
	to: number;
	active: boolean;
	sign: string | null;
	signlon: number | null;
}

const YEAR_BAND_ORDER = [
	astroConstMod.SATURN,
	astroConstMod.JUPITER,
	astroConstMod.MARS,
	astroConstMod.SUN,
	astroConstMod.VENUS,
	astroConstMod.MERCURY,
	astroConstMod.MOON,
];

export const PLANETARY_AGES = [
	{ planet: astroConstMod.MOON, from: 0, to: 4 },
	{ planet: astroConstMod.MERCURY, from: 4, to: 14 },
	{ planet: astroConstMod.VENUS, from: 14, to: 22 },
	{ planet: astroConstMod.SUN, from: 22, to: 41 },
	{ planet: astroConstMod.MARS, from: 41, to: 56 },
	{ planet: astroConstMod.JUPITER, from: 56, to: 68 },
	{ planet: astroConstMod.SATURN, from: 68, to: Infinity },
];

export function buildPlanetaryAges(chartObj: unknown, asOf?: string | number | Date): { bands: PlanetaryAgeBand[]; curAge: number | null } {
	const birth = civilBirthLocalDate(chartObj);
	let curAge: number | null = null;
	if (birth) {
		const now = asOf ? new Date(asOf) : new Date();
		if (Number.isFinite(now.getTime())) curAge = civilMomentYearDiff(birth, now);
	}
	const rec = chartObj && typeof chartObj === 'object' ? (chartObj as Record<string, unknown>) : {};
	const chart = rec.chart && typeof rec.chart === 'object' ? (rec.chart as Record<string, unknown>) : {};
	const objects = Array.isArray(chart.objects) ? (chart.objects as Array<{ id?: string; sign?: string; signlon?: number | null }>) : [];
	const findObj = (id: string) => objects.find((o) => o && o.id === id) || null;
	const bands: PlanetaryAgeBand[] = PLANETARY_AGES.map((b) => {
		const active = curAge !== null && curAge >= b.from && (b.to === Infinity ? true : curAge < b.to);
		const o = findObj(b.planet);
		return {
			planet: b.planet,
			from: b.from,
			to: b.to,
			active,
			sign: o && o.sign ? o.sign : null,
			signlon: (o && o.signlon !== undefined && o.signlon !== null) ? o.signlon : null,
		};
	});
	return { bands, curAge };
}

function planetTxt(id: unknown): string {
	if (id === undefined || id === null || id === '') { return '-'; }
	const key = String(id);
	return astroTxtMsg[key] || key;
}

export function buildPlanetaryAgesSnapshotText(chartObj: unknown): string {
	if (!chartObj) { return ''; }
	const { bands, curAge } = buildPlanetaryAges(chartObj);
	if (!bands || !bands.length) { return ''; }
	const lines: string[] = [];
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
	const fmtYear = (n: unknown) => (Number.isFinite(n) ? `${n}` : '-');
	lines.push('');
	lines.push('◆ 行星年四档（小年/中年/大年/极大年）');
	lines.push('七政各有四档通用年数：小年为传统定数（七政小年之和为 129），中年为小年与大年之平均，大年为五星各自所辖界度数之和（日取 120、月取 108），极大年为传统极数。');
	YEAR_BAND_ORDER.forEach((id) => {
		const y = planetaryYearsTable[`${id}`] || {};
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
