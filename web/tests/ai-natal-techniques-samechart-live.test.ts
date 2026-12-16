import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import xianqinV315 from '../../rust/xuanyu-contract/tests/fixtures/ai-xianqin-reference-v315.json';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { setYanqinSchool } from '../src/platform/yanqin/yanqinStore.js';
import canping from './fixtures/ai-canping-samechart-reference.json';
import heluo from './fixtures/ai-heluo-samechart-reference.json';
import zhengchuan from './fixtures/ai-zhengchuan-samechart-reference.json';
import yizhangjing from './fixtures/ai-yizhangjing-samechart-reference.json';
import xianqin from './fixtures/ai-xianqin-samechart-reference.json';
import cetian from './fixtures/ai-cetian-samechart-reference.json';
import { textForYizhangjingReference } from './fixtures/yizhangjing-reference-compat';

const birth = { id: 'beijing-synthetic', params: { date: '1990-05-18', time: '16:30:00', zone: '+08:00',
  latitude: 39.9, longitude: 116.4, gender: 'male' } };
beforeEach(() => { localStorage.clear(); setYanqinSchool('chibenli'); });

describe('同盘命盘技法自动挂载与参考源码全文', () => {
  it.each([['canping', canping.cases[0]!.expected], ['heluo', heluo.cases[0]!.expected],
    ['yizhangjing', yizhangjing.cases[0]!.expected]])('%s 使用默认设置与参考源码一致', async (key, expected) => {
    const result = (await prepareSingleTechniqueResults(birth, [key])).self[key]!;
    expect(result.status, result.content).toBe('ready');
    // The independent oracle's source revision spells this one DAO row
    // 修罗道; the vendored source spells it 修羅道.
    const comparable = key === 'yizhangjing'
      ? textForYizhangjingReference(result.content).replace('修羅道×', '修罗道×')
      : result.content;
    expect(comparable).toBe(expected);
  });
  it('神数正传默认铁板完整正文一致，并显示实际参与计算的四柱', async () => {
    const reference = zhengchuan.cases[0]!;
    const result = (await prepareSingleTechniqueResults(birth, ['zhengchuan'])).self.zhengchuan!;
    expect(result.status, result.content).toBe('ready');
    expect(result.content).toBe(reference.expected);
    expect(result.sourceNote).toContain(`铁板实际计算使用的本命四柱：${reference.pillars.join(' ')}。`);
  });
});

const api = process.env.XUANYU_MOUNT_TEST_URL;
describe.runIf(Boolean(api))('同盘演禽、策天通过本机真实 HTTP 服务', () => {
  beforeAll(() => { window.XUANYU_API_BASE_URL = api; });
  afterAll(() => { delete window.XUANYU_API_BASE_URL; });
  it.each(xianqinV315.cases.filter(item => 'mountSha256' in item))('演禽 $id 与 v3.15.0 挂载全文一致', async reference => {
    const source = { id: reference.id, params: { ...reference.params, latitude: 30, longitude: 120 } };
    const actual = (await prepareSingleTechniqueResults(source, ['xianqin'])).self.xianqin!;
    expect(actual.status, actual.content).toBe('ready');
    expect(createHash('sha256').update(actual.content).digest('hex')).toBe(reference.mountSha256);
  }, 60_000);
  it('演禽主盘及演法全文与参考服务及源码一致', async () => {
    const reference = xianqinV315.cases.find(item => item.id === 'samechart-live-xianqin')!;
    const actual = (await prepareSingleTechniqueResults(birth, ['xianqin'])).self.xianqin!;
    expect(actual.status, actual.content).toBe('ready');
    const yanfa = `\n\n${xianqin.cases[0]!.yanfa}`;
    expect(actual.content.endsWith(yanfa)).toBe(true);
    const mainSnapshot = actual.content.slice(0, -yanfa.length);
    expect(createHash('sha256').update(mainSnapshot).digest('hex')).toBe(reference.snapshotSha256);
  }, 60_000);
  it('策天全文与参考服务同盘同年一致', async () => {
    const source = { ...birth, settings: { cetian: { cetianLiunianYear: 2026 } } };
    const actual = (await prepareSingleTechniqueResults(source, ['cetian'])).self.cetian!;
    expect(actual.status, actual.content).toBe('ready');
    // The current /cetian/pan response changed just this line in the 519-line archived sample.
    const archived = cetian.cases[0]!.expected.snapshot.trim();
    expect(archived).toContain('\n时区：UTC+8.0\n');
    expect(actual.content).toBe(archived.replace('\n时区：UTC+8.0\n', '\n时区：UTC+08:00\n'));
  }, 60_000);
});
