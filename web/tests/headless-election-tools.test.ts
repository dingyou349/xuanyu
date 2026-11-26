import { createHash } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { castFengshui, scanElectionMoments, searchRizi } from '../src/headless/election';
import { castTechnique, getHeadlessTechniques } from '../src/headless/mount';
import { normalizeHeadlessSource } from '../src/headless/source';
import type { HeadlessWebContext } from '../src/headless/types';
import electionOracle from './fixtures/election-original-source-oracle.json';
import fengshuiOracle from './fixtures/fengshui-engine-liqi-original-source-oracle.json';
import horaryOracle from './fixtures/horary-original-source-oracle.json';
import riziOracle from './fixtures/rizi-original-source-oracle.json';

const moment = { kind: 'timepoint', divTime: '2026-01-01 12:00:00', gpsLat: 30, gpsLon: 120, zone: '+08:00' };
const unavailable = async () => { throw Error('fixture does not include this time'); };
function context(controller = new AbortController(), requestCore = vi.fn(unavailable)): HeadlessWebContext {
  return { signal: controller.signal, core: unavailable, requestCore, now: () => new Date('2026-11-24T17:15:00Z'),
    progress: vi.fn(), readRecord: () => undefined };
}

describe('本机无头择时与风水工具', () => {
  it('日子馆复用四柱和全年排序，同原版婚嫁榜逐项一致', async () => {
    const expected: any = riziOracle.cases.find(item => item.fn === 'buildPersonalizedDates' &&
      (item.args as any[])[0]?.event === 'marriage' && (item.args as any[])[0]?.set === 0)?.expected;
    const result = await searchRizi({ event: 'marriage', year: 2026, topN: 5,
      persons: [{ birth: '1990-05-18 23:30:00', gender: 'male', zone: '+08:00', name: '甲' }] }, context());
    expect(result).toMatchObject({ ok: true, data: { count: expected.count,
      dates: expected.list.map(({ ymd, score, lunar, ganzhi }: any) => ({ ymd, score, lunar, ganzhi })) } });
  });

  it('日子馆辨别农历年月、缺时辰、缺档案与不合法的日期', async () => {
    const ctx = context();
    const query = { event: 'marriage', year: 2026, topN: 1 };
    const lunar = await searchRizi({ ...query, persons: [{ birth: '农历1990年正月初一午时' }] }, ctx);
    const solar = await searchRizi({ ...query, persons: [{ birth: '1990-01-27 12:00:00' }] }, ctx);
    expect(lunar).toMatchObject({ ok: true, data: (solar as any).data });
    for (const [person, code] of [
      [{ birth: '2026-01-01' }, 'E_BIRTH_TIME_MISSING'],
      [{ birth: '2026-02-30 09:00' }, 'E_BIRTH_UNPARSEABLE'],
      [{ recordId: 'local-missing' }, 'E_RECORD_NOT_FOUND'],
    ] as const) expect(await searchRizi({ ...query, persons: [person] }, ctx)).toMatchObject({ ok: false, code });
  });

  it('风水展示本派初值，实算结果沿用工作台正文', async () => {
    const ctx = context();
    const defaults = await castFengshui({ school: 'xuankong', showDefaults: true }, ctx);
    const expected = fengshuiOracle.liqiSnapshotCases.find(item => item.school === 'xuankong')?.expected;
    expect(defaults).toMatchObject({ ok: true, data: { defaults: { yun: 9, year: 2026, xiangShan: '午', xkDeep: { school: 'shen' } } } });
    expect(await castFengshui({ school: 'xuankong', params: { year: 2026, xkDeep: { school: 'shen' }, notUsed: true } }, ctx))
      .toMatchObject({ ok: true, data: { available: true, content: expected, ignoredParams: ['notUsed'] } });
    expect(await castFengshui({ school: 'xuankong', params: { year: 2026, xkDeep: {} } }, ctx))
      .toMatchObject({ ok: true, data: { available: true, content: expected } });
    expect(await castFengshui({ school: 'mingli' }, ctx)).toMatchObject({ ok: false, code: 'E_ARGS_INVALID', data: { available: false } });
  });

  it('罗经各层读数和门派登记均能通过同一工具计算', async () => {
    const ctx = context();
    expect(await castFengshui({ school: 'luopan' }, ctx)).toMatchObject({ ok: true, data: { available: true }, summary: expect.stringContaining('罗经') });
    for (const school of ['daxuankong', 'shuilong', 'huasha', 'zhaiduan']) {
      expect(await castFengshui({ school, showDefaults: true }, ctx)).toMatchObject({ ok: true, data: { school, defaults: expect.any(Object) } });
      expect(await castFengshui({ school }, ctx)).toMatchObject({ ok: true, data: { school, available: true } });
    }
  });

  it('按 6–22 点逐时排盘，用已录同一时刻的星盘判读并报告其余实际失败', async () => {
    const core = vi.fn(async (path: string, { params }: { params: Record<string, unknown> }) => {
      expect(path).toBe('/api/v1/pc/operations');
      if (params.time === '08:00:00') return { response: { ResultCode: 0, Result: { chart: { objects: [] } } } };
      if (params.time !== '12:00:00') throw Error('fixture does not include this time');
      return { response: { ResultCode: 0, Result: electionOracle.charts.c1 } };
    });
    const ctx = context(new AbortController(), core as any);
    const expected = electionOracle.cases.find(item => item.fn === 'runElection' && JSON.stringify(item.args) === '["c1","marriage",{}]')?.expected as any;
    const result = await scanElectionMoments({ source: moment }, ctx);
    expect(core.mock.calls).toHaveLength(17);
    expect(core).toHaveBeenCalledWith('/api/v1/pc/operations', { version: 1, operation: 'astro.chart',
      params: expect.objectContaining({ time: '12:00:00', lat: '30n00', lon: '120e00' }) });
    expect(new Set(core.mock.calls.map(([, { params }]) => params.time))).toEqual(new Set(Array.from({ length: 17 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00:00`)));
    expect(result).toMatchObject({ ok: true, data: { mode: 'hours', total: 1, failed: 16, ranked: [{
      time: '2026-01-01 12:00:00', score: expected.score, grade: expected.gradeCn,
      crit: expected.hard_flags.filter((flag: any) => flag.severity === 'critical').length,
      high: expected.hard_flags.filter((flag: any) => flag.severity === 'high').length,
    }] } });
    expect(ctx.progress).toHaveBeenLastCalledWith('已评 17/17 个时刻', 17, 17);
  });

  it('十四日窗口按民用历越过改历空档，取消停止派发后续候选', async () => {
    const abort = new AbortController();
    const core = vi.fn(async () => { abort.abort(); throw Error('aborted'); });
    expect(await scanElectionMoments({ source: moment, mode: 'days' }, context(abort, core as any)))
      .toMatchObject({ ok: false, code: 'E_ABORTED' });
    expect(core.mock.calls.length).toBeLessThanOrEqual(4);
    const dates: unknown[] = [];
    const catalog = vi.fn(async (_path: string, { params }: { params: Record<string, unknown> }) => { dates.push(params.date); throw Error('offline'); });
    const result = await scanElectionMoments({ source: { ...moment, divTime: '1582-10-04 12:30' }, mode: 'days' }, context(new AbortController(), catalog as any));
    expect(result).toMatchObject({ ok: false, code: 'E_CAST_BACKEND_FAILED' });
    expect(dates.slice(0, 3)).toEqual(['1582/10/04', '1582/10/15', '1582/10/16']);
    expect(dates).toHaveLength(14);
  });

  it('已存事盘重播宫制，命盘和危象日各取一张实际星盘', async () => {
    const charts: Record<string, unknown> = {
      '2026/01/01': electionOracle.charts.c1, '2025/06/15': electionOracle.charts.c2, '2024/02/29': electionOracle.charts.c3,
    };
    const core = vi.fn(async (_path: string, { params }: { params: Record<string, unknown> }) => {
      const chart = params.time === '12:00:00' && charts[String(params.date)];
      if (!chart) throw Error('fixture does not include this time');
      return { response: { ResultCode: 0, Result: chart } };
    });
    const records: Record<string, Record<string, unknown>> = {
      'local-election': { kind: 'case', title: '择日档', time: '2026-01-01 12:00', payload: {
        topicId: 'surgery', natalRecordId: 'local-natal', params: { latitude: 30, longitude: 120, zone: '+08:00' },
        settings: { hsys: 3, westNodeType: 'true' } } },
      'local-natal': { kind: 'chart', title: '命盘档', time: '2025-06-15 12:00', params: { latitude: 24, longitude: 118, zone: '+08:00' } },
    };
    const ctx = { ...context(new AbortController(), core as any), readRecord: (id: string) => records[id] };
    const result = await scanElectionMoments({ source: { kind: 'record', cid: 'local-election' },
      options: { crisisDate: '+2024/2/29' } }, ctx);
    expect(result).toMatchObject({ ok: true, data: { total: 1, failed: 16 } });
    expect(result).not.toHaveProperty('assumptions');
    expect(core.mock.calls.slice(0, 2).map(([, { params }]) => params)).toMatchObject([
      { date: '2025/06/15', lat: '24n00', lon: '118e00', hsys: 3, westNodeType: 'true' },
      { date: '2024/02/29', lat: '30n00', lon: '120e00', hsys: 3, westNodeType: 'true' },
    ]);
  });

  it('cast_technique 的单盘择日复用排序口径，并返回与原版一致的正文', async () => {
    expect(getHeadlessTechniques().find(item => item.key === 'election')).toMatchObject({ compute: true, case: true, timepoint: true });
    const backend = vi.fn(async () => ({ response: { ResultCode: 0, Result: electionOracle.charts.c1 } }));
    const ctx = context(new AbortController(), backend as any);
    const expected = electionOracle.cases.find(item => item.fn === 'buildElectionSnapshot' && JSON.stringify(item.args) === '["c1"]')?.expected as string;
    const result = await castTechnique({ technique: 'election', source: moment }, ctx);
    expect(result).toMatchObject({
      ok: true, data: { key: 'election', truncated: false },
    });
    const content = (result as { data: { content: string } }).data.content;
    const parans = /^\| 恒星交映（parans） \|.*$/m;
    expect(content.match(parans)?.[0]).toContain('大陵五 中天 与 金星 中天 交映');
    expect(content.replace(parans, '')).toBe(expected.replace(parans, ''));
    expect(backend).toHaveBeenCalledWith('/api/v1/pc/operations',
      { version: 1, operation: 'astro.chart', params: expect.objectContaining({ time: '12:00:00', hsys: 0 }) });
    expect(backend).toHaveBeenCalledTimes(1);
  });

  it('cast_technique 的卜卦保留存档问句、自评和判读正文', async () => {
    expect(getHeadlessTechniques().find(item => item.key === 'horary')).toMatchObject({ compute: true, case: true, timepoint: true });
    const chart = horaryOracle.inputs.find(item => item.id === 'real')?.result;
    const expected = horaryOracle.cases.find(item => item.id === 'real|general|classical|0')!;
    const backend = vi.fn(async () => ({ response: { ResultCode: 0, Result: chart } }));
    const ctx = { ...context(new AbortController(), backend as any), readRecord: () => ({
      id: 'local-horary', kind: 'case', title: '合成卜卦', time: '1990-06-15 10:30:00',
      payload: { params: { lat: '31n14', lon: '121e28', zone: '+08:00' }, settings: { hsys: 2 },
        extra: { horarySchool: 'classical', questionCategory: 'general', questionText: expected.questionText,
          castingCamp: expected.castingCamp, ...expected.assessments } },
    }) };
    const result = await castTechnique({ technique: 'horary', source: { kind: 'record', cid: 'local-horary' }, maxChars: 60000 }, ctx);
    expect(result).toMatchObject({ ok: true, data: { key: 'horary', truncated: false } });
    const content = (result as { data: { content: string } }).data.content;
    expect(createHash('sha256').update(content).digest('hex')).toBe(expected.snapshotSha);
    expect(backend).toHaveBeenCalledWith('/api/v1/pc/operations', { version: 1, operation: 'astro.chart',
      params: expect.objectContaining({ time: '10:30:00', hsys: 2, triplicity: 'Ptolemaic' }) });
  });

  it('以已确认地点时区取当前钟面，旧档案时地从授权读取器恢复', async () => {
    const records: Record<string, Record<string, unknown>> = {
      'local-a': { kind: 'astrology', recordType: 'natal', name: '旧档',
        params: { date: '2001-02-03', time: '08:55:09', zone: '+00:09:21', latitude: 31.25, longitude: 121.5, gender: 'female' } },
      'local-b': { id: 'local-b', kind: 'case', title: '本机档', time: '2026-01-01 12:00',
        payload: { module: 'election', params: { zone: '+08:00', latitude: 0, longitude: 0 }, settings: { hsys: 1 } } },
      'local-archived': { id: 'local-archived', kind: 'chart', title: '已归档', archived: true, time: '2026-01-01 12:00',
        payload: { params: { zone: '+08:00', latitude: 0, longitude: 0 } } },
      'local-historic': { id: 'local-historic', kind: 'chart', title: '历史命盘', time: '0044-03-15 09:00', ad: 0,
        params: { zone: '+00:09:21', lat: '41n54:12', lon: '12e29:7.8' } },
    };
    const ctx = { ...context(), readRecord: (id: string) => records[id] };
    expect(await normalizeHeadlessSource({ kind: 'timepoint', gpsLat: 0, gpsLon: 0, zone: '+08:00' }, ctx))
      .toMatchObject({ ok: true, source: { date: '2026-11-25', time: '01:15:00', lat: '0n00', lon: '0e00' } });
    expect(await normalizeHeadlessSource({ kind: 'record', cid: 'local-a' }, ctx))
      .toMatchObject({ ok: true, source: { recordType: 'natal', name: '旧档', date: '2001-02-03', time: '08:55:09', zone: '+00:09:21', lat: '31n15', lon: '121e30', gender: 'female' } });
    expect(await normalizeHeadlessSource({ kind: 'record', cid: 'local-b' }, ctx))
      .toMatchObject({ ok: true, source: { recordType: 'case', name: '本机档', date: '2026-01-01', time: '12:00:00',
        lat: '0n00', lon: '0e00', settings: { hsys: 1 } } });
    expect(await normalizeHeadlessSource({ kind: 'timepoint', gpsLat: 10, zone: '+08:00' }, ctx))
      .toMatchObject({ ok: false });
    expect(await normalizeHeadlessSource({ kind: 'record', cid: 'local-archived' }, ctx))
      .toMatchObject({ ok: false, code: 'E_RECORD_NOT_FOUND' });
    expect(await normalizeHeadlessSource({ kind: 'record', cid: 'local-historic' }, ctx))
      .toMatchObject({ ok: true, source: { date: '-0044-03-15', ad: 0, lat: '41n54:12', lon: '12e29:7.8' } });
  });

  it('地名搜索保留候选，起课输入错误指出原始时刻', async () => {
    expect(await normalizeHeadlessSource({ kind: 'timepoint', divTime: '2026-06-18 12:34', place: 'New York' }, context()))
      .toMatchObject({ ok: true, source: { zone: '-04:00', pos: expect.any(String) } });
    expect(await normalizeHeadlessSource({ kind: 'timepoint', divTime: '2026-06-18 12:34', place: '不存在的地点β123' }, context()))
      .toMatchObject({ ok: false, code: 'E_PLACE_NOT_FOUND', data: { candidates: [] } });
    expect(await normalizeHeadlessSource({ kind: 'timepoint', divTime: '2026-02-30 08:00' }, context()))
      .toMatchObject({ ok: false, code: 'E_BIRTH_UNPARSEABLE', message: expect.stringContaining('2026-02-30 08:00') });
  });
});
