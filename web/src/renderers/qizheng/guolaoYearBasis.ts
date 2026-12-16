import { dateTimeParts } from '../../ai/mountSourceValidation';
import { civilWallMs } from '../../platform/calendar/civilCalendar';
import { buildLocalJieqiYearSeed } from '../../platform/zeri/localNongliAdapter.js';
import { asRecord } from './qizhengRecordHelpers';
import type { QizhengChartData, QizhengParams, QizhengRecord } from './qizhengTypes';

/** 出生或流年时刻在所选年界内的岁次和年分数。 */
export function guolaoYearBasis(
  params: QizhengParams | QizhengRecord,
  chart: QizhengChartData | QizhengRecord,
  mode: string,
): { year: number; frac: number } | null {
  const parts = dateTimeParts(`${params.date} ${params.time}`);
  if (!parts) return null;
  const [year, month, day, hour, minute, second] = parts;
  const birth = civilWallMs(year, month, day, hour, minute, second);
  let boundary = civilWallMs(year, 1, 1);
  let shift = 0;
  if (mode === 'lichun' || mode === 'dongzhi') {
    const term = mode === 'lichun' ? '立春' : '冬至';
    const match = /^([+-])(\d{2}):?(\d{2})$/.exec(String(params.zone));
    const zone = match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) + Number(match[3]) / 60) : 8;
    const localTerm = (y: number) => {
      const seed = buildLocalJieqiYearSeed(term === '冬至' ? y + 1 : y, null);
      const p = dateTimeParts(seed?.[term]?.time);
      return p ? civilWallMs(p[0], p[1], p[2], p[3], p[4], p[5]) + (zone - 8) * 3600000 : NaN;
    };
    const nongli = asRecord(chart.nongli);
    const terms = asRecord(nongli?.jieqi) ?? asRecord(nongli?.solarTerms);
    const explicit = terms?.[mode];
    const p = String(explicit ?? '').match(/(-?\d+)\D+(\d+)\D+(\d+)(?:\D+(\d+)\D+(\d+))?/);
    const explicitMs = typeof explicit === 'number' ? explicit : p
      ? civilWallMs(+p[1], +p[2], +p[3], +(p[4] || 0), +(p[5] || 0), 0) : NaN;
    const current = Number.isFinite(explicitMs) ? explicitMs : localTerm(year);
    if (!Number.isFinite(current)) return null;
    if (current <= birth) {
      boundary = current;
      shift = mode === 'dongzhi' ? 1 : 0;
    } else {
      const previous = localTerm(year - 1);
      boundary = Number.isFinite(previous) ? previous : current - 365.25 * 86400000;
      shift = mode === 'lichun' ? -1 : 0;
    }
  }
  const raw = (birth - boundary) / (365.25 * 86400000);
  return Number.isFinite(raw) ? { year: year + shift, frac: ((raw % 1) + 1) % 1 } : null;
}
