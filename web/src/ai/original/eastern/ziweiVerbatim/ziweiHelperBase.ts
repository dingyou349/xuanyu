// @ts-nocheck
import * as d3 from 'd3';
import * as ZWConst from './ZWConst';
import * as TB from './ziweiTables';
import { xiaoxianClockwiseFor, xiaoxianAgesForHouse, isYangGan as coreIsYangGan } from './ziweiCore';
import { placeKuiYue, placeHuoLing } from './ziweiSchools';
import { ZWEngineOptions } from './ziweiOptions';

export let DiZi = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
let DiZiMap = new Map();

let HuaLuMap = new Map();
let HuaQuanMap = new Map();
let HuaKeMap = new Map();
let HuaJiMap = new Map();

let HuaMaps = [HuaLuMap, HuaQuanMap, HuaKeMap, HuaJiMap];

function initHuaMap(){
	let ganhua = ZWConst.getActiveSiHuaGan();
	for(let gan in ganhua){
		let stars = ganhua[gan];
		for(let i=0; i<4; i++){
			let map = HuaMaps[i];
			let hua = map.get(stars[i]);
			if(hua === undefined || hua === null){
				hua = gan;
			}else{
				hua = hua + gan;
			}
			map.set(stars[i], hua);
		}
	}
}

// ===== P0-4 杂曜/十二神 显示开关（localStorage；四化盘主盘是否渲染 Others/Small 组） =====
export function zwShowOthers(){ const v = localStorage.getItem('ziweiShowOthers'); return v === null ? true : v === '1'; }
export function zwShowSmall(){ return localStorage.getItem('ziweiShowSmall') === '1'; }
export function zwShowStarLight(){ const v = localStorage.getItem('ziweiShowStarLight'); return v === null ? true : v === '1'; }
// 「农历 … X时」那一位:后端盘的 nongli.time 是时干支;本地历算盘的 nongli 不带时,取四柱时柱的支(与盘上四柱同一份)。
export function zwLunarHourZhi(chart){
	const pick = (raw)=>{ const s = `${raw || ''}`.trim().replace(/时$/, ''); return s.length >= 2 ? s.charAt(1) : s.charAt(0); };
	const nl = (chart && chart.nongli) || {};
	if(nl.time){ return pick(nl.time); }
	const fc = chart && chart.fourColumns && chart.fourColumns.time;
	if(fc && (fc.ganzi || fc.ganZhi)){ return pick(fc.ganzi || fc.ganZhi); }
	const fp = chart && chart.fourPillars;
	const fpTime = typeof fp === 'string' ? (fp.trim().split(/\s+/)[3] || '') : (fp && fp.time ? `${fp.time}` : '');
	return fpTime ? pick(fpTime) : '';
}

// ===== [D1] 盘面显示开关族A(纯显示层:localStorage+bump 广播;默认值=现状零回归) =====
function lsFlag(key, dflt){
	let v = null;
	try{ v = localStorage.getItem(key); }catch(e){ /* SSR/隐私模式回落默认 */ }
	return v === null ? dflt : v === '1';
}
export function zwShowLaiyin(){ return lsFlag('ziweiShowLaiyin', true); }          // 来因标记,默认开
export function zwShowBodyPalace(){ return lsFlag('ziweiShowBodyPalace', true); }  // 身宫标记,默认开(两盘统一)
export function zwSixEvilBlack(){ return lsFlag('ziweiSixEvilBlack', false); }     // 六煞黑字,默认关
export function zwShowShaHuagai(){ return lsFlag('ziweiShowShaHuagai', true); }    // 华盖/劫煞/咸池,默认开
export function zwShowShaSande(){ return lsFlag('ziweiShowShaSande', true); }      // 天德/月德,默认开
export function zwShowShaTaizuo(){ return lsFlag('ziweiShowShaTaizuo', true); }    // 三台/八座/恩光/天贵,默认开
export function zwZihuaAlways(){ return lsFlag('ziweiZihuaAlways', false); }       // 自化常显,默认关
// [D2] 宫格增量信息族(默认全关=现状)
export function zwShowMingSihua(){ return lsFlag('ziweiShowMingSihua', false); }       // 命宫干四化徽
export function zwShowDaySihua(){ return lsFlag('ziweiShowDaySihua', false); }         // 日干四化徽
export function zwShowYearAges(){ return lsFlag('ziweiShowYearAges', false); }         // 流年岁数条
export function zwShowXiaoxianAges(){ return lsFlag('ziweiShowXiaoxianAges', false); } // 小限岁数条
export function zwShowXiaoxianLayer(){ return lsFlag('ziweiShowXiaoxianLayer', false); } // [D3] 小限叠宫层(盘上「限X」标签),默认关
export function zwShowSfszLine(){ return lsFlag('ziweiShowSfszLine', true); }      // [D4] 对宫指示线(点宫后中宫画被点宫↔对宫虚线),默认开(静态盘零变化)
export function zwCenterContent(){                                                  // [D4] 中宫内容:clean(默认现状)/bazi(四柱+主星要素)/full(全量)
	let v = null;
	try{ v = localStorage.getItem('ziweiCenterContent'); }catch(e){ /* noop */ }
	return v === 'bazi' || v === 'full' ? v : 'clean';
}

// [D2] 命宫干:命宫宫干首字(两盘 houses 结构同源;缺盘/缺宫返 null 不画=best-effort)。
export function mingGanOf(chartObj){
	try{
		const i = chartObj && chartObj.lifeHouseIndex;
		const gz = chartObj && chartObj.houses && chartObj.houses[i] && chartObj.houses[i].ganzi;
		return gz ? `${gz}`.charAt(0) : null;
	}catch(e){ return null; }
}
// [D2] 日干:本地盘 fourColumns 口径优先(晚子时进位正确),Java 盘 bazi 两路回落;全缺不画。
export function dayGanOf(chartObj){
	if(!chartObj){ return null; }
	try{
		const fc = chartObj.fourColumns && chartObj.fourColumns.day && (chartObj.fourColumns.day.ganzi || chartObj.fourColumns.day.ganZhi);
		if(fc){ return `${fc}`.charAt(0); }
	}catch(e){ /* fallthrough */ }
	try{
		if(chartObj.bazi && chartObj.bazi.dayGanZi){ return `${chartObj.bazi.dayGanZi}`.charAt(0); }
	}catch(e){ /* fallthrough */ }
	try{
		const gz = chartObj.bazi && chartObj.bazi.bazi && chartObj.bazi.bazi.day && chartObj.bazi.bazi.day.ganzi;
		if(gz){ return `${gz}`.charAt(0); }
	}catch(e){ /* fallthrough */ }
	return null;
}
// [D2] 流年岁列:宫支相对生年支的首轮虚岁,而后每 12 年一轮。count 默认 8(~百岁内)。
export function yearAgesOf(houseZhi, yearZi, count = 8){
	const hi = getHouseZiIndex(houseZhi);
	const yi = getHouseZiIndex(yearZi);
	if(hi === undefined || hi === null || yi === undefined || yi === null || hi < 0 || yi < 0){ return []; }
	const first = ((hi - yi) % 12 + 12) % 12 + 1;
	const out = [];
	for(let k = 0; k < count; k++){ out.push(first + k * 12); }
	return out;
}
// [B15b] 小限顺逆(chart 版包装,单一真值源=ziweiCore 纯函数):读 ZWEngineOptions.xiaoxianMode
// (挂载/导出期由 builder SWITCH_KEYS 临时覆盖,消费期现算天然跟随)。惰性 require 照 kuiYue 先例防加载序。
// 性别:Java 顶层 gender 三形态优先,裸本地引擎盘(assembleNatalChart 原始形状,仅 male bool)回退;
// 年干阴阳:yearGan 判定优先(两种盘原生都有;chart.yearPolar 仅 Java 顶层字段,裸本地盘缺)。
function chartMale(chart){
	if(chart && chart.gender !== undefined && chart.gender !== null){
		return chart.gender === 'Male' || chart.gender === 1 || chart.gender === '1';
	}
	return !!(chart && chart.male === true);
}
function chartYearYang(chart){
	if(chart && chart.yearGan){ return coreIsYangGan(chart.yearGan); }
	return !!(chart && chart.yearPolar === 'Positive');
}
function xiaoxianModeNow(){
	try{ return `${ZWEngineOptions.xiaoxianMode || '0'}`; }catch(e){ return '0'; }
}
export function xiaoxianClockwise(chart){
	if(!chart){ return true; }
	return xiaoxianClockwiseFor(xiaoxianModeNow(), chartMale(chart), chartYearYang(chart));
}
// [B15b] 某宫小限岁列(渲染期现算,随「小限顺逆」档跟随)。现算条件不足(缺盘/缺年支/缺宫支)返 null,
// 由消费端回退排盘期 smallDirection(排盘数据恒默认口径,仅作保底)。
export function xiaoxianAgesOf(chart, houseZhi, maxAge = 100){
	if(!chart || !chart.yearZi || !houseZhi){ return null; }
	const startZhi = TB.XIAOXIAN_START[chart.yearZi];
	if(!startZhi){ return null; }
	const ages = xiaoxianAgesForHouse(xiaoxianModeNow(), chartMale(chart), chartYearYang(chart), startZhi, houseZhi, maxAge);
	return ages.length ? ages : null;
}
// [D2] 岁数条排版:数列→空格串,超出截断加省略号(纯函数,金标锁)。
export function formatAgeStrip(ages, maxCount = 8){
	const arr = Array.isArray(ages) ? ages : [];
	if(!arr.length){ return ''; }
	const shown = arr.slice(0, maxCount);
	return shown.join(' ') + (arr.length > maxCount ? '…' : '');
}

// [D1] 六煞黑字:集合={擎羊陀罗火铃空劫};'天空'为空劫古名档(kongNaming=book)的地空显示名兜底。
// 仅煞曜组消费本函数——杂曜组的年支系天空走 Others 色不经此,天刑/天姚/咸池等保持煞曜红。
export const SIX_EVIL_NAMES = ['擎羊', '陀罗', '火星', '铃星', '地空', '地劫', '天空'];
export function colorForEvilStar(name){
	if(zwSixEvilBlack() && SIX_EVIL_NAMES.indexOf(name) >= 0){
		return ZWConst.ZWColor.StarSixEvilStroke;
	}
	return ZWConst.ZWColor.StarEvilStroke;
}

// [D1] 神煞三组显示过滤(纯显示层,列宽计算前调用;绝不动 chart 数据层)。
// 三开关默认全开→返回原引用=零开销零变化。同名双份(如年支系/月系重复)不去重,各自受同一开关辖。
const SHENSHA_G_HUAGAI = ['华盖', '劫煞', '咸池'];
const SHENSHA_G_SANDE = ['天德', '月德'];
const SHENSHA_G_TAIZUO = ['三台', '八座', '恩光', '天贵'];
export function filterShenshaForDisplay(arr){
	const dropHuagai = !zwShowShaHuagai();
	const dropSande = !zwShowShaSande();
	const dropTaizuo = !zwShowShaTaizuo();
	if(!dropHuagai && !dropSande && !dropTaizuo){ return arr; }
	return (arr || []).filter((s)=>{
		const n = s && s.name;
		if(!n){ return true; }
		if(dropHuagai && SHENSHA_G_HUAGAI.indexOf(n) >= 0){ return false; }
		if(dropSande && SHENSHA_G_SANDE.indexOf(n) >= 0){ return false; }
		if(dropTaizuo && SHENSHA_G_TAIZUO.indexOf(n) >= 0){ return false; }
		return true;
	});
}

// 🔴 纯显示层开关的重绘广播(2026-07-31 运行时死开关审计实证)。
//    病灶:ZiWeiInput.redrawChart() 靠「把同一份时间字段原样再传一次」来求重绘,
//    但杂曜/十二神是**纯显示层**、不进排盘请求体 —— 参数逐字节相等必被 requestDedupe 命中,
//    chart 对象不变 → ZiWeiChart 不重渲染 → localStorage 明明写了 0,盘上杂曜纹丝不动。
//    改走「写仓 + 广播」(同 divinationJudgeGlobals 范式):盘面组件监听事件自重绘,
//    与排盘请求彻底解耦,不再借道 fields 假装数据变了。
export const ZIWEI_DISPLAY_EVENT = 'xuanyu:ziwei-display-changed';

export function bumpZwDisplayRev(key, value){
	if(typeof window === 'undefined' || typeof window.dispatchEvent !== 'function'){ return; }
	try{
		window.dispatchEvent(new CustomEvent(ZIWEI_DISPLAY_EVENT, { detail: { key: key, value: value } }));
	}catch(e){ /* 老内核无 CustomEvent 构造器:退化为不广播,行为同改动前 */ }
}

// P1-A：切流派后必须失效四化缓存并按新表重建（getSiHua 用 size===0 懒初始化，不显式清不会重算）。
export function resetHuaMap(){
	HuaLuMap.clear();
	HuaQuanMap.clear();
	HuaKeMap.clear();
	HuaJiMap.clear();
	initHuaMap();
}

export function getHouseZiIndex(zi){
	if(ZWConst.HouseZiMap.size === 0){
		for(let i=0; i<ZWConst.HouseZi.length; i++){
			ZWConst.HouseZiMap.set(ZWConst.HouseZi[i], i);
		}
	}
	return ZWConst.HouseZiMap.get(zi);
}

export function getSiHua(star, gan){
	if(HuaLuMap.size === 0){
		initHuaMap();
	}

	let lu = HuaLuMap.get(star);
	let quan = HuaQuanMap.get(star);
	let ke = HuaKeMap.get(star);
	let ji = HuaJiMap.get(star);
	if(lu !== undefined && lu !== null && lu.indexOf(gan) >= 0){
		return ZWConst.SiHua.hua[0];
	}
	if(quan !== undefined && quan !== null && quan.indexOf(gan) >= 0){
		return ZWConst.SiHua.hua[1];
	}
	if(ke !== undefined && ke !== null && ke.indexOf(gan) >= 0){
		return ZWConst.SiHua.hua[2];
	}
	if(ji !== undefined && ji !== null && ji.indexOf(gan) >= 0){
		return ZWConst.SiHua.hua[3];
	}
	return null;
}

export function isDirCloseWise(chartobj){
	let gender = chartobj.gender;
	let polar = chartobj.yearPolar;
	if((gender === 'Male' && polar === 'Positive') 
		|| (gender === 'Female' && polar === 'Negative') ){
		return true;
	}
	return false;
}

export function getDouJun(zidou, yearzi){
	if(DiZiMap.size === 0){
		for(let i=0; i<DiZi.length; i++){
			DiZiMap.set(DiZi[i], i);
		}
	}
	let ziidx = DiZiMap.get(zidou);
	let yearziIdx = DiZiMap.get(yearzi);

	let idx = (ziidx + yearziIdx) % 12;
	return DiZi[idx];
}


