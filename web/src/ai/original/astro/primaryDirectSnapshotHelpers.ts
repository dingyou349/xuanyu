// @ts-nocheck
/**
 * primaryDirectSnapshot 的纯格式化与过滤辅助函数（拆自原版 AstroDirectMain.js [85..290] 与 AstroHelper.js [34..69]）。
 */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { appendPlanetHouseInfoById } from './planetHouseInfo';
import { getPdMethodLabel, getPdTimeKeyLabel } from './primaryDirectionSync';
import { parsePrimaryStarPoint } from '../../../direction/primaryStarPoint';

const AI_EXPORT_PLANET_INFO = {
	showHouse: 1,
	showRuler: 1,
};

const CORE_PD_SUPPORTED_BASE_IDS = new Set([
	AstroConst.SUN,
	AstroConst.MOON,
	AstroConst.MERCURY,
	AstroConst.VENUS,
	AstroConst.MARS,
	AstroConst.JUPITER,
	AstroConst.SATURN,
	AstroConst.URANUS,
	AstroConst.NEPTUNE,
	AstroConst.PLUTO,
	AstroConst.NORTH_NODE,
	AstroConst.PARS_FORTUNA,
	AstroConst.ASC,
	AstroConst.MC,
	AstroConst.VERTEX,
]);

export function splitDegree(degree) {
	let res = [];
	let degstr = degree + '';
	degstr = degstr.toLowerCase();
	let parts = degstr.split('e');
	let deg = parseFloat(degree + '');
	res[0] = parseInt(degree + '');
	let neg = false;
	if (deg < 0) {
		neg = true;
		deg = Math.abs(deg);
		res[0] = Math.abs(res[0]);
	}
	if (parts.length === 2 && parseInt(parts[1]) < 0) {
		res[0] = 0;
		deg = 0;
	}
	let minute = (deg - res[0]) * 60;
	res[1] = parseInt(Math.floor(minute) + '');
	let sec = (minute - res[1]) * 60;
	res[2] = parseInt(Math.round(sec) + '');
	if (res[2] === 60) {
		res[1] = res[1] + 1;
		res[2] = 0;
	}
	if (res[1] === 60) {
		res[0] = res[0] + 1;
		res[1] = 0;
	}
	if (neg) {
		res[0] = 0 - res[0];
		res[3] = ['-'];
	}
	return res;
}

export function msg(id) {
	if (id === undefined || id === null) return '';
	if (AstroText.AstroTxtMsg[id]) return AstroText.AstroTxtMsg[id];
	if (AstroText.AstroMsg[id]) return `${AstroText.AstroMsg[id]}`;
	return `${id}`;
}

export function msgWithHouse(chartObj, id) {
	return appendPlanetHouseInfoById(msg(id), chartObj, id, AI_EXPORT_PLANET_INFO);
}

export function degreeText(value, pdMethod) {
	if (pdMethod === 'horosa_legacy') {
		const deg = splitDegree(value);
		return `${deg[0]}度${deg[1]}分`;
	}
	const num = Number(value);
	if (Number.isNaN(num)) return `${value || ''}`.trim();
	const neg = num < 0 ? '-' : '';
	const abs = Math.abs(num);
	const d = Math.floor(abs);
	let m = Math.floor((abs - d) * 60);
	if (m >= 60) m = 0;
	return `${neg}${d}度${m}分`;
}

export function primaryDirectionMethodText(val) {
	return getPdMethodLabel(val);
}

export function primaryDirectionTimeKeyText(val) {
	return getPdTimeKeyLabel(val);
}

function extDirectionBaseText(base) {
	const b = `${base || ''}`;
	const mc = /^Cusp(\d+)$/.exec(b);
	if (mc) return `第${mc[1]}宫头`;
	if (b === 'Syzygy') return '产前朔望';
	if (b === 'Spirit') return '精神点';
	return null;
}

export function directionObjText(text, chartObj) {
	if (!text) return '';
	const parts = `${text}`.split('_');
	if (parts.length < 2) return `${text}`;
	const bodyText = (b) => extDirectionBaseText(b) || msgWithHouse(chartObj, b);
	const star = parsePrimaryStarPoint(text);
	if (star) {
		const name = msgWithHouse(chartObj, star.name) || star.name;
		const suffix = star.degree ? `的${star.degree}度${star.head === 'D' ? '右' : star.head === 'S' ? '左' : ''}相位处` : '';
		return `恒星 ${name}${suffix}`;
	}
	if (parts[0] === 'T') return `${msgWithHouse(chartObj, parts[2])}的${msgWithHouse(chartObj, parts[1])}界`;
	if (parts[0] === 'A') return `${bodyText(parts[1])}的映点`;
	if (parts[0] === 'C') return `${bodyText(parts[1])}的反映点`;
	if (parts[0] === 'D') return `${bodyText(parts[1])}的${parts[2]}度右相位处`;
	if (parts[0] === 'S') return `${bodyText(parts[1])}的${parts[2]}度左相位处`;
	if (parts[0] === 'N') {
		if (parts[2] && parts[2] !== '0') return `${bodyText(parts[1])}的${parts[2]}度相位处`;
		return `${bodyText(parts[1])}`;
	}
	if (parts[0] === 'PD') return `${bodyText(parts[1])}的赤纬平行点`;
	if (parts[0] === 'PC') return `${bodyText(parts[1])}的反平行点`;
	if (parts[0] === 'MP' || parts[0] === 'RP') {
		const axis = { '0': 'MC', '90': 'ASC', '180': 'IC', '270': 'DSC' }[parts[2]] || parts[2];
		return `${bodyText(parts[1])}的${parts[0] === 'MP' ? '世界平行' : '急动平行'}·${axis}`;
	}
	if (parts[0] === 'LT') return `${`${parts[1]}`.replace(/^Pars /, '')}点`;
	if (parts[0] === 'HC') {
		const mh = /^Cusp(\d+)$/.exec(`${parts[1] || ''}`);
		return `第${mh ? mh[1] : parts[1]}宫头`;
	}
	return `${text}`;
}

export function isBoundDirectionRow(pd) {
	if (!pd || !pd.length) return false;
	const promittor = pd[1] ? `${pd[1]}` : '';
	const significator = pd[2] ? `${pd[2]}` : '';
	return promittor.indexOf('T_') === 0 || significator.indexOf('T_') === 0;
}

function baseDirectionObjectId(text) {
	const parts = `${text || ''}`.split('_');
	if (parts.length < 3) {
		if (parts.length === 2 && (parts[0] === 'A' || parts[0] === 'C')) return parts[1];
		return `${text || ''}`.trim();
	}
	if (parts[0] === 'T') return `${parts[1] || ''}`.trim();
	return parts.slice(1, parts.length - 1).join('_').trim();
}

export function isCoreUnsupportedDirectionRow(pd) {
	if (!pd || !pd.length) return false;
	if (isBoundDirectionRow(pd)) return true;
	const promBase = baseDirectionObjectId(pd[1]);
	const sigBase = baseDirectionObjectId(pd[2]);
	return !CORE_PD_SUPPORTED_BASE_IDS.has(promBase) || !CORE_PD_SUPPORTED_BASE_IDS.has(sigBase);
}

export function appendBirthAndChartInfo(lines, chartObj) {
	const obj = chartObj || {};
	const params = obj.params || {};
	const chart = obj.chart || {};
	lines.push('[出生时间]');
	if (params.birth) {
		lines.push(`出生时间：${params.birth}${chart.dayofweek ? ` ${chart.dayofweek}` : ''}`);
	} else {
		lines.push('出生时间：无');
	}
	if (chart.nongli && chart.nongli.birth) {
		lines.push(`真太阳时：${chart.nongli.birth}`);
	}

	lines.push('');
	lines.push('[星盘信息]');
	if (params.lon || params.lat) {
		lines.push(`经纬度：${params.lon || ''} ${params.lat || ''}`.trim());
	}
	if (params.zone !== undefined && params.zone !== null) {
		lines.push(`时区：${params.zone}`);
	}
	const zodiacalRaw = chart.zodiacal || AstroConst.ZODIACAL[`${params.zodiacal}`];
	const zodiacal = zodiacalRaw === AstroConst.SIDEREAL ? (AstroText.AstroTxtMsg[AstroConst.SIDEREAL] || zodiacalRaw) : zodiacalRaw;
	if (zodiacal) lines.push(`黄道：${zodiacal}`);
	const hsys = AstroConst.HouseSys[`${params.hsys}`] || chart.hsys;
	if (hsys) lines.push(`宫制：${hsys}`);
	if (chart.isDiurnal !== undefined && chart.isDiurnal !== null) {
		lines.push(`盘型：${chart.isDiurnal ? '日生盘' : '夜生盘'}`);
	}
}
