import { afterEach, describe, expect, it } from 'vitest';
import oracle from '../../rust/horosa-contract/tests/fixtures/ai-xianqin-reference-v3132.json';
import { buildXianqinMountSnapshot, xianqinNativeParams } from '../src/ai/xianqinMountSnapshot';
import { setYanqinSchool } from '../src/platform/yanqin/yanqinStore.js';

const cases: any[] = oracle.cases;
const input = (item: any) => ({ ...item.params, gender: item.params.gender === 'female' ? 0 : 1 });

afterEach(() => setYanqinSchool('chibenli'));

describe('演禽自动挂载', () => {
  it.each(cases)('真实盘与演法完整正文对齐参考端 %#', item => {
    setYanqinSchool('chibenli');
    const auto = item.params.calendarMode
      ? cases.find(c => !c.params.calendarMode && c.params.date === item.params.date && c.params.gender === item.params.gender)
      : item;
    expect(buildXianqinMountSnapshot(item.expected, input(item), auto.expected))
      .toBe(`${item.expected.snapshot}\n\n${item.yanfa}`);
    expect(xianqinNativeParams(input(item))).toEqual(item.params);
  });

  it('拒绝错盘、缺段、正文与盘面不符或手动盘缺少真实出生农历', () => {
    const item = cases[3];
    const auto = cases[0].expected;
    for (const bad of [
      { ...item.expected, dateStr: '1988-05-01' },
      { ...item.expected, timezone: -5 },
      { ...item.expected, gender: '男' },
      { ...item.expected, calendarMode: 'autoLunar' },
      { ...item.expected, sections: [] },
      { ...item.expected, snapshot: '错误正文' },
    ]) expect(() => buildXianqinMountSnapshot(bad, input(item), auto)).toThrow();
    expect(() => buildXianqinMountSnapshot(item.expected, { ...input(item), lunarMonth: 7 }, auto)).toThrow();
    expect(() => buildXianqinMountSnapshot(item.expected, { ...input(item), lunarYear: 1991 }, auto)).toThrow();
    expect(() => buildXianqinMountSnapshot(item.expected, input(item))).toThrow();
  });

  it('演法流派改变时使用当前设置', () => {
    const item = cases[1];
    const params = input(item);
    setYanqinSchool('chibenli');
    const first = buildXianqinMountSnapshot(item.expected, params, item.expected);
    setYanqinSchool('fenghuang');
    const second = buildXianqinMountSnapshot(item.expected, params, item.expected);
    expect(second).not.toBe(first);
    expect(second).toContain('[演法·占卜]');
  });
});
