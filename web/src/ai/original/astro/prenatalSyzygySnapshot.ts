/**
 * 星阙原版「产前朔望」AI 快照 —— prenatalsyzygy（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/AstroPrenatalSyzygy.js
 *     :16-22   signItemOfLon
 *     :28      SYZYGY_TYPE_CN
 *     :30-36   psBirthHeaderLines/psCurrentMomentLines/psMethodNoteLines/psName
 *     :37-80   buildPrenatalSyzygySnapshotText
 *     :82-87   splitDateTime
 *   原文件 sha256: F2972B502CB9846595B32807ECAC40016FC1ADD1F8FA616E0570BB4AD3FAC2B5
 *   落库处（原版）：由 aiAnalysisContext 无头复算挂载 'prenatalsyzygy'
 *
 * 归一化声明（**取数层替换 2 处，格式层逐字**）：
 *   1. 原版先 `request('/astroextra/prenatal_syzygy')` 得 `s`（朔望解）→ 改为**入参 `syzygy`**。
 *   2. 原版再 `fetchChart({...base, date, time})` 以朔望时刻排盘 → 改为**入参 `syzygyChart`**
 *      （本仓面板已用原生 `calculate_chart` 排同一时刻的盘）。缺盘时原版出
 *      「（产前朔望盘暂缺：未能以朔望时刻排盘。）」的分支逐字保留。
 *   3. `AstroText`/`AstroConst` → 本仓 vendored 逐字件；`fmtNum/fmtDegree` → 本目录 `astroExtraFmt.ts`（原版逐字副本），原注释：
 *      `astroExtraFmt.ts`（原版 AstroExtraCommon.js:63-82 逐字副本）。
 *   4. 共享 helper → `./astroAiSnapshot`（task-14 逐字移植）。
 */
import * as AstroConst from "../../../renderers/astroClassical/astroConst.js";
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { fmtNum, fmtDegree } from "./astroExtraFmt";
import {
	buildPredictiveBirthHeaderLines,
	buildCurrentMomentLines,
	buildMethodNoteLines,
} from "./astroAiSnapshot";

const listSigns = (AstroConst as { LIST_SIGNS?: string[] }).LIST_SIGNS || [];
const astroTxtMsg = (AstroText as { AstroTxtMsg?: Record<string, string> }).AstroTxtMsg || {};

interface PrenatalSyzygySolution {
	type?: string | null;
	datetime?: string | null;
	daysBeforeBirth?: unknown;
	hylegBody?: unknown;
	hylegSign?: unknown;
	hylegSignlon?: unknown;
}

interface PrenatalSyzygyChartObject {
	id?: unknown;
	sign?: unknown;
	signlon?: unknown;
}

interface PrenatalSyzygyChartPayload {
	chart?: { objects?: PrenatalSyzygyChartObject[] };
}

// [Q-185/T-107] 黄经 → { sign, signlon }(摘要卡日月各按自身黄经取座;非法黄经返 null → fmtDegree 出 '-')
export function signItemOfLon(lon: unknown): { sign: string; signlon: number } | null {
	const n = Number(lon);
	if (!Number.isFinite(n)) { return null; }
	const norm = ((n % 360) + 360) % 360;
	return { sign: listSigns[Math.floor(norm / 30)], signlon: norm % 30 };
}

const SYZYGY_TYPE_CN: Record<string, string> = { new: '朔（日月合）', full: '望（日月冲）' };

const psBirthHeaderLines = (c: unknown): string[] => (typeof buildPredictiveBirthHeaderLines === 'function' ? buildPredictiveBirthHeaderLines(c) : []);
const psCurrentMomentLines = (c: unknown, x: unknown[]): string[] => (typeof buildCurrentMomentLines === 'function' ? buildCurrentMomentLines(c, x) : []);
const psMethodNoteLines = (k: unknown): string[] => (typeof buildMethodNoteLines === 'function' ? buildMethodNoteLines(k) : []);
function psName(id: unknown): string {
	if (id === undefined || id === null || id === '') { return '-'; }
	const key = String(id);
	return astroTxtMsg[key] || key;
}

// 产前朔望快照：syzygy = 原生 prenatal_syzygy 解（type/datetime/daysBeforeBirth/hylegBody/hylegSign/hylegSignlon）；
// syzygyChart = 以朔望时刻排出的完整盘（原生 calculate_chart 回包，形如 { chart:{objects:[…]} }）。
export function buildPrenatalSyzygySnapshotText(
	chartObj: unknown,
	syzygy: PrenatalSyzygySolution | null | undefined,
	syzygyChart: PrenatalSyzygyChartPayload | null | undefined,
): string {
	if (!chartObj) { return ''; }
	const s = syzygy || null;
	if (!s || !s.type) { return ''; }
	const lines: string[] = [];
	lines.push(...psBirthHeaderLines(chartObj));
	lines.push('[产前朔望]');
	lines.push(`类型：${SYZYGY_TYPE_CN[s.type] || s.type}`);
	lines.push(`时刻：${s.datetime || '—'}`);
	lines.push(`出生前：${s.daysBeforeBirth != null ? `${fmtNum(s.daysBeforeBirth, 2)} 天` : '—'}`);
	lines.push(`取度发光体：${psName(s.hylegBody)}（${s.type === 'new' ? '朔→合相度' : '望→地平之上发光体度'}）`);
	lines.push(`取度：${fmtDegree({ sign: s.hylegSign, signlon: s.hylegSignlon })}`);
	const chart = syzygyChart || null;
	lines.push('');
	lines.push('[产前朔望盘·星体位置]');
	const objs = chart && chart.chart && Array.isArray(chart.chart.objects) ? chart.chart.objects : [];
	if (!objs.length) {
		lines.push('（产前朔望盘暂缺：未能以朔望时刻排盘。）');
	} else {
		lines.push('（以产前朔望时刻为出生时刻、出生地不变排盘。）');
		lines.push('| 星体 | 星座 | 座内度 |');
		lines.push('| --- | --- | --- |');
		objs.forEach((o) => {
			if (!o || !o.id) { return; }
			lines.push(`| ${psName(o.id)} | ${psName(o.sign)} | ${o.signlon !== undefined && o.signlon !== null ? fmtNum(o.signlon, 2) + '°' : '-'} |`);
		});
	}
	const tail = [...psCurrentMomentLines(chartObj, []), ...psMethodNoteLines('prenatalsyzygy')];
	if (tail.length) { lines.push(''); lines.push(...tail); }
	return lines.join('\n');
}

// 原版 :82-87（本移植未取数，故此处仅保留供调用方复用；语义逐字）
export function splitDateTime(s: unknown): { date: string; time: string } | null {
	const str = `${s || ''}`.trim();
	if (!str) { return null; }
	const parts = str.replace('T', ' ').split(' ');
	return { date: (parts[0] || '').replace(/-/g, '/'), time: parts[1] || '12:00:00' };
}
