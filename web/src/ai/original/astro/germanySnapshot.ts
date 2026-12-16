// @ts-nocheck
/** Pure formatter from the reference AstroMidpoint.js. Source SHA-256: 8c82458d350acba83b1c27fc92acb901114db8405e859501abfe9704a0becee5.
 * The original asynchronous network layer is implemented by germanyMountComputation. */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import { buildAstroSnapshotContent } from './astroAiSnapshot';
import { getStoredUranianDisplay } from './UranianDialStyle';
import { dialBaseDegText } from '../../../renderers/germany/uranian/dialStyle';
import { personalSetForSchool } from './UranianSchools';
import { factorLabel } from '../../../renderers/astroClassical/uranianMeanings';
import { planetaryPictures, midpointList, spiegelContacts, crossContacts } from '../../../platform/relative/uranianDial';
import { tieSort } from '../../../platform/relative/stableOrder';
import { graphicEphemerisCivilDate, graphicEphemerisCrossings, graphicEphemerisDateJdn } from '../../../platform/germany/graphicEphemeris';
import {
	msg,
	buildHamburgLines,
	buildDeclinationSection,
	buildHouseFramesSection,
	buildCoordMidpointSection,
	buildFormulaSection,
	buildRectifySection,
} from './germanySnapshotSections';

export {
	buildHamburgLines,
	buildDeclinationSection,
	buildHouseFramesSection,
	buildCoordMidpointSection,
	buildFormulaSection,
	buildRectifySection,
};

function signDegMin(degree) {
	let d = Number(degree);
	if (Number.isNaN(d)) return [0, 0];
	if (d < 0) d += 360;
	const deg = Math.floor(d % 30);
	return [deg, Math.floor(((d % 30) - deg) * 60)];
}

const SNAP_URANIAN = new Set(AstroConst.LIST_URANIAN);

export function uranianTransitContactText(natal, transit, { base, orb, at }) {
	const hits = crossContacts(natal, transit, base, orb);
	const out = ['[行运接触]', `(${at} 的行运因子落本命单点 / 中点轴;盘基 ${dialBaseDegText(base)}·容许 ${orb}°)`];
	if (!hits.length) out.push('容许度内无行运接触');
	for (const hit of hits.slice(0, 30)) {
		const primary = factorLabel(hit.a1);
		const target = hit.a2 ? `${primary}/${factorLabel(hit.a2)} 中点` : primary;
		out.push(`  行运 ${factorLabel(hit.b)} → 本命 ${target}(差 ${Number(hit.sep).toFixed(2)}°)`);
	}
	if (hits.length > 30) out.push(`  …另有 ${hits.length - 30} 条(按差距由小到大截前 30)`);
	return out.join('\n');
}

export function graphicEphemerisText(rows, planets, natal, base, range) {
	const hits = graphicEphemerisCrossings(rows, planets, natal, base);
	const planetsLabel = planets.map(factorLabel).join(' ');
	const truncated = range.truncated ? '(超过 366 天,已截到起点后 366 天)' : '';
	const out = ['[图形星历]', `(${range.start} 至 ${range.end}${truncated};盘基 ${dialBaseDegText(base)};行运 ${planetsLabel} 对本命行星 / 交点 / 上升中天 / 白羊点;按日内插,误差约 1 日)`];
	if (!hits.length) out.push('区间内行运折叠线与本命参考线无交点');
	const max = 80;
	for (const hit of hits.slice(0, max)) {
		const jdn = graphicEphemerisDateJdn(hit.fromDate) + Math.round(hit.frac);
		const day = Number.isFinite(jdn) ? graphicEphemerisCivilDate(jdn) : hit.fromDate;
		out.push(`  ${day} 行运 ${factorLabel(hit.planet)} ${hit.aspect}° 本命 ${factorLabel(hit.natal)}${hit.retro ? '(逆行)' : ''}`);
	}
	if (hits.length > max) out.push(`  …另有 ${hits.length - max} 条(按日期截前 ${max};缩短区间可看全)`);
	return out.join('\n');
}

function round3(val) {
	if (val === undefined || val === null || Number.isNaN(Number(val))) return '';
	return `${Math.round(Number(val) * 1000) / 1000}`;
}

function aspectText(asp) {
	const n = Number(asp);
	if (Number.isNaN(n)) return `${asp || ''}`;
	return `${n}˚`;
}

function formatSignDegree(sign, signlon) {
	const sd = signDegMin(signlon);
	return `${sd[0]}˚${msg(sign)}${sd[1]}分`;
}

function pickAstroSections(text, sectionNames) {
	const wanted = new Set(sectionNames || []);
	const blocks = [];
	const parts = (text || '').split(/\n{2,}(?=\[)/);
	for (let i = 0; i < parts.length; i++) {
		const part = parts[i].trim();
		if (!part) continue;
		const firstLine = part.split('\n')[0] || '';
		const m = firstLine.match(/^\[([^\]]+)\]$/);
		if (!m) continue;
		const title = m[1];
		if (wanted.has(title)) blocks.push(part);
	}
	return blocks.join('\n\n').trim();
}

export function buildGermanySnapshotText(params, chartObj, result, fields, extras, dispIn) {
	const lines = [];
	const midpoints = result && result.midpoints ? result.midpoints : [];
	const aspects = result && result.aspects ? result.aspects : {};

	lines.push('[起盘信息]');
	lines.push(`日期：${params.date} ${params.time}`);
	lines.push(`时区：${params.zone}`);
	lines.push(`经纬度：${params.lon} ${params.lat}`);
	if (params.zodiacal !== undefined) lines.push(`黄道：${msg(AstroConst.ZODIACAL[params.zodiacal])}`);
	if (params.hsys !== undefined) lines.push(`宫制：${msg(AstroConst.HouseSys[params.hsys])}`);

	const astroText = buildAstroSnapshotContent(chartObj, fields);
	const baseSections = pickAstroSections(astroText, ['宫位宫头', '行星']);
	if (baseSections) {
		lines.push('');
		lines.push(baseSections);
	}

	lines.push('');
	lines.push('[中点]');
	if (midpoints.length === 0) {
		lines.push('暂无中点数据');
	} else {
		lines.push('| 中点 | 位置 |');
		lines.push('| --- | --- |');
		midpoints.forEach((item) => {
			lines.push(`| ${msg(item.idA)} / ${msg(item.idB)} | ${formatSignDegree(item.sign, item.signlon)} |`);
		});
	}

	lines.push('');
	lines.push('[TNP星体]');
	const tnpList = result && Array.isArray(result.tnp) ? result.tnp : [];
	if (tnpList.length === 0) {
		lines.push('暂无 TNP 数据');
	} else {
		lines.push('| 星体 | 位置 |');
		lines.push('| --- | --- |');
		tnpList.forEach((item) => {
			lines.push(`| ${msg(item.id)} | ${formatSignDegree(item.sign, item.signlon)} |`);
		});
	}

	lines.push('');
	lines.push('[中点相位]');
	const aspectKeys = Object.keys(aspects || {});
	if (aspectKeys.length === 0) {
		lines.push('暂无中点相位数据');
	} else {
		lines.push('| 主体 | 中点 | 相位 | 误差 |');
		lines.push('| --- | --- | --- | --- |');
		aspectKeys.forEach((key) => {
			const arr = aspects[key] || [];
			if (arr.length === 0) {
				lines.push(`| ${msg(key)} | 无 | — | — |`);
				return;
			}
			arr.forEach((asp, k) => {
				const mid = asp.midpoint || {};
				const idA = mid.idA !== undefined ? mid.idA : asp.idA;
				const idB = mid.idB !== undefined ? mid.idB : asp.idB;
				lines.push(`| ${k === 0 ? msg(key) : '—'} | ${msg(idA)}·${msg(idB)} | ${aspectText(asp.aspect)} | ${round3(asp.delta)} |`);
			});
		});
	}

	lines.push('');
	lines.push('[90°中点盘]');
	const DIAL_IDS = new Set([
		AstroConst.SUN, AstroConst.MOON, AstroConst.MERCURY, AstroConst.VENUS, AstroConst.MARS,
		AstroConst.JUPITER, AstroConst.SATURN, AstroConst.URANUS, AstroConst.NEPTUNE, AstroConst.PLUTO,
		AstroConst.NORTH_NODE, AstroConst.SOUTH_NODE, AstroConst.ASC, AstroConst.MC,
	]);
	const innerChart = (chartObj && chartObj.chart) ? chartObj.chart : (chartObj || {});
	const dialFactors = [];
	const pushFactor = (id, lon) => { const n = Number(lon); if (id && Number.isFinite(n)) dialFactors.push({ id, fold: ((n % 90) + 90) % 90 }); };
	(innerChart.objects || []).forEach((o) => { if (DIAL_IDS.has(o.id)) pushFactor(o.id, o.lon); });
	(innerChart.angles || []).forEach((o) => { if (DIAL_IDS.has(o.id)) pushFactor(o.id, o.lon); });
	tnpList.forEach((t) => pushFactor(t.id, t.lon));
	if (dialFactors.length === 0) {
		lines.push('暂无可折叠因子');
	} else {
		lines.push('（盘基 90°；各因子折叠位相近者互成硬相位 0/90/180/270）');
		lines.push('| 因子 | 折叠位 |');
		lines.push('| --- | --- |');
		tieSort(dialFactors, (factor) => factor.fold).forEach((f) => {
			lines.push(`| ${msg(f.id)} | ${f.fold.toFixed(2)}° |`);
		});
	}

	const dialPoints = [];
	const pushPoint = (id, lon) => { const n = Number(lon); if (id && Number.isFinite(n)) dialPoints.push({ id, lon: n }); };
	(innerChart.objects || []).forEach((o) => { if (DIAL_IDS.has(o.id)) pushPoint(o.id, o.lon); });
	(innerChart.angles || []).forEach((o) => { if (DIAL_IDS.has(o.id)) pushPoint(o.id, o.lon); });
	tnpList.forEach((t) => pushPoint(t.id, t.lon));
	pushPoint(AstroConst.ARIES_POINT, 0);

	const disp = (dispIn && typeof dispIn === 'object') ? dispIn : getStoredUranianDisplay();
	const snapPersonal = personalSetForSchool(disp.school);
	const SNAP_BASE = 90;
	const SNAP_ORB = Number.isFinite(Number(disp.orb)) && Number(disp.orb) > 0 ? Number(disp.orb) : 1;
	const scanOpts = { personal: snapPersonal, uranian: SNAP_URANIAN, orbPersonal: disp.orbPersonal };

	lines.push('');
	lines.push('[行星图]');
	const pics = planetaryPictures(dialPoints, SNAP_BASE, SNAP_ORB, { ...scanOpts, limit: 40 });
	if (pics.length === 0) {
		lines.push('暂无行星图');
	} else {
		lines.push('（敏感点和差式 A+B−C=D，含个人点/TNP 优先）');
		lines.push('| 和差式 A+B−C | 落点 D | 误差 |');
		lines.push('| --- | --- | --- |');
		pics.forEach((p) => lines.push(`| ${msg(p.a)} + ${msg(p.b)} − ${msg(p.c)} | ${msg(p.d)} | ${p.sep.toFixed(2)}° |`));
	}

	lines.push('');
	lines.push('[映点]');
	const sp = spiegelContacts(dialPoints, SNAP_BASE, SNAP_ORB, scanOpts);
	if (sp.length === 0) {
		lines.push('暂无映点接触');
	} else {
		lines.push('（Spiegelpunkt 回照接触；90°盘上回照与对映折叠重合）');
		lines.push('| 映点对 | 误差 |');
		lines.push('| --- | --- |');
		sp.forEach((s) => lines.push(`| ${msg(s.a)} ⟷ ${msg(s.b)} | ${s.sep.toFixed(2)}° |`));
	}

	lines.push('');
	lines.push('[中点列表]');
	const mpl = midpointList(dialPoints, SNAP_BASE, scanOpts);
	if (mpl.length === 0) {
		lines.push('暂无中点');
	} else {
		lines.push('| 因子 | 折叠位 |');
		lines.push('| --- | --- |');
		mpl.slice(0, 120).forEach((m) => lines.push(`| ${msg(m.a)} / ${msg(m.b)} | ${m.lon.toFixed(2)}° |`));
	}

	const framesSection = buildHouseFramesSection(disp, result, dialPoints);
	if (framesSection.length) { lines.push(''); lines.push(...framesSection); }
	const declSection = buildDeclinationSection(disp, result);
	if (declSection.length) { lines.push(''); lines.push(...declSection); }
	const rectifySection = buildRectifySection(disp, params, dialPoints);
	if (rectifySection.length) { lines.push(''); lines.push(...rectifySection); }
	const coordSection = buildCoordMidpointSection(disp, result);
	if (coordSection.length) { lines.push(''); lines.push(...coordSection); }
	const formulaSection = buildFormulaSection(disp, dialPoints);
	if (formulaSection.length) { lines.push(''); lines.push(...formulaSection); }

	const hamburgLines = buildHamburgLines(disp, dialPoints, result, SNAP_ORB, extras);
	if (hamburgLines.length) {
		lines.push('');
		lines.push(hamburgLines.join('\n'));
	}

	return lines.join('\n');
}
