// @ts-nocheck
/**
 * 德国中点/汉堡学派快照的子分节构造器（拆自 germanySnapshot.ts）。
 */
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import * as AstroText from '../../../renderers/astroClassical/astroText';
import { dialBaseLabel } from './UranianDialStyle';
import { dialBaseDegText } from '../../../renderers/germany/uranian/dialStyle';
import { SCHOOL_OPTIONS } from './UranianSchools';
import { medicalMeaning, factorLabel } from '../../../renderers/astroClassical/uranianMeanings';
import { tnpReferenceList, TNP_CALIBRE_NOTE, TNP_GROUP_LABEL } from './uranianTnpReference';
import { solarArcDirections, SA_RATE, planetHouse, rectificationHits } from '../../../platform/relative/uranianDial';
import { solveFormula, formulaHitText } from '../../../renderers/germany/uranian/uranianFormula';
import { civilBirthLocalDate } from '../../../platform/calendar/civilBirthMoment';
import moment from './momentShim';

function momentOfCivilDateTimeStr(text) { return moment(civilBirthLocalDate({ params: { birth: text } }) ?? NaN); }

export function msg(id) {
	if (id === undefined || id === null) return '';
	if (AstroText.AstroTxtMsg[id]) return AstroText.AstroTxtMsg[id];
	if (AstroText.AstroMsg[id]) return `${AstroText.AstroMsg[id]}`;
	return `${id}`;
}

const SA_KEY_LABEL = { naibod: '均日弧(0°59′08″/年)', oneDeg: '1°/年', cardan: '59′12″(0°59′12″/年)' };

export function buildHamburgLines(disp, dialPoints, result, snapOrb, extras) {
	const out = [];
	if (!disp) return out;
	const synLen = Array.isArray(disp.synastryPeople) ? disp.synastryPeople.length : 0;
	const showHamburg = disp.school !== 'classic' || disp.showDiffList || disp.crossPointer || synLen > 0
		|| disp.showAntiscia || disp.showMidpointList || disp.showPlanetPicture || disp.showSumPoints || disp.showArcOpenings
		|| disp.showComposite || disp.showDavison || disp.strictFactors || disp.extendedAxes || disp.showEastPoint || disp.showVertex;
	if (!showHamburg) return out;
	const orb = Number.isFinite(Number(snapOrb)) && Number(snapOrb) > 0 ? Number(snapOrb) : 1;
	const pts = Array.isArray(dialPoints) ? dialPoints : [];
	out.push('[汉堡学派要素]');

	const schoolOpt = (SCHOOL_OPTIONS || []).find((o) => o.value === disp.school);
	if (schoolOpt) out.push(`流派：${schoolOpt.label}`);

	const calibres = [];
	if (disp.strictFactors) calibres.push('严格因子集(剔黑月/紫气)');
	if (disp.extendedAxes) calibres.push('扩展映点轴(15°固定星座;仅360°盘有别)');
	if (disp.showEastPoint) calibres.push('东点入点集');
	if (disp.showVertex) calibres.push('宿命点入点集');
	if (disp.saKey && disp.saKey !== 'naibod') calibres.push(`太阳弧速率:${SA_KEY_LABEL[disp.saKey] || disp.saKey}`);
	if (calibres.length) out.push(`口径：${calibres.join('；')}`);

	const frames = result && result.houseFrames && result.houseFrames.frames ? result.houseFrames.frames : null;
	const sunFrame = frames ? frames.sun : null;
	if (sunFrame && sunFrame.placements) {
		const pl = sunFrame.placements;
		const hps = [AstroConst.SUN, AstroConst.MOON, AstroConst.ASC, AstroConst.MC]
			.filter((id) => pl[id])
			.map((id) => `${msg(id)}→${pl[id]}宫`);
		if (hps.length) out.push(`六宫框(太阳局)：${hps.join('、')}`);
	}

	if (disp.showDiffList) {
		const targetAge = Number.isFinite(Number(disp.diffTargetAge)) ? Number(disp.diffTargetAge) : 30;
		const saKey = SA_RATE[disp.saKey] ? disp.saKey : 'naibod';
		const dialBase = Number(disp.dialBase) > 0 ? Number(disp.dialBase) : 90;
		const diffs = solarArcDirections(pts, dialBase, { saKey, targetAge, win: 1, maxAge: 90 });
		if (diffs && diffs.length) {
			out.push(`差值表(太阳弧到期${saKey !== 'naibod' ? `·${SA_KEY_LABEL[saKey]}` : ''}${dialBase !== 90 ? `·${dialBaseDegText(dialBase)}盘` : ''}，目标年龄${targetAge}岁)：`);
			const distinct = new Set();
			const nodes = [AstroConst.NORTH_NODE, AstroConst.SOUTH_NODE];
			for (const row of [...diffs.filter(d => d.due), ...diffs.filter(d => !d.due)]) {
				if (nodes.includes(row.a) && nodes.includes(row.b)) continue;
				const due = row.due ? ' ★到期' : '';
				distinct.add(`  ${factorLabel(row.a)}∠${factorLabel(row.b)} 弧${Number(row.arc).toFixed(2)}° → ${Number(row.age).toFixed(1)}岁${due}`);
				if (distinct.size === 8) break;
			}
			out.push(...distinct);
		}
	}

	const foldOf = (id) => {
		const p = pts.find((x) => x && x.id === id);
		return p && Number.isFinite(Number(p.lon)) ? ((Number(p.lon) % 90) + 90) % 90 : null;
	};
	const dialDist = (x, y) => { const dd = Math.abs(x - y) % 90; return Math.min(dd, 90 - dd); };
	const MED_PAIRS = [
		[AstroConst.SUN, AstroConst.MARS],
		[AstroConst.VENUS, AstroConst.JUPITER],
		[AstroConst.MERCURY, AstroConst.SATURN],
		[AstroConst.MOON, AstroConst.NEPTUNE],
	];
	const medHits = [];
	MED_PAIRS.forEach(([a, b]) => {
		const fa = foldOf(a);
		const fb = foldOf(b);
		if (fa === null || fb === null) return;
		let mid = (fa + fb) / 2;
		if (Math.abs(fa - fb) > 45) mid = (mid + 45) % 90;
		const hit = pts.some((p) => {
			if (!p || p.id === a || p.id === b || !Number.isFinite(Number(p.lon))) return false;
			const fp = ((Number(p.lon) % 90) + 90) % 90;
			return dialDist(fp, mid) <= orb;
		});
		if (hit) {
			const m = medicalMeaning(a, b);
			if (m) medHits.push(`${factorLabel(a)}/${factorLabel(b)}=${m.temperament}`);
		}
	});
	if (medHits.length) {
		out.push(`医学四液中点(本盘激活)：${medHits.join('；')}`);
		out.push('（仅为体质倾向参考，不替代医疗诊断）');
	}

	const cpts = extras && Array.isArray(extras.compositePts) ? extras.compositePts : null;
	if (disp.showComposite && cpts && cpts.length) {
		out.push('[组合盘]');
		out.push(`与「${extras.partnerLabel || '叠盘对象'}」逐因子取近中点(关系本身之盘);点位如下：`);
		cpts.slice(0, 24).forEach((pt) => {
			out.push(`  ${msg(pt.id)}：${Number(pt.lon).toFixed(2)}°`);
		});
	}

	const dav = result && result.davison && typeof result.davison === 'object' ? result.davison : null;
	if (disp.showDavison && dav && Array.isArray(dav.points) && dav.points.length) {
		out.push('[戴维森盘]');
		out.push(`时空中点真实起盘：UT ${dav.utc || '—'} · 纬 ${Number(dav.lat).toFixed(3)}° · 经 ${Number(dav.lon).toFixed(3)}°`);
		dav.points.slice(0, 24).forEach((pt) => {
			out.push(`  ${msg(pt.id)}：${Number(pt.lon).toFixed(2)}°${Number(pt.lonspeed) < 0 ? '（逆）' : ''}`);
		});
		if (dav.angles) {
			Object.keys(dav.angles).forEach((aid) => out.push(`  ${msg(aid)}：${Number(dav.angles[aid]).toFixed(2)}°`));
		}
	}

	if (disp.showTnp !== false && disp.school !== 'cosmo') {
		out.push('[虚星参考]');
		out.push(TNP_CALIBRE_NOTE);
		tnpReferenceList().forEach((r) => {
			const pc = r.periodC != null ? `/丙${r.periodC}` : '';
			out.push(`  ${r.label}(${TNP_GROUP_LABEL[r.group]})：周期 甲${r.periodA}/乙${r.periodB}${pc} 年 · ${r.au}AU · ${r.keyword}`);
		});
	}

	return out;
}

export function buildDeclinationSection(disp, result) {
	const out = [];
	if (!disp || disp.showDeclination === false) return out;
	const decl = result && result.declination && typeof result.declination === 'object' ? result.declination : null;
	if (!decl) return out;
	const par = Array.isArray(decl.parallel) ? decl.parallel : [];
	const cp = Array.isArray(decl.contraParallel) ? decl.contraParallel : [];
	const deg = (v) => (Number.isFinite(Number(v)) ? `${Number(v) >= 0 ? '+' : ''}${Number(v).toFixed(2)}°` : '—');
	out.push('[赤纬接触]');
	out.push('（平行≈合：两点赤纬同号、相差在容许度内；反平行≈冲：异号、绝对值相差在容许度内；行星与虚星入算，四轴不入算）');
	if (!par.length && !cp.length) {
		out.push('容许度内暂无平行 / 反平行');
		return out;
	}
	out.push('| 接触 | 点对 | 赤纬 | 差 |');
	out.push('| --- | --- | --- | --- |');
	par.forEach((p) => out.push(`| 平行 | ${msg(p.a)} ∥ ${msg(p.b)} | ${deg(p.decA)} / ${deg(p.decB)} | ${Number.isFinite(Number(p.delta)) ? Number(p.delta).toFixed(2) : '—'}° |`));
	cp.forEach((p) => out.push(`| 反平行 | ${msg(p.a)} ⥮ ${msg(p.b)} | ${deg(p.decA)} / ${deg(p.decB)} | ${Number.isFinite(Number(p.delta)) ? Number(p.delta).toFixed(2) : '—'}° |`));
	return out;
}

const HF_FRAMES = [
	['meridian', '子午局'], ['ascendant', '上升局'], ['sun', '太阳局'], ['moon', '月亮局'], ['node', '交点局'], ['earth', '地球局'],
];

export function buildHouseFramesSection(disp, result, dialPoints) {
	const out = [];
	if (!disp || disp.showHouseFrames === false) return out;
	const frames = result && result.houseFrames && result.houseFrames.frames ? result.houseFrames.frames : null;
	if (!frames) return out;
	const keys = HF_FRAMES.filter(([k]) => frames[k] && (frames[k].placements || Array.isArray(frames[k].cusps)));
	if (!keys.length) return out;
	const pts = Array.isArray(dialPoints) ? dialPoints : [];
	if (!pts.length) return out;
	const houseOf = (f, pt) => {
		const pl = f.placements || null;
		if (pl && pl[pt.id]) return `${pl[pt.id]}`;
		if (Array.isArray(f.cusps) && f.cusps.length === 12) return `${planetHouse(pt.lon, f.cusps)}`;
		return '—';
	};
	out.push('[六宫框落宫]');
	out.push('（子午局=东点 1 宫头·天顶 10 宫头赤道分宫；上升/太阳/月亮/交点/地球局=等宫；太阳局太阳落 4 宫、月亮局太阴落 10 宫、地球局 1 宫头恒 180°）');
	out.push(`| 点 | ${keys.map(([, l]) => l).join(' | ')} |`);
	out.push(`| --- | ${keys.map(() => '---').join(' | ')} |`);
	pts.forEach((pt) => {
		out.push(`| ${msg(pt.id)} | ${keys.map(([k]) => houseOf(frames[k], pt)).join(' | ')} |`);
	});
	return out;
}

const RECTIFY_TYPE_CN = { marriage: '婚姻', children: '生育', career: '事业', move: '迁居', loss: '丧亲', accident: '意外', other: '其他' };

export function buildCoordMidpointSection(disp, result) {
	const coord = disp && (disp.mpCoord === 'ra' || disp.mpCoord === 'decl') ? disp.mpCoord : null;
	const cm = result && result.coordMidpoints ? result.coordMidpoints : null;
	if (!coord || !cm || cm.coord !== coord) return [];
	const unit = coord === 'ra' ? '赤经' : '赤纬';
	const out = ['[中点坐标]', `坐标：${unit}(${coord === 'ra' ? '赤经近轴中点,合 / 刑 / 冲' : '两点赤纬平均,平行 / 反平行'})`];
	const asp = (a) => (a === 'parallel' ? '平行' : (a === 'contraParallel' ? '反平行' : `${a}°`));
	const rows = Array.isArray(cm.contacts) ? cm.contacts : [];
	if (!rows.length) {
		out.push(`容许度内没有星体落在${unit}中点上`);
		return out;
	}
	rows.slice(0, 80).forEach((c) => out.push(`${msg(c.id)} ${asp(c.aspect)} ${msg(c.idA)}/${msg(c.idB)} · 差 ${Number(c.delta).toFixed(2)}°`));
	return out;
}

export function buildFormulaSection(disp, dialPoints) {
	const formula = disp && typeof disp.formula === 'string' ? disp.formula.trim() : '';
	if (!formula) return [];
	const pts = Array.isArray(dialPoints) ? dialPoints : [];
	const base = Number(disp.dialBase) > 0 ? Number(disp.dialBase) : 90;
	const orb = Number.isFinite(Number(disp.orb)) && Number(disp.orb) > 0 ? Number(disp.orb) : 1;
	const focus = disp.focusFactor && pts.some((p) => p.id === disp.focusFactor) ? disp.focusFactor : '';
	const r = solveFormula(formula, pts, base, orb, { focus });
	const out = ['[公式求解]'];
	if (!r.ok) {
		out.push(`公式：${formula}(无法求值:${r.error})`);
		return out;
	}
	out.push(`公式：${formula} → 敏感点 ${r.lon.toFixed(2)}° · 盘基 ${dialBaseLabel(base)} · 容许 ${orb}°${focus ? ` · 聚焦 ${factorLabel(focus)}` : ''}`);
	out.push(r.hits.length ? `落点：${r.hits.map(formulaHitText).join('；')}` : '落点：容许度内没有因子或中点落在敏感点上');
	return out;
}

export function buildRectifySection(disp, params, dialPoints) {
	const out = [];
	const events = disp && Array.isArray(disp.rectifyEvents) ? disp.rectifyEvents.filter((e) => e && e.date) : [];
	if (!events.length) return out;
	const birth = params && params.date ? momentOfCivilDateTimeStr(`${params.date} ${params.time || '00:00:00'}`) : null;
	if (!birth || !birth.isValid()) return out;
	const pts = Array.isArray(dialPoints) ? dialPoints : [];
	const lonOf = (id) => { const o = pts.find((p) => p.id === id); return o && Number.isFinite(Number(o.lon)) ? Number(o.lon) : null; };
	const angles = {};
	const mc = lonOf(AstroConst.MC); const asc = lonOf(AstroConst.ASC);
	if (mc != null) angles.mc = mc;
	if (asc != null) angles.asc = asc;
	const base = Number(disp.dialBase) > 0 ? Number(disp.dialBase) : 90;
	const orb = Number.isFinite(Number(disp.orb)) && Number(disp.orb) > 0 ? Number(disp.orb) : 1;
	const saKey = SA_RATE[disp.saKey] ? disp.saKey : 'naibod';
	const evInput = events.map((ev, i) => {
		const when = moment(ev.date);
		const years = when.isValid() ? (when.valueOf() - birth.valueOf()) / (86400000 * 365.2422) : NaN;
		return { label: (ev.label && `${ev.label}`.trim()) ? `${ev.label}` : `事件${i + 1}`, years, type: ev.type, dateText: when.isValid() ? when.format('YYYY-MM-DD') : '' };
	});
	const results = rectificationHits(evInput, angles, pts, base, orb, SA_RATE[saKey]);
	out.push('[校时预览]');
	out.push(`（已录事件推进 MC/Asc 看是否触动本命因子，只预览不改盘；盘基 ${dialBaseDegText(base)}·容许 ${orb}°·太阳弧 ${({ oneDeg: '1°/年', cardan: '59′12″', naibod: '均日弧' })[saKey] || '均日弧'}；1°MC≈4 分钟出生时间）`);
	out.push('| 事件 | 类型 | 日期 | 弧° | 命中(轴→本命因子·角距) |');
	out.push('| --- | --- | --- | --- | --- |');
	results.forEach((r, i) => {
		const ev = evInput[i] || {};
		const hits = (r.hits || []).slice(0, 8).map((h) => `${h.angle}→${msg(h.factor)}·${h.sep.toFixed(2)}°`).join('，') || '无命中';
		out.push(`| ${r.event} | ${RECTIFY_TYPE_CN[ev.type] || '其他'} | ${ev.dateText || '—'} | ${Number.isFinite(r.arc) ? r.arc.toFixed(2) : '—'} | ${hits} |`);
	});
	const total = results.reduce((n, r) => n + (r.hits ? r.hits.length : 0), 0);
	out.push(`命中合计：${total}`);
	return out;
}
