/* [vendored-zeri] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/taiyi/TaiYiCalc.js
 * 原版 sha256: a9e6986a4aba622addf8b630406f709051a51a5dc0f6dcc903e3937468010348
 * 归一化 8 处声明变更（仅 import/export 模块路径改写，逐条可逆），逐条见
 *   web/tests/fixtures/zeri-original-source-oracle.json（meta.files["TaiYiCalc.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/zeri-original-source-parity.test.ts
 */// ── vendored-body-begin ──
import {
	TAIYI_STYLE_OPTIONS,
	TAIYI_ACCUM_OPTIONS,
	TAIYI_YEAR_BOUND_OPTIONS,
	TAIYI_DAY_CONST_OPTIONS,
	resolveTaiyiYearBound,
	resolveTaiyiDayConst,
	calcTaiyiPanFromKintaiyi,
	buildTaiyiSnapshotLines,
	getTaiyiStyleLabel,
	getTaiyiAccumLabel,
} from '../taiyi/TaiYiCore.js';
import request from './shims/request.js';
import { ServerRoot, ResultKey } from './constants.js';
import { buildKentangEndpoint } from './shims/kentangServiceRoot.js';
import { cachedKentangFetch } from './shims/kentangCache.js';
import buildLocalBaziResult from './baziLunarLocal.js';
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from '../yizhangjing/dayBoundary.js';
import { parseDateParts } from '../qimen/dateStrSafe.js';

export const STYLE_OPTIONS = [
	...TAIYI_STYLE_OPTIONS.slice(),
	{ value: 5, label: '太乙命法' },
];

export const ACCUM_OPTIONS = TAIYI_ACCUM_OPTIONS.slice();
export const METHOD_OPTIONS = ACCUM_OPTIONS;
export const METHOD_SOURCE_OPTIONS = [
	{ value: 0, source: '《太乙統宗寶鑑》' },
	{ value: 1, source: '《太乙金鏡式經》' },
	{ value: 2, source: '《太乙淘金歌》' },
	{ value: 3, source: '《太乙局》' },
];

export const YEAR_BOUND_OPTIONS = TAIYI_YEAR_BOUND_OPTIONS.slice();
export const DAY_CONST_OPTIONS = TAIYI_DAY_CONST_OPTIONS.slice();
const optionLabel = (list, v)=>{ const hit = list.find((o)=>o.value === v); return hit ? hit.label : ''; };

export const TENCHING_OPTIONS = [
	{ value: 0, label: '無' },
	{ value: 1, label: '有' },
];

export const SEX_OPTIONS = [
	{ value: '男', label: '男' },
	{ value: '女', label: '女' },
];

export const ROTATION_OPTIONS = [
	{ value: '固定', label: '固定' },
	{ value: '轉動', label: '轉動' },
];

export const TIME_BASIS_OPTIONS = [
	{ value: 'direct', label: '直接时间' },
	{ value: 'trueSolar', label: '真太阳时' },
];

// 用户语义(拍板,字面直觉版): after23NewDay=1「23点算第二天」=日柱进位次日(壬寅)；=0「24点算第二天」=日柱守今(辛丑)。
export const DAY_SWITCH_OPTIONS = [
	{ value: 1, label: '23点算第二天' },
	{ value: 0, label: '24点算第二天' },
];


export const GAME_THEORY_OPTIONS = [
	{ value: 0, label: '关闭' },
	{ value: 1, label: '开启' },
];

const PALACE_ORDER = ['巽', '巳', '午', '未', '坤', '申', '酉', '戌', '乾', '亥', '子', '丑', '艮', '寅', '卯', '辰'];

function normalizePalaces(palace16){
	const map = {};
	PALACE_ORDER.forEach((palace)=>{
		map[palace] = [];
	});
	(palace16 || []).forEach((item)=>{
		if(!item || !item.palace || !map[item.palace]){
			return;
		}
		map[item.palace] = Array.isArray(item.items) ? item.items.slice(0) : [];
	});
	return PALACE_ORDER.map((palace)=>({
		palace,
		items: map[palace],
	}));
}

function buildOptions(opt, pan, nongli){
	const options = opt || {};
	const style = options.style !== undefined ? options.style : (pan ? pan.style : 3);
	const isLifeStyle = style === 5;
	const tn = pan && pan.tnForPan !== undefined ? pan.tnForPan : (options.tn !== undefined ? options.tn : 0);
	const methodLabel = isLifeStyle ? '命法不适用' : getMethodLabel(tn);
	const methodSource = isLifeStyle ? '命法不适用' : getMethodSource(tn);
	return {
		styleLabel: getStyleLabel(style),
		methodLabel,
		methodSource,
		accumLabel: methodLabel,
		// [Q-101/T-01] tenching / rotation 两键已剔除:后端全仓零读取、前端零消费者的纯标签死键
		// (硬造默认值随请求发出;标签 tenchingLabel / rotationLabel 亦无人读)。
		sexLabel: options.sex || (pan && pan.sex) || '男',
		// [Q-163/T-84·SS-16] 真太阳时档在历法服务超时(nongli 为空)时 resolveCalculationDateTime 已按直接时间立局,
		//   标签曾恒写「真太阳时」→ 概览/快照如实标注本次按直接时间(计算路径不变,只改文案)。
		timeBasisLabel: options.timeBasis === 'trueSolar'
			? (nongli && nongli.birth ? '真太阳时' : '真太阳时（历法服务未回，本次按直接时间立局）')
			: '直接时间',
		daySwitchLabel: options.after23NewDay === 1 ? '23点算第二天' : '24点算第二天',
		jiStyle: style,
		yearBound: resolveTaiyiYearBound(options.yearBound),
		dayConst: resolveTaiyiDayConst(options.dayConst),
		yearBoundLabel: optionLabel(YEAR_BOUND_OPTIONS, resolveTaiyiYearBound(options.yearBound)),
		dayConstLabel: optionLabel(DAY_CONST_OPTIONS, resolveTaiyiDayConst(options.dayConst)),
		// [挂载自检 F-57] 后端因随包运行时缺 scipy 未算博弈时回传 gameTheoryUnavailable → 如实标注「本次未算」(不撒谎);
		// 依赖齐全或关闭时逐字不变。
		gameTheoryLabel: options.gameTheory === 1
			? (pan && pan.gameTheoryUnavailable ? `开启（运行时缺 ${pan.gameTheoryUnavailable}，本次未算）` : '开启')
			: '关闭',
	};
}

function safeText(value){
	return value === undefined || value === null ? '' : `${value}`;
}

function formatNongliText(nongli){
	if(!nongli){
		return '';
	}
	const year = safeText(nongli.year);
	const month = safeText(nongli.month);
	const leap = nongli.leap && month.indexOf('闰') !== 0 ? '闰' : '';
	const day = safeText(nongli.day);
	return `${year ? `${year}年` : ''}${leap}${month}${day}`.trim();
}

function pickPillar(nongli, key, flatKey){
	if(!nongli){
		return '';
	}
	const flat = safeText(nongli[flatKey]);
	if(flat){
		return flat;
	}
	const four = nongli.bazi && nongli.bazi.fourColumns ? nongli.bazi.fourColumns : null;
	const item = four && four[key] ? four[key] : null;
	return safeText((item && (item.ganzi || item.ganZhi || item.text)) || '');
}

function pillarFromFourColumns(four, key){
	const item = four && four[key] ? four[key] : null;
	return safeText((item && (item.ganzi || item.ganZhi || item.text)) || '');
}

function buildTaiyiBaziLocal(fields, options){
	if(!fields || !fields.date || !fields.time){
		return null;
	}
	try{
		return buildLocalBaziResult({
			date: fields.date.value.format('YYYY-MM-DD'),
			time: fields.time.value.format('HH:mm:ss'),
			zone: fields.zone ? fields.zone.value : undefined,
			lon: fields.lon ? fields.lon.value : undefined,
			lat: fields.lat ? fields.lat.value : undefined,
			gpsLat: fields.gpsLat ? fields.gpsLat.value : undefined,
			gpsLon: fields.gpsLon ? fields.gpsLon.value : undefined,
			gender: fields.gender ? fields.gender.value : 1,
			timeAlg: options && options.timeBasis === 'trueSolar' ? 0 : 1,
			after23NewDay: options ? options.after23NewDay : undefined,
			// v2.2.1: 太乙也要把时柱开关透传给 buildLocalBaziResult,否则 hour==23 + lateZi=0 时太乙的时柱会算错。
			lateZiHourUseNextDay: options ? options.lateZiHourUseNextDay : undefined,
			withoutLuck: true,
		});
	}catch(e){
		return null;
	}
}

// 盘上显示的四柱(单一取法):本地八字(按出生地时区与所选时间基准排,交节按绝对时刻)→ 历法服务 → 计算服务自己排的。
function displayPillars(nongli, baziLocal, pan, options){
	const four = baziLocal && baziLocal.bazi && baziLocal.bazi.fourColumns ? baziLocal.bazi.fourColumns : null;
	const own = (pan && pan.ganzhi) || {};
	const dayTimeNongli = (!four && !(options && options.timeBasis === 'trueSolar')) ? null : nongli;
	return {
		year: pillarFromFourColumns(four, 'year') || pickPillar(nongli, 'year', 'yearGanZi') || safeText(nongli && nongli.yearJieqi) || own.year || '',
		month: pillarFromFourColumns(four, 'month') || pickPillar(nongli, 'month', 'monthGanZi') || own.month || '',
		day: pillarFromFourColumns(four, 'day') || pickPillar(dayTimeNongli, 'day', 'dayGanZi') || own.day || '',
		time: pillarFromFourColumns(four, 'time') || pickPillar(dayTimeNongli, 'time', 'timeGanZi') || (dayTimeNongli && safeText(dayTimeNongli.time)) || own.time || '',
	};
}

function applyNongliDisplay(pan, nongli, baziLocal, options){
	if(!pan || (!nongli && !baziLocal)){
		return pan;
	}
	const baziNongli = baziLocal && baziLocal.bazi ? baziLocal.bazi.nongli : null;
	const localMonth = baziNongli ? safeText(baziNongli.month) : '';
	const localLeap = baziNongli && baziNongli.leap && localMonth.indexOf('闰') !== 0 ? '闰' : '';
	const localLunar = baziNongli && localMonth && safeText(baziNongli.day)
		? `${safeText(baziNongli.yearGZByLunar) ? `${safeText(baziNongli.yearGZByLunar)}年` : ''}${localLeap}${localMonth}${safeText(baziNongli.day)}`.trim()
		: '';
	return {
		...pan,
		lunarText: localLunar || (nongli && formatNongliText(nongli)) || pan.lunarText,
		// 真太阳时 与 直接时间 都稳定显示(与所选时间基准无关);随基准变的只是四柱/计算基准 —— 和八字一致
		realSunTime: (baziNongli && safeText(baziNongli.solarTime)) || (nongli && safeText(nongli.birth)) || pan.realSunTime,
		clockTime: (baziNongli && safeText(baziNongli.clockTime)) || pan.clockTime,
		jiedelta: (baziNongli && safeText(baziNongli.jiedelta)) || (nongli && safeText(nongli.jiedelta)) || pan.jiedelta,
		ganzhi: {
			...displayPillars(nongli, baziLocal, pan, options),
			minute: (pan.ganzhi && pan.ganzhi.minute) || '',
		},
	};
}

function withDisplayPillars(nongli, baziLocal, options){
	const p = displayPillars(nongli, baziLocal, null, options);
	const patch = {};
	if(p.year){ patch.yearJieqi = p.year; }
	if(p.month){ patch.monthGanZi = p.month; }
	if(p.day){ patch.dayGanZi = p.day; }
	if(p.time){ patch.time = p.time; }
	return Object.keys(patch).length ? { ...(nongli || {}), ...patch } : nongli;
}

export function calcTaiyi(fields, nongli, options){
	const opt = options || {};
	const baziLocal = buildTaiyiBaziLocal(fields, opt);
	const pan = calcTaiyiPanFromKintaiyi(fields, withDisplayPillars(nongli, baziLocal, opt), opt);
	if(!pan){
		return null;
	}
	// 直接时间=用户输入的钟表时,恒可自 fields 直出;极端年(lunar-js 域外 baziLocal 缺席、
	// 后端 pan 无 clockTime)也不许显示「—」。
	const clockFallback = (fields && fields.date && fields.date.value && fields.time && fields.time.value)
		? `${fields.date.value.format('YYYY-MM-DD')} ${fields.time.value.format('HH:mm:ss')}`
		: '';
	return applyNongliDisplay({
		...pan,
		clockTime: pan.clockTime || clockFallback,
		options: buildOptions(opt, pan, nongli),
		palaces: normalizePalaces(pan.palace16),
	}, nongli, baziLocal, opt);
}

function parseFieldsDateTime(fields){
	if(!fields || !fields.date || !fields.time){
		return null;
	}
	const dateStr = fields.date.value.format('YYYY-MM-DD');
	const timeStr = fields.time.value.format('HH:mm:ss');
	// BC 安全解析:'-7040-07-19' 裸 split('-') 会撕成 [NaN,7040,7,19](年 NaN 静默传播)
	const _dp = parseDateParts(dateStr);
	const d = _dp ? [_dp.year, _dp.month, _dp.day] : [];
	const t = timeStr.split(':').map((item)=>parseInt(item, 10));
	if(d.length < 3 || t.length < 2){
		return null;
	}
	return {
		year: d[0],
		month: d[1],
		day: d[2],
		hour: t[0],
		minute: t[1],
		second: t[2] || 0,
		date: dateStr,
		time: timeStr,
	};
}

function parseDateTimeText(text){
	const raw = safeText(text).trim();
	const match = raw.match(/^(-?\d{1,6})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
	if(!match){
		return null;
	}
	return {
		year: parseInt(match[1], 10),
		month: parseInt(match[2], 10),
		day: parseInt(match[3], 10),
		hour: parseInt(match[4], 10),
		minute: parseInt(match[5], 10),
		second: parseInt(match[6] || '0', 10),
		date: `${match[1].padStart(4, '0')}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`,
		time: `${match[4].padStart(2, '0')}:${match[5].padStart(2, '0')}:${(match[6] || '0').padStart(2, '0')}`,
	};
}

function resolveCalculationDateTime(fields, nongli, options){
	const direct = parseFieldsDateTime(fields);
	if(options && options.timeBasis === 'trueSolar'){
		return parseDateTimeText(nongli && nongli.birth) || direct;
	}
	return direct;
}

export function normalizeBackendPan(pan, options, nongli, baziLocal){
	if(!pan){
		return null;
	}
	const opt = options || {};
	return applyNongliDisplay({
		...pan,
		options: buildOptions(opt, pan, nongli),
		palaces: normalizePalaces(pan.palace16),
	}, nongli, baziLocal, opt);
}

// 计算服务给了看得懂的中文原因(如所选流派在这一天之前没有积数)就照说;参数错 / 网络错才说服务不可用
export function taiyiFailReason(e){
	const msg = e && e.message ? `${e.message}` : '';
	return /[\u4e00-\u9fff]/.test(msg) && !/param error|fetch\.failed/.test(msg) ? msg : '本地太乙服务不可用';
}

// horosa_kentang_result_cache_v1 —— 太乙 /taiyi/pan 直连缓存(LRU 48)。缓存的是**后端原始 pan**
// (ResultKey 剥壳后、normalizeBackendPan 之前),归一化/农历显示仍每次按当前 opt+nongli 现算,
// 故切流派/切旋转等只改归一化的选项不会吃到错盘。
// 确定性论证:payload = resolveCalculationDateTime(格式化字串+整数)+ style/tn/sex/
// timeBasis/两个日界开关/enableGameTheory + nongli 派生真太阳时字串;无 Date 对象、无随机、无「现在时刻」;
// 后端 webtaiyisrv.py 全文无 random/now(已 grep 核对)→ 同 payload 必同盘。关闸即逐字回到直连。
async function fetchTaiyiPanRaw(payload){
	let rsp = null;
	try{
		const rawResponse = await cachedKentangFetch(buildKentangEndpoint('taiyi', 'pan'), {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json; charset=UTF-8',
			},
			body: JSON.stringify(payload),
		});
		const rawText = await rawResponse.text();
		rsp = rawText ? JSON.parse(rawText) : null;
		if(!rsp || (rsp.ResultCode !== undefined && rsp.ResultCode !== 0)){
			const err = new Error(rsp && rsp[ResultKey] ? `${rsp[ResultKey]}` : 'taiyi.local.fetch.failed');
			if(rsp && rsp.reason){ err.reason = rsp.reason; }
			throw err;
		}
	}catch(e){
		if(e && e.reason){ throw e; }
		rsp = await request(`${ServerRoot}/taiyi/pan`, {
			body: JSON.stringify(payload),
			silent: true,
			timeoutMs: 45000,
			retry: { retries: 2 },
		});
	}
	return rsp && rsp[ResultKey] ? rsp[ResultKey] : rsp;
}

export async function fetchTaiyiPan(fields, nongli, options){
	const dt = resolveCalculationDateTime(fields, nongli, options || {});
	if(!dt){
		return null;
	}
	const opt = options || {};
	const baziLocal = buildTaiyiBaziLocal(fields, opt);
	const payload = {
		...dt,
		style: opt.style !== undefined ? opt.style : 3,
		tn: opt.tn !== undefined ? opt.tn : 0,
		sex: opt.sex || '男',
		// [Q-101/T-01] 不再发 tenching / rotation(后端不读;此前硬造默认值随请求发出,是死键)。
		timeBasis: opt.timeBasis || 'direct',
		// [Q-163/T-85·SS-17] 兜底曾硬钉 0(24 点换日)≠页面缺省(全局出厂 23 点换日)→ 无头/无存档时段盘与页面不一;改随实时全局。
		after23NewDay: opt.after23NewDay !== undefined ? opt.after23NewDay : defaultAfter23NewDay(),
		// v2.2.1: 之前漏传 lateZi 给后端 → 太乙 23 点切晚子时·时柱起干不变。后端 webtaiyisrv.py 已支持。
		lateZiHourUseNextDay: opt.lateZiHourUseNextDay !== undefined ? opt.lateZiHourUseNextDay : defaultLateZiHourUseNextDay(),
		enableGameTheory: opt.gameTheory === 1,
		...(resolveTaiyiYearBound(opt.yearBound) === 'lunar' && Number(opt.style !== undefined ? opt.style : 3) !== 5 ? { yearBound: 'lunar' } : {}),
		...(resolveTaiyiDayConst(opt.dayConst) === 'literal' && Number(opt.style) === 2 ? { dayConst: 'literal' } : {}),
		realSunTime: nongli ? (nongli.birth || '') : '',
		jiedelta: nongli ? (nongli.jiedelta || '') : '',
		pillars: displayPillars(nongli, baziLocal, null, opt),
		clock: parseFieldsDateTime(fields) || undefined,
		zone: (fields && fields.zone && fields.zone.value) || undefined,
	};
	// v3.5.1 收敛:结果级缓存退役 —— Raw 内部已走上游 utils/kentangCache(三层+在途去重)。
	const pan = await fetchTaiyiPanRaw(payload);
	const normalized = normalizeBackendPan(pan, opt, nongli, baziLocal);
	if(normalized && !normalized.clockTime && fields && fields.date && fields.date.value && fields.time && fields.time.value){
		// 直接时间=用户输入的钟表时,恒可自 fields 直出;极端年(lunar-js 域外 baziLocal 缺席、
		// 后端 pan 无 clockTime)也不许显示「—」。
		normalized.clockTime = `${fields.date.value.format('YYYY-MM-DD')} ${fields.time.value.format('HH:mm:ss')}`;
	}
	return normalized;
}

export function taiyiCalibreLines(pan){
	const o = (pan && pan.options) || {};
	const out = [];
	if(o.yearBound === 'lunar' && o.jiStyle !== 5){
		out.push(`年月计交界：${o.yearBoundLabel}（年计积年、月计积月与五福、游神、阳九、百六、太岁禽星同用农历年）`);
	}
	if(o.dayConst === 'literal' && o.jiStyle === 2){
		out.push(`日计积日：${o.dayConstLabel}（统宗、金镜、淘金歌照原常数推，不对日辰；太乙局仍以书中实例为锚）`);
	}
	return out;
}

export function buildTaiyiSnapshotText(pan){
	if(!pan){
		return '';
	}
	const lines = [];
	lines.push('[起盘信息]');
	lines.push(`日期：${pan.dateStr} ${pan.timeStr}`);
	if(pan.realSunTime){
		lines.push(`真太阳时：${pan.realSunTime}`);
	}
	if(pan.lunarText){
		lines.push(`农历：${pan.lunarText}`);
	}
	if(pan.jiedelta){
		lines.push(`${pan.jiedelta}`);
	}
	lines.push(`干支：年${pan.ganzhi.year || ''} 月${pan.ganzhi.month || ''} 日${pan.ganzhi.day || ''} 时${pan.ganzhi.time || ''}`);
	lines.push(`命式：${pan.zhao}`);
	lines.push(`起盘方式：${pan.options ? pan.options.styleLabel : ''}`);
	lines.push(`古法公式：${pan.options ? (pan.options.methodLabel || pan.options.accumLabel) : ''}`);
	if(pan.options && pan.options.methodSource && pan.options.methodSource !== '命法不适用'){
		lines.push(`古法出处：${pan.options.methodSource}`);
	}
	lines.push(`时间基准：${pan.options ? pan.options.timeBasisLabel : ''}`);
	lines.push(`换日：${pan.options ? pan.options.daySwitchLabel : ''}`);
	lines.push(...taiyiCalibreLines(pan));
	if(pan.reignYear){
		lines.push(`历史年号：${pan.reignYear}`);
	}
	if(pan.calendarEra || pan.jiyuan){
		lines.push(`太乙纪元：${pan.calendarEra || pan.jiyuan}`);
	}
	lines.push(`命法：${pan.options ? pan.options.sexLabel : ''}`);
	lines.push(`博弈分析：${pan.options ? pan.options.gameTheoryLabel : ''}`);
	lines.push('');
	lines.push('[太乙盘]');
	buildTaiyiSnapshotLines(pan).forEach((line)=>lines.push(line));
	if(pan.sections && pan.sections.length){
		pan.sections.forEach((section)=>{
			lines.push('');
			lines.push(`[${section.title}]`);
			(section.rows || []).forEach((row)=>{
				lines.push(`${row.label}：${formatSnapshotValue(row.value)}`);
			});
		});
	}
	lines.push('');
	lines.push('[十六宫标记]');
	(pan.palace16 || []).forEach((item)=>{
		const txt = item.items && item.items.length > 0 ? item.items.join('、') : '—';
		lines.push(`${item.palace}：${txt}`);
	});
	return lines.join('\n');
}

function formatSnapshotValue(value){
	if(value === undefined || value === null || value === ''){
		return '—';
	}
	if(Array.isArray(value)){
		return value.map((item)=>formatSnapshotValue(item)).filter((item)=>item && item !== '—').join('、') || '—';
	}
	if(typeof value === 'object'){
		return Object.keys(value).map((key)=>{
			const item = formatSnapshotValue(value[key]);
			if(!item || item === '—'){
				return '';
			}
			return `${key}：${item}`;
		}).filter(Boolean).join('；') || '—';
	}
	return `${value}`.replace(/得None/g, '未得').replace(/None/g, '未得');
}

export function getStyleLabel(value){
	if(value === 5){
		return '太乙命法';
	}
	return getTaiyiStyleLabel(value);
}

export function getAccumLabel(value){
	return getTaiyiAccumLabel(value);
}

export function getMethodLabel(value){
	return getTaiyiAccumLabel(value);
}

export function getMethodSource(value){
	const one = METHOD_SOURCE_OPTIONS.find((item)=>item.value === value);
	return one ? one.source : '';
}
