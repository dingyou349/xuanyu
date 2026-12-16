/**
 * 星阙原版「十年大运（Valens Decennials）」AI 快照（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/AstroDecennials.js
 *     :39-61   AI_MODE_L1_ALL / L2_IN_L1 / L3_IN_L2 / L4_IN_L3 + AI_MODE_ITEMS
 *     :70-82   safeIdx
 *     :84-87   modeLabel
 *     :89-97   nodeLine
 *     :99-117  resolveSelectedNodes
 *     :119-154 appendBirthAndChart
 *     :156-158 safeHelperLines
 *     :162-171 decennialCurrentPeriodLine
 *     :174-182 buildDecennialAISnapshot（外壳：内核正文 + [当前时点]/[方法说明]）
 *     :184-262 buildDecennialAISnapshotBody（多路 return 的内核正文）
 *     :264-292 DECENNIALS_DEFAULT_OPTS + DECENNIALS_START_MODES/ORDER_TYPES/DAY_METHODS/CALENDAR_TYPES/AI_MODES
 *     :298-332 buildDecennialsSnapshotText（无头入口：buildDecennialTimeline + 坏值回退）
 *   原文件 sha256（raw）   : E655343F903BE139E4F8B7600EE47A90CEA5FF9E555F0D66FD01FB066CE01634
 *   原文件 sha256（LF 归一）: F710BD9AE41C03CC8D581EAFCFA7A12D51D5D73DC94400678C2D3F74D3FB2603
 *   （参考端工作副本为 CRLF；本仓既有登记惯用 LF 归一口径）
 *   timeline 引擎: utils/decennials.js 全文（原文件 sha256 raw 1EA57773…F5EEF / LF 7900F8CA…E5D0）
 *   timeline 原文件落库处: AstroDecennials.js:471-491 `saveAISnapshot()` →
 *     `saveModuleAISnapshot('decennials', content, {tab,startMode,orderType,dayMethod,calendarType,l1,l2,l3,mode})`；
 *     以及 :493-523 `handleSnapshotRefreshRequest`（注释 :493-495；`xuanyu:refresh-module-snapshot` → 即时重建并回填）。
 *   共享 helper: utils/astroAiSnapshot.js:1956-2146（buildCurrentMomentLines / buildMethodNoteLines）
 *   原文件 sha256（raw）: FA6C91296A4740BFD65A6BF8EA7C0816900ED2CB537E6D6D1674E79067B282EA
 *
 * 归一化声明（0 处语义变更，逐条可核）：
 *   1. `../../utils/decennials` → 本仓逐字移植件 `direction/decennialsOriginalSource.ts`
 *      （原文即 utils/decennials.js 的移植：LF 版 sha256 7900F8CA… 已在移植件头注登记；导出名一致）。
 *   2. `../../constants/AstroConst|AstroText` → 本仓 vendored 逐字件
 *      `renderers/astroClassical/astroConst.js` / `astroText.js`（导出名一致）。
 *   3. `../../utils/astroAiSnapshot` 的 buildCurrentMomentLines/buildMethodNoteLines
 *      → task-14 逐字移植件 `../astro/astroAiSnapshot`。
 *   4. JS→TS：文件头 `// @ts-nocheck`，函数体/常量/注释/空行逐字节照抄（含原版分段空行与
 *      `（名义：…）` 后缀格式），仅 import 行按上述映射改写。
 *
 * 取数层替换事实登记（1 处，语义等价）：
 *   原版保存快照的两处（:471-491 saveAISnapshot、:493-523 handleSnapshotRefreshRequest）在本仓统一为
 *   **面板取到真实 timeline 后调用** `saveTechniqueSnapshot('decennials', text, meta)`
 *   （web/src/ai/techniqueSnapshots.ts：latest-wins + 空文本不覆盖 + localStorage 持久化，对齐原版
 *   saveModuleAISnapshot 语义）。面板在结果、四项口径或 AI 输出选择变化时重建快照，
 *   并响应 `xuanyu:refresh-module-snapshot`，回填当前选项对应的文本。
 *   本文件只做纯函数组装，不读写存储、不发事件。
 *
 * 数据源：原版 chartObj（{params, chart}，chart.objects 为七行星黄经、chart.isDiurnal 定得时光体）
 *   + settings（startMode/orderType/dayMethod/calendarType）+ aiState（aiMode/aiL1Idx/aiL2Idx/aiL3Idx）。
 * 无 chartObj / 出生时刻不可解析 / timeline 为空 → 返回 ''（面板据此不落库、不覆盖旧值）。
 */
// @ts-nocheck
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { buildCurrentMomentLines, buildMethodNoteLines } from "../astro/astroAiSnapshot";
import {
	DECENNIAL_START_MODE_SECT_LIGHT,
	DECENNIAL_ORDER_ZODIACAL,
	DECENNIAL_ORDER_CHALDEAN,
	DECENNIAL_DAY_METHOD_VALENS,
	DECENNIAL_DAY_METHOD_HEPHAISTIO,
	DECENNIAL_CALENDAR_TRADITIONAL,
	DECENNIAL_CALENDAR_ACTUAL,
	DECENNIAL_TRADITIONAL_PLANETS,
	buildDecennialTimeline,
	getDecennialCalendarLabel,
	getDecennialDayMethodLabel,
	getDecennialDisplayText,
	getDecennialNominalHint,
	getDecennialOrderLabel,
	getDecennialPlanetLongName,
	getDecennialStartLabel,
} from "../../../direction/decennialsOriginalSource";

// ── 以下为原版 components/astro/AstroDecennials.js 的逐字节抽取区间 ──

// :39-61 AI_MODE_L1_ALL…AI_MODE_ITEMS（AI 输出模式枚举）
const AI_MODE_L1_ALL = 'l1_all';
const AI_MODE_L2_IN_L1 = 'l2_in_l1';
const AI_MODE_L3_IN_L2 = 'l3_in_l2';
const AI_MODE_L4_IN_L3 = 'l4_in_l3';

const AI_MODE_ITEMS = [
	{
		value: AI_MODE_L1_ALL,
		label: '输出所有L1（年主星+时间）',
	},
	{
		value: AI_MODE_L2_IN_L1,
		label: '输出某个L1下全部L2（月主星+时间）',
	},
	{
		value: AI_MODE_L3_IN_L2,
		label: '输出某个L2下全部L3（日主星+时间）',
	},
	{
		value: AI_MODE_L4_IN_L3,
		label: '输出某个L3下全部L4（时主星+时间）',
	},
];

// :70-82 safeIdx（私有 helper）
function safeIdx(idx, len){
	if(!len || len <= 0){
		return 0;
	}
	const num = Number(idx);
	if(Number.isNaN(num) || num < 0){
		return 0;
	}
	if(num >= len){
		return len - 1;
	}
	return num;
}

// :84-97 modeLabel / nodeLine
function modeLabel(mode){
	const target = AI_MODE_ITEMS.find((item)=>item.value === mode);
	return target ? target.label : AI_MODE_ITEMS[0].label;
}

function nodeLine(item, calendarType){
	if(!item){
		return '无';
	}
	const label = getDecennialPlanetLongName(item.planet);
	const nominalHint = getDecennialNominalHint(item, calendarType);
	const suffix = nominalHint ? `（名义：${nominalHint}）` : '';
	return `${label}-${item.date || getDecennialDisplayText(item, calendarType)}${suffix}${item.active ? '-当前' : ''}`;
}

// :99-117 resolveSelectedNodes
function resolveSelectedNodes(list, aiState){
	const l1List = Array.isArray(list) ? list : [];
	const l1Idx = safeIdx(aiState.aiL1Idx, l1List.length);
	const l1 = l1List[l1Idx] || null;

	const l2List = l1 && Array.isArray(l1.sublevel) ? l1.sublevel : [];
	const l2Idx = safeIdx(aiState.aiL2Idx, l2List.length);
	const l2 = l2List[l2Idx] || null;

	const l3List = l2 && Array.isArray(l2.sublevel) ? l2.sublevel : [];
	const l3Idx = safeIdx(aiState.aiL3Idx, l3List.length);
	const l3 = l3List[l3Idx] || null;

	return {
		l1List, l1Idx, l1,
		l2List, l2Idx, l2,
		l3List, l3Idx, l3,
	};
}

// :119-154 appendBirthAndChart
function appendBirthAndChart(lines, chartObj, params){
	const obj = chartObj || {};
	const chart = obj.chart || {};
	const p = params || obj.params || {};

	lines.push('[起盘信息]');
	if(p.birth){
		lines.push(`出生时间：${p.birth}${chart.dayofweek ? ` ${chart.dayofweek}` : ''}`);
	}
	if(chart.nongli && chart.nongli.birth){
		lines.push(`真太阳时：${chart.nongli.birth}`);
	}
	if(p.lon || p.lat){
		lines.push(`经纬度：${p.lon || ''} ${p.lat || ''}`.trim());
	}
	if(p.zone !== undefined && p.zone !== null){
		lines.push(`时区：${p.zone}`);
	}
	if(p.tradition){
		lines.push(`历法：${p.tradition}`);
	}

	lines.push('');
	lines.push('[星盘信息]');
	const zodiacalRaw = chart.zodiacal || AstroConst.ZODIACAL[`${p.zodiacal}`];
	if(zodiacalRaw){
		lines.push(`黄道：${AstroText.AstroTxtMsg[zodiacalRaw] || zodiacalRaw}`);
	}
	const hsys = AstroConst.HouseSys[`${p.hsys}`] || chart.hsys;
	if(hsys){
		lines.push(`宫制：${hsys}`);
	}
	if(chart.isDiurnal !== undefined && chart.isDiurnal !== null){
		lines.push(`盘型：${chart.isDiurnal ? '日生盘' : '夜生盘'}`);
	}
}

// :156-182 safeHelperLines / decennialCurrentPeriodLine / buildDecennialAISnapshot
// [YB v42] 补厚 helper 容错:个别测试套件整模块 mock astroAiSnapshot 且只保留部分导出,
// 缺失导出经 import 拿到 undefined → 直接调用会炸掉整个 builder;生产环境恒为函数,此守卫零行为差。
const safeHelperLines = (fn, ...args)=>(typeof fn === 'function' ? fn(...args) : []);

// [YB v42] 「当前所处：L1 X期（…至…）/ L2 Y期（…至…）」——buildDecennialTimeline 已算好 active 旗标,
// 直接取当前 L1/L2(startText/endText 为期起讫);定位不到(如 timeline 未含今日)返 ''(该行省略)。
function decennialCurrentPeriodLine(list){
	const l1 = (Array.isArray(list) ? list : []).find((item)=>item && item.active);
	if(!l1){ return ''; }
	let text = `当前所处：L1 ${getDecennialPlanetLongName(l1.planet)}期（${l1.startText || '无'} 至 ${l1.endText || '无'}）`;
	const l2 = (Array.isArray(l1.sublevel) ? l1.sublevel : []).find((item)=>item && item.active);
	if(l2){
		text += ` / L2 ${getDecennialPlanetLongName(l2.planet)}期（${l2.startText || '无'} 至 ${l2.endText || '无'}）`;
	}
	return text;
}

// [YB v42] 外壳:内核正文(多路 return,逐字不动)+ 尾部 [当前时点]/[方法说明](共享 helper;段头已登 preset)。
function buildDecennialAISnapshot(chartObj, params, settings, timelineMeta, list, aiState){
	const body = buildDecennialAISnapshotBody(chartObj, params, settings, timelineMeta, list, aiState);
	const cur = decennialCurrentPeriodLine(list);
	const lines = [body, ''];
	lines.push(...safeHelperLines(buildCurrentMomentLines, chartObj, cur ? [cur] : []));
	lines.push(...safeHelperLines(buildMethodNoteLines, 'decennials'));
	while(lines.length && lines[lines.length - 1] === ''){ lines.pop(); }
	return lines.join('\n');
}

// :184-292 buildDecennialAISnapshotBody + DECENNIALS_DEFAULT_OPTS + 选项数组导出
function buildDecennialAISnapshotBody(chartObj, params, settings, timelineMeta, list, aiState){
	const lines = [];
	appendBirthAndChart(lines, chartObj, params);

	lines.push('');
	lines.push('[十年大运设置]');
	lines.push(`起运主星：${getDecennialStartLabel(chartObj, settings.startMode)}`);
	lines.push(`实际起运：${getDecennialPlanetLongName(timelineMeta.resolvedStartPlanet)}`);
	lines.push(`分配次序：${getDecennialOrderLabel(settings.orderType)}`);
	lines.push(`日限体系：${getDecennialDayMethodLabel(settings.dayMethod)}`);
	lines.push(`时间口径：${getDecennialCalendarLabel(settings.calendarType)}`);

	lines.push('');
	lines.push(`[基于${getDecennialPlanetLongName(timelineMeta.resolvedStartPlanet)}起运]`);
	lines.push(`AI输出模式：${modeLabel(aiState.aiMode)}`);

	const selected = resolveSelectedNodes(list, aiState);
	if(selected.l1List.length === 0){
		lines.push('无推运数据');
		return lines.join('\n');
	}

	if(aiState.aiMode === AI_MODE_L1_ALL){
		selected.l1List.forEach((item, idx)=>{
			lines.push(`L1-${idx + 1}：${nodeLine(item, settings.calendarType)}`);
		});
		return lines.join('\n');
	}

	if(!selected.l1){
		lines.push('未找到L1数据');
		return lines.join('\n');
	}
	lines.push(`L1-${selected.l1Idx + 1}：${nodeLine(selected.l1, settings.calendarType)}`);

	if(aiState.aiMode === AI_MODE_L2_IN_L1){
		if(selected.l2List.length === 0){
			lines.push('无L2数据');
		}else{
			selected.l2List.forEach((item, idx)=>{
				lines.push(`L2-${idx + 1}：${nodeLine(item, settings.calendarType)}`);
			});
		}
		return lines.join('\n');
	}

	if(!selected.l2){
		lines.push('未找到L2数据');
		return lines.join('\n');
	}
	lines.push(`L2-${selected.l2Idx + 1}：${nodeLine(selected.l2, settings.calendarType)}`);

	if(aiState.aiMode === AI_MODE_L3_IN_L2){
		if(selected.l3List.length === 0){
			lines.push('无L3数据');
		}else{
			selected.l3List.forEach((item, idx)=>{
				lines.push(`L3-${idx + 1}：${nodeLine(item, settings.calendarType)}`);
			});
		}
		return lines.join('\n');
	}

	if(!selected.l3){
		lines.push('未找到L3数据');
		return lines.join('\n');
	}
	lines.push(`L3-${selected.l3Idx + 1}：${nodeLine(selected.l3, settings.calendarType)}`);

	const l4List = selected.l3 && Array.isArray(selected.l3.sublevel) ? selected.l3.sublevel : [];
	if(l4List.length === 0){
		lines.push('无L4数据');
	}else{
		l4List.forEach((item, idx)=>{
			lines.push(`L4-${idx + 1}：${nodeLine(item, settings.calendarType)}`);
		});
	}
	return lines.join('\n');
}

// AI 挂载「十年大运」可调项默认（=组件初始 settings/aiState；不调任何项 → 输出逐字不变）。
const DECENNIALS_DEFAULT_OPTS = {
	startMode: DECENNIAL_START_MODE_SECT_LIGHT,
	orderType: DECENNIAL_ORDER_ZODIACAL,
	dayMethod: DECENNIAL_DAY_METHOD_VALENS,
	calendarType: DECENNIAL_CALENDAR_TRADITIONAL,
	aiMode: AI_MODE_L1_ALL,
	aiL1Idx: 0,
	aiL2Idx: 0,
	aiL3Idx: 0,
};
// 起运主星选项（与 genSettingsDom 一致）——挂载 schema 复用。
export const DECENNIALS_START_MODES = [
	{ value: DECENNIAL_START_MODE_SECT_LIGHT, label: '得时光体（昼日夜月）' },
	...DECENNIAL_TRADITIONAL_PLANETS.map((planet)=>({ value: planet, label: getDecennialPlanetLongName(planet) })),
];
export const DECENNIALS_ORDER_TYPES = [
	{ value: DECENNIAL_ORDER_ZODIACAL, label: getDecennialOrderLabel(DECENNIAL_ORDER_ZODIACAL) },
	{ value: DECENNIAL_ORDER_CHALDEAN, label: getDecennialOrderLabel(DECENNIAL_ORDER_CHALDEAN) },
];
export const DECENNIALS_DAY_METHODS = [
	{ value: DECENNIAL_DAY_METHOD_VALENS, label: getDecennialDayMethodLabel(DECENNIAL_DAY_METHOD_VALENS) },
	{ value: DECENNIAL_DAY_METHOD_HEPHAISTIO, label: getDecennialDayMethodLabel(DECENNIAL_DAY_METHOD_HEPHAISTIO) },
];
export const DECENNIALS_CALENDAR_TYPES = [
	{ value: DECENNIAL_CALENDAR_TRADITIONAL, label: getDecennialCalendarLabel(DECENNIAL_CALENDAR_TRADITIONAL) },
	{ value: DECENNIAL_CALENDAR_ACTUAL, label: getDecennialCalendarLabel(DECENNIAL_CALENDAR_ACTUAL) },
];
export const DECENNIALS_AI_MODES = AI_MODE_ITEMS.map((item)=>({ value: item.value, label: item.label }));

// :298-332 buildDecennialsSnapshotText（无头入口）
export function buildDecennialsSnapshotText(chartObj, opts){
	if(!chartObj){
		return '';
	}
	try{
		const o = { ...DECENNIALS_DEFAULT_OPTS, ...(opts && typeof opts === 'object' ? opts : {}) };
		const settings = {
			startMode: o.startMode || DECENNIAL_START_MODE_SECT_LIGHT,
			orderType: o.orderType || DECENNIAL_ORDER_ZODIACAL,
			dayMethod: o.dayMethod || DECENNIAL_DAY_METHOD_VALENS,
			calendarType: o.calendarType || DECENNIAL_CALENDAR_TRADITIONAL,
		};
		const aiMode = AI_MODE_ITEMS.some((m)=>m.value === o.aiMode) ? o.aiMode : AI_MODE_L1_ALL;
		const timelineMeta = buildDecennialTimeline(chartObj, settings);
		const list = timelineMeta && Array.isArray(timelineMeta.list) ? timelineMeta.list : [];
		if(!list.length){
			return '';
		}
		return buildDecennialAISnapshot(
			chartObj,
			(chartObj.params || {}),
			settings,
			timelineMeta,
			list,
			{
				aiMode,
				aiL1Idx: Number(o.aiL1Idx) || 0,
				aiL2Idx: Number(o.aiL2Idx) || 0,
				aiL3Idx: Number(o.aiL3Idx) || 0,
			}
		) || '';
	}catch(e){
		return '';
	}
}

// ── 抽取区间结束 ──
// 供面板/AI 侧复用的默认 AI 模式（原版组件初始 state.aiMode，不调任何项时输出逐字不变）。
export const DECENNIALS_DEFAULT_AI_MODE = AI_MODE_L1_ALL;
export { AI_MODE_L1_ALL, AI_MODE_L2_IN_L1, AI_MODE_L3_IN_L2, AI_MODE_L4_IN_L3 };
export type DecennialsSnapshotOpts = {
	startMode?: string;
	orderType?: string;
	dayMethod?: string;
	calendarType?: string;
	aiMode?: string;
	aiL1Idx?: number;
	aiL2Idx?: number;
	aiL3Idx?: number;
};
