/**
 * 星阙原版「回归轴（太阳/月亮返照时间轴）」AI 快照 —— returntimeline（逐字移植，非改写）。
 *
 * 原版来源（相对参考端 `astrostudyui/src/`）：
 *   components/astro/AstroReturnTimeline.js  行 9-45（rtBirthHeaderLines/rtCurrentMomentLines/
 *   rtMethodNoteLines/rtDeg/buildReturnTimelineSnapshotText）
 *   原文件 sha256: 207386BEAC0B7DC694D45123E8BCBE71320999B83E8A6B86F6ACCA6C3AE56AEA
 *   落库处: 同文件 :62-67（`xuanyu:refresh-module-snapshot` → buildReturnTimelineSnapshotText）
 *
 * 归一化声明（**取数层替换 1 处，格式层逐字**）：
 *   原版 `buildReturnTimelineSnapshotText(chartObj, opts)` 内部 `await request('/astroextra/returns', …)`
 *   取 `r.rows`；本仓面板（`direction/AstroReturnTimelineOriginalPanel.tsx`）已用原生端点拿到
 *   同一份 rows。故签名末追加 **入参 `rows`**；原 `if(!rows.length){ return ''; }` 语义不变。
 *   `fmtDegree` → 本目录 `astroExtraFmt.ts`（原版 AstroExtraCommon.js:63-82 逐字副本）；
 *   共享 helper → `./astroAiSnapshot`（task-14 逐字移植）。
 */
import { fmtDegree } from "./astroExtraFmt";
import {
	buildPredictiveBirthHeaderLines,
	buildCurrentMomentLines,
	buildMethodNoteLines,
} from "./astroAiSnapshot";

interface ReturnTimelineRow {
	year?: number | string | null;
	solarReturn?: { datetime?: string } | null;
	lunarReturn?: { datetime?: string } | null;
	solarAsc?: { sign?: unknown; signlon?: unknown; lon?: unknown } | null;
	lunarAsc?: { sign?: unknown; signlon?: unknown; lon?: unknown } | null;
}

interface ReturnTimelineOptions {
	startYear?: number | string;
	count?: number | string;
}

const rtBirthHeaderLines = (c: unknown): string[] => (typeof buildPredictiveBirthHeaderLines === 'function' ? buildPredictiveBirthHeaderLines(c) : []);
const rtCurrentMomentLines = (c: unknown, x: unknown[]): string[] => (typeof buildCurrentMomentLines === 'function' ? buildCurrentMomentLines(c, x) : []);
const rtMethodNoteLines = (k: unknown): string[] => (typeof buildMethodNoteLines === 'function' ? buildMethodNoteLines(k) : []);
function rtDeg(v: { sign?: unknown; signlon?: unknown; lon?: unknown } | null | undefined): string {
	if (!v) { return '-'; }
	try { return fmtDegree(v); } catch { return '-'; }
}

// opts:{ startYear, count }(缺=页面缺省:今年起 12 年)。rows = 原生 /astroextra/returns 的 r.rows。
export function buildReturnTimelineSnapshotText(
	chartObj: unknown,
	opts: ReturnTimelineOptions | null | undefined,
	rows: ReadonlyArray<ReturnTimelineRow>,
): string {
	if (!chartObj) { return ''; }
	const o = { startYear: new Date().getFullYear(), count: 12, ...(opts || {}) };
	if (!Array.isArray(rows) || !rows.length) { return ''; }
	const lines: string[] = [];
	lines.push(...rtBirthHeaderLines(chartObj));
	lines.push('[太阳/月亮返照时间轴]');
	lines.push(`区间：${o.startYear} 年起 ${o.count} 年（太阳返照 = 太阳回到本命度;首个月亮返照 = 该年首个月亮回本命度）`);
	lines.push('| 年份 | 太阳返照 | 首个月亮返照 | 太阳返照上升 | 月亮返照上升 |');
	lines.push('| --- | --- | --- | --- | --- |');
	rows.forEach((row) => {
		const sr = row.solarReturn && row.solarReturn.datetime ? row.solarReturn.datetime : '-';
		const lr = row.lunarReturn && row.lunarReturn.datetime ? row.lunarReturn.datetime : '-';
		lines.push(`| ${row.year} | ${sr} | ${lr} | ${rtDeg(row.solarAsc)} | ${rtDeg(row.lunarAsc)} |`);
	});
	const tail = [...rtCurrentMomentLines(chartObj, []), ...rtMethodNoteLines('returntimeline')];
	if (tail.length) { lines.push(''); lines.push(...tail); }
	return lines.join('\n');
}
