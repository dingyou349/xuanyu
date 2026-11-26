// @ts-nocheck
/**
 * 星阙原版 `components/astro/AstroPersianDirected.js` 快照，日期按 3.13 民用历助手实现。
 *
 * 快照正文以本命盘和选项生成，不依赖向运盘请求；日期与年龄使用新版民用历。
 * 独立参考金标由 scripts/ai-oracle/gen-persian-v313.mjs 生成。
 */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import * as astroAiSnapshot from './astroAiSnapshot';
import moment from './momentShim';
import {civilBirthLocalDate,civilDateAfterBirthDays,civilMomentDayDiff} from '../../../platform/calendar/civilBirthMoment';
import {PERSIAN_PERIODIC_YEARS,PERSIAN_YEAR_TYPES,persianYearDays} from '../../../direction/persianSymbolicOriginal';

const birthHeaderLines = (c) => (typeof astroAiSnapshot.buildPredictiveBirthHeaderLines === 'function' ? astroAiSnapshot.buildPredictiveBirthHeaderLines(c) : []);
const currentMomentLines = (c, x) => (typeof astroAiSnapshot.buildCurrentMomentLines === 'function' ? astroAiSnapshot.buildCurrentMomentLines(c, x) : []);
const methodNoteLines = (k) => (typeof astroAiSnapshot.buildMethodNoteLines === 'function' ? astroAiSnapshot.buildMethodNoteLines(k) : []);

const RATE = { persian: 1.0, prophected: 30.0, naibod: 0.9856473, periodic: null };
export const RATE_LABEL = { persian: '波斯 1°/年', prophected: 'Prophected 30°/年', naibod: 'Naibod 59′08″/年', periodic:'周期律（每星一周期）' };
// AI 挂载「波斯向运」可调项默认（=组件初始 state / 无头默认：波斯速率 + 顺向）。不调任何项 → 输出逐字不变。
const PERSIAN_DEFAULT_OPTS = { rateKey: 'persian', direction: 'direct' };
const MOVERS = [AstroConst.SUN, AstroConst.MOON, AstroConst.MERCURY, AstroConst.VENUS, AstroConst.MARS, AstroConst.JUPITER, AstroConst.SATURN];
const ASPECTS = [0, 60, 90, 120, 180];

function norm360(v){ let n = Number(v) % 360; if(n < 0){ n += 360; } return n; }

function lonOf(obj){
	if(!obj){ return null; }
	if(obj.lon !== undefined && obj.lon !== null){ return Number(obj.lon); }
	const i = AstroConst.LIST_SIGNS.indexOf(obj.sign);
	if(i >= 0 && obj.signlon !== undefined && obj.signlon !== null){ return i * 30 + Number(obj.signlon); }
	return null;
}

// 应期 hit-list（纯前端算术）：direct: directed_lon=natalLon+age*rate；converse: -age*rate（反向）。
export function buildPersianHits(chartObj, rateKey, maxAge, direction, persianYear){
	const chart = (chartObj && chartObj.chart) ? chartObj.chart : {};
	const objects = Array.isArray(chart.objects) ? chart.objects : [];
	const periodic = rateKey === 'periodic';
	const baseRate = RATE[rateKey] || 1.0;
	const yearDays = persianYearDays(persianYear);
	const cap = maxAge || 90;
	const converse = direction === 'converse';
	const byId = {};
	objects.forEach((o) => { const l = lonOf(o); if(l !== null){ byId[o.id] = l; } });
	const targets = [];
	Object.keys(byId).forEach((id) => targets.push({ id, lon: byId[id] }));
	(Array.isArray(chart.houses) ? chart.houses : []).forEach((h, i) => {
		const l = lonOf(h); if(l !== null){ targets.push({ id: `${i + 1}宫头`, lon: l }); }
	});
	const birth = civilBirthLocalDate(chartObj);
	const hits = [];
	(periodic ? [...MOVERS,AstroConst.URANUS,AstroConst.NEPTUNE,AstroConst.PLUTO] : MOVERS).forEach((p) => {
		const pl = byId[p];
		if(pl === undefined){ return; }
		const rate = periodic ? 360 / PERSIAN_PERIODIC_YEARS[p] : baseRate;
		targets.forEach((t) => {
			if(t.id === p){ return; }
			ASPECTS.forEach((a) => {
				[1, -1].forEach((s) => {
					if((a === 0 || a === 180) && s === -1){ return; }
					const target = norm360(t.lon + s * a);
					const arc = converse ? norm360(pl - target) : norm360(target - pl);
					// [Q-168/T-102] 速率 >1°/年(Prophected 30°/年)时一生可绕黄道多周:按 arc+360k 逐周取应期至 cap(此前 norm360 恒 <360° → 只列 0–12 岁)
					for(let k = 0; k < 400; k++){
						const age = (arc + 360 * k) / rate;
						if(age > cap){ break; }
						if(age > 0){
							const date = birth ? civilDateAfterBirthDays(birth, age * yearDays) : '';
							hits.push({ age: Math.round(age * 100) / 100, promittor: p, aspect: a, significator: t.id, date });
						}
						if(rate <= 1.0){ break; }
					}
				});
			});
		});
	});
	hits.sort((x, y) => x.age - y.age);
	return hits;
}

// opts（AI 挂载「每技法设置」）：rateKey(波斯/Prophected/Naibod) + direction(direct/converse)。
// 缺省/坏值经 PERSIAN_DEFAULT_OPTS 回退 → 与现状逐字一致(守「默认即现状」)。
export function buildPersianDirectedSnapshotText(chartObj, opts){
	if(!chartObj){ return ''; }
	// Older local charts can store the era separately, or have date/time but no
	// combined birth string. The reference chart presents a signed birth to
	// both its header and its age/hit calculations.
	const p = chartObj.params || {};
	const rawBirth = `${p.birth || (p.date && p.time ? `${p.date}`.replace(/\//g, '-') + ` ${p.time}` : '')}`.trim();
	const era = p.ad ?? p.options?.ad;
	const birth = rawBirth && !rawBirth.startsWith('-') && Number(era) < 0 ? `-${rawBirth.replace(/^\+/, '')}` : rawBirth;
	if(birth && birth !== p.birth){ chartObj = {...chartObj, params:{...p, birth}}; }
	const o = { ...PERSIAN_DEFAULT_OPTS, ...(opts && typeof opts === 'object' ? opts : {}) };
	const rateKey = RATE[o.rateKey] !== undefined ? o.rateKey : 'persian';
	const direction = o.direction === 'converse' ? 'converse' : 'direct';
	const maxYears = (Number(o.maxYears) > 0 ? Number(o.maxYears) : 90);
	const persianYear = Object.hasOwn(PERSIAN_YEAR_TYPES,o.persianYear) ? o.persianYear : 'solar';
	const hits = buildPersianHits(chartObj, rateKey, maxYears, direction, persianYear);
	if(!hits.length){ return ''; }
	const sym = (id) => (AstroText.AstroTxtMsg[id] || `${id}`);
	const asp = (deg) => (AstroText.AstroTxtMsg['Asp' + deg] || `${deg}°`);
	const lines = [];
	// [YB] 头部盘主生辰([起盘信息];无数据 helper 自返 [],不产空段头)。
	lines.push(...birthHeaderLines(chartObj));
	lines.push('[波斯向运（Persian Directed）]');
	// [Q-168/T-102] 速率/方向按所选写(此前写死 1°/年、每年 +1°)
	if(rateKey === 'periodic'){
		lines.push(`周期律：十星各按自身周期${direction === 'converse' ? '逆向(Converse)' : '顺向'}推进(月 4、金 8、水 10、木 12、火 15、日 19、土 30、天 84、海 165、冥 248 年一周),交点与阿拉伯点不向运,本命宫头不动；下表为向运星触及本命的应期。`);
	}else{
		lines.push(`黄经象征向运(${RATE_LABEL[rateKey] || rateKey})：所有行星/点按此速率${direction === 'converse' ? '逆向(Converse)' : '顺向'}推进,本命宫头不动；下表为向运星触及本命的应期。`);
	}
	if(persianYear !== 'solar') lines.push(`年长：${PERSIAN_YEAR_TYPES[persianYear].label}`);
	lines.push('');
	lines.push('| 年龄 | 日期 | 向运星 | 相位 | 本命对象 |');
	lines.push('| --- | --- | --- | --- | --- |');
	hits.slice(0, Math.max(200, maxYears * 4)).forEach((h) => {
		lines.push(`| ${h.age} | ${h.date || '-'} | ${sym(h.promittor)} | ${asp(h.aspect)} | ${sym(h.significator)} |`);
	});
	// 当前向运年龄:组件传入的推运时间优先(与页面「当前推运 X 岁」同口径 directedAgeYears);
	// 无头挂载(opts 无 datetime)按导出时刻距出生推算。无生时 → null,不聚焦(同 UI)。
	const birthStr = (chartObj && chartObj.params) ? chartObj.params.birth : '';
	const dtRaw = o.datetime;
	const dtStr = (dtRaw && dtRaw.format) ? dtRaw.format('YYYY-MM-DD HH:mm:ss') : (dtRaw ? `${dtRaw}` : '');
	const yearDays=persianYearDays(persianYear);
	let currentAge = dtStr ? directedAgeYears(birthStr, dtStr,yearDays) : null;
	let ageBasis = `按推运时间 ${dtStr}`;
	if(currentAge === null){
		currentAge = directedAgeYears(birthStr, moment().format('YYYY-MM-DD HH:mm:ss'),yearDays);
		ageBasis = '按导出时刻';
	}
	// bug 修:UI「邻近应期（距今最近）」表此前未导出 → 复用 selectNearbyPersianHits(同 UI limit 12),
	// 行格式同主表,并入本段尾 ◆ 子块。
	const nearHits = selectNearbyPersianHits(hits, currentAge, 12);
	if(nearHits.length){
		lines.push('');
		lines.push('◆ 近期命中（距今最近）');
		lines.push('| 年龄 | 日期 | 向运星 | 相位 | 本命对象 |');
		lines.push('| --- | --- | --- | --- | --- |');
		nearHits.forEach((h) => {
			lines.push(`| ${h.age} | ${h.date || '-'} | ${sym(h.promittor)} | ${asp(h.aspect)} | ${sym(h.significator)} |`);
		});
	}
	// [YB] 尾部 [当前时点]+[方法说明];定位行=当前向运年龄(directedAgeYears 推出)。
	const extraLines = [];
	if(currentAge !== null && Number.isFinite(currentAge)){
		extraLines.push(`当前向运年龄：${Math.round(currentAge * 100) / 100} 岁（${ageBasis}）`);
	}
	const tail = [...currentMomentLines(chartObj, extraLines), ...methodNoteLines('persiandirected')];
	if(tail.length){
		lines.push('');
		lines.push(...tail);
	}
	return lines.join('\n');
}

// 当前推运年龄（向运盘时刻相对出生的年数）。与 buildPersianHits 的 hit.age 同单位(年)，
// 黄经象征向运下「推运时间」对应的弹性年龄即 (datetime − birth)，对所有速率/顺逆都成立。
// birthStr/datetimeStr 任一无效返回 null（守「无生时不强标年龄」）。
export function directedAgeYears(birthStr, datetimeStr,yearDays=365.2421904){
	if(!birthStr || !datetimeStr){ return null; }
	const b = civilBirthLocalDate({params:{birth:birthStr}});
	const d = civilBirthLocalDate({params:{birth:datetimeStr}});
	if(!b || !d){ return null; }
	return civilMomentDayDiff(b,d) / yearDays;
}

// 距当前推运时刻最近的应期：先按 |age−currentAge| 取最近 limit 条，再按 age 重排为时间线，
// 每条加 fromNow=age−currentAge（负=已过、正=将来）。currentAge 非有限数 → []（无生时即不聚焦）。
export function selectNearbyPersianHits(hits, currentAge, limit = 12){
	// 显式挡 null/undefined/''：Number(null)===0 会被误当「年龄 0」→ 无生时仍聚焦(错)。
	if(currentAge === null || currentAge === undefined || currentAge === '' || !Array.isArray(hits) || !hits.length){ return []; }
	const ca = Number(currentAge);
	if(!Number.isFinite(ca)){ return []; }
	const withNow = hits.map((h) => ({ ...h, fromNow: Math.round((h.age - ca) * 100) / 100 }));
	withNow.sort((a, b) => Math.abs(a.age - ca) - Math.abs(b.age - ca));
	const near = withNow.slice(0, limit);
	near.sort((a, b) => a.age - b.age);
	return near;
}

