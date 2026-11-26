/* [vendored-horary] generated 产物 · 卜卦判读纯逻辑（原版 HoraryMain.js / HoraryJudgment.js 逐字提取）
 * 原版路径: components/horary/HoraryMain.js / components/horary/HoraryJudgment.js
 * 原版 sha256: 035f5801c292a9dc975e8cd58a994da1fe01cdb9b0dcd356333dfa9b5e441725 / f7be15e085c958c36834bfd9a239224cbd954481908fdce795513945478f00ab
 * 本文件为生成产物（scripts/generate-horary-dice-oracle.cjs），请勿手改；
 * 函数体 / 常量 / 行区间块一字未改，仅前置 `export ` 与包裹容器（容器行由生成器固定写明）；
 * 逐字复核见 web/tests/horary-original-source-parity.test.ts。
 */
// ── vendored-body-begin ──
import * as AstroText from '../../renderers/astroClassical/astroText.js';
import { PLANETS } from '../../renderers/astroClassical/planets.js';
import { SIGNS } from '../../renderers/astroClassical/signs.js';
import { HORARY_SCHOOLS, presetOf } from './horarySchools.js';

export const HORARY_CATEGORIES = [
	{ value: 'general', label: '综合 · 能否成事' },
	{ value: 'wealth', label: '财物 · 借贷（二宫）' },
	{ value: 'lost', label: '失物寻回（二宫动产）' },
	{ value: 'family', label: '兄弟 · 亲属（三宫）' },
	{ value: 'message', label: '消息真假 · 书信（三宫）' },
	{ value: 'property', label: '房产 · 田宅（四宫）' },
	{ value: 'father', label: '父亲 · 尊长（父母宫参数定 4/10）' },
	{ value: 'mother', label: '母亲（父母宫参数定 10/4）' },
	{ value: 'pregnancy', label: '子嗣 · 怀孕（五宫）' },
	{ value: 'health', label: '疾病 · 健康（六宫）' },
	{ value: 'lost_animal', label: '走失活物（六宫/大畜十二宫）' },
	{ value: 'marriage', label: '婚姻 · 感情（七宫）' },
	{ value: 'trade', label: '买卖 · 交易（七宫四角）' },
	{ value: 'lawsuit', label: '诉讼 · 合伙 · 战争（七宫）' },
	{ value: 'theft', label: '盗窃 · 走失（七宫/转宫）' },
	{ value: 'death', label: '死生 · 遗产（八宫）' },
	{ value: 'travel', label: '旅行 · 远行 · 学问（九宫）' },
	{ value: 'career', label: '职位 · 事业（十宫）' },
	{ value: 'hope', label: '愿望 · 朋友（十一宫）' },
	{ value: 'enemy', label: '私敌 · 囚禁（十二宫）' },
];

export const CAMP_OPTIONS = [
	{ value: 'astrologer', label: '占星师' },
	{ value: 'querent', label: '问卜者' },
	{ value: 'midpoint', label: '时空中点' },
];

export const PANEL_GROUP_ORDER = ['尊贵计分', '完成与破坏', '考量', '应期与指派'];

export const PANEL_GROUP_OF = {
	accidentalMode: '尊贵计分', lotsSet: '尊贵计分',
	orbMode: '完成与破坏', interferenceTiming: '完成与破坏', detectAbscission: '完成与破坏',
	refranationAsDestruction: '完成与破坏', refranationIncludeSignChange: '完成与破坏',
	collectionRequireReception: '完成与破坏', oppositionVerdict: '完成与破坏',
	perfectionStrict: '完成与破坏', combustExemptConjAnswer: '完成与破坏',
	considerationsMode: '考量', ascEarlyDeg: '考量', ascLateDeg: '考量',
	hourAgreementVariant: '考量', vocMitigateSigns: '考量',   // [H8] 僵尸清理:partileDef/viaCombustaVariant 是 global 键,面板只渲染 horary 域——死映射已删
	timingVariant: '应期与指派', timingModifiers: '应期与指派', timingSecondLaw: '应期与指派',
	onePlanetBoth: '应期与指派', parentHousesVariant: '应期与指派', includeOuter: '应期与指派',
	// [H2] 完成法五键
	perfectionCandidates: '完成与破坏', receptionForHardAspects: '完成与破坏',
	receptionPerfection: '完成与破坏', rescueAfterDestruction: '完成与破坏',
	timingStationAware: '应期与指派',
	// [H4b][H5] 实测证词+徵象星语义
	backendConditionNotes: '考量',
	personScope: '应期与指派', querentGender: '应期与指派',
	moonPromotion: '应期与指派', naturalSignifEnhanced: '应期与指派',
	// [H7] 裁决双轨
	verdictProfile: '考量',
};

export const RECEPTION_REFUSE_TOKENS = ['exile', 'fall'];

export const CHALDEAN_SEQ = ['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon'];

export const ANG_CN = { angular: '角宫·有力', succedent: '续宫·中等', cadent: '果宫·偏弱' };

export const LEAN = {
	yes: { word: '倾向：成', sub: '完成法命中、吉证占优 → 多向「成」倾斜。仍须结合实际，不替您下命定结论。', cls: 'lean-yes' },
	no: { word: '倾向：不成 / 受阻', sub: '完成受阻或凶证占优 → 多向「不成」倾斜。建议另择时再问。', cls: 'lean-no' },
	even: { word: '倾向：势均力敌', sub: '吉凶证词相当、未见明确完成法 → 建议换更合适的时机重新起卦。', cls: 'lean-even' },
};



export function chipCls(label){
	return (label && String(label).length >= 7) ? 'horosa-chip-full' : '';
}

export function sphericalMidpoint(lat1, lng1, lat2, lng2){
	const r = Math.PI / 180;
	const p1 = lat1 * r; const p2 = lat2 * r; const dl = (lng2 - lng1) * r;
	const bx = Math.cos(p2) * Math.cos(dl);
	const by = Math.cos(p2) * Math.sin(dl);
	const pm = Math.atan2(Math.sin(p1) + Math.sin(p2), Math.sqrt((Math.cos(p1) + bx) * (Math.cos(p1) + bx) + by * by));
	const lm = lng1 * r + Math.atan2(by, Math.cos(p1) + bx);
	return { lat: pm / r, lng: ((lm / r + 540) % 360) - 180 };
}

export function horaryKeyPlanets(chartObj, extra){
	if(!chartObj || !chartObj.chart || (extra && extra.chartFocus === false)){ return undefined; }
	const houses = chartObj.chart.houses || [];
	const byId = {};
	houses.forEach((h) => { if(h && h.id){ byId[h.id] = h; } });
	// [H6] 补 father/mother(4/10 随父母宫两派参数)与两新类;此前父母类聚焦恒不亮。
	const def = { general: null, wealth: 2, lost: 2, family: 3, message: 3, property: 4, pregnancy: 5, health: 6, marriage: 7, lawsuit: 7, theft: 7, death: 8, travel: 9, career: 10, hope: 11, enemy: 12, lost_animal: 6, trade: 7, father: 4, mother: 10 };
	const cat = (extra && extra.questionCategory) || 'general';
	let qh = def[cat];
	if((cat === 'father' || cat === 'mother') && extra && extra.horaryOverrides && extra.horaryOverrides.parentHousesVariant === 'modern'){
		qh = cat === 'father' ? 10 : 4;
	}
	const keys = [];
	const l1 = byId.House1 && byId.House1.ruler;
	if(l1){ keys.push(l1); }
	const lq = qh && byId['House' + qh] && byId['House' + qh].ruler;
	if(lq && keys.indexOf(lq) < 0){ keys.push(lq); }
	if(keys.indexOf('Moon') < 0){ keys.push('Moon'); }
	return keys;
}

export function activeSchoolId(extra, fields){
	if(extra && extra.horarySchool && HORARY_SCHOOLS[extra.horarySchool]){ return extra.horarySchool; }
	return presetOf(fields);
}

export function dignCn(ary){ return (ary || []).map((t) => AstroText.AstroMsg[t] || t).join('+'); }

export function pGlyph(id){ return AstroText.AstroMsg[id] || id; }

export function hasRefuse(tokens){ return (tokens || []).some((t) => RECEPTION_REFUSE_TOKENS.includes(t)); }

export function classicalReception(chart){
	const recp = (chart && chart.receptions) || {};
	const mut = (chart && chart.mutuals) || {};
	return {
		recNormal: recp.normal || [], recAbnormal: recp.abnormal || [],
		mutNormal: mut.normal || [], mutAbnormal: mut.abnormal || [],
	};
}

export function cn(k){ return (PLANETS[k] || {}).cn || k || '—'; }

export function clsPlanetCnUI(id){ return AstroText.AstroMsgCN[id] || AstroText.AstroTxtMsg[id] || id || '—'; }

export function plainState(facts, k){
	const p = facts.planets[k];
	if(!p) return '';
	const sgn = (SIGNS[p.sign] || {}).cn || p.sign;
	const ang = ANG_CN[p.angularity] || '';
	const dig = p.dignityScore >= 4 ? '入庙旺·有力' : (p.dignityScore <= -4 ? '落陷失势·无力' : (p.peregrine ? '游走·无尊贵' : '尊贵平平'));
	const extra = [];
	if(p.retro) extra.push('逆行');
	if(p.combustion === 'combust') extra.push('燃烧受灼');
	else if(p.combustion === 'cazimi') extra.push('居日心·极强');
	else if(p.combustion === 'under_beams') extra.push('日光束下');
	return `落 ${sgn}座 · 第${p.house || '?'}宫 · ${ang} · ${dig}${extra.length ? ' · ' + extra.join('/') : ''}`;
}

// 原版 HoraryJudgment.renderGrounding 的定盘总判档（逐行提取，行内容一字不改）：
// 三档硬度（宽松/警示/严格）下「可判 / 慎判 / 建议另述或另择时」的判据即此段。
export const HoraryGrounding = {
	overall(cons, opts){
		const hitsUnmitigated = cons.filter((c) => c.hit && !c.mitigated && c.severity === 'warn');
// [block-start grounding-overall]
		const mode = opts.considerationsMode || 'warn';
		let overall;
		if(mode === 'lenient'){
			overall = hitsUnmitigated.length === 0
				? { cls: 'is-pos', icon: '✓', word: '可判', sub: '未见未救济的判前考量命中,盘面可径行判读。' }
				: { cls: 'is-pos', icon: '✓', word: '可判（宽松档）', sub: `宽松档:${hitsUnmitigated.length} 条考量命中一律降为注记,不阻断判读——下断语自行斟酌。` };
		}else if(mode === 'strict'){
			overall = hitsUnmitigated.length === 0 ? { cls: 'is-pos', icon: '✓', word: '可判', sub: '未见未救济的判前考量命中,盘面可径行判读。' }
				: (hitsUnmitigated.length === 1 ? { cls: '', icon: '◑', word: '慎判（严格档）', sub: '严格档零容忍:已有考量命中且未救济——断语须显著收敛。' }
					: { cls: 'is-neg', icon: '⚠', word: '建议改述问题或另择时', sub: '严格档:两条以上考量命中——此盘不宜径判,宜改述问题或改日再问。' });
		}else{
			overall = hitsUnmitigated.length === 0 ? { cls: 'is-pos', icon: '✓', word: '可判', sub: '未见未救济的判前考量命中,盘面可径行判读。' }
				: (hitsUnmitigated.length <= 2 ? { cls: '', icon: '◑', word: '慎判', sub: '有少量考量命中且未救济——可判,但下断语须收敛、注明保留。' }
					: { cls: 'is-neg', icon: '⚠', word: '建议改述问题或另择时', sub: '多条考量命中——按传统此盘根基不稳,宜重新表述问题或改日再问。' });
		}
// [block-end grounding-overall]
		return overall;
	},
};

// 原版 HoraryJudgment.renderGrounding 的 stateOf（逐行提取，行内容一字不改）：每条考量的三态呈现。
export const HoraryGroundingStateOf = {
	stateOfFactory(){
// [block-start grounding-stateof]
		const stateOf = (c) => {
			if(c.severity === 'unavailable') return { icon: '·', cls: '', note: '（数据不可用,不计入）' };
			if(c.severity === 'info' && !c.hit) return { icon: '·', cls: '', note: '' };
			if(c.hit && c.mitigated) return { icon: '◐', cls: '', note: '（已救济）' };
			if(c.hit) return { icon: '⚠', cls: 'is-neg', note: '' };
			return { icon: '✓', cls: 'is-pos', note: '' };
		};
// [block-end grounding-stateof]
		return stateOf;
	},
};
