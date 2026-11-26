// @ts-nocheck
// v3.12.0 riziEngine personBazi/hehunPair and ZWConst explicit-school helpers.
// Existing computeBazi supplies the same source-shaped four pillars and school results.
import { computeBazi as buildLocalBaziResult } from "../platform/offline/offlineBazi";
import { ZHI_CHONG, ZHI_SANHE_JU, NAYIN_60 } from "../platform/fengshui/fengshuiData";
import { SiHuaTables, ZWSihuaCustom, ZWSchool, normalizeSihuaCustomTable } from "../platform/zeri/ZWConst";
export { ZWSchool };
export { zwSihuaSchoolLabel } from "../platform/ziwei/sihuaSchoolLabel";
const ZHI_SHENGXIAO = { 子: '鼠', 丑: '牛', 寅: '虎', 卯: '兔', 辰: '龙', 巳: '蛇', 午: '马', 未: '羊', 申: '猴', 酉: '鸡', 戌: '狗', 亥: '猪' };
const GAN_WX = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const ZHI_WX = { 子: '水', 亥: '水', 寅: '木', 卯: '木', 巳: '火', 午: '火', 申: '金', 酉: '金', 辰: '土', 戌: '土', 丑: '土', 未: '土' };
// 地支六合。
const ZHI_HE6 = { 子: '丑', 丑: '子', 寅: '亥', 亥: '寅', 卯: '戌', 戌: '卯', 辰: '酉', 酉: '辰', 巳: '申', 申: '巳', 午: '未', 未: '午' };
// 地支相刑（三刑 + 自刑）：无恩寅巳申·持势丑戌未·无礼子卯·自刑辰午酉亥。
const ZHI_XING = { 寅: '巳', 巳: '申', 申: '寅', 丑: '戌', 戌: '未', 未: '丑', 子: '卯', 卯: '子', 辰: '辰', 午: '午', 酉: '酉', 亥: '亥' };
// 五行生克（纳音年命合婚用）。生：木→火→土→金→水→木；克：木克土·土克水·水克火·火克金·金克木。
const WX_SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const WX_KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

// 用神取法(params.school)→ 多派对照里对应的那一派;传统综合 / 盲派 / 纳音古法不单列喜忌,取扶抑派(与默认同)
const YONGSHEN_SCHOOL_NAME = { fuyi: '扶抑派', geju: '格局派', tiaohou: '调候派', bingyao: '病药派', tongguan: '通关派' };
function pickYongshen(gy, school) {
	const g = gy || {};
	const want = YONGSHEN_SCHOOL_NAME[school];
	const hit = want && Array.isArray(g.schools) ? g.schools.find((s) => s && s.school === want) : null;
	if (hit) { return { ys: hit, school: hit.school, fallback: false }; }
	const base = g.yongshen || {};
	return { ys: base, school: base.school || '扶抑派', fallback: !!school && !YONGSHEN_SCHOOL_NAME[school] ? true : !!want };
}

// 从生辰参数抽取择日所需八字要素（复用本地八字引擎，取年命/日主/用神喜忌）。
// 喜忌按 params.school 所选的那一派(没选 = 扶抑派,与此前相同);返回所用派别供标注。
export function personBazi(params) {
	const r = buildLocalBaziResult(params);
	const fc = r.bazi.fourColumns;
	const picked = pickYongshen(r.bazi.gejuYongShen, params && params.school);
	const ys = picked.ys || {};
	const yearGZ = fc.year.ganZhi;
	const yearZhi = fc.year.branch.cell;
	const dayGan = fc.day.stem.cell;
	const dayZhi = fc.day.branch.cell;
	return {
		yearGZ, yearZhi, shengxiao: ZHI_SHENGXIAO[yearZhi],
		dayGZ: fc.day.ganZhi, dayGan, dayZhi, dayGanWx: GAN_WX[dayGan],
		hourGZ: fc.time && fc.time.ganZhi ? fc.time.ganZhi : '',   // 时柱外露(供断言/展示;此前 time 传错形时柱恒子时无从察觉)
		monthGZ: fc.month && fc.month.ganZhi ? fc.month.ganZhi : '',   // 月柱外露(两人四柱逐柱对照用;择日评分不读)
		xi: Array.isArray(ys.xi) ? ys.xi : [],
		ji: Array.isArray(ys.ji) ? ys.ji : [],
		verdict: ys.verdict || '',
		ysSchool: picked.school,
		ysFallback: picked.fallback,
		nayinYear: (NAYIN_60[yearGZ] || {}).name || '',
		nayinYearWx: (NAYIN_60[yearGZ] || {}).wuxing || '',
	};
}

// 跨人合婚：年命相冲 / 三合 / 六合 / 纳音生克（纯查表）。
export function hehunPair(a, b) {
	if (!a || !b || !a.yearZhi || !b.yearZhi) { return null; }
	const chong = ZHI_CHONG[a.yearZhi] === b.yearZhi;
	// 三合加 ZHI_SANHE_JU[a] 真值守卫：否则两个非地支串 undefined===undefined 误报三合（与 scoreDayForPerson 对齐）。
	const sanhe = !chong && a.yearZhi !== b.yearZhi && !!ZHI_SANHE_JU[a.yearZhi] && ZHI_SANHE_JU[a.yearZhi] === ZHI_SANHE_JU[b.yearZhi];
	const liuhe = ZHI_HE6[a.yearZhi] === b.yearZhi;
	// 纳音年命五行生克：相生最吉 / 比和次吉 / 相克凶。旧代码把「同五行」误标「相生」，且不识真相生/相克。
	const wa = a.nayinYearWx; const wb = b.nayinYearWx;
	const nayinBihe = !!wa && wa === wb;
	const nayinSheng = !!wa && !!wb && !nayinBihe && (WX_SHENG[wa] === wb || WX_SHENG[wb] === wa);
	const nayinKe = !!wa && !!wb && !nayinBihe && (WX_KE[wa] === wb || WX_KE[wb] === wa);
	let verdict = '平';
	let jx = 'neutral';
	if (chong) { verdict = '年命六冲（相冲）'; jx = 'bad'; }
	else if (sanhe) { verdict = '年命三合'; jx = 'good'; }
	else if (liuhe) { verdict = '年命六合'; jx = 'good'; }
	else if (nayinSheng) { verdict = '纳音相生'; jx = 'good'; }
	else if (nayinBihe) { verdict = '纳音比和（同五行）'; jx = 'good'; }
	else if (nayinKe) { verdict = '纳音相克'; jx = 'bad'; }
	return { chong, sanhe, liuhe, nayinHe: nayinBihe, nayinSheng, nayinKe, verdict, jx, nayinA: a.nayinYear, nayinB: b.nayinYear };
}


export function sihuaTableFor(school, customTable){
	const s = school;
	if(s === 'custom'){
		const own = customTable !== undefined && customTable !== null && customTable !== '' ? normalizeSihuaCustomTable(customTable) : null;
		if(own){ return own; }
		if(ZWSihuaCustom.override && typeof ZWSihuaCustom.override === 'object'){ return ZWSihuaCustom.override; }
		try{
			const c = JSON.parse(localStorage.getItem('ziweiSihuaCustom'));
			if(c && typeof c === 'object'){ return c; }
		}catch(e){ /* 解析失败回退 */ }
		return SiHuaTables.beipai;
	}
	return SiHuaTables[s] || SiHuaTables.beipai;
}

