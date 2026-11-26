/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：utils/dateStrSafe.js
 * 源文件 sha256：dcaeefd96aed2554e27ff2745e74d6b742aeaae8dd74bcc09ac2c3d1fe9c19be
 * 提取符号：parseDateParts, formatSignedDate, parseYearFromDateStr, toAstroYear, fromAstroYear, addDisplayYears, displayYearDiff
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs datestr
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。

export function parseDateParts(str){
	if(str === undefined || str === null){
		return null;
	}
	const s = String(str).trim().split(' ')[0].replace(/\//g, '-');
	const m = /^(-?)(\d{1,5})-(\d{1,2})-(\d{1,2})$/.exec(s);
	if(!m){
		return null;
	}
	const year = (m[1] === '-' ? -1 : 1) * parseInt(m[2], 10);
	const month = parseInt(m[3], 10);
	const day = parseInt(m[4], 10);
	if(!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31){
		return null;
	}
	return { year, month, day };
}

/** 带符号年 → 'YYYY-MM-DD'(BC 输出前导负号;不足 4 位补零,5 位原样)。 */


export function formatSignedDate(year, month, day){
	const y = Math.abs(year);
	const ys = (year < 0 ? '-' : '') + String(y).padStart(4, '0');
	return `${ys}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseYearFromDateStr(str){
	const p = parseDateParts(str);
	return p ? p.year : NaN;
}

const toAstroYear = (y)=>(y < 0 ? y + 1 : y);

const fromAstroYear = (a)=>(a <= 0 ? a - 1 : a);

export function addDisplayYears(year, n){
	const y = Number(year);
	const k = Number(n);
	if(!Number.isFinite(y) || !Number.isFinite(k)){
		return NaN;
	}
	return fromAstroYear(toAstroYear(y) + k);
}

export function displayYearDiff(a, b){
	const x = Number(a);
	const y = Number(b);
	if(!Number.isFinite(x) || !Number.isFinite(y)){
		return NaN;
	}
	return toAstroYear(y) - toAstroYear(x);
}

