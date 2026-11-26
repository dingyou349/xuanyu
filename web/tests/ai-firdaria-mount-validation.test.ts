import { describe, expect, it } from 'vitest';
import { validateFirdariaMount } from '../src/ai/firdariaMountValidation';
import { civilJdnOfYmd, civilYmdOfJdn, parseCivilInputDate } from '../src/platform/calendar/civilCalendar';
import oracle from '../../rust/horosa-western/test-data/western-time-lords-source-oracle.json';

type FirdariaCase = {
  params: { diurnal: boolean };
  expected: Array<{ mainDirect: string; subDirect: Array<{ subDirect: string; date: string }> }>;
};
// The imported JSON also contains other time-lord methods with unrelated row shapes.
const cases = oracle.cases.filter(c => c.method === 'firdaria') as unknown as FirdariaCase[];
const resultOf = (c: (typeof cases)[number]) => ({ chart: { isDiurnal: c.params.diurnal }, predictives: { firdaria: c.expected } });

describe('法达挂载验证', () => {
  it('接受原版 Python 实算的日盘、夜盘和闰日金标', () => {
    expect(cases.length).toBe(8);
    for (const c of cases) {
      const date = c.expected[0].subDirect[0].date;
      expect(() => validateFirdariaMount(resultOf(c), { date })).not.toThrow();
    }
  });

  it('拒绝缺期、子期错序、日期非法及移植自其他出生日期的结果', () => {
    const c = cases[0];
    const bad = [0, 1, 2, 3, 4].map(() => structuredClone(resultOf(c)));
    bad[0].predictives.firdaria.pop();
    bad[1].predictives.firdaria[0].subDirect[2].subDirect = 'Mars';
    bad[2].predictives.firdaria[0].subDirect[2].date = '1988-02-30';
    bad[3].predictives.firdaria[0].subDirect[0].date = '1970-01-01';
    // Still in chronological order but 14 days away from the actual subperiod.
    bad[4].predictives.firdaria[0].subDirect[2].date = '1990-07-28';
    for (const chart of bad) expect(() => validateFirdariaMount(chart, { date: '1987-09-04' })).toThrow();
    expect(() => validateFirdariaMount(resultOf(c), { date: '1987-09-05' })).not.toThrow();
  });

  it('比较公元前历史纪年而不是 JavaScript 的天文年份', () => {
    const chart = structuredClone(resultOf(cases[0]));
    const oldBirth = civilJdnOfYmd(1987, 9, 4);
    const newBirth = civilJdnOfYmd(-500, 3, 1);
    for (const period of chart.predictives.firdaria) {
      for (const sub of period.subDirect) {
        const p = parseCivilInputDate(sub.date)!;
        const shifted = civilYmdOfJdn(civilJdnOfYmd(p.year, p.month, p.day) - oldBirth + newBirth);
        sub.date = `${shifted.year}-${shifted.month}-${shifted.day}`;
      }
    }
    expect(() => validateFirdariaMount(chart, { date: '0500-03-01', ad: -1 })).not.toThrow();
    expect(() => validateFirdariaMount(chart, { date: '0490-03-01', ad: -1 })).toThrow();
  });
});
