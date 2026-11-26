// @ts-nocheck
/**
 * 星阙 3.13 月相推运：使用同版本 astronomy-engine 和民用历日期助手；UI 与 AI 共用本模块。
 */

import {Body,MakeTime,PairLongitude} from 'astronomy-engine';
import {civilBirthLocalDate,civilDateAfterBirthDays,civilMomentDayDiff} from '../../../platform/calendar/civilBirthMoment';
import {civilJdnOfYmd} from '../../../platform/calendar/civilCalendar';
import {parseDateTimeParts} from '../../../platform/calendar/dateTimeParse';
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
// [YB] 三段补厚共享 helper(起盘信息/当前时点/方法说明;astroAiSnapshot 不回引本文件,无环)。
// namespace import + typeof 守卫:测试环境可能部分 mock astroAiSnapshot(只留 buildAstroSnapshotContent 等),
// 缺函数时回 [] 保底 → 输出与补厚前逐字节一致,不炸挂载。
import * as astroAiSnapshot from './astroAiSnapshot';

const birthHeaderLines = (c) => (typeof astroAiSnapshot.buildPredictiveBirthHeaderLines === 'function' ? astroAiSnapshot.buildPredictiveBirthHeaderLines(c) : []);
const currentMomentLines = (c, x) => (typeof astroAiSnapshot.buildCurrentMomentLines === 'function' ? astroAiSnapshot.buildCurrentMomentLines(c, x) : []);
const methodNoteLines = (k) => (typeof astroAiSnapshot.buildMethodNoteLines === 'function' ? astroAiSnapshot.buildMethodNoteLines(k) : []);

// 次限一日为一年：以本命日月差为起点，加上出生后 N 天的星历变化量。
// 出生时刻或时区无法解析时，退回平均速率并在快照标明。

export const PHASES_8 = [
	{ key: 'new', name: '朔 · 新月', en: 'New', lo: 0, hi: 45, keyword: '萌发 · 新启 · 直觉行动' },
	{ key: 'crescent', name: '娥眉月', en: 'Crescent', lo: 45, hi: 90, keyword: '挣扎立足 · 突破惯性' },
	{ key: 'first', name: '上弦月', en: 'First Quarter', lo: 90, hi: 135, keyword: '行动建构 · 危机决断' },
	{ key: 'gibbous', name: '盈凸月', en: 'Gibbous', lo: 135, hi: 180, keyword: '修炼完善 · 趋向目标' },
	{ key: 'full', name: '望 · 满月', en: 'Full', lo: 180, hi: 225, keyword: '圆满显化 · 觉察对照' },
	{ key: 'disseminating', name: '散播月', en: 'Disseminating', lo: 225, hi: 270, keyword: '传播分享 · 成果输出' },
	{ key: 'last', name: '下弦月', en: 'Last Quarter', lo: 270, hi: 315, keyword: '反省转向 · 旧序重整' },
	{ key: 'balsamic', name: '残月', en: 'Balsamic', lo: 315, hi: 360, keyword: '消融释放 · 蓄势待新' },
];

export const PROG_ELONG_RATE = 360 / 29.530588853;
const SYNODIC_YEARS = 360 / PROG_ELONG_RATE; // ≈ 29.53
const JD_J2000 = 2451545.0;
const SAMPLE_YEARS = 0.5;

export const LUNATION_DEFAULT_OPTS = { maxAge: 90 };

function norm360(v){ let n = Number(v) % 360; if(n < 0){ n += 360; } return n; }

function findObj(chartObj, id){
	const objs = (chartObj && chartObj.chart && chartObj.chart.objects) || [];
	return objs.find((x) => x.id === id) || null;
}

function validNumber(value){ return value !== undefined && value !== null && String(value).trim() !== '' && Number.isFinite(Number(value)); }

function lonOf(chartObj, id){
	const o = findObj(chartObj, id);
	if(o && validNumber(o.lon)){ return Number(o.lon); }
	if(o){
		const idx = AstroConst.LIST_SIGNS.indexOf(o.sign);
		if(idx >= 0 && validNumber(o.signlon)){ return idx * 30 + Number(o.signlon); }
	}
	return null;
}

function parseBirth(chartObj){
	return civilBirthLocalDate(chartObj);
}

// 与参考版 zoneOffsetMinutesOf 同口径：数字按小时，文本支持 ±HH[:MM] 及小数小时。
function zoneOffsetMinutesOf(zone){
	if(zone === undefined || zone === null || zone === ''){ return null; }
	if(typeof zone === 'number'){ return Number.isFinite(zone) ? Math.round(zone * 60) : null; }
	const m = /^([+-]?)(\d{1,2})(?::?(\d{2}))?$/.exec(`${zone}`.trim());
	if(!m){ const n = Number(zone); return Number.isFinite(n) ? Math.round(n * 60) : null; }
	return (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] || 0));
}

export function birthJdUtOfChart(chartObj){
	const p = chartObj?.params || {};
	const birth = `${p.birth || ''}`.trim() || `${`${p.date || ''}`.trim()} ${`${p.time || ''}`.trim()}`.trim();
	const t = birth ? parseDateTimeParts(birth) : null;
	if(!t || t.year === 0){ return null; }
	const zoneMin = zoneOffsetMinutesOf(p.zone === undefined || p.zone === null || `${p.zone}`.trim() === '' ? '+00:00' : p.zone);
	if(zoneMin === null){ return null; }
	const jdn = civilJdnOfYmd(t.year, t.month, t.day);
	if(!Number.isFinite(jdn)){ return null; }
	return jdn - 0.5 + (Number(t.hour || 0) + Number(t.minute || 0) / 60 + Number(t.second || 0) / 3600) / 24 - zoneMin / 1440;
}

function pairElongAt(jdUt){ return PairLongitude(Body.Moon, Body.Sun, MakeTime(jdUt - JD_J2000)); }
function makeProgressedElong(chartObj, natalElong){
	const t0 = birthJdUtOfChart(chartObj);
	if(t0 === null){ return null; }
	let e0;
	try{ e0 = pairElongAt(t0); }catch(e){ return null; }
	return (age) => {
		const d = norm360(pairElongAt(t0 + age) - e0);
		const k = Math.round((age * PROG_ELONG_RATE - d) / 360);
		return natalElong + d + 360 * k;
	};
}

export function computeLunationPhase(elong){
	const e = norm360(elong);
	const idx = Math.min(7, Math.floor(e / 45));
	return PHASES_8[idx];
}

export function buildLunationPhases(chartObj, opts){
	const o = { ...LUNATION_DEFAULT_OPTS, ...(opts || {}) };
	const maxAge = Number(o.maxAge) > 0 ? Number(o.maxAge) : 90;
	const sunLon = lonOf(chartObj, AstroConst.SUN);
	const moonLon = lonOf(chartObj, AstroConst.MOON);
	if(sunLon == null || moonLon == null){ return { natalElong: null, natalPhase: null, timeline: [], exact: false }; }
	const natalElong = norm360(moonLon - sunLon);
	const natalPhase = computeLunationPhase(natalElong);
	const birth = parseBirth(chartObj);
	const dateAt = (age) => (birth ? civilDateAfterBirthDays(birth, age * 365.2422) : '');
	const prog = makeProgressedElong(chartObj, natalElong);
	const elongAt = prog || ((age) => natalElong + age * PROG_ELONG_RATE);
	const timeline = [{ age: 0, date: dateAt(0), elong: natalElong, phase: natalPhase, isStart: true }];
	let nextBoundaryDeg = (Math.floor(natalElong / 45) + 1) * 45;
	let lo = 0;
	while(lo < maxAge && timeline.length <= 400){
		const hi = Math.min(maxAge, lo + SAMPLE_YEARS);
		const gHi = elongAt(hi);
		while(gHi >= nextBoundaryDeg && timeline.length <= 400){
			let a = lo; let b = hi;
			for(let i = 0; i < 48; i++){
				const m = (a + b) / 2;
				if(elongAt(m) < nextBoundaryDeg){ a = m; }else{ b = m; }
			}
			const age = (a + b) / 2;
			timeline.push({ age, date: dateAt(age), elong: nextBoundaryDeg % 360, phase: PHASES_8[(Math.floor(nextBoundaryDeg / 45)) % 8] });
			nextBoundaryDeg += 45;
		}
		lo = hi;
		if(hi >= maxAge){ break; }
	}
	return { natalElong, natalPhase, timeline, synodicYears: SYNODIC_YEARS, exact: !!prog };
}

export function progressedElongAtAge(chartObj, age){
	const sunLon = lonOf(chartObj, AstroConst.SUN);
	const moonLon = lonOf(chartObj, AstroConst.MOON);
	if(sunLon == null || moonLon == null || age == null || !Number.isFinite(Number(age))){ return null; }
	const natalElong = norm360(moonLon - sunLon);
	const prog = makeProgressedElong(chartObj, natalElong);
	return prog ? prog(Number(age)) : natalElong + Number(age) * PROG_ELONG_RATE;
}

export function phaseAtAge(chartObj, age){
	const e = progressedElongAtAge(chartObj, age);
	return e === null ? null : computeLunationPhase(e);
}

export function buildLunationPhaseSnapshotText(chartObj, opts, calculated?: ReturnType<typeof buildLunationPhases>){
	if(!chartObj){ return ''; }
	const r = calculated || buildLunationPhases(chartObj, opts);
	if(!r || !r.natalPhase){ return ''; }
	const lines = [];
	// [YB] 头部盘主生辰([起盘信息];无数据 helper 自返 [],不产空段头)。
	lines.push(...birthHeaderLines(chartObj));
	lines.push('[月相推运]');
	lines.push(r.exact
		? `本命月相=${r.natalPhase.name}（日月差 ${r.natalElong.toFixed(1)}°）。次限推运:N 岁的日月差 = 出生后第 N 天真实的月日黄经差(按星历逐日精算),一轮约 ${SYNODIC_YEARS.toFixed(1)} 年;下列起始岁数是推运日月差恰到各相边界的时刻。`
		: `本命月相=${r.natalPhase.name}（日月差 ${r.natalElong.toFixed(1)}°）。出生时刻读不出,按平均速率每年 ${PROG_ELONG_RATE.toFixed(4)}° 推(约 ${SYNODIC_YEARS.toFixed(1)} 年一轮)。`);
	lines.push('');
	lines.push('| 起始年龄 | 日期 | 月相 | 关键词 |');
	lines.push('| --- | --- | --- | --- |');
	r.timeline.forEach((t) => {
		lines.push(`| ${t.age.toFixed(2)} 岁${t.isStart ? '(本命)' : ''} | ${t.date || '-'} | ${t.phase.name} | ${t.phase.keyword} |`);
	});
	// [YB] 尾部 [当前时点]+[方法说明];定位行=当前年龄的推运月相(与组件高亮同源 phaseAtAge)。
	const extraLines = [];
	const birth = parseBirth(chartObj);
	if(birth){
		const curAge = civilMomentDayDiff(birth, new Date()) / 365.2422;
		const curElong = progressedElongAtAge(chartObj, curAge);
		const curPhase = curElong === null ? null : computeLunationPhase(curElong);
		if(curPhase){
			extraLines.push(`当前推运月相：${curPhase.name}（${curPhase.keyword};推运日月差 ${norm360(curElong).toFixed(1)}°）`);
		}
	}
	const tail = [...currentMomentLines(chartObj, extraLines), ...methodNoteLines('lunationphase')];
	if(tail.length){
		lines.push('');
		lines.push(...tail);
	}
	return lines.join('\n');
}

export default { buildLunationPhases, buildLunationPhaseSnapshotText, computeLunationPhase, phaseAtAge, progressedElongAtAge, birthJdUtOfChart, PHASES_8, LUNATION_DEFAULT_OPTS };

