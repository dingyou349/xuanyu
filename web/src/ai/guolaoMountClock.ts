import { readQizhengDisplay } from '../renderers/qizheng/qizhengDisplayStore';
import { readGuolaoGlobals } from '../renderers/qizheng/qizhengGlobalSettings';
import { chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { formatCivilDate, parseCivilInputDate } from '../platform/calendar/civilCalendar';

export type GuolaoMountCivil = { date: string; time: string; selected?: boolean };

/** 星阙 v3.15 无头挂载使用指定流年时刻，未指定时沿用本盘时区的此刻。 */
export function guolaoMountTransitCivil(params: Record<string, unknown>): GuolaoMountCivil {
  const date = parseCivilInputDate(params.guolaoTransitDate);
  if (!date || date.year < 1) return chartZoneCurrentCivil(new Date(), String(params.zone));
  const clock = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(params.guolaoTransitTime ?? '').trim());
  const time = clock ? `${clock[1]!.padStart(2, '0')}:${clock[2]}:${clock[3] || '00'}` : '12:00:00';
  return { date: formatCivilDate(date.year, date.month, date.day), time, selected: true };
}

export function guolaoTransitBasisLine(civil: GuolaoMountCivil, zone: string): string {
  return `基准时刻：${civil.date} ${civil.time}（${zone}，本盘时区${civil.selected ? '指定时刻' : '当前时刻'}）`;
}

/** Limits use the current minute; aspects follow the seven-governors display. */
export function guolaoMountClockFingerprint(keys: readonly string[]): string | null {
  if (!keys.some(key => key === 'qizheng' || key === 'guolao')) return null;
  const { aspects, aspectOrbs, hiddenPlanets, ascRaMode } = readQizhengDisplay();
  return JSON.stringify([Math.floor(Date.now() / 60_000), aspects, aspectOrbs, hiddenPlanets, ascRaMode, readGuolaoGlobals()]);
}
