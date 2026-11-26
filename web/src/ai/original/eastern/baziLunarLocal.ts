/**
 * 东方命理/数术族 AI 快照构建器 · 逐字提取自星阙原版（task-16）
 *
 * 来源（相对 astrostudyui/src）：utils/baziLunarLocal.js
 * 源文件 sha256：4dab08d885efc3ae1db599080144586e72469328c1d564a058d3b55e025d71b6
 * 提取符号：GANS, ZHIS, CHANG_SHENG_SEQ, SHUITU_EARTH_OFFSET, YIN_YANG_PAIR, changShengOf, getSelfZuo, parseGeoDegrees, isSouthLatitude
 * 生成命令：node scripts/ai-oracle/extract-eastern-snapshots.mjs bazilunar
 *
 * 严禁造假：本文件只做「原版文本排版」的机械移植，不新造字段、不补默认值。
 * 输入必须是本仓真实计算结果（result 与后端/原生结果同构）；无结果时由调用方不保存快照。
 */
// @ts-nocheck —— 提取自原版 JS（保留原缩进与宽松比较），不引入类型噪声。
/*
 * UNRESOLVED：以下标识符来自原版跨模块导入，需在 web/src/ai/original/eastern/index.ts
 * 注入等价实现（本仓同构 helper），或证明该分支在本仓不可达后裁剪：
 *   - LunarUtil ← lunar-javascript
 */

import { LunarUtil } from "lunar-javascript";

const GANS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];

const ZHIS = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

const CHANG_SHENG_SEQ = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];

const SHUITU_EARTH_OFFSET = 4;

const YIN_YANG_PAIR = { 乙: '甲', 丁: '丙', 己: '戊', 辛: '庚', 癸: '壬' };

export function changShengOf(gan, zhi, phaseType){
	if(!gan || !zhi){ return ''; }
	const bv = ZHIS.indexOf(zhi);
	if(bv < 0){ return ''; }
	const pt = Number(phaseType);
	if(pt === 0 || pt === 1){
		const base = YIN_YANG_PAIR[gan] || gan;
		let off = LunarUtil.CHANG_SHENG_OFFSET && LunarUtil.CHANG_SHENG_OFFSET[base];
		if(off === undefined){ return ''; }
		if(pt === 1 && base === '戊'){ off = SHUITU_EARTH_OFFSET; }
		return CHANG_SHENG_SEQ[((off + bv) % 12 + 12) % 12] || '';
	}
	// 档2/缺参:阳顺阴逆(= lunar 原式,byte-perfect)
	const sv = GANS.indexOf(gan) + 1;
	const off = LunarUtil.CHANG_SHENG_OFFSET && LunarUtil.CHANG_SHENG_OFFSET[gan];
	if(sv < 1 || off === undefined){ return ''; }
	let i = off + (((sv - 1) % 2 === 0) ? bv : -bv);
	i = ((i % 12) + 12) % 12;
	return (LunarUtil.CHANG_SHENG && LunarUtil.CHANG_SHENG[i]) || '';
}

export function getSelfZuo(gan, zhi, phaseType){
	if(phaseType === undefined || phaseType === null){
		return changShengOf(gan, zhi, 2);
	}
	return changShengOf(gan, zhi, phaseType);
}

function parseGeoDegrees(value, limit){
	if(value === undefined || value === null || value === ''){
		return null;
	}
	if(typeof value === 'number'){
		return Math.abs(value) <= limit ? value : null;
	}
	const text = `${value}`.trim().toLowerCase();
	const compass = text.match(/^(\d+(?:\.\d+)?)([ewns])(?:(\d+(?:\.\d+)?))?$/);
	if(compass){
		const deg = Number(compass[1]);
		const min = Number(compass[3] || 0);
		if(!Number.isFinite(deg) || !Number.isFinite(min)){
			return null;
		}
		const sign = compass[2] === 'w' || compass[2] === 's' ? -1 : 1;
		const result = sign * (deg + min / 60);
		return Math.abs(result) <= limit ? result : null;
	}
	const n = Number(text);
	return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

export function isSouthLatitude(params){
	const v = parseGeoDegrees(params && params.lat, 90);
	if(Number.isFinite(v)){ return v < 0; }
	const g = parseGeoDegrees(params && params.gpsLat, 90);
	return Number.isFinite(g) && g < 0;
}

