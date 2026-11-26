/**
 * 星阙原版「黄道星释（Zodiacal Releasing / 黄道释放）」AI 快照（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/AstroZR.js
 *     原文件 sha256: 11CCCB973C3D46838C533C9273F1A214CFF3266D38E8BC850C4D79852A44559F
 *     :26-48    AI_MODE_L1_ALL…AI_MODE_ITEMS（四档输出模式）
 *     :50-62    safeIdx
 *     :64-69    signName
 *     :71-80    nodeLine（含 `-LB` / `-截` 标）
 *     :82-115   markZRSpecialFlags（Loosing of the Bond 递归标注）
 *     :117-120  modeLabel
 *     :122-140  resolveSelectedNodes
 *     :142-180  appendBirthAndChart
 *     :182-184  safeHelperLines
 *     :186-227  zrPeriodStartMs / zrLocateCurrent / zrFmtDayUTC / zrCurrentPeriodLine
 *     :230-238  buildZRAISnapshot（外壳：正文 + [当前时点] + [方法说明]）
 *     :240-313  buildZRAISnapshotBody（正文，多路 return 逐字不动）
 *     :316-334  ZR_DEFAULT_OPTS / ZR_BASE_POINTS / ZR_AI_MODES
 *     :336-363  zrNatalParamsStandalone（原版入参装配）
 *     :365-413  buildZodialReleaseSnapshotText（async 入口；取数段见下 R1）
 *     落库处（原版）: 同文件 :622-638 `saveAISnapshot()` → `saveModuleAISnapshot('zodialrelease', content, {tab,…})`
 *   依赖 helper: components/astro/AstroHelper.js:195-214 `getObject`（startSign 解析）
 *   共享 helper: utils/astroAiSnapshot.js:1956-2146（本仓 `./predictiveBase`）
 *   数据源（原版）: `POST {ServerRoot}/predict/zr` → `data.Result.zr`
 *                  = astropy/astrostudy/zreleasing.py:103-119 `compute()` 的 L1 列表
 *
 * 归一化声明（0 处文本语义变更）：
 *   N1 `constants/AstroConst|AstroText` → 本仓 vendored 逐字件（`renderers/astroClassical/astroConst.js`
 *      / `astroText.js`，导出名与内容一致）。
 *   N2 `utils/astroAiSnapshot` 的 buildCurrentMomentLines / buildMethodNoteLines →
 *      task-14 逐字移植件 `../astro/astroAiSnapshot`（经 `./predictiveBase` 转出，单一实现）。
 *   N3 JS→TS 仅补类型标注（参数 `any` / 返回 `string`），函数体逐字不动（含空行与段头顺序）。
 *
 * 取数层替换（async 段；纯函数段零改动）——**逐条登记**：
 *   R1 原版 `POST /predict/zr`（一次请求拿整棵 zr 树，AstroZR.js:388-394）→ 本仓原生
 *      `universal_backend_rpc('western/timing/compute', {method:'zr-level', sign, jd, zone, levelIdx, stopLevelIdx})`
 *      （Rust `western_time_lords.rs:126-132`，即 zreleasing.py `computeLevel()` 的逐函数移植）。
 *   R2 L1 列表循环由本文件 `buildZrL1List()` 承担，**逐行对应** zreleasing.py:103-119 `compute()`：
 *      totaldays=36524.21904（:104 原值）、按 `days` 推进儒略日、`idx=(idx+1)%12`
 *      （原版 L1 层**不含**内层的 `if idx==signidx: idx=(idx+6)%12` 跳宫规则——此处同样不含）。
 *   R3 期起儒略日：原版由后端 `perchart.chart.date` 提供；本仓取原生盘 `chart.date.jd`
 *      （Rust `astro_engine.rs:850-866` 输出同源字段），缺失即不产文本（fail-closed）。
 *   R4 `startSign === null` 的后端缺省（原版「福点起算」）→ 本仓用同一条 `getObject` 从前端盘面
 *      解析 `Pars Fortuna` 所在星座；解析不到即不产文本（不猜）。
 *   R5 时区：原版 `perchart.zone`；本仓 `chartObj.params.zone` → `chart.date.utcoffset.value`
 *      格式化 ±HH:MM。取不到即不产文本。
 *   R6 原版 `zrNatalParamsStandalone()` 的 `natalClassicalParams(qp)` 展开只服务于**后端查询**
 *      （古典单源键），`appendBirthAndChart` 不读这些键 → 本仓不展开（文本零差异，oracle 侧以
 *      `natalClassicalParams = () => ({})` 注入等价验证）。
 *   R7 每次取数只跑一层 `zr-level`，L1 列表需多次调用（原版单次请求）；`stopLevelIdx` 与原版一致取 3。
 *   R8 结果字段校验：原生节点必须带 `sign` / `days`（有限数）/ `date` 字符串，否则拒绝拼装
 *      （原版信任后端，本仓多一道形状闸；不合法即抛错，由外层 catch 归 `''`）。
 *
 * 纪律：本文件只做「真实结果 → 文本」；任何一步拿不到真实数据一律返回 `''`，
 * 绝不合成期表、绝不补假期名/日期（面板据此不写快照、不覆盖旧值）。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { invokeUniversalBackendRpc } from "../../../platform/tauriBridge";
import { buildCurrentMomentLines, buildMethodNoteLines } from "./predictiveBase";

/* ══════════════════════════════════════════════════════════════════════════
 * 以下至 `buildZRAISnapshotBody` 结束：原版 AstroZR.js 逐字节函数体（仅补类型）
 * ══════════════════════════════════════════════════════════════════════════ */

// ── 原版 AstroZR.js:26-48（逐字节） ──
const AI_MODE_L1_ALL = "l1_all";
const AI_MODE_L2_IN_L1 = "l2_in_l1";
const AI_MODE_L3_IN_L2 = "l3_in_l2";
const AI_MODE_L4_IN_L3 = "l4_in_l3";

const AI_MODE_ITEMS = [
	{
		value: AI_MODE_L1_ALL,
		label: "输出所有L1（星座+时间）",
	},
	{
		value: AI_MODE_L2_IN_L1,
		label: "输出某个L1下全部L2",
	},
	{
		value: AI_MODE_L3_IN_L2,
		label: "输出某个L2下全部L3",
	},
	{
		value: AI_MODE_L4_IN_L3,
		label: "输出某个L3下全部L4",
	},
];

// ── 原版 AstroZR.js:50-62（逐字节） ──
function safeIdx(idx: any, len: number): number {
	if (!len || len <= 0) {
		return 0;
	}
	const num = Number(idx);
	if (Number.isNaN(num) || num < 0) {
		return 0;
	}
	if (num >= len) {
		return len - 1;
	}
	return num;
}

// ── 原版 AstroZR.js:64-69（逐字节） ──
function signName(sign: any): string {
	if (!sign) {
		return "无";
	}
	return (AstroText as any).AstroTxtMsg[sign] || `${sign}`;
}

// ── 原版 AstroZR.js:71-80（逐字节） ──
export function nodeLine(item: any): string {
	if (!item) {
		return "无";
	}
	const sign = signName(item.sign);
	const date = item.date || "无";
	// [Q-362/T-343] 后端 truncated 标=末段子期按父期截断,快照与下拉同标「截」
	const base = item.isLB ? `${sign}-${date}-LB` : `${sign}-${date}`;
	return item.truncated ? `${base}-截` : base;
}

// ── 原版 AstroZR.js:82-115（逐字节） ──
export function markZRSpecialFlags(list: any, parentSignIdx: number): any[] {
	if (!Array.isArray(list) || list.length === 0) {
		return [];
	}
	let oppositeCnt = 0;
	return list.map((item: any) => {
		const sign = item && item.sign;
		const level = item && item.level ? Number(item.level) : 0;
		const sigIdx = ((AstroConst as any).LIST_SIGNS as string[]).indexOf(sign);

		let isLB = false;
		if (level > 1 && parentSignIdx >= 0 && sigIdx >= 0 && (sigIdx + 6) % 12 === parentSignIdx) {
			oppositeCnt += 1;
			if (oppositeCnt === 2) {
				isLB = true;
			}
		}

		const sublevel = item && Array.isArray(item.sublevel) ? markZRSpecialFlags(item.sublevel, sigIdx) : [];

		return {
			...item,
			isLB,
			sublevel,
		};
	});
}

// ── 原版 AstroZR.js:117-120（逐字节） ──
function modeLabel(mode: any): string {
	const target = AI_MODE_ITEMS.find((item: any) => item.value === mode);
	return target ? target.label : AI_MODE_ITEMS[0].label;
}

// ── 原版 AstroZR.js:122-140（逐字节） ──
export function resolveSelectedNodes(list: any, aiState: any): any {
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
		l1List,
		l1Idx,
		l1,
		l2List,
		l2Idx,
		l2,
		l3List,
		l3Idx,
		l3,
	};
}

// ── 原版 AstroZR.js:142-180（逐字节） ──
function appendBirthAndChart(lines: string[], chartObj: any, params: any): void {
	const obj = chartObj || {};
	const chart = obj.chart || {};
	const p = params || obj.params || {};

	lines.push("[起盘信息]");
	if (p.birth) {
		lines.push(`出生时间：${p.birth}${chart.dayofweek ? ` ${chart.dayofweek}` : ""}`);
	}
	if (chart.nongli && chart.nongli.birth) {
		lines.push(`真太阳时：${chart.nongli.birth}`);
	}
	if (p.date || p.time) {
		lines.push(`起盘时间：${p.date || ""} ${p.time || ""}`.trim());
	}
	if (p.lon || p.lat) {
		lines.push(`经纬度：${p.lon || ""} ${p.lat || ""}`.trim());
	}
	if (p.zone !== undefined && p.zone !== null) {
		lines.push(`时区：${p.zone}`);
	}
	if (p.tradition) {
		lines.push(`历法：${p.tradition}`);
	}

	lines.push("");
	lines.push("[星盘信息]");
	const zodiacalRaw = chart.zodiacal || (AstroConst as any).ZODIACAL[`${p.zodiacal}`];
	if (zodiacalRaw) {
		lines.push(`黄道：${(AstroText as any).AstroTxtMsg[zodiacalRaw] || zodiacalRaw}`);
	}
	const hsys = (AstroConst as any).HouseSys[`${p.hsys}`] || chart.hsys;
	if (hsys) {
		lines.push(`宫制：${hsys}`);
	}
	if (chart.isDiurnal !== undefined && chart.isDiurnal !== null) {
		lines.push(`盘型：${chart.isDiurnal ? "日生盘" : "夜生盘"}`);
	}
}

// [YB v42] 补厚 helper 容错:个别测试套件整模块 mock astroAiSnapshot 且只保留部分导出,
// 缺失导出经 import 拿到 undefined → 直接调用会炸掉整个 builder;生产环境恒为函数,此守卫零行为差。
// ── 原版 AstroZR.js:182-184（逐字节） ──
const safeHelperLines = (fn: any, ...args: any[]): any[] => (typeof fn === "function" ? fn(...args) : []);

// ── 原版 AstroZR.js:186-227（逐字节） ──
// [YB v42] ZR 期起讫定位:期起=date('YYYY-MM-DD'),期讫=下一期起(末期回退 date+days 天);解析失败即跳过。
function zrPeriodStartMs(item: any): number | null {
	const t = Date.parse(`${(item && item.date) || ""}`.trim().replace(/\//g, "-"));
	return Number.isNaN(t) ? null : t;
}
function zrLocateCurrent(items: any, nowMs: number): any {
	const list = Array.isArray(items) ? items : [];
	for (let i = 0; i < list.length; i++) {
		const start = zrPeriodStartMs(list[i]);
		if (start === null) {
			continue;
		}
		const next = i + 1 < list.length ? list[i + 1] : null;
		const nextStart = next ? zrPeriodStartMs(next) : null;
		const days = Number(list[i] && list[i].days);
		const end = nextStart !== null ? nextStart : Number.isFinite(days) ? start + days * 86400000 : null;
		if (end !== null && nowMs >= start && nowMs < end) {
			// 起讫优先用后端原样日期串(Date.parse 按 UTC 解、按本地时区回格式会漂 1 天);仅末期讫日需自算。
			return {
				item: list[i],
				startText: `${list[i].date}`,
				endText: nextStart !== null ? `${next.date}` : zrFmtDayUTC(end),
			};
		}
	}
	return null;
}
function zrFmtDayUTC(ms: number): string {
	const d = new Date(ms);
	const p2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
	return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
}
// 「当前所处：L1 X期（…至…）/ L2 Y期（…至…）」——用 timeline 数据找含今日的期;找不到返 ''(该行省略)。
function zrCurrentPeriodLine(list: any): string {
	const now = Date.now();
	const l1 = zrLocateCurrent(list, now);
	if (!l1) {
		return "";
	}
	let text = `当前所处：L1 ${signName(l1.item.sign)}期（${l1.startText} 至 ${l1.endText}）`;
	const l2 = zrLocateCurrent(l1.item.sublevel, now);
	if (l2) {
		text += ` / L2 ${signName(l2.item.sign)}期（${l2.startText} 至 ${l2.endText}）`;
	}
	return text;
}

// [YB v42] 外壳:内核正文(多路 return,逐字不动)+ 尾部 [当前时点]/[方法说明](共享 helper;段头已登 preset)。
// ── 原版 AstroZR.js:230-238（逐字节） ──
export function buildZRAISnapshot(chartObj: any, params: any, basePoint: any, list: any, aiState: any): string {
	const body = buildZRAISnapshotBody(chartObj, params, basePoint, list, aiState);
	const cur = zrCurrentPeriodLine(list);
	const lines: string[] = [body, ""];
	lines.push(...safeHelperLines(buildCurrentMomentLines, chartObj, cur ? [cur] : []));
	lines.push(...safeHelperLines(buildMethodNoteLines, "zodialrelease"));
	while (lines.length && lines[lines.length - 1] === "") {
		lines.pop();
	}
	return lines.join("\n");
}

// ── 原版 AstroZR.js:240-313（逐字节） ──
export function buildZRAISnapshotBody(chartObj: any, params: any, basePoint: any, list: any, aiState: any): string {
	const lines: string[] = [];
	appendBirthAndChart(lines, chartObj, params);

	lines.push("");
	lines.push(`[基于${(AstroText as any).AstroTxtMsg[basePoint] || basePoint}推运]`);
	lines.push(`AI输出模式：${modeLabel(aiState.aiMode)}`);

	const annotated = markZRSpecialFlags(list, -1);
	const selected = resolveSelectedNodes(annotated, aiState);

	if (selected.l1List.length === 0) {
		lines.push("无推运数据");
		return lines.join("\n");
	}

	if (aiState.aiMode === AI_MODE_L1_ALL) {
		selected.l1List.forEach((item: any, idx: number) => {
			lines.push(`L1-${idx + 1}：${nodeLine(item)}`);
		});
		return lines.join("\n");
	}

	if (!selected.l1) {
		lines.push("未找到L1数据");
		return lines.join("\n");
	}
	lines.push(`L1-${selected.l1Idx + 1}：${nodeLine(selected.l1)}`);

	if (aiState.aiMode === AI_MODE_L2_IN_L1) {
		if (selected.l2List.length === 0) {
			lines.push("无L2数据");
		} else {
			selected.l2List.forEach((item: any, idx: number) => {
				lines.push(`L2-${idx + 1}：${nodeLine(item)}`);
			});
		}
		return lines.join("\n");
	}

	if (!selected.l2) {
		lines.push("未找到L2数据");
		return lines.join("\n");
	}
	lines.push(`L2-${selected.l2Idx + 1}：${nodeLine(selected.l2)}`);

	if (aiState.aiMode === AI_MODE_L3_IN_L2) {
		if (selected.l3List.length === 0) {
			lines.push("无L3数据");
		} else {
			selected.l3List.forEach((item: any, idx: number) => {
				lines.push(`L3-${idx + 1}：${nodeLine(item)}`);
			});
		}
		return lines.join("\n");
	}

	if (!selected.l3) {
		lines.push("未找到L3数据");
		return lines.join("\n");
	}
	lines.push(`L3-${selected.l3Idx + 1}：${nodeLine(selected.l3)}`);

	const l4List = selected.l3 && Array.isArray(selected.l3.sublevel) ? selected.l3.sublevel : [];
	if (l4List.length === 0) {
		lines.push("无L4数据");
	} else {
		l4List.forEach((item: any, idx: number) => {
			lines.push(`L4-${idx + 1}：${nodeLine(item)}`);
		});
	}

	return lines.join("\n");
}

// ── 原版 AstroZR.js:316-334（逐字节） ──
// AI 挂载「黄道星释」可调项默认（=组件初始 state / 无头默认；不调任何项 → 输出逐字不变）。
export const ZR_DEFAULT_OPTS = {
	basePoint: (AstroConst as any).PARS_FORTUNA,
	aiMode: AI_MODE_L1_ALL,
	aiL1Idx: 0,
	aiL2Idx: 0,
	aiL3Idx: 0,
};
// 11 个推运基点（与 genConditionDom 一致）——挂载 schema 复用，杜绝手写错值。
// [Q-174/T-114] 页面基点是「福点/行星/四轴 11 项 + 十二星座」两列共 23 项,挂载 schema 此前只收前 11 项 →
// 页面选了某个星座起,挂载表达不了、无头复算恒回落福点。星座档并入本表(挂载与页面同值域)。
export const ZR_BASE_POINTS: string[] = [
	(AstroConst as any).PARS_FORTUNA,
	(AstroConst as any).PARS_SPIRIT,
	(AstroConst as any).PARS_MERCURY,
	(AstroConst as any).PARS_VENUS,
	(AstroConst as any).PARS_MARS,
	(AstroConst as any).PARS_JUPITER,
	(AstroConst as any).PARS_SATURN,
	(AstroConst as any).ASC,
	(AstroConst as any).DESC,
	(AstroConst as any).MC,
	(AstroConst as any).IC,
	...((AstroConst as any).LIST_SIGNS as string[]),
];
// AI 输出层级（aiMode）选项（与 AI_MODE_ITEMS 一致）——挂载 schema 复用。
export const ZR_AI_MODES = AI_MODE_ITEMS.map((item: any) => ({ value: item.value, label: item.label }));

// ── 原版 AstroZR.js:336-363（逐字节；`natalClassicalParams(qp)` 不展开，见 R6） ──
// 黄道星释（zodiacal releasing）AI 快照(无头):内部 fetch /predict/zr,默认福点(Pars Fortuna)基点 + L1 全列概览。
// aiAnalysisContext 复算用;无 zr 数据即返 '' → 挂载显示「缺失」。
function zrNatalParamsStandalone(chartObj: any, startSign: any): any {
	const qp = chartObj && chartObj.params ? chartObj.params : {};
	let date = qp.date;
	let time = qp.time;
	if (qp.birth) {
		const parts = `${qp.birth}`.split(" ");
		date = date || parts[0];
		time = time || parts[1];
	}
	return {
		date,
		time,
		zone: qp.zone,
		lon: qp.lon,
		lat: qp.lat,
		hsys: qp.hsys,
		tradition: qp.tradition,
		birth: qp.birth,
		zodiacal: qp.zodiacal,
		siderealAyanamsa: qp.siderealAyanamsa,
		// [SURF-R5zr] 无头 builder 补古典单源(页面 :562 同源):此前零古典键,lotReversal 非默认时
		// AI 期表按默认档福点起算=可整体错座;'user' 岁差同回落。qp=响应回显,键面全。
		// —— 本仓不复刻 natalClassicalParams 展开（只服务后端查询，见 R6）。
		startSign: startSign !== undefined ? startSign : null,
		stopLevelIdx: ZR_NATAL_STOP_LEVEL_IDX,
	};
}

/* ══════════════════════════════════════════════════════════════════════════
 * 以下为**取数层**（原版 `POST /predict/zr` 的位置）→ 本仓原生 zr-level
 * ══════════════════════════════════════════════════════════════════════════ */

/** 原版 zrNatalParamsStandalone 硬编码的释放层级（AstroZR.js:361）。 */
const ZR_NATAL_STOP_LEVEL_IDX = 3;

/** 原版 zreleasing.py:104 `totaldays = 36524.21904`（100 儒略年）。 */
export const ZR_TOTAL_DAYS = 36524.21904;

/** L1 期表一次性最多取多少期（原版 while 循环必终止；此处仅作失控保护）。 */
const ZR_MAX_L1_PERIODS = 64;

export interface ZrLevelParams {
	sign: string;
	jd: number;
	zone: string;
	levelIdx: number;
	stopLevelIdx: number;
}
/** 原生 `zr-level` 调用器（可注入，测试用）。 */
export type ZrLevelCaller = (params: ZrLevelParams) => Promise<any>;

/**
 * 原生取数：`western/timing/compute` method=`zr-level`（Rust `western_time_lords.rs:126-132`）。
 * 信封口径与面板一致（`ResultCode===0` 且 `completeWesternTimingAvailable===false`）。
 */
export function nativeZrLevelCaller(): ZrLevelCaller {
	return async (params: ZrLevelParams) => {
		const response: any = await invokeUniversalBackendRpc("western/timing/compute", {
			method: "zr-level",
			...params,
		});
		if (!response || response.ResultCode !== 0 || response.completeWesternTimingAvailable !== false) {
			throw new Error("原生黄道释放端点信封异常（拒绝以非真实结果产快照）。");
		}
		return response.Result;
	};
}

/**
 * 按原版 `zreleasing.compute()`（astropy/astrostudy/zreleasing.py:103-119）逐行拼装 L1 列表：
 *   totaldays 固定 100 儒略年；每期按 `days` 推进儒略日；符号 `idx=(idx+1)%12`。
 * **不合并**内层的跳宫规则（原版 L1 层同样不含），也不合成任何期长/日期。
 */
export async function buildZrL1List(
	call: ZrLevelCaller,
	opts: { sign: string; jd: number; zone: string; stopLevelIdx: number },
): Promise<any[]> {
	const signs = (AstroConst as any).LIST_SIGNS as string[];
	const signidx = signs.indexOf(opts.sign);
	if (signidx < 0) {
		throw new Error(`未知黄道释放起始星座：${opts.sign}`);
	}
	if (!Number.isFinite(opts.jd)) {
		throw new Error("黄道释放缺少真实儒略日");
	}
	const totaldays = ZR_TOTAL_DAYS;
	let cnt = 0;
	let idx = signidx;
	let nextJd = opts.jd;
	const zr: any[] = [];
	while (cnt < totaldays) {
		const sign = signs[idx];
		const level = await call({
			sign,
			jd: nextJd,
			zone: opts.zone,
			levelIdx: 0,
			stopLevelIdx: opts.stopLevelIdx,
		});
		// R8：形状闸（原版信任后端；本仓拒绝非真实/不完整节点）
		if (
			!level ||
			typeof level !== "object" ||
			level.sign !== sign ||
			typeof level.date !== "string" ||
			!level.date ||
			typeof level.days !== "number" ||
			!Number.isFinite(level.days) ||
			level.days <= 0
		) {
			throw new Error("原生 zr-level 结果缺少原版字段（sign/date/days），拒绝拼装期表。");
		}
		zr.push(level);
		cnt += level.days;
		nextJd += level.days;
		idx = (idx + 1) % 12;
		if (zr.length > ZR_MAX_L1_PERIODS) {
			throw new Error("原生 zr-level 期数异常（超过原版 100 儒略年应有的期数）。");
		}
	}
	return zr;
}

/** 原版 AstroHelper.js:195-214 `getObject`（逐字节；startSign 解析用）。 */
export function zrGetObject(chartObj: any, objid: string): any {
	if (chartObj === undefined || chartObj === null || chartObj.err) {
		return null;
	}
	if (chartObj.objectMap) {
		return chartObj.objectMap[objid];
	}
	chartObj.objectMap = {};
	for (let i = 0; i < chartObj.chart.objects.length; i++) {
		const obj = chartObj.chart.objects[i];
		chartObj.objectMap[obj.id] = obj;
	}
	if (chartObj.lots) {
		for (let i = 0; i < chartObj.lots.length; i++) {
			const obj = chartObj.lots[i];
			chartObj.objectMap[obj.id] = obj;
		}
	}
	return chartObj.objectMap[objid];
}

export interface ZrNatalContext {
	jd: number;
	zone: string;
}
/**
 * R3/R5：从原生盘面取期起儒略日与时区。取不到任一项即返回 null（不猜、不默认）。
 */
export function zrNatalContext(chartObj: any): ZrNatalContext | null {
	const obj = chartObj || {};
	const chart = obj.chart || {};
	const qp = obj.params || {};
	const jdCandidates = [chart?.date?.jd, obj?.jd, obj?.result?.jd, obj?.result?.chart?.date?.jd];
	const jd = jdCandidates.find((v: any) => typeof v === "number" && Number.isFinite(v));
	if (typeof jd !== "number") {
		return null;
	}
	const zoneCandidates = [qp.zone, chart?.date?.utcoffset?.value];
	let zone = "";
	for (const candidate of zoneCandidates) {
		if (typeof candidate === "string" && /^[+-]\d{2}:\d{2}$/.test(candidate)) {
			zone = candidate;
			break;
		}
		if (typeof candidate === "number" && Number.isFinite(candidate)) {
			zone = zrZoneFromHours(candidate);
			break;
		}
	}
	if (!zone) {
		return null;
	}
	return { jd, zone };
}

function zrZoneFromHours(hours: number): string {
	const sign = hours < 0 ? "-" : "+";
	const abs = Math.abs(hours);
	const hh = Math.floor(abs);
	const mm = Math.round((abs - hh) * 60);
	const pad2 = (n: number) => (n < 10 ? `0${n}` : `${n}`);
	return `${sign}${pad2(hh)}:${pad2(mm % 60)}`;
}

/**
 * 原版 AstroZR.js:365-413 `buildZodialReleaseSnapshotText` 的逐行等价体
 * （opts 归一化 / basePoint 回退 / startSign 解析 / `!list.length → ''` / `catch → ''` 全保留），
 * 仅把 `POST /predict/zr` 换成 `buildZrL1List(nativeZrLevelCaller(), …)`。
 */
export async function buildZodialReleaseSnapshotText(chartObj: any, opts?: any): Promise<string> {
	return buildZodialReleaseSnapshotTextWith(chartObj, opts, nativeZrLevelCaller());
}

/** 同上，取数器可注入（测试用；生产走 {@link nativeZrLevelCaller}）。 */
export async function buildZodialReleaseSnapshotTextWith(
	chartObj: any,
	opts: any,
	call: ZrLevelCaller,
): Promise<string> {
	if (!chartObj) {
		return "";
	}
	try {
		const o: any = { ...ZR_DEFAULT_OPTS, ...(opts && typeof opts === "object" ? opts : {}) };
		const basePoint =
			ZR_BASE_POINTS.indexOf(o.basePoint) >= 0 ? o.basePoint : (AstroConst as any).PARS_FORTUNA;
		const aiMode = AI_MODE_ITEMS.some((m: any) => m.value === o.aiMode) ? o.aiMode : AI_MODE_L1_ALL;
		// 基点 → startSign（取该点所在星座）；福点等同现状传 null（后端按福点起）。
		// [Q-174/T-114] 基点本身就是星座时直接用它(页面右列十二星座同义),不必再去盘上找同名天体。
		let startSign: string | null = null;
		const signs = (AstroConst as any).LIST_SIGNS as string[];
		if (basePoint !== (AstroConst as any).PARS_FORTUNA) {
			if (signs.indexOf(basePoint) >= 0) {
				startSign = basePoint;
			} else {
				const pnt = zrGetObject(chartObj, basePoint);
				startSign = pnt ? pnt.sign : null;
			}
		} else {
			// R4：原版此处传 null 由后端按福点起算；本仓自行解析福点所在星座。
			const pnt = zrGetObject(chartObj, basePoint);
			startSign = pnt ? pnt.sign : null;
		}
		if (!startSign || signs.indexOf(startSign) < 0) {
			return "";
		}
		const params = zrNatalParamsStandalone(chartObj, startSign);
		const natal = zrNatalContext(chartObj);
		if (!natal) {
			return "";
		}
		const list = await buildZrL1List(call, {
			sign: startSign,
			jd: natal.jd,
			zone: natal.zone,
			stopLevelIdx: ZR_NATAL_STOP_LEVEL_IDX,
		});
		if (!list.length) {
			return "";
		}
		return (
			buildZRAISnapshot(chartObj, params, basePoint, list, {
				aiMode,
				aiL1Idx: Number(o.aiL1Idx) || 0,
				aiL2Idx: Number(o.aiL2Idx) || 0,
				aiL3Idx: Number(o.aiL3Idx) || 0,
			}) || ""
		);
	} catch (e) {
		return "";
	}
}
