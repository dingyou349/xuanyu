import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import oracle from './fixtures/ai-huangji-mount-v3132-oracle.json';
import { buildHuangjiMountBody, buildHuangjiMountSnapshot, huangjiMountParams } from '../src/ai/huangjiMountSnapshot';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import { createTechniqueComputationCache, prepareSingleTechniqueResults, sourceParams } from '../src/ai/pairComputation';
import { pairComputationSignature } from '../src/ai/pairContext';

const getCase = (id: string) => oracle.cases.find(item => item.id === id)!;
const input = (id: string) => {
  const item = getCase(id);
  return { date: item.date, time: item.time, zone: '+08:00', latitude: 39.9, longitude: 116.4, options: item.options };
};

beforeEach(() => localStorage.clear());

describe('皇极经世本命自动挂载，参考端真实盘面', () => {
  it('默认使用出生年与首节经典，保留目录但不附未选正文或默认心易', () => {
    const item = getCase('default');
    const params = huangjiMountParams(input('default'));
    expect(params.options).toMatchObject({ historyYear: 1990, classicKey: 'huangji_jingshi_shu' });
    expect(params.options.xinyiMethod).toBeUndefined();
    const text = buildHuangjiMountSnapshot(input('default'), { ...item.pan, xinyi: { result: { '不应出现': '默认无心易' } } });
    expect(text).toBe(item.expected);
    expect(text).toContain('章节目录（共188节');
    expect(text).toContain(item.pan.classics.sections[0]!.content);
    expect(text).not.toContain('[心易发微]');
    expect(item.pan.classics.sections.filter(section => 'content' in section)).toHaveLength(1);
  });

  it('所选历史年、典籍、章节和心易输入与参考输出逐字一致', () => {
    const item = getCase('selected');
    const params = huangjiMountParams(input('selected'));
    expect(params.options).toMatchObject({ historyYear: 1949, classicKey: 'xinyi_fawei', xinyiMethod: 'number', upperNum: 7, lowerNum: 12 });
    const text = buildHuangjiMountSnapshot(input('selected'), item.pan);
    expect(text).toBe(item.expected);
    expect(text).toContain('[心易发微]');
    expect(text).toContain('◆ 卷之一');
    expect(text).toContain(item.pan.classics.sections[1]!.content);
    expect(item.pan.classics.sections.filter(section => 'content' in section)).toHaveLength(1);
  });

  it('存档中的心易选项可作为默认，顶层覆盖和清空值优先', () => {
    const item = getCase('selected');
    const source = { payload: JSON.stringify({ options: { historyYear: 1949, classicKey: 'xinyi_fawei', classicSectionIndex: 1,
      xinyiOptions: { method: 'number', upperNum: 7, lowerNum: 12 } } }) };
    expect(huangjiMountParams(input('default'), source).options).toMatchObject({
      historyYear: 1949, classicKey: 'xinyi_fawei', xinyiMethod: 'number', upperNum: 7, lowerNum: 12,
    });
    expect(buildHuangjiMountSnapshot(input('default'), item.pan, source)).toBe(item.expected);
    expect(huangjiMountParams(input('default'), { ...source, historyYear: '', xinyiMethod: 'none' }).options)
      .toMatchObject({ historyYear: 1990, classicKey: 'xinyi_fawei' });
    expect(huangjiMountParams(input('default'), { ...source, historyYear: '', xinyiMethod: 'none' }).options.xinyiMethod).toBeUndefined();
  });

  it.each(['xinyi_datetime', 'xinyi_direction', 'xinyi_character'])('心易 %s 及其对应参数遵循参考输出', id => {
    const item = getCase(id);
    expect(huangjiMountParams(input(id)).options).toMatchObject(item.options);
    expect(buildHuangjiMountSnapshot(input(id), item.pan)).toBe(item.expected);
  });

  it('默认日界下的晚子时盘保留参考输出', () => {
    const item = getCase('late_zi_default');
    expect(buildHuangjiMountSnapshot(input('late_zi_default'), item.pan)).toBe(item.expected);
  });

  it('参考端农历年界显示前一年的起卦时间时标注真实出生输入', () => {
    const item = getCase('lunar_year_boundary');
    const text = buildHuangjiMountSnapshot(input('lunar_year_boundary'), item.pan);
    expect(text).toContain('出生输入：1990-01-01 12:00:00');
    expect(text).toContain('农历跨年');
    expect(text).toContain('起卦时间：1989-01-01 12:00');
    expect(text).toContain(item.expected);
  });

  it('当前农历年界盘显示原公历起卦时间和当日四柱', () => {
    const item = getCase('lunar_year_boundary');
    const fixture = path.resolve(process.cwd(), '../rust/horosa-contract/test-data/kin-calendar-current-source.json');
    const source = JSON.parse(readFileSync(fixture, 'utf8')).wangji;
    const pan = structuredClone(item.pan);
    expect(pan.dateStr).toBe(source.request.date);
    expect(pan.timeStr).toBe(source.request.time);
    for (const [offset, index] of [0, 3].entries()) {
      expect(pan.sections[index]).toEqual(source.beforeSections[offset]);
      pan.sections[index] = source.sections[offset];
    }
    const mounted = buildHuangjiMountBody(input('lunar_year_boundary'), pan);
    expect(mounted.content).toContain('起卦时间：1990-01-01 12:00');
    expect(mounted.content).toContain('年柱：己巳');
    expect(mounted.sourceNote).toBeUndefined();
  });

  it('拒绝不属于当前出生时间、所选年份和典籍的结果，以及缺失的所选正文', () => {
    const item = getCase('selected');
    const bad = [
      { ...item.pan, dateStr: '1990-05-19' },
      { ...item.pan, timeStr: '16:31:00' },
      { ...item.pan, historyYear: 1990 },
      { ...item.pan, sections: item.pan.sections.slice(1) },
      { ...item.pan, classics: { ...item.pan.classics, selectedKey: 'huangji_jingshi_shu' } },
      { ...item.pan, classics: { ...item.pan.classics, sections: item.pan.classics.sections.map(section => ({ title: section.title })) } },
      { ...item.pan, xinyi: null },
      { ...item.pan, xinyi: { method: 'number', result: { '本卦': '乾' } } },
      { ...item.pan, xinyi: { ...item.pan.xinyi, method: 'character' } },
      { ...item.pan, history: null, sections: item.pan.sections.filter(section => section.title !== '历史年表') },
    ];
    for (const pan of bad) expect(() => buildHuangjiMountSnapshot(input('selected'), pan)).toThrow();
    const altered = structuredClone(item.pan);
    altered.sections[0]!.rows[0]!.value = '1989-05-18 16:30';
    expect(() => buildHuangjiMountSnapshot(input('selected'), altered)).toThrow();
  });

  it('明确关闭心易时不把 none 发给未实现该模式的核心', () => {
    const params = huangjiMountParams({ ...input('default'), lat: 39.9, lon: 116.4, cityName: '北京', xinyiMethod: 'none',
      options: { xinyiMethod: 'none', unrelated: '其他技法设置' } });
    expect(params.xinyiMethod).toBeUndefined();
    expect(params.options.xinyiMethod).toBeUndefined();
    expect(params.lat).toBeUndefined();
    expect(params.cityName).toBeUndefined();
    expect(params.options.unrelated).toBeUndefined();
  });

  it('皇极经世自动挂载保留全局日界和晚子时', () => {
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    expect(huangjiMountParams(input('default')).options).toMatchObject({ after23NewDay: false, lateZiHourUseNextDay: false });
  });

  it.each(['default', 'selected', 'xinyi_datetime', 'xinyi_direction', 'xinyi_character'])('自动挂载完整请求和正文：%s', async id => {
    const item = getCase(id);
    const source = { id, params: input(id) };
    const calculate = vi.fn(async () => ({ result: structuredClone(item.pan) }));
    const mounted = await prepareSingleTechniqueResults(source, ['huangji'], { calculate });
    expect(calculate).toHaveBeenCalledWith('wangji', huangjiMountParams(sourceParams(source, 'wangji'), source), undefined);
    expect(mounted.self.huangji).toEqual({ status: 'ready', content: item.expected });
  });

  it('选章档案变更和日界变化使计算签名与缓存失效', async () => {
    const item = getCase('selected');
    const payload = { options: { historyYear: 1949, classicKey: 'xinyi_fawei', classicSectionIndex: 1,
      xinyiOptions: { method: 'number', upperNum: 7, lowerNum: 12 } } };
    const source = { id: 'archived', params: input('default'), payload: JSON.stringify(payload) };
    const calculate = vi.fn(async () => ({ result: structuredClone(item.pan) }));
    const cache = createTechniqueComputationCache();
    const originalSignature = pairComputationSignature(source, null, ['huangji']);
    const first = await prepareSingleTechniqueResults(source, ['huangji'], { calculate, cache });
    expect(first.self.huangji).toEqual({ status: 'ready', content: item.expected });
    const changed = { ...source, payload: JSON.stringify({ options: { ...payload.options, classicSectionIndex: 0 } }) };
    expect(pairComputationSignature(changed, null, ['huangji'])).not.toBe(originalSignature);
    expect(cache.get(changed, 'huangji')).toBeUndefined();
    writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' });
    expect(pairComputationSignature(source, null, ['huangji'])).not.toBe(originalSignature);
    const second = await prepareSingleTechniqueResults(source, ['huangji'], { calculate, cache });
    expect(second.self.huangji?.status).toBe('ready');
    expect(calculate).toHaveBeenCalledTimes(2);
    expect(calculate).toHaveBeenLastCalledWith('wangji', expect.objectContaining({ options: expect.objectContaining({
      after23NewDay: false, lateZiHourUseNextDay: false,
    }) }), undefined);
  });
});
