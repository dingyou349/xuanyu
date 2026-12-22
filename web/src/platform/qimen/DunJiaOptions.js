/**
 * 奇门遁甲设置选项与枚举字典 (DunJia UI Options & Preset Enums)
 * 供左侧设置面板、自定义选项弹窗及奇门排盘引擎统一调用的单一真值源。
 */

export const SEX_OPTIONS = [
	{ value: 1, label: '男' },
	{ value: 0, label: '女' },
];

export const DATE_TYPE_OPTIONS = [
	{ value: 0, label: '公历' },
	{ value: 1, label: '农历' },
];

export const LEAP_MONTH_OPTIONS = [
	{ value: 0, label: '不闰月' },
	{ value: 1, label: '使用闰月' },
];

export const XUSHI_OPTIONS = [
	{ value: 0, label: '虚岁' },
	{ value: 1, label: '实岁' },
];

export const JIEQI_OPTIONS = [
	{ value: 0, label: '节气按天' },
	{ value: 1, label: '节气按分' },
];

export const PAIPAN_OPTIONS = [
	{ value: 0, label: '年家奇门' },
	{ value: 1, label: '月家奇门' },
	{ value: 2, label: '日家奇门' },
	{ value: 3, label: '时家奇门' },
	{ value: 4, label: '刻家奇门' },
	{ value: 6, label: '日家·古籍金函系' },
];

export const JINHAN_MENPAI_OPTIONS = [
	{ value: 'book', label: '书表直录（默认）' },
	{ value: 'shun', label: '全顺变体（休门北起顺布）' },
];

export const KEJIA_FENDUN_OPTIONS = [
	{ value: 'zihou', label: '子后阳·午后阴（默认）' },
	{ value: 'jieqi', label: '按节气分遁（冬至后阳）' },
];

export const DAYJIA_JU_OPTIONS = [
	{ value: 'yiyuan', label: '六十日一局（默认）' },
	{ value: 'shitian', label: '十日一局（逐旬换元）' },
	{ value: 'yitian', label: '一日一局（逐日推移）' },
];

export const ZHISHI_OPTIONS = [
	{ value: 0, label: '天禽值符-死门' },
	{ value: 1, label: '天禽值符-阴阳遁' },
	{ value: 2, label: '天禽值符-节气' },
	{ value: 3, label: '天禽值符-阳遁死门·阴遁生门' },
];

export const YUEJIA_QIJU_OPTIONS = [
	{ value: 0, label: '年符头' },
	{ value: 1, label: '年支' },
	{ value: 2, label: '逐月换局（一月一局）' },
];

export const YEAR_GZ_OPTIONS = [
	{ value: 0, label: '年干支-正月初一' },
	{ value: 1, label: '年干支-立春当天' },
	{ value: 2, label: '年干支-立春交接' },
];

export const MONTH_GZ_OPTIONS = [
	{ value: 0, label: '月干支-节交接当天' },
	{ value: 1, label: '月干支-节交接时刻' },
];

export const DAY_GZ_OPTIONS = [
	{ value: 0, label: '日干支-晚子时按当天' },
	{ value: 1, label: '日干支-晚子时按明天' },
];

export const DAY_SWITCH_OPTIONS = [
	{ value: 1, label: '23点算第二天' },
	{ value: 0, label: '24点算第二天' },
];

export const QIJU_METHOD_OPTIONS = [
	{ value: 'zhirun', label: '置闰' },
	{ value: 'chaibu', label: '拆补' },
	{ value: 'maoshan', label: '茅山' },
	{ value: 'wurun', label: '无闰' },
	{ value: 'shuzi', label: '阴盘·报数' },
];

// 时家另有「阴盘·时间起局」(年支序 + 农历月 + 农历日 + 时支序,除九取余,余 0 作 9;阴阳遁只按冬至 / 夏至分)
export const QIJU_YINPAN_TIME = { value: 'yinpan_time', label: '阴盘·时间起局' };
export const QIJU_METHOD_SHIJIA_OPTIONS = [...QIJU_METHOD_OPTIONS, QIJU_YINPAN_TIME];

export const QIJU_METHOD_NONSHI_OPTIONS = [
	{ value: 'zhirun', label: '本家默认' },
	{ value: 'shuzi', label: '阴盘·报数' },
];

export function qijuMethodUsesJieqiFa(paiPanType){
	const t = Number(paiPanType);
	return t === 3 || t === 4;
}

export function qijuMethodOptionsFor(paiPanType){
	if(Number(paiPanType) === 3){ return QIJU_METHOD_SHIJIA_OPTIONS; }
	return qijuMethodUsesJieqiFa(paiPanType) ? QIJU_METHOD_OPTIONS : QIJU_METHOD_NONSHI_OPTIONS;
}

export const YINPAN_PRESET = { school: '转盘', jiGongMode: 'kun', godsPreset: 'baihu_xuanwu' };
export function qijuMethodOptionPatch(key, nextVal, curOptions){
	const patch = { [key]: nextVal };
	if(key !== 'qijuMethod'){ return patch; }
	const cur = curOptions || {};
	const curAnGan = cur.anGanMode;
	if(nextVal === 'yinpan_time'){
		Object.keys(YINPAN_PRESET).forEach((k)=>{ if(cur[k] !== YINPAN_PRESET[k]){ patch[k] = YINPAN_PRESET[k]; } });
		if(!curAnGan || curAnGan === 'off'){ patch.anGanMode = 'yinpan_yingan'; }
	}else if(cur.qijuMethod === 'yinpan_time' && curAnGan === 'yinpan_yingan'){
		patch.anGanMode = 'off';
	}
	return patch;
}

export function applyQijuMethodPatch(prev, next, meta){
	if(!next || typeof next !== 'object' || (meta && meta.source)){ return next; }
	const p = prev && typeof prev === 'object' ? prev : {};
	if(next.qijuMethod === p.qijuMethod){ return next; }
	return { ...next, ...qijuMethodOptionPatch('qijuMethod', next.qijuMethod, { ...next, qijuMethod: p.qijuMethod }) };
}

export function yinpanTimeJu(nongli, ganzhi){
	const n = nongli || {};
	const g = ganzhi || {};
	const ZHI = '子丑寅卯辰巳午未申酉戌亥';
	const gzRe = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/;
	const roll = (n.ziweiDayNum === undefined || n.ziweiDayNum === null) && n.dayBoundaryLunar ? n.dayBoundaryLunar : null;
	const monthNum = roll ? Number(roll.monthNum || 0) : Math.abs(Number(n.ziweiMonthNum ?? n.monthNum ?? n.monthInt ?? 0));
	const dayNum = roll ? Number(roll.dayNum || 0) : Number(n.ziweiDayNum ?? n.dayNum ?? n.dayInt ?? 0);
	const yGz = (roll && roll.yearGZ) || n.ziweiYearGZByLunar || n.yearGZByLunar || (gzRe.test(String(n.year || '')) ? n.year : '') || g.year || '';
	const y = ZHI.indexOf(String(yGz).charAt(1)) + 1;
	const h = ZHI.indexOf(String(g.time || '').charAt(1)) + 1;
	if(!(y > 0 && monthNum > 0 && dayNum > 0 && h > 0)){ return null; }
	const sum = y + monthNum + dayNum + h;
	return { ju: (sum % 9) === 0 ? 9 : (sum % 9), parts: [y, monthNum, dayNum, h], sum };
}

export function qijuMethodSelectValue(paiPanType, qijuMethod){
	if(qijuMethod === 'yinpan_time'){ return Number(paiPanType) === 3 ? 'yinpan_time' : (qijuMethodUsesJieqiFa(paiPanType) ? 'chaibu' : 'zhirun'); }
	if(qijuMethodUsesJieqiFa(paiPanType)){ return qijuMethod; }
	return qijuMethod === 'shuzi' ? 'shuzi' : 'zhirun';
}

export const ZHIRUN_LEAP_OPTIONS = [
	{ value: 9, label: '置闰·超神满9天即闰（默认·主流）' },
	{ value: 8, label: '置闰·超神满8天即闰（从宽）' },
	{ value: 10, label: '置闰·超神满10天才闰（从严）' },
];

export const ANGAN_MODE_OPTIONS = [
	{ value: 'off', label: '不用暗干（默认）' },
	{ value: 'dipan', label: '八门对应地盘干' },
	{ value: 'zhishi_fei', label: '时干加值使·飞布' },
	{ value: 'zhishi_zhuan', label: '时干加值使·转布' },
	{ value: 'manpan_fei', label: '满盘旋转飞(值符地盘宫起甲)', short: '满盘旋转飞·值符宫' },
	{ value: 'manpan_fei_wu', label: '满盘旋转飞(地盘戊宫起甲)', short: '满盘旋转飞·戊宫' },
	{ value: 'tianpan_zhuan', label: '时干加值使·按天盘干序转' },
	{ value: 'zhishi_fei_yiqi', label: '时干加值使·六仪三奇序飞布（伏吟入中：值使宫地盘干为时干）', short: '六仪三奇序·地盘同干' },
	{ value: 'zhishi_fei_yiqi_quan', label: '时干加值使·六仪三奇序飞布（伏吟入中：全伏吟）', short: '六仪三奇序·全伏吟' },
	{ value: 'zhishi_fei_yiqi_tong', label: '时干加值使·六仪三奇序飞布（伏吟入中：值符值使同宫）', short: '六仪三奇序·同宫' },
	{ value: 'yinpan_yingan', label: '阴盘隐干' },
];

export const GODS_PRESET_OPTIONS = [
	{ value: 'baihu_xuanwu', label: '两遁恒白虎玄武（默认）' },
	{ value: 'system', label: '按遁取神（阳勾陈朱雀·阴白虎玄武）' },
	{ value: 'gouchen_zhuque', label: '两遁恒勾陈朱雀' },
];

export function godsPresetApplies(o){
	const raw = (o && o.school) || '转盘';
	const sc = raw === '飞盘' || raw === '飞宫' ? '飞盘' : (raw === '混合' || raw === '飞转' ? '混合' : '转盘');
	if(sc === '飞盘'){ return false; }
	if(sc === '混合'){ return !!o && o.mixShen === 'zhuan'; }
	return true;
}

export const JIGONG_MODE_OPTIONS = [
	{ value: 'kun', label: '恒寄坤二宫（默认）' },
	{ value: 'yang_gen_yin_kun', label: '阳遁寄艮·阴遁寄坤' },
	{ value: 'yang_kun_yin_gen', label: '阳遁寄坤·阴遁寄艮' },
	{ value: 'gen', label: '恒寄艮八宫' },
	{ value: 'siwei', label: '按季寄四维（四立分界）' },
	{ value: 'bajie', label: '按八节寄八宫（一节三气）' },
];

export const SHIFT_ZHIFU_OPTIONS = [
	{ value: 'follow', label: '随盘平移（默认）' },
	{ value: 'recalc', label: '移后重定值符值使' },
];

export const SCHOOL_OPTIONS = [
	{ value: '转盘', label: '转盘（排宫）' },
	{ value: '飞盘', label: '飞盘（飞宫）' },
	{ value: '混合', label: '飞转（混合）' },
];

export const KONG_MODE_OPTIONS = [
	{ value: 'day', label: '日空' },
	{ value: 'time', label: '时空' },
];

export const MA_MODE_OPTIONS = [
	{ value: 'day', label: '日马' },
	{ value: 'time', label: '时马' },
];

export const TIME_ALG_OPTIONS = [
	{ value: 0, label: '真太阳时' },
	{ value: 1, label: '直接时间' },
];

// 移星宫数：0..7（八正宫环上顺转 n 宫）。引擎侧 normalizeShiftPalace 接受 0..7、
// 超出按 %8 归一，rotateOuterMapByShift 是通用环旋转 —— 0..7 全部可用。
// 本表此前只到 4（漏了顺转五/六/七宫），与参考端 DunJiaCalc.js::YIXING_OPTIONS 不一致。
export const YIXING_OPTIONS = [
	{ value: 0, label: '原宫' },
	{ value: 1, label: '顺转一宫' },
	{ value: 2, label: '顺转二宫' },
	{ value: 3, label: '顺转三宫' },
	{ value: 4, label: '顺转四宫' },
	{ value: 5, label: '顺转五宫' },
	{ value: 6, label: '顺转六宫' },
	{ value: 7, label: '顺转七宫' },
];

export const CHART_CATEGORY_OPTIONS = [
	{ value: 'shi', label: '事盘' },
	{ value: 'ming', label: '命盘' },
];

export const YEARJIA_JU_OPTIONS = [
	{ value: 'sanyuan', label: '六十年一局（默认）' },
	{ value: 'yinian', label: '一年一局（逐年逆退）' },
];
