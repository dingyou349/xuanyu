// @ts-nocheck
/** astroAiSnapshot 寿命格局、可能性、快照签名与古典围攻/格局段（拆自原版 utils/astroAiSnapshot.js）。 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst";
import buildFacts from "../../../renderers/astroClassical/chartFacts";
import { runLifespan } from "../../../renderers/astroClassical/lifespanEngine";
import { bodyPartsOf, degreePosition } from "./bodyParts";
import { buildPatternOverview } from "./astroPatternOverview";
import { SIGNS } from "../../../renderers/astroClassical/signs";
import { classicalBackendOverridesFromFields, classicalSnapshotNeverSig } from "../../../renderers/astroClassical/classicalChartGlobals";
import { getObjectsMapPure as getObjectsMap } from "../../../renderers/astroClassical/fortuneChartPrimitives";
import {
	classicalGlobalValueSafe,
	msg,
	lonToSignDegree,
	fieldValue,
	resolveOnlyRulerExaltReception,
} from "./astroAiSnapshotHelpers";
import { chartObjWithFactsMaps } from "./astroAiSnapshotPlanetSections";

// 寿命引擎产出的 key/sign 是小写(buildFacts 统一 toLowerCase),需映射回 chart id 供 msg 显示中文。
const LIFESPAN_KEY_TO_ID = {
	sun: AstroConst.SUN, moon: AstroConst.MOON, mercury: AstroConst.MERCURY,
	venus: AstroConst.VENUS, mars: AstroConst.MARS, jupiter: AstroConst.JUPITER,
	saturn: AstroConst.SATURN, asc: AstroConst.ASC, mc: AstroConst.MC,
	fortune: AstroConst.PARS_FORTUNA, syzygy: AstroConst.SYZYGY,
	north_node: AstroConst.NORTH_NODE, south_node: AstroConst.SOUTH_NODE,
};

function lifespanName(key){
	if(!key){
		return '-';
	}
	const lk = String(key).toLowerCase();
	if(LIFESPAN_KEY_TO_ID[lk]){
		return msg(LIFESPAN_KEY_TO_ID[lk]);
	}
	const cap = lk.charAt(0).toUpperCase() + lk.slice(1);
	const m = msg(cap);
	return (m && m !== cap) ? m : `${key}`;
}

// 寿命格局(Hyleg/Alcocoden):生命主 + 寿主星 + 预测寿数 + 盘主体系。默认 Ptolemy 取主法(与组件同)。
// 位置统一用 lonToSignDegree(lon)(引擎 sign 是小写、term 取不到;用绝对黄经重算座度+界,得中文)。
export function buildLifespanSection(chartObj){
	const lines = [];
	let res = null;
	try {
		// [SURF-3] 太阳三态阈值随设置(与 AstroLifespan 同修):优先本盘回显,兜全局仓;
		// 此前不传 opts=快照行星状态盘「日下」列恒硬编码 17′/8.5°/17°。
		const _p = (chartObj && chartObj.params) || {};
		const _pick = (k) => (_p[k] !== undefined && _p[k] !== null && _p[k] !== '' ? Number(_p[k]) : Number(classicalGlobalValueSafe(k)));
		const facts = buildFacts(chartObjWithFactsMaps(chartObj), {
			cazimiOrb: _pick('cazimiOrb'), combustOrb: _pick('combustOrb'), underBeamsOrb: _pick('underBeamsOrb'),
		});
		// [D4] method 与组件同键传导(用户换取主法快照即跟),缺省 ptolemy 零回归。
		let _lifespanMethod = 'ptolemy';
		try{ _lifespanMethod = localStorage.getItem('horosa.lifespan.method') || 'ptolemy'; }catch(_){ }
		res = facts ? runLifespan(facts, { method: _lifespanMethod }) : null;
	} catch(e){
		return lines;
	}
	if(!res){
		return lines;
	}
	lines.push(`区分：${res.isDiurnal ? '昼生盘' : '夜生盘'}`);
	const hy = res.hyleg;
	if(hy){
		const pos = (hy.lon !== undefined && hy.lon !== null) ? lonToSignDegree(hy.lon) : '';
		lines.push(`生命主(Hyleg)：${lifespanName(hy.key)} ${pos}${hy.house ? `（第${hy.house}宫）` : ''}`);
	} else {
		lines.push('生命主(Hyleg)：未定');
	}
	const alc = res.alcocoden;
	if(alc && alc.alcocoden){
		lines.push(`寿主星(Alcocoden)：${lifespanName(alc.alcocoden)}`);
		if(alc.aspectToHyleg){
			lines.push(`与生命主相照：${alc.aspectToHyleg}`);
		}
		if(alc.predictedYears !== undefined && alc.predictedYears !== null){
			lines.push(`预测寿数 ≈ ${alc.predictedYears} 年（基础 ${alc.baseYears} 年）`);
		}
	} else {
		lines.push('寿主星(Alcocoden)：未能确定');
	}
	if(res.rulers){
		const r = res.rulers;
		const parts = [];
		if(r.epikratetor){ parts.push(`占控星 ${lifespanName(r.epikratetor)}`); }
		if(r.oikodespotes){ parts.push(`家主星 ${lifespanName(r.oikodespotes)}`); }
		if(r.kurios){ parts.push(`盘主星 ${lifespanName(r.kurios)}`); }
		if(parts.length){
			lines.push(`盘主体系：${parts.join('；')}${r.concordant ? '（家主=盘主，格局相合）' : ''}`);
		}
	}
	// FIX-8 取主法 + 朔/望月 显式标识。
	if(res.method){ lines.push(`取主法：${res.method}`); }
	if(res.birthType){ lines.push(`朔/望月：${res.birthType === 'conjunctional' ? '朔月(合)' : '望月(冲)'}`); }
	// FIX-8 Hyleg 候选列表(key/house/aphetic/rank/reason)。
	if(Array.isArray(res.candidates) && res.candidates.length){
		lines.push('生命主候选：');
		res.candidates.forEach((c)=>{
			if(!c || !c.key) return;
			const ah = c.aphetic ? '投射' : '非投射';
			const rk = (c.rank !== undefined && c.rank !== null) ? `rank=${c.rank}` : '';
			const rsn = c.reason ? `·${c.reason}` : '';
			const hs = c.house ? `第${c.house}宫` : '';
			lines.push(`${lifespanName(c.key)} ${hs}·${ah}${rk ? '·' + rk : ''}${rsn}`);
		});
	}
	// FIX-8 Alcocoden 全字段(viaDignity/angularity/band/modifiers);英文 token 中文化。
	const VIA_DIG = { ruler: '本垣', exalt: '擢升', triplicity: '三分', term: '界', face: '面 / 十度' };
	const ANGLR = { angular: '角宫', succedent: '续宫', cadent: '果宫' };
	const BAND_CN = { greatest: '大限', mean: '中限', least: '小限', max: '大限', min: '小限' };
	if(res.alcocoden){
		const a = res.alcocoden;
		const detail = [];
		if(a.viaDignity){ detail.push(`经${VIA_DIG[a.viaDignity] || a.viaDignity}`); }
		if(a.angularity){ detail.push(ANGLR[a.angularity] || a.angularity); }
		if(a.band){ detail.push(`限 ${BAND_CN[a.band] || a.band}`); }
		if(a.baseYears !== undefined){ detail.push(`基础${a.baseYears}年`); }
		if(detail.length){ lines.push(`寿主星细节：${detail.join('；')}`); }
		if(Array.isArray(a.modifiers) && a.modifiers.length){
			a.modifiers.forEach((m)=>{
				if(!m) return;
				const p = m.planet ? lifespanName(m.planet) : '';
				const asp = m.aspect ? `·${m.aspect}` : '';
				const dlt = (m.delta !== undefined && m.delta !== null) ? `(Δ${m.delta})` : '';
				const k = m.kind ? `·${m.kind}` : '';
				lines.push(`修正：${p}${asp}${dlt}${k}`);
			});
		}
	}
	// FIX-9 医疗危机 Zoller v1(sixthSign/sixthRuler/hylegAfflictions/bodyHyleg/note)。
	// HIGH-2 修:lifespan 引擎 sixth.sign 来自 facts.houses(全 lowercase 'virgo'/'pisces');msg() 仅识 PascalCase
	// → 直出原英文。先首字大写再 msg(),与逐曜古典段 sign 输出一致。
	const capSign = (s)=> (s && typeof s === 'string') ? s.charAt(0).toUpperCase() + s.slice(1) : s;
	if(res.medical){
		const m = res.medical;
		const mp = [];
		if(m.sixthSign){ mp.push(`六宫${msg(capSign(m.sixthSign))}`); }
		if(m.sixthRuler){ mp.push(`六宫主 ${lifespanName(m.sixthRuler)}`); }
		if(mp.length){ lines.push(`医疗危机：${mp.join('；')}`); }
		if(Array.isArray(m.hylegAfflictions) && m.hylegAfflictions.length){
			const ha = m.hylegAfflictions.map((x)=> `${lifespanName(x.planet || x.id)}${x.aspect ? '·' + x.aspect : ''}`).join('、');
			lines.push(`生命主受克：${ha}`);
		}
		if(Array.isArray(m.bodyHyleg) && m.bodyHyleg.length){
			lines.push(`生命主部位：${m.bodyHyleg.join('、')}`);
		}
		if(m.note){ lines.push(`备注：${m.note}`); }
	}
	// FIX-10 行星状态盘 states.rows;全部英文 raw 字段中文化;inSect 是 boolean(非字串) → 显式判 true/false。
	const STATE_HAYYIZ = { Hayyiz: '得时得地', DemiHayyiz: '半得', InWrongPos: '失位', None: '' };
	const STATE_SUN = { cazimi: '核心', combust: '焦伤', under_beams: '日光束下', underBeams: '日光束下', free: '自由光' };
	const STATE_ORIENT = { oriental: '东出', occidental: '西入' };
	const STATE_MOTION = { retro: '逆行', direct: '顺行', stationary: '停滞' };
	if(res.states && Array.isArray(res.states.rows) && res.states.rows.length){
		lines.push('行星状态盘：');
		res.states.rows.forEach((row)=>{
			if(!row || !row.planet) return;
			const parts = [];
			if(row.hayyiz && row.hayyiz !== 'None'){ const v = STATE_HAYYIZ[row.hayyiz]; if(v) parts.push(v); }
			if(row.sunState && row.sunState !== 'None'){ parts.push(STATE_SUN[row.sunState] || row.sunState); }
			if(row.orient){ parts.push(STATE_ORIENT[row.orient] || row.orient); }
			if(row.motion){ parts.push(STATE_MOTION[row.motion] || row.motion); }
			if(row.inSect === true){ parts.push('同宗派'); } else if(row.inSect === false){ parts.push('异宗派'); }
			if(row.house){ parts.push(`第${row.house}宫`); }
			lines.push(`${lifespanName(row.planet)}：${parts.join('·')}`);
		});
	}
	return lines;
}

export function buildPossibilitySection(chartObj){
	const lines = [];
	const predict = chartObj && chartObj.predict ? chartObj.predict : {};
	const planetSign = predict.PlanetSign || {};
	Object.keys(planetSign).forEach((key)=>{
		lines.push(msg(key));
		const items = planetSign[key] || [];
		items.forEach((txt)=>lines.push(`${txt}`));
	});
	return lines;
}


export function createAstroSnapshotSignature(chartObj, fields, options = {}){
	const chart = chartObj && chartObj.chart ? chartObj.chart : {};
	const params = chartObj && chartObj.params ? chartObj.params : {};
	const lon = fieldValue(fields, 'lon') || params.lon || '';
	const lat = fieldValue(fields, 'lat') || params.lat || '';
	const zone = params.zone !== undefined && params.zone !== null ? params.zone : fieldValue(fields, 'zone');
	const birth = params.birth || '';
	const zodiacal = chart.zodiacal || AstroConst.ZODIACAL[fieldValue(fields, 'zodiacal')] || '';
	const hsys = chart.hsys || AstroConst.HouseSys[fieldValue(fields, 'hsys')] || '';
	const chartId = chartObj && chartObj.chartId ? chartObj.chartId : '';
	const onlyRulerExaltReception = resolveOnlyRulerExaltReception(options);
	// 恒星黄道 ayanāṃśa（raw key，如 'raman'）：zodiacal 仅区分 回归/恒星，无法分辨 47 个 ayanāṃśa →
	// 必入签名，否则换 ayanāṃśa 后 hasMatchingSavedAstroSnapshot 误判旧快照可复用（Lahiri 快照套到 Raman 盘）。
	// 追加在末位：旧签名无 parts[9] → 解码为 '' → 匹配守卫跳过 → 旧快照行为逐字不变（向后兼容）。
	const siderealAyanamsa = params.siderealAyanamsa || fieldValue(fields, 'siderealAyanamsa') || '';
	// [V6-W1] 宫制/黄道**数字位**追加(parts[10]/parts[11]):parts[5]/[6] 是后端 echo 文本
	// (如 'Alcabitius'),与 record 数字值无可靠映射(前端表还有 Alcabitus 拼写差)——不可比对。
	// 数字位来源=本次排盘的 fields 实值,与 record 同数轴 → hasMatchingSavedAstroSnapshot 精确
	// 失效判定「换宫制/换黄道必重算」。旧签名无此二位 → 解码 '' → 守卫跳过(siderealAyanamsa 同范式,向后兼容)。
	const hsysNum = fieldValue(fields, 'hsys');
	const zodiacalNum = fieldValue(fields, 'zodiacal');
	// [V6 二轮复查] parts[12]/[13]=择宫传统/界系数字位:两键改快照正文(界主/接纳/古典段)最重,
	// 此前不在比对键集 → 命盘页开 tradition=1 落的快照,挂载 tradition=0 的盘整份复用(与宫制
	// 实锤「根因 B」同构,换了齿轮而已)。同 hsysNum 范式:旧签名缺位=''=守卫跳过,向后兼容。
	const traditionNum = fieldValue(fields, 'tradition');
	const termsVariantNum = fieldValue(fields, 'termsVariant');
	// [0e] parts[14]=古典口径 overrides JSON 段:二/四批 10 键+三开关+三分/福点/交点/区分等此前
	// 全不在签名 → 改「燃烧上界/空亡口径」等设置不触发快照失效,AI 复用旧口径快照。复用请求体
	// 单源(仅非默认产键,键插入序=函数内固定序→stringify 稳定):默认态恒 '{}'。比对端
	// (hasMatchingSavedAstroSnapshot)照 hsysNum 逐位守卫范式:旧签名缺位=''=跳过,向后兼容。
	// [F11] 追加快照敏感 never 键段(fields 缺键回退全局仓——never 键不播种,消费即读仓)。
	const classicalOv = JSON.stringify({
		...classicalBackendOverridesFromFields(fields),
		...classicalSnapshotNeverSig((k) => {
			const fv = fieldValue(fields, k);
			return (fv === undefined || fv === null) ? classicalGlobalValueSafe(k) : fv;
		}),
	});
	return [chartId, birth, zone, lon, lat, zodiacal, hsys, chart.isDiurnal ? '1' : '0', onlyRulerExaltReception ? '1' : '0', siderealAyanamsa,
		(hsysNum !== undefined && hsysNum !== null) ? `${hsysNum}` : '',
		(zodiacalNum !== undefined && zodiacalNum !== null) ? `${zodiacalNum}` : '',
		(traditionNum !== undefined && traditionNum !== null) ? `${traditionNum}` : '',
		(termsVariantNum !== undefined && termsVariantNum !== null) ? `${termsVariantNum}` : '',
		classicalOv].join('|');
}

// === 古典占星(WI-00..28 逐曜状态 + 围攻详断);标签与 AstroInfo.js 古典渲染严格一致(单一语义源)。===
const CLS_STATUS_IDS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
// 数值安全短格式(两位内去尾零;非数原样)——恒星触发容许度/参照星黄经距等补列用。
const CLS_PHASE = { cazimi: '核心', combust: '焦伤', underBeams: '日光束下', free: '自由光' };
const CLS_PHASE_EVENT = { morningRising: '晨星初现', eveningSetting: '昏星初没' };
const CLS_QUALITY = { B: '明度', D: '暗度', E: '空度', S: '烟度' };
const CLS_SPECIAL = { pitted: '陷度', azemene: '慢病度', fortune: '增福度' };
const CLS_APOGEE = { rising: '升·趋远地点', falling: '降·趋近地点' };
const CLS_NUM = { increasing: '数增·渐疾', decreasing: '数减·渐迟' };
const CLS_LIGHT = { waxing: '光增·渐盈', waning: '光减·渐亏' };
const CLS_SEASON = { '春': '春·主宰', '夏': '夏·宰执', '秋': '秋·受制', '冬': '冬·被执', '中': '中' };
const CLS_MEAN_ATK = { Sun: '精神阴暗·心灵扭曲', Moon: '凶死夭折·绝症残疾', Mercury: '智力特异·语言障碍', Venus: '欲望混乱·专断残暴', Jupiter: '世俗无成·离经叛道', Mars: '自身受困崩坏', Saturn: '自身受困崩坏' };

function fixedNum(val, digits){
	const n = Number(val);
	return Number.isNaN(n) ? '' : n.toFixed(digits);
}

// 围攻详断(《围攻》十六式):三种围 + 春秋势 + 宰执夏冬 + 协防 + 围魏救赵 + 日木互容制约 + 逆行 + 断语。
function buildBesiegementLines(chartObj){
	const list = (chartObj && chartObj.surround && chartObj.surround.besiegement) || [];
	const lines = [];
	(list || []).forEach((b)=>{
		if(!b || !Array.isArray(b.besiegers)){
			return;
		}
		const besiegers = b.besiegers.map((x)=>{
			let s = `${msg(x.id)}（${CLS_SEASON[x.season] || x.season}`;
			if(x.retro){ s += '·逆行'; }
			if(x.restrained && x.restrained.length){ s += '·日木制约凶减半'; }
			if(x.counterBesieged){ s += '·围魏救赵'; }
			return `${s}）`;
		}).join(' 与 ');
		let head = `${msg(b.target)}${b.targetRetro ? '（逆行）' : ''} 被 ${besiegers} ${b.kind}（${b.nature}）`;
		if(b.severe){ head += '·凶剧见血'; }
		lines.push(head);
		if(b.defense && b.defense.length){
			const d = b.defense.map((y)=> `${msg(y.id)}（${y.byBody ? '以身作盾' : '遥光'}·护${y.against ? msg(y.against) : y.side}侧·${y.strong ? '强' : '弱'}）`).join('，');
			lines.push(`协防：${d}`);
		}
		const mean = b.kind === '围攻' ? (CLS_MEAN_ATK[b.target] || '') : (b.kind === '围荣' ? '致富·舒适自由·财帛丰盈' : '致贵·领袖魅力·载众载民');
		if(mean){ lines.push(`断语：${mean}`); }
	});
	return lines;
}

// 围绕:某星 C 被紧邻两侧七政 A、B 夹持,过 C 黄道弧 < 90°,A-C/B-C 间无他星(取紧邻自然满足)。与 AstroInfo.genSurroundEncircleDom 同算法(七政按黄经排序、环形紧邻、span<90)。快照=全七政几何(无显示过滤)。
function buildEncircleLines(chartObj){
	const objectMap = getObjectsMap(chartObj);
	const bodies = CLS_STATUS_IDS.map((id)=> objectMap[id]).filter((o)=> o && typeof o.lon === 'number');
	if(bodies.length < 3){
		return [];
	}
	const sorted = bodies.slice().sort((a, b)=> a.lon - b.lon);
	const n = sorted.length;
	const norm = (x)=> ((x % 360) + 360) % 360;
	const lines = [];
	for(let i=0; i<n; i++){
		const mid = sorted[i];
		const left = sorted[(i - 1 + n) % n];
		const right = sorted[(i + 1) % n];
		const span = norm(mid.lon - left.lon) + norm(right.lon - mid.lon);
		if(span < 90){
			lines.push(`${msg(left.id)} 与 ${msg(right.id)} 围绕 ${msg(mid.id)}（跨${span.toFixed(1)}°）`);
		}
	}
	return lines;
}

function patSignCn(s){ const k = s ? String(s).toLowerCase() : null; return (SIGNS[k] && SIGNS[k].cn) || s || ''; }
// 古典格局(龙脉/孤月独明/月水心性智识/职业·皇室伴寝/强吉木·照耀/后天凶星) —— 复用 buildPatternOverview 单一真值，
// 经 buildClassicalSection→[古典]段，贯通 AI 导出/挂载/储存。绝不抛(失败回空)。
function buildPatternOverviewLines(chartObj){
	let data;
	// 先验权力等取自互容/接纳联结,须与「仅按本垣擢升计算互容接纳」设置同步(同信息/格局 tab 口径)。
	const onlyRulExalt = resolveOnlyRulerExaltReception();
	try{ data = buildPatternOverview(chartObj.chart, chartObj, { onlyRulExalt }); }catch(_){ return []; }
	if(!data || data.empty){ return []; }
	const lines = [];
	const d = data.dragon;
	if(d && d.has){
		if(d.kind === '龙拥'){ lines.push(`龙脉：龙拥（${d.note || '七星聚一侧'}）`); }
		else if(d.pair){ lines.push(`龙脉：龙截 ${d.pair.map((x)=> msg(x)).join('')}（两星联结）`); }
		else { lines.push(`龙脉：龙截 ${msg(d.lone)}（${patSignCn(d.loneSign)}${d.loneHouse ? `·${d.loneHouse}宫` : ''}${(d.loneRules && d.loneRules.length) ? `·主${d.loneRules.join('/')}宫` : ''}）`); }
	}
	if(data.loneMoon && data.loneMoon.has){ lines.push('孤月独明：是（夜生·唯月在地平上）'); }
	const ap = data.apriori || {};
	if(ap.has){ lines.push(`先验权力：${ap.links.map((lk)=> `${msg(lk.a)}${lk.kind}${msg(lk.b)}(${lk.which})`).join('、')}${ap.eightKill ? '·夜生·八杀朝天大贵' : '·昼生·非八杀朝天'}`); }
	const mm = data.moonMercury || {};
	const oneMM = (o)=> o ? `${patSignCn(o.sign)}${o.modality ? `·${o.modality}` : ''}${o.ruler ? `·主${msg(o.ruler)}${o.rulerDign || ''}` : ''}${o.flags && o.flags.length ? `·${o.flags.join('')}` : ''}` : '';
	if(mm.moon){ lines.push(`心性(月)：${oneMM(mm.moon)}`); }
	if(mm.mercury){ lines.push(`智识(水)：${oneMM(mm.mercury)}`); }
	const v = data.vocation || {};
	if(v.career){ lines.push(`职业(月第一西没)：${msg(v.career.id)} ${patSignCn(v.career.sign)}${v.career.house ? `·${v.career.house}宫` : ''}`); }
	if(v.style){ lines.push(`行事(日第一西没)：${msg(v.style.id)} ${patSignCn(v.style.sign)}${v.style.house ? `·${v.style.house}宫` : ''}`); }
	const j = data.jupiter;
	if(j && j.present){ lines.push(`木星：${j.strong ? '强吉' : '非强吉'}·${patSignCn(j.sign)}${j.dign ? `·${j.dign}` : ''}·照耀${j.litCount}星${j.lit && j.lit.length ? `（${j.lit.map((x)=> msg(x)).join('、')}）` : ''}`); }
	if((data.afflictedRulers || []).length){ lines.push(`后天凶星：${data.afflictedRulers.map((x)=> msg(x)).join('、')}`); }
	return lines;
}

// 逐曜古典状态:出界/偕日相/喜乐/宗派/野逸/度数性质·阳阴/月站/远地点·数·光/单度·九分·Darijan + 围攻详断 + 围绕 + 古典格局。
export function buildClassicalSection(chartObj){
	const lines = [];
	const objectMap = getObjectsMap(chartObj);
	const profile = [];
	CLS_STATUS_IDS.forEach((id)=>{
		const o = objectMap[id];
		if(!o){
			return;
		}
		const parts = [];
		if(o.outOfBounds){
			const mode = (id === 'Moon' && o.oobMode) ? (o.oobMode === 'going' ? '远行' : '回归') : '';
			parts.push(`出界+${fixedNum(o.oobDelta, 2)}°${mode ? `（${mode}）` : ''}`);
		}
		if(o.phase){
			let p = CLS_PHASE[o.phase] || o.phase;
			if(o.phasisElong != null){ p += `（距日${fixedNum(o.phasisElong, 1)}°）`; }
			if(o.phasisEvent){ p += `·${CLS_PHASE_EVENT[o.phasisEvent] || o.phasisEvent}`; }
			parts.push(p);
		}
		if(o.joy){ parts.push(`喜乐（${o.joyHouse}宫）`); }
		if(o.ofSect !== undefined && o.ofSect !== null){ parts.push(o.ofSect ? '同宗' : '异宗'); }
		if(o.feral){ parts.push('野逸'); }
		if(o.degreeQuality){ parts.push(CLS_QUALITY[o.degreeQuality] || `${o.degreeQuality}度`); }
		if(o.degreeGender){ parts.push(o.degreeGender === 'masculine' ? '阳性度' : '阴性度'); }
		if(o.specialDegree){
			const tags = Object.keys(o.specialDegree).filter((k)=> o.specialDegree[k]).map((k)=> CLS_SPECIAL[k] || k);
			if(tags.length){ parts.push(tags.join('·')); }
		}
		if(o.mansion && o.mansion.cn){ parts.push(`月站${o.mansion.cn}（${o.mansion.nature}）`); }
		if(o.apogeeDir){
			let a = CLS_APOGEE[o.apogeeDir] || o.apogeeDir;
			if(o.numberTrend){ a += `·${CLS_NUM[o.numberTrend] || ''}`; }
			if(o.lightTrend){ a += `·${CLS_LIGHT[o.lightTrend] || ''}`; }
			parts.push(a);
		}
		const dl = [];
		if(o.monomoiria){ dl.push(`单度主星${msg(o.monomoiria)}`); }
		if(o.ninthPart){ dl.push(`九分${msg(o.ninthPart)}`); }
		// FIX-13 度数主星补 Face(对齐 AstroInfo.genDegreeLordsDom 单度/九分/面/Darijan 四列)。
		if(o.dignities && o.dignities.face){ dl.push(`面主${msg(o.dignities.face)}`); }
		if(o.darijan){ dl.push(`Darijan${msg(o.darijan)}`); }
		if(dl.length){ parts.push(dl.join('·')); }
		if(parts.length){ profile.push(`${msg(id)}：${parts.join('；')}`); }
	});
	if(profile.length){
		lines.push('逐曜古典状态');
		lines.push(...profile);
	}
	const asc = objectMap.Asc;
	if(asc && asc.mansion && asc.mansion.cn){
		lines.push(`上升宿：${asc.mansion.cn}（${asc.mansion.nature} · ${asc.mansion.use}）`);
	}
	const bsg = buildBesiegementLines(chartObj);
	if(bsg.length){
		lines.push('围攻详断');
		lines.push(...bsg);
	}
	const enc = buildEncircleLines(chartObj);
	if(enc.length){
		lines.push('围绕');
		lines.push(...enc);
	}
	const pat = buildPatternOverviewLines(chartObj);
	if(pat.length){
		lines.push('古典格局');
		lines.push(...pat);
	}
	// FIX-11 全身部位 Melothesia(每星所落星座主管部位 + 度数上中下,对齐 AstroInfo.genMelothesiaDom)。
	const melo = [];
	CLS_STATUS_IDS.forEach((id)=>{
		const o = objectMap[id];
		if(!o || !o.sign) return;
		const parts = bodyPartsOf(String(o.sign).toLowerCase());
		if(!parts || !parts.length) return;
		const pos = (o.signlon != null) ? degreePosition(o.signlon) : '';
		melo.push(`${msg(id)}：${pos ? pos + '·' : ''}${parts.join('、')}`);
	});
	if(melo.length){
		lines.push('身体部位(Melothesia)');
		lines.push(...melo);
	}
	return lines;
}
