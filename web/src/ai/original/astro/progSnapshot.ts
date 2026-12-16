/**
 * 星阙原版「推运（二次/三次/小推运）」AI 快照 —— prog / vedicprog 双键（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/astroProgSnapshot.js  全文 151 行
 *   原文件 sha256: C8710AEE6853CE869F5990C43359C57EE492515F181A6CE84D6C5C0E03512848
 *   `MINOR_VARIANT_LABEL` 来源：components/astro/AstroProgChart.js（MINOR_VARIANT_OPTIONS 三档）
 *   落库处（原版）：astroProgSnapshot.js:50-151（由 aiAnalysisContext 无头复算挂载 'prog' / 'vedicprog'）
 *
 * 归一化声明（**取数层替换 1 处，格式层逐字**，逐条可核）：
 *   1. 原版 `buildProgSnapshotText(chartObj, opts, variantKey)` 内部
 *      `await request('/astroextra/progressions', …)` 取 `result.methods`；
 *      本仓面板（`direction/AstroSwitchingPanels`/`AstroSwissOriginalPanels` 一族）已通过原生端点
 *      拿到同一份 `{ methods:[…] }`。故签名末追加 **入参 `progResult`**，
 *      原 `const methods = (result && Array.isArray(result.methods)) ? result.methods : [];` 语义不变。
 *   2. `chartParams()`（原版取数用的本命参数拼装）不再需要——板侧已持真实结果。
 *   3. `AstroText` → 本仓 vendored 逐字件 `renderers/astroClassical/astroText.js`；
 *      `fmtDegree/fmtNum` → 本目录 `astroExtraFmt.ts`（原版 AstroExtraCommon.js:63-82 逐字副本）。
 *   4. 共享 helper（buildStarAndLotPositionLines/buildHouseCuspLines/buildPredictiveBirthLines/
 *      buildCurrentMomentLines/buildMethodNoteLines）→ `ai/original/astro/astroAiSnapshot`（task-14 逐字移植）。
 *   5. 其余函数体（段头/表格/◆ 子块/尾部收尾）逐字节未改。
 */
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { fmtDegree, fmtNum } from "./astroExtraFmt";
import {
	buildStarAndLotPositionLines,
	buildHouseCuspLines,
	buildPredictiveBirthLines,
	buildCurrentMomentLines,
	buildMethodNoteLines,
} from "./astroAiSnapshot";

function today(): string {
	const dt = new Date();
	return `${dt.getFullYear()}-${`${dt.getMonth() + 1}`.padStart(2, '0')}-${`${dt.getDate()}`.padStart(2, '0')}`;
}

const EVENT_POINTS = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC'];

const astroTxtMsg = (AstroText as { AstroTxtMsg?: Record<string, string> }).AstroTxtMsg || {};

interface ProgVariantMeta {
	zodiacal: number | null;
	section: string;
	intro: string;
	posCol: string;
}

interface ProgPositionItem {
	id: string;
	sign?: unknown;
	signlon?: unknown;
	lon?: unknown;
	lonspeed?: unknown;
}

interface ProgAspectItem {
	a: unknown;
	b: unknown;
	aspect: unknown;
	orb: unknown;
}

interface ProgMethodItem {
	method?: string;
	progressedDate?: { datetime?: string };
	positions?: ProgPositionItem[];
	aspectsToNatal?: ProgAspectItem[];
}

interface ProgSnapshotOptions {
	targetDate?: unknown;
	targetTime?: unknown;
	minorVariant?: unknown;
}

interface ProgResultPayload {
	methods?: ProgMethodItem[];
}

// [YB v42] 补厚 helper 容错:缺失导出经 import 拿到 undefined → 返回 []，不炸整个 builder。
const safeHelperLines = (fn: unknown, ...args: unknown[]): string[] =>
	(typeof fn === 'function' ? (fn as (...a: unknown[]) => string[])(...args) : []);

function methodTab(method: ProgMethodItem): string {
	return method.method === 'secondary' ? '二次推运' : (method.method === 'tertiary' ? '三次推运' : '小推运');
}

// 原版 components/astro/AstroProgChart.js: MINOR_VARIANT_OPTIONS → MINOR_VARIANT_LABEL（逐字三档）
export const MINOR_VARIANT_LABEL: Record<string, string> = {
	synodic: '朔望月每年（标准·默认）',
	sidereal: '恒星月每年',
	engine: '引擎历史值（≈无推进）',
};

// zodiacal:1 = 恒星黄道强制;回归支**不下发该键**,由 chartParams 透传盘自身黄道 ——
// 与 AstroProgressions.js 页面 load() 的请求体逐字同形(页面同样只透传不覆盖)。
// 故本命是恒星盘时回归支实算亦为恒星:这是与页面一致的既有语义,不在此处另立一套。
export const PROG_SNAPSHOT_VARIANTS: Record<string, ProgVariantMeta> = {
	vedicprog: {
		zodiacal: 1,
		section: '恒星推运（Vedic Sidereal）',
		// [Q-176/T-116b] 「截至今日」写死,而紧接的下一行就是非今日的「目标日期」→ 改成中性说法。
		intro: '二次/三次/小限推运在恒星黄道（sidereal）下计算；下表为二次推运，推至下方所列目标日期。',
		posCol: '恒星推运位置',
	},
	prog: {
		zodiacal: null,
		section: '二次推运（回归黄道）',
		intro: '二次/三次/小限推运在回归黄道（tropical）下计算；下表为二次推运，推至下方所列目标日期。',
		posCol: '推运位置',
	},
};

// 推运 AI 快照：`progResult` = 原生 progressions 回包（{methods:[…]}），等价于原版内部 fetch 的 result。
// opts:targetDate + targetTime(目标时刻)+ minorVariant(小推运月长,缺省 synodic=标准朔望月 [Q-180])。
export function buildProgSnapshotText(
	chartObj: unknown,
	opts: ProgSnapshotOptions | null | undefined,
	variantKey: unknown,
	progResult: unknown,
): string {
	const variant = PROG_SNAPSHOT_VARIANTS[`${variantKey || ''}`];
	if (!chartObj || !variant) { return ''; }
	const o: ProgSnapshotOptions = opts && typeof opts === 'object' ? opts : {};
	const targetDate = `${o.targetDate || ''}`.trim() || today();
	const targetTime = `${o.targetTime || ''}`.trim() || '12:00:00';
	const minorVariant = `${o.minorVariant || ''}`.trim() || 'synodic';
	const result: ProgResultPayload = progResult && typeof progResult === 'object' ? (progResult as ProgResultPayload) : {};
	const methods = (result && Array.isArray(result.methods)) ? result.methods : [];
	const secondary = methods.find((m) => m.method === 'secondary') || methods[0];
	if (!secondary || !Array.isArray(secondary.positions) || secondary.positions.length === 0) { return ''; }
	const sym = (id: unknown) => (astroTxtMsg[String(id)] || `${id}`);
	const lines: string[] = [];
	lines.push(`[${variant.section}]`);
	lines.push(variant.intro);
	// 目标日期与推运时刻的映射必须写明(推运法本义:目标日期折算成推运时刻;只写派生时刻会被误读为没吃目标日期)。
	lines.push(`目标日期：${targetDate} ${targetTime}（各法推运时刻=按该法折算，见各小节）`);
	const natalStars = buildStarAndLotPositionLines(chartObj);
	const natalHouses = buildHouseCuspLines(chartObj);
	// [YB v42] 生辰行并入既有 [本命盘配置] 段头部(裸行版,不新开段;无生辰数据 → 输出与现状逐字一致)。
	const natalBirth = safeHelperLines(buildPredictiveBirthLines, chartObj);
	if (natalStars.length || natalHouses.length || natalBirth.length) {
		lines.push('');
		lines.push('[本命盘配置]');
		if (natalBirth.length) { lines.push(...natalBirth); }
		if (natalStars.length) { lines.push('星与虚点'); lines.push(...natalStars); }
		if (natalHouses.length) { lines.push('宫位宫头'); lines.push(...natalHouses); }
	}
	lines.push('');
	lines.push('[时段盘配置 二次推运位置]');
	lines.push(`| 点 | ${variant.posCol} |`);
	lines.push('| --- | --- |');
	secondary.positions.filter((p) => EVENT_POINTS.indexOf(p.id) >= 0).forEach((p) => {
		lines.push(`| ${sym(p.id)} | ${fmtDegree(p)} |`);
	});
	// [YB v42] UI 有 二次/三次/小推运 三法 Tab + 与本命相位表,此前导出只有二次推运位置一张表。
	// 单次 fetch 已带回全部三法(与组件同一接口同一回包),零额外成本 → 三法全量各出小节,
	// 段内纯增(◆ 子题并入既有 [时段盘配置 二次推运位置] 段,既有二次推运表逐字不动)。
	const aspTxt = (v: unknown) => (astroTxtMsg[`Asp${fmtNum(v, 0)}`] || `${fmtNum(v, 0)}°`);
	const pushMethodBlocks = (m: ProgMethodItem, withPositions: boolean) => {
		if (!m) { return; }
		const label = methodTab(m);
		const when = m.progressedDate && m.progressedDate.datetime ? m.progressedDate.datetime : '';
		if (withPositions && Array.isArray(m.positions) && m.positions.length) {
			lines.push('');
			lines.push(`◆ ${label} 推运位置`);
			if (when) { lines.push(`推运时刻：${when}`); }
			// [Q-180] 小推运写明所用月长档(此前三法全出却不写档,AI 无从分辨「引擎历史值≈无推进」与标准朔望月)。
			if (m.method === 'minor') { lines.push(`月长算法：${MINOR_VARIANT_LABEL[minorVariant] || minorVariant}`); }
			lines.push(`| 点 | ${variant.posCol} | 速度 |`);
			lines.push('| --- | --- | --- |');
			m.positions.filter((p) => EVENT_POINTS.indexOf(p.id) >= 0).forEach((p) => {
				lines.push(`| ${sym(p.id)} | ${fmtDegree(p)} | ${fmtNum(p.lonspeed, 4)} |`);
			});
		}
		if (Array.isArray(m.aspectsToNatal) && m.aspectsToNatal.length) {
			lines.push('');
			lines.push(`◆ ${label} 与本命相位`);
			lines.push('| 推运点 | 相位 | 本命点 | 误差 |');
			lines.push('| --- | --- | --- | --- |');
			m.aspectsToNatal.slice(0, 120).forEach((p) => {
				lines.push(`| ${sym(p.a)} | ${aspTxt(p.aspect)} | ${sym(p.b)} | ${fmtNum(p.orb, 3)} |`);
			});
		}
	};
	pushMethodBlocks(secondary, false);
	methods.forEach((m) => { if (m && m !== secondary) { pushMethodBlocks(m, true); } });
	// [YB v42] 尾部补 [当前时点]/[方法说明](共享 helper;段头已登 preset)。
	lines.push('');
	lines.push(...safeHelperLines(buildCurrentMomentLines, chartObj, []));
	lines.push(...safeHelperLines(buildMethodNoteLines, variantKey));
	while (lines.length && lines[lines.length - 1] === '') { lines.pop(); }
	return lines.join('\n');
}

export function buildVedicProgSnapshotText(
	chartObj: unknown,
	opts: ProgSnapshotOptions | null | undefined,
	progResult: unknown,
): string {
	return buildProgSnapshotText(chartObj, opts, 'vedicprog', progResult);
}

// [Windows #80] 回归黄道二次推运(西占主流行运):此前只有页面、没有技法键,AI 挂不到。
export function buildTropicalProgSnapshotText(
	chartObj: unknown,
	opts: ProgSnapshotOptions | null | undefined,
	progResult: unknown,
): string {
	return buildProgSnapshotText(chartObj, opts, 'prog', progResult);
}
