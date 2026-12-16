/**
 * 星阙原版「星历事件（入座 · 留逆 · 朔望弦 · 食相 · 行运触发）」AI 快照 —— ephemeris。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/AstroEphemeris.js
 *     :17-19   ephBirthHeaderLines/ephCurrentMomentLines/ephMethodNoteLines 守卫包装
 *     :20-26   ephName / ephDeg
 *     :27-30   defaultEphemerisWindow
 *     :49-96   格式段（五张表 + 截断说明 + 尾部）
 *     :98-109  addDays / fmtDate
 *     :111-114 fmtDateOf
 *     :117-128 ephemerisLimitsText
 *   原文件 sha256: 2EB46142497E0A81528648A8D8698241E54AF5177E0ADF0FDF7E78CAF37BDB46
 *   落库处: 同文件 :149-155（`xuanyu:refresh-module-snapshot` → buildEphemerisSnapshotText）
 *
 * 归一化声明：取数层使用入参；3.13.2 的事件座度由页面和快照共用 ephemerisPosition。
 *   原版 `buildEphemerisSnapshotText(chartObj, opts)` 内部
 *     `request('/astroextra/ephemeris', {...})` → `r = unwrapResult(data)`；
 *   本仓面板（`direction/AstroSwissOriginalPanels.tsx: SwissEphemerisPanel`）已用原生端点
 *   拿到同一份 `{ingresses, stations, lunarPhases, eclipses, transitAspects, params}`。
 *   故签名末追加 **入参 `ephemerisResult`**；原 `if(!r){ return ''; }` 与
 *   「五段全空则返回 ''」语义不变。
 *   另：请求体里的 `classicalGlobalValue('eclipseTimeMode')` 只用于取数（食相时刻口径），
 *   面板侧已按该设置请求原生端点，故本移植不再读取全局仓。
 *   `fmtDegree/fmtNum` → 本目录 `astroExtraFmt.ts`（原版 AstroExtraCommon.js:63-82 逐字副本）；
 *   共享 helper → `./astroAiSnapshot`（task-14 逐字移植）。
 */
import * as AstroText from "../../../renderers/astroClassical/astroText.js";
import { fmtNum } from "./astroExtraFmt";
import { ephemerisPosition, type EphemerisPositionRow } from "./ephemerisPosition";
import {
	buildPredictiveBirthHeaderLines,
	buildCurrentMomentLines,
	buildMethodNoteLines,
} from "./astroAiSnapshot";

type UnknownRecord = Record<string, unknown>;
const astroTxtMsg = (AstroText as { AstroTxtMsg?: Record<string, string> }).AstroTxtMsg || {};

interface EphemerisEventRow extends EphemerisPositionRow {
	datetime?: string;
	body?: unknown;
	direction?: string;
	phase?: string;
	type?: string;
	eclipseType?: string;
	digit?: number | null;
	band?: string;
	transitBody?: unknown;
	aspect?: unknown;
	natalPoint?: unknown;
	orb?: unknown;
}

interface EphemerisLimits {
	rangeTruncated?: boolean;
	rangeDays?: number;
	requestedEndDate?: unknown;
	dailyTruncated?: boolean;
	dailyDays?: number;
	transitTruncated?: boolean;
	transitTotal?: number;
	transitLimit?: number;
}

interface EphemerisParams {
	limits?: EphemerisLimits;
	startDate?: unknown;
	endDate?: unknown;
}

interface EphemerisResult {
	ingresses?: EphemerisEventRow[];
	stations?: EphemerisEventRow[];
	lunarPhases?: EphemerisEventRow[];
	eclipses?: EphemerisEventRow[];
	transitAspects?: EphemerisEventRow[];
	params?: EphemerisParams;
}

const ephBirthHeaderLines = (c: unknown): string[] => (typeof buildPredictiveBirthHeaderLines === 'function' ? buildPredictiveBirthHeaderLines(c) : []);
const ephCurrentMomentLines = (c: unknown, x: unknown[]): string[] => (typeof buildCurrentMomentLines === 'function' ? buildCurrentMomentLines(c, x) : []);
const ephMethodNoteLines = (k: unknown): string[] => (typeof buildMethodNoteLines === 'function' ? buildMethodNoteLines(k) : []);
function ephName(id: unknown): string {
	if (id === undefined || id === null || id === '') { return '-'; }
	const key = String(id);
	return astroTxtMsg[key] || key;
}
function ephDeg(row: EphemerisPositionRow): string {
	try { return ephemerisPosition(row); } catch { return '-'; }
}

export function defaultEphemerisWindow(): { startDate: string; endDate: string; includeTransits: boolean } {
	const now = new Date();
	return { startDate: fmtDate(now), endDate: fmtDate(addDays(now, 90)), includeTransits: true };
}

function addDays(date: Date, days: number): Date {
	const dt = new Date(date.getTime());
	dt.setDate(dt.getDate() + days);
	return dt;
}

function fmtDate(date: Date): string {
	const y = date.getFullYear();
	const m = `${date.getMonth() + 1}`.padStart(2, '0');
	const d = `${date.getDate()}`.padStart(2, '0');
	return `${y}-${m}-${d}`;
}

// 后端 date_time_from_jd 形态 {date,time,datetime,jd} → 'YYYY-MM-DD'(缺则 '-')
function fmtDateOf(item: unknown): string {
	const rec = item && typeof item === 'object' ? (item as { date?: string; datetime?: unknown }) : null;
	return (rec && (rec.date || (rec.datetime ? `${rec.datetime}`.split(' ')[0] : ''))) || '-';
}

// [Q-186/T-108 ①] params.limits → 快照/页面共用的截断说明句(无截断返 '')
export function ephemerisLimitsText(params: EphemerisParams | null | undefined): string {
	const p = params || null;
	const lim = p && p.limits;
	if (!lim) { return ''; }
	const notes: string[] = [];
	if (lim.rangeTruncated) {
		notes.push(`区间超过 ${lim.rangeDays} 天上限，有效区间 ${fmtDateOf(p.startDate)} 至 ${fmtDateOf(p.endDate)}（请求至 ${fmtDateOf(lim.requestedEndDate)}）`);
	}
	if (lim.dailyTruncated) { notes.push(`每日位置只列前 ${lim.dailyDays} 天`); }
	if (lim.transitTruncated) { notes.push(`行运触发共 ${lim.transitTotal} 条，按时间先后只列前 ${lim.transitLimit} 条`); }
	return notes.length ? `${notes.join('；')}（缩小日期范围可查看全部）` : '';
}

// 星历 AI 快照：`ephemerisResult` = 原生 /astroextra/ephemeris 同形回包（r）。
// opts:{ startDate, endDate, includeTransits }(缺=页面缺省:今日起 90 天、含行运触发)。无数据返回 ''。
export function buildEphemerisSnapshotText(chartObj: unknown, opts: UnknownRecord | null | undefined, ephemerisResult: unknown): string {
	if (!chartObj) { return ''; }
	const o = { ...defaultEphemerisWindow(), ...(opts || {}) };
	const r = ephemerisResult && typeof ephemerisResult === 'object' ? (ephemerisResult as EphemerisResult) : null;
	if (!r) { return ''; }
	const ing = r.ingresses || []; const sta = r.stations || []; const ph = r.lunarPhases || []; const ecl = r.eclipses || []; const ta = r.transitAspects || [];
	if (!ing.length && !sta.length && !ph.length && !ecl.length && !ta.length) { return ''; }
	const CAP = 60;
	const lines: string[] = [];
	lines.push(...ephBirthHeaderLines(chartObj));
	lines.push(`[星历事件（入座 · 留逆 · 朔望弦 · 食相）]`);
	lines.push(`区间：${o.startDate} 至 ${o.endDate}（以本命盘地点与时区计;各表最多列 ${CAP} 行）`);
	// [Q-186/T-108 ①] 后端截断(区间/逐日/行运触发)进快照明示,AI 不把截断当「无事件」
	const limText = ephemerisLimitsText(r.params);
	if (limText) { lines.push(`截断说明：${limText}`); }
	lines.push('');
	lines.push('入座：');
	lines.push('| 时间 | 星体 | 进入 | 位置 |');
	lines.push('| --- | --- | --- | --- |');
	if (!ing.length) { lines.push('| — | — | — | — |'); }
	ing.slice(0, CAP).forEach((e) => lines.push(`| ${e.datetime || '-'} | ${ephName(e.body)} | ${ephName(e.toSign)} | ${ephDeg(e)} |`));
	lines.push('');
	lines.push('留与顺逆转向：');
	lines.push('| 时间 | 星体 | 方向 | 位置 |');
	lines.push('| --- | --- | --- | --- |');
	if (!sta.length) { lines.push('| — | — | — | — |'); }
	sta.slice(0, CAP).forEach((e) => lines.push(`| ${e.datetime || '-'} | ${ephName(e.body)} | ${e.direction || '-'} | ${ephDeg(e)} |`));
	lines.push('');
	lines.push('朔望弦：');
	lines.push('| 时间 | 月相 | 月亮位置 |');
	lines.push('| --- | --- | --- |');
	if (!ph.length) { lines.push('| — | — | — |'); }
	ph.slice(0, CAP).forEach((e) => lines.push(`| ${e.datetime || '-'} | ${e.phase || '-'} | ${ephDeg(e)} |`));
	lines.push('');
	lines.push('食相：');
	lines.push('| 时间 | 类型 | 细分 | 位置 | 食分 |');
	lines.push('| --- | --- | --- | --- | --- |');
	if (!ecl.length) { lines.push('| — | — | — | — | — |'); }
	ecl.slice(0, CAP).forEach((e) => lines.push(`| ${e.datetime || '-'} | ${e.type || '-'} | ${e.eclipseType || '-'} | ${ephDeg(e)} | ${e.digit == null ? '—' : `${fmtNum(e.digit)}${e.band ? ' ' + e.band : ''}`} |`));
	lines.push('');
	lines.push('[行运触发本命]');
	if (o.includeTransits === false) {
		lines.push('（未纳入：本次未勾选「行运触发本命」。）');
	} else {
		lines.push('| 时间 | 行运 | 相位 | 本命 | 误差 |');
		lines.push('| --- | --- | --- | --- | --- |');
		if (!ta.length) { lines.push('| — | — | — | — | — |'); }
		ta.slice(0, CAP).forEach((e) => lines.push(`| ${e.datetime || '-'} | ${ephName(e.transitBody)} | ${fmtNum(e.aspect, 0)}° | ${ephName(e.natalPoint)} | ${fmtNum(e.orb, 3)} |`));
	}
	const tail = [...ephCurrentMomentLines(chartObj, []), ...ephMethodNoteLines('ephemeris')];
	if (tail.length) { lines.push(''); lines.push(...tail); }
	return lines.join('\n');
}

/**
 * 本仓**后端能力缺口**的显式标注（不是原版逻辑，属本仓诚实面）：
 * 原版 `/astroextra/ephemeris` 回包含 `eclipses`；本仓 `astro_predictive_native(method="ephemeris_events")`
 * **不提供食相**（无 eclipses 字段，属后端能力缺口）。若把 `eclipses: []` 喂给上面逐字移植的 builder，
 * 它会按原版语义输出「—」占位表 —— 那会被读成「区间内无食相」，等于把「没查」写成「没有」。
 * 故包装函数把「食相」整段（段头 + 表头 + 分隔行 + 数据行）替换为一句显式未提供说明；
 * 其余段（入座/留逆/朔望弦/行运触发/当前时点/方法说明）**逐字保持 builder 输出**。
 *
 * 使用方：`direction/AstroSwissEventTimelinePanel.tsx`（本仓事件面板），并在快照 meta 里写
 * `eclipsesSource:"unavailable"`。
 */
export function applyUnavailableEclipsesNote(text: string): string {
	const marker = '食相：';
	const lines = `${text || ''}`.split('\n');
	const start = lines.indexOf(marker);
	if (start < 0) { return text; }
	let end = start + 1;
	// 吃掉表头两行 + 所有表格行，直到空行（原版段间以空行分隔）
	while (end < lines.length && lines[end].trim() !== '') { end += 1; }
	const replaced = [
		'食相：本机后端未提供（未查询），本段不输出占位表。',
	];
	const out = [...lines.slice(0, start), ...replaced, ...lines.slice(end)];
	return out.join('\n');
}
