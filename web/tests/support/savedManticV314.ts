import { calculateChartNative } from '../../src/platform/tauriBridge';
import { buildManticPanelResultSnapshot } from '../../src/ai/original/mantic/panelResultSnapshots';

/** Real native outputs with frozen, deliberately nondefault inputs. */
export async function savedManticCasesV314() {
  const params = { date: '2020-06-01', time: '12:34:56', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male' };
  const inputs = [
    { key: 'taixuan', options: { seed: 314159 } },
    { key: 'jingjue', options: { seed: 271828 } },
    { key: 'shenyishu', options: { hourSource: 'manual', manualHour: 7, seasonSource: 'manual', manualSeason: '冬' } },
    { key: 'wuzhao', options: { mode: 'ganzhi', number: 4 } },
    { key: 'wuzhao', options: { mode: 'qian', qianAuto: false, qianThrows: [0,1,2,3,4,2] } },
    { key: 'wuzhao', options: { mode: 'zhushu', zhaoNums: [5,4,3,2,1,4] } },
    { key: 'wuzhao', options: { mode: 'day', manual: false, seed: 12345 } },
    { key: 'wuzhao', options: { mode: 'hour', manual: true, manualSplits: [18,8,5,2,1,1] } },
    { key: 'wuzhao', options: { mode: 'minute', manual: true, manualSplits: [17,7,4,3,2,1] } },
    { key: 'wuzhao', options: { mode: 'tang', manual: true, manualSplits: [18,8,5,2,1,1] } },
    { key: 'wuzhao', options: { mode: 'dunhuang', shifaVariant: 'jiaolu', seed: 23456 } },
    { key: 'wuzhao', options: { mode: 'qian', qianAuto: true, qianThrows: [0,0,0,0,0,0], seed: 34567 } },
    { key: 'shenyishu', options: {} },
    { key: 'taixuan', options: {} },
    { key: 'jingjue', options: {} },
  ];
  const cases = [];
  for (const { key, options } of inputs) {
    const chart: any = await calculateChartNative({ kind: key, name: '合成已存' + key, params: { ...params, options } });
    chart.recordType = 'case';
    const expected = buildManticPanelResultSnapshot(key, chart.result);
    if (!expected) throw Error(key + '没有取得完整真实正文');
    cases.push({ key, chart, expected });
  }
  return cases;
}
