// @ts-nocheck
/** astroAiSnapshot 纯格式化与配置解析辅助函数（拆自原版 utils/astroAiSnapshot.js）。 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst";
import * as AstroText from "../../../renderers/astroClassical/astroText";
import { appendPlanetHouseInfoById } from "./planetHouseInfo";
import * as Constants from "./constants";
import { classicalBackendOverridesFromFields, classicalGlobalValue } from "../../../renderers/astroClassical/classicalChartGlobals";

export function classicalGlobalValueSafe(key){
	try{ return classicalGlobalValue(key); }catch(e){ return undefined; }
}

export const ASTRO_AI_SNAPSHOT_KEY = "horosa.ai.snapshot.astro.v1";
export const DEFAULT_PLANET_INFO_EXPORT = {
	showHouse: 1,
	showRuler: 1,
};
export const PLANET_HOUSE_INFO_NOTE = "说明：行星名后括号中的 nR 为宫主宫位标记；逆行会明确写为“逆行”。";
export const ASTRO_SNAPSHOT_FORMAT_VERSION = 2;
export const WHOLE_SIGN_RULERS_HEAD = "◆ 整宫制宫主表(wholeSignRulers)";
export const RULER_CALIBRE_LINE = "判读口径：宫主/主宰一律按整宫制（自上升星座起算，与[起盘信息]行星后的 nR 宫主标记同源，见下表）；行星力量、角/续/果与实际落宫按当前分宫制衡量，见[分宫制宫神星表]段。";
export const HOUSE_SYSTEM_RULERS_COLLAPSED = "当前分宫制即整宫制：宫神星表与[主宰星链]段「◆ 整宫制宫主表(wholeSignRulers)」逐行相同，不再重复列出。";
export const EMPTY_CELL = "—";
export const fmtNumSafe = (v)=>{ const n = Number(v); return Number.isFinite(n) ? `${Math.round(n * 100) / 100}` : `${v}`; };

export function gfmTableLines(headers, rows){
	if(!rows || !rows.length){
		return [];
	}
	return [
		`| ${headers.join(" | ")} |`,
		`| ${headers.map(()=>"---").join(" | ")} |`,
		...rows.map((cells)=>`| ${cells.join(" | ")} |`),
	];
}

export function buildSectionText(title, lines){
	const clean = (lines || []).map((line)=>`${line}`.trim()).filter(Boolean);
	if(clean.length === 0){
		return "";
	}
	return `[${title}]\n${clean.join("\n")}`;
}

function isEncodedToken(text){
	return /^[A-Za-z0-9${}]$/.test((text || '').trim());
}

export function msg(id){
	if(id === undefined || id === null){
		return '';
	}
	if(AstroText.AstroTxtMsg[id]){
		return AstroText.AstroTxtMsg[id];
	}
	if(AstroText.AstroMsg[id]){
		const val = AstroText.AstroMsg[id];
		if(isEncodedToken(val)){
			return `${id}`;
		}
		return `${val}`;
	}
	return `${id}`;
}

function normalizeAiPlanetLabel(text){
	return `${text || ''}`.replace(/(\d+)R\s*\(宫主\)/g, '$1R');
}

export function normalizeAiExportText(text){
	return `${text || ''}`.replace(/(\d+)R\s*\(宫主\)/g, '$1R');
}


export function msgWithHouse(id, chartObj, enabled = DEFAULT_PLANET_INFO_EXPORT){
	const text = appendPlanetHouseInfoById(msg(id), chartObj, id, enabled);
	return normalizeAiPlanetLabel(text);
}

export function round3(val){
	if(val === undefined || val === null || Number.isNaN(Number(val))){
		return '';
	}
	return `${Math.round(Number(val) * 1000) / 1000}`;
}

export function splitDegree(degree){
	let deg = Number(degree);
	if(Number.isNaN(deg)){
		return [0, 0];
	}
	const negative = deg < 0;
	deg = Math.abs(deg);
	let d = Math.floor(deg);
	let minute = Math.floor((deg - d) * 60);
	if(minute >= 60){
		d += 1;
		minute = 0;
	}
	if(negative){
		d = -d;
	}
	return [d, minute];
}

function whichTerm(sign, deg){
	const terms = AstroConst.EGYPTIAN_TERMS[sign];
	if(!terms || terms.length === 0){
		return '';
	}
	for(let i=0; i<terms.length; i++){
		const item = terms[i];
		if(item[1] <= deg && item[2] > deg){
			return msg(item[0]);
		}
	}
	return '';
}

export function formatSignDegree(sign, signlon){
	if(signlon === undefined || signlon === null || sign === undefined || sign === null){
		return '';
	}
	const sd = splitDegree(signlon);
	const deg = Math.abs(sd[0]);
	const minute = Math.abs(sd[1]);
	const term = whichTerm(sign, deg);
	return `${deg}˚${msg(sign)}${minute}分；位于 ${term} 界`;
}

export function formatRetrogradeText(obj){
	if(!obj || obj.lonspeed === undefined || obj.lonspeed === null){
		return '';
	}
	const speed = Number(obj.lonspeed);
	if(Number.isNaN(speed) || speed >= 0){
		return '';
	}
	return '；逆行';
}

export function lonToSignDegree(lon){
	if(lon === undefined || lon === null || Number.isNaN(Number(lon))){
		return '';
	}
	let value = Number(lon) % 360;
	if(value < 0){
		value += 360;
	}
	const signIdx = Math.floor(value / 30) % 12;
	const sign = AstroConst.LIST_SIGNS[signIdx];
	const signlon = value - signIdx * 30;
	return formatSignDegree(sign, signlon);
}

export function fieldValue(fields, key){
	if(!fields){
		return null;
	}
	const f = fields[key];
	if(f && f.value !== undefined){
		return f.value;
	}
	return f !== undefined ? f : null;
}

export function resolveOnlyRulerExaltReception(options = {}){
	if(options.onlyRulerExaltReception !== undefined && options.onlyRulerExaltReception !== null){
		return !!options.onlyRulerExaltReception;
	}
	try{
		if(typeof window === 'undefined' || !window.localStorage){
			return false;
		}
		const raw = window.localStorage.getItem(Constants.GlobalSetupKey);
		if(!raw){
			return false;
		}
		const setup = JSON.parse(raw);
		return !!(setup && (setup.showOnlyRulExaltReception === 1 || setup.showOnlyRulExaltReception === true));
	}catch(e){
		return false;
	}
}

function hasRulerOrExalt(ary){
	if(!ary || !Array.isArray(ary) || ary.length === 0){
		return false;
	}
	for(let i=0; i<ary.length; i++){
		if(ary[i] === 'ruler' || ary[i] === 'exalt'){
			return true;
		}
	}
	return false;
}

export function keepReceptionLine(item, abnormal = false, onlyRulerExaltReception = false){
	if(!onlyRulerExaltReception){
		return true;
	}
	if(!item){
		return false;
	}
	const supplierOk = hasRulerOrExalt(item.supplierRulerShip);
	if(!abnormal){
		return supplierOk;
	}
	const beneficiaryOk = hasRulerOrExalt(item.beneficiaryDignity);
	return supplierOk || beneficiaryOk;
}

export function keepMutualLine(item, onlyRulerExaltReception = false){
	if(!onlyRulerExaltReception){
		return true;
	}
	if(!item || !item.planetA || !item.planetB){
		return false;
	}
	return hasRulerOrExalt(item.planetA.rulerShip) && hasRulerOrExalt(item.planetB.rulerShip);
}

export function asNameList(ids){
	if(!ids || ids.length === 0){
		return '';
	}
	return ids.map((id)=>msg(id)).filter(Boolean).join(' , ');
}

// [WP-34] 收敛单源(fortuneChartPrimitives)
// [移植改动 2] getObjectsMap 已改为顶部 ESM import（原为 require('./fortuneChartPrimitives')）。

export function getStarsMap(chartObj){
	const map = {};
	const chart = chartObj && chartObj.chart ? chartObj.chart : null;
	if(!chart || !chart.stars){
		return map;
	}
	for(let i=0; i<chart.stars.length; i++){
		const star = chart.stars[i];
		map[star.id] = star.stars || [];
	}
	return map;
}

export function dignityText(ary){
	if(!ary || ary.length === 0){
		return '游走';
	}
	return ary.map((item)=>msg(item)).join('，');
}

export function formatSpeed(obj){
	if(!obj){
		return '';
	}
	let speed = `${round3(obj.lonspeed)}度`;
	if(obj.lonspeed < 0){
		speed += '；逆行';
	}
	const deltaSpeed = Math.abs((obj.lonspeed || 0) - (obj.meanSpeed || 0));
	if(deltaSpeed > 1){
		speed += obj.lonspeed > obj.meanSpeed ? '; 快速' : '; 慢速';
	}else if(obj.lonspeed < 0.003 && obj.lonspeed > 0){
		speed += '; 停滞';
	}else{
		speed += '; 平均';
	}
	return speed;
}

export function ruleshipText(arr){
	if(!arr || arr.length === 0){
		return '';
	}
	return arr.map((item)=>msg(item)).join('+');
}

export function aspectText(asp){
	if(asp === undefined || asp === null){
		return '';
	}
	const n = Number(asp);
	if(Number.isNaN(n)){
		return `${asp}`;
	}
	return `${n}˚`;
}

export function formatStarsLines(stars){
	if(!stars || stars.length === 0){
		return [];
	}
	const lines = [];
	for(let i=0; i<stars.length; i++){
		const item = stars[i];
		const sname = item.length > 4 ? item[4] : msg(item[0]);
		const deg = splitDegree(item[2]);
		lines.push(`${sname}：${Math.abs(deg[0])}˚${msg(item[1])}${Math.abs(deg[1])}分`);
	}
	return lines;
}

// [0f] 古典口径 23 键 → 人话短语（仅非默认键成行;全默认返回 ''=零增行）。
// 值翻译与「星盘设置」抽屉/挂载齿轮同语义;WP-1 spec 单源落地后本表改由 spec 派生(消费点不动)。
const CLS_CALIBRE_LABELS = {
	termsVariant: { label: '界系', map: { 1: '托勒密·校勘本', 2: '托勒密·经典传本', 3: '迦勒底(推演)', 4: '自定义界表' } },
	geminiBoundEmended: { label: '双子界序', map: { 1: '校勘对调' } },
	leoBoundFirst: { label: '狮子首界', map: { 1: '土星优先' } },
	triplicity: { label: '三分集', map: { Ptolemaic: '托勒密二主', PtolemaicWaterVariant: '托勒密·水象变体' } },
	westNodeType: { label: '月交点', map: { true: '真交点' } },
	sectBuffer: { label: '区分判定', map: { ptolemy5: 'Ptolemy 5°缓冲', apparent: '视地平(含折射)' } },
	lotReversal: { label: '福点', map: { 0: '恒昼式(不随昼夜反转)' } },
	houseCuspAdvance: { label: '落宫宫头前移', fmt: (v) => `${v}°` },
	cazimiOrb: { label: '日心 cazimi', fmt: (v) => `${Math.round(Number(v) * 60)}′` },
	combustOrb: { label: '燃烧上界', fmt: (v) => `${v}°` },
	underBeamsOrb: { label: '日光束外界', fmt: (v) => `${v}°` },
	vocMode: { label: '空亡口径', map: { by_orb: '容许度12°30′', by_sign_perfect: '本座内须完成(现代)', by_sign_orb: '本座内入容许度(16c)', kenodromia: '30°法(希腊化)', exempt4: '无入相+四座豁免(中世纪)' } },
	vocIncludeOuter: { label: '空亡计三王星', map: { 1: '开' } },
	fixedStarOrb: { label: '恒星平轨', fmt: (v) => `${v}°` },
	fixedStarOrbMode: { label: '恒星轨档', map: { byMagnitude: '按星等' } },
	antisciaOrb: { label: '映点容许度', fmt: (v) => `${v}°` },
	viaCombustaVariant: { label: '燃烧之路', map: { narrow: '窄口径(天秤28°–天蝎7°)', scorpioFull: '天秤后15°+天蝎全宫', bothFull: '天秤+天蝎全段' } },
	lotsDocReverse: { label: '四点文档序公式', map: { 1: '开' } },
	nodeExaltation: { label: '交点入旺', map: { 1: '开' } },
	// [WP-2] 天文口径批(sectBuffer 视地平档已由上表 map 覆盖)
	combustOwnChariotExempt: { label: '免燃烧例外', map: { 1: '界内三分内免(own chariot)' } },
	westLilithType: { label: '黑月', map: { true: '真实远地点' } },
	topocentricMoon: { label: '月亮视差', map: { 1: '站心修正' } },
	stationMarking: { label: '留驻判定', map: { exactWindow: '距留点≤1日', distance: '距留点≤2′', absSpeed: '日速<1′', relSpeed: '日速<3%均速' } },
	// [WP-3] 希腊点变体批
	hermeticLotsReversal: { label: '七星点', map: { 0: '恒同式(批判本校勘)' } },
	erosConstruction: { label: '爱欲·必然构成', map: { valens: 'Valens 式(福点·精神系)' } },
	lotFortuneVariant: { label: '福点变体', map: { moonAboveNight: '月在地平上恒夜式' } },
	lotFatherCombustAlt: { label: '父点', map: { 1: '土星伏替代式(Dorotheus 系)' } },
	lotProjection: { label: '点度计数', map: { sign: '整星座投射' } },
	// [WP-4] 尊贵与判定批
	dignityDebilities: { label: '弱陷负分', map: { 0: '不计负分' } },
	almutenTripMode: { label: 'Almuten 三分', map: { sectRulerOnly: '仅当值主' } },
	planetaryHourMethod: { label: '行星时', map: { unequal: '昼夜不等时(传统)', equal24: '廿四时等分' } },
	sunriseMode: { label: '日出 / 日没', map: { apparent: '日面上缘 · 含大气折射' } },
	// [WP-5a] 容许度体系批
	orbSystem: { label: '容许度体系', map: { byAspect: '按相位名', wholeSign: '整星座位相', wholeSignMoiety: '整星座内半距和' } },
	luminaryOrbBonus: { label: '发光体·四轴加成', fmt: (v) => `${v}%` },
	// [WP-5b] 相位对象扩展
	aspectIncludeCusps: { label: '宫头相位', map: { 1: '开(≤3°)' } },
	aspectIncludeLots: { label: '点位相位', map: { 1: '开(受体·≤3°)' } },
	aspectIncludeMidpoints: { label: '中点相位', map: { 1: '开(日月四轴·硬相≤1.5°)' } },
	// [WP-6] 返照专项
	solarReturnVariant: { label: '太阳返照法', map: { hellenistic: '希腊式(月定上升)' } },
	returnLatitudeMode: { label: '返照落宫', map: { withLatitude: '计入黄纬(Umar al-Tabari 法)' } },
	// [WP-8] 灵学扩展
	vulcanCalc: { label: '祝融星', map: { weston: '轨道根数法', baker: '水星系推算' } },
};
// 头七键的「默认值」(与 classicalChartGlobals 同表;数值键由 helper 判非默认,此表只管头键)。
const CLS_CALIBRE_HEAD_DEFAULTS = {
	termsVariant: 0, geminiBoundEmended: 0, leoBoundFirst: 0, triplicity: 'Dorothean',
	westNodeType: 'mean', sectBuffer: 'geo', lotReversal: 1,
};

function classicalCalibrePhrase(key, value){
	const spec = CLS_CALIBRE_LABELS[key];
	if(!spec){ return `${key}=${value}`; }
	if(spec.map && spec.map[value] !== undefined){ return `${spec.label}=${spec.map[value]}`; }
	if(spec.fmt){ return `${spec.label}=${spec.fmt(value)}`; }
	return `${spec.label}=${value}`;
}

export function buildClassicalCalibreLine(fields){
	const parts = [];
	// 头七键:fields 值 ≠ 默认才成短语(与 fieldsToParams 条件透传同判)。
	Object.keys(CLS_CALIBRE_HEAD_DEFAULTS).forEach((k) => {
		const v = fieldValue(fields, k);
		if(v === undefined || v === null){ return; }
		const norm = (CLS_CALIBRE_HEAD_DEFAULTS[k] === 0 || CLS_CALIBRE_HEAD_DEFAULTS[k] === 1) ? parseInt(`${v}`, 10) : `${v}`;
		if(norm !== CLS_CALIBRE_HEAD_DEFAULTS[k] && !Number.isNaN(norm)){
			parts.push(classicalCalibrePhrase(k, norm));
		}
	});
	// 二/四批+三开关:直接复用请求体单源(仅非默认产键;starOrb/starOrbMode 映回前端名翻译)。
	// [F7] spec 单源化后 overrides 也含头七键 → 跳过已在上循环产过短语的键(否则非默认头键重复行);
	// customTermsDay/Night 是嵌套表体、userAyanT0/Deg 是历元参数,无人话词条 → 以「自定义界表/自定义历元」概括,绝不倾倒数组。
	const HEAD_DONE = new Set(Object.keys(CLS_CALIBRE_HEAD_DEFAULTS));
	const ov = classicalBackendOverridesFromFields(fields);
	let customTermsNoted = false;
	Object.keys(ov).forEach((k) => {
		if(HEAD_DONE.has(k)){ return; }
		if(k === 'customTermsDay' || k === 'customTermsNight'){
			if(!customTermsNoted){ parts.push('界表=自定义(编辑器存表)'); customTermsNoted = true; }
			return;
		}
		if(k === 'userAyanT0' || k === 'userAyanDeg'){ return; }   // siderealAyanamsa='user' 短语已涵盖
		const front = k === 'starOrb' ? 'fixedStarOrb' : (k === 'starOrbMode' ? 'fixedStarOrbMode' : k);
		parts.push(classicalCalibrePhrase(front, ov[k]));
	});
	if(!parts.length){ return ''; }
	return `古典口径（非默认项）：${parts.join('；')}。`;
}

