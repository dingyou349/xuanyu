// An in-process stand-in for the contract used by formatter/unit tests.
// It deliberately uses the local engine and is not a Java parity oracle.
import { calcZiwei } from '../../src/platform/zeri/ZiweiCalc.js';
import { detectPatterns } from '../../src/platform/zeri/ziweiPatterns.js';
import { ZWSchool, ZWSihuaCustom } from '../../src/platform/zeri/ZWConst.js';

export async function syntheticZiweiContract(kind: string, payload: any) {
  if (kind !== 'ziwei-contract') throw Error(`测试未提供 ${kind} 的计算结果`);
  const p = payload.params;
  const birth = { ...p, lat: p.latitude, lon: p.longitude, gender: p.gender === 'female' ? 0 : 1 };
  const school = ZWSchool.school;
  const custom = ZWSihuaCustom.override;
  try {
    if (p.options?.sihua) {
      ZWSchool.school = 'custom';
      ZWSihuaCustom.override = JSON.parse(p.options.sihua);
    } else {
      ZWSchool.school = 'beipai';
      ZWSihuaCustom.override = null;
    }
    const chart = { ...calcZiwei(birth, { tianmaBasis: 'month', ...p.options, lateZi: 'global', yearBoundary: 'lunar_1_1', lifeMasterBy: 'year_branch', includeBazi: true }),
      birth: `${p.date} ${p.time}` };
    return { result: { chart, houses: chart.houses, patterns: detectPatterns(chart) } };
  } finally {
    ZWSchool.school = school;
    ZWSihuaCustom.override = custom;
  }
}
