import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildHorarySnapshot } from '../src/platform/horary/horarySnapshot.js';
import { runHorary } from '../src/platform/horary/horaryEngine.js';
import { horaryJudgeOpts } from '../src/platform/horary/horarySchools.js';
import { buildElectionSnapshot } from '../src/platform/election/electionSnapshot.js';
import { runElection } from '../src/platform/election/electionEngine.js';
import { prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock('../src/platform/tauriBridge', () => ({ calculateChartNative }));

const oracle = JSON.parse(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/horary-original-source-oracle.json'), 'utf8'));
const realResult = oracle.inputs.find((row: any) => row.kind === 'real').result;
const params = { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 31.23, longitude: 121.47, gender: 'unknown' };
const savedResult = { ...realResult, params: { ...realResult.params, ...params, birth: undefined } };
const quick = { kind: 'liureng-gods', recordType: 'case', name: '合成事件', params, result: {}, aiSource: { namespace: 'quick', id: 'quick-1' } };
const saved = (module: string, extra: any, result: any = savedResult) => ({ ...quick, kind: 'germany', result,
  aiSource: { namespace: 'local', id: 'saved-1' }, settings: { schema: `divination-${module}-v1`, module, extra } });

beforeEach(() => { calculateChartNative.mockReset(); localStorage.clear(); });

describe('AI 事盘的卜卦与择日上下文', () => {
  it('即时起课用真实星盘及各自默认宫制计算两个独立判读', async () => {
    calculateChartNative.mockImplementation(async (request: any) => ({ result: { ...realResult, params: request.params } }));
    const horary = await prepareCaseTechniqueResults(quick, ['horary']);
    const election = await prepareCaseTechniqueResults(quick, ['election']);
    expect(election.self.election.status, election.self.election.content).toBe('ready');
    expect(calculateChartNative).toHaveBeenCalledTimes(2);
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true,
      params: expect.objectContaining({ ...params, hsys: 2 }) }));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', fullAstrology: true,
      params: expect.objectContaining({ ...params, hsys: 1, tradition: 0 }) }));
    expect(horary.self.horary.status).toBe('ready');
    expect(horary.self.horary.content).toContain('[起卦信息]');
    expect(election.self.election.content).toContain('[起盘信息]');
    expect(election.self.election.sourceNote).toContain('即时起课');
    expect(election.self.election.sourceNote).toContain('仅针对当前时刻，未比较其他候选时刻');
    expect(election.self.election.content).toContain('以消去法挑出的较优解');
    expect(election.self.election.content).not.toContain('缺地理纬度，无法计算恒星交映');
  });

  it('已保存卜卦盘按原盘和流派、所问及评估选项重建', async () => {
    const extra = { horarySchool: 'renaissance', questionCategory: 'wealth', horaryOverrides: {},
      questionText: '合成问题', castingCamp: 'querent', sincerityConfirmed: true, confirmYouthMatch: false, isEventChart: false };
    const expected = buildHorarySnapshot(runHorary(savedResult, 'wealth', { ...horaryJudgeOpts('renaissance', {}, {}),
      sincerityConfirmed: true, confirmYouthMatch: false, isEventChart: false }), savedResult,
      { questionText: extra.questionText, castingCamp: extra.castingCamp });
    const result = await prepareCaseTechniqueResults(saved('horary', extra), ['horary']);
    expect(calculateChartNative).not.toHaveBeenCalled();
    expect(result.self.horary.status).toBe('ready');
    expect(result.self.horary.content).toContain(expected);
  });

  it('已保存择日盘复用同源冻结快照；没有快照时保留用事与流派重建', async () => {
    const extra = { topicId: 'trade', westSchool: 'renaissance', tradeSide: 'sell', electionParams: {} };
    const source: any = saved('election', extra);
    source.settings.aiSnapshot = '[起盘信息]\n用事类型：买卖\n冻结的原择日判读';
    const frozen = await prepareCaseTechniqueResults(source, ['election']);
    expect(frozen.self.election.content).toContain('冻结的原择日判读');
    delete source.settings.aiSnapshot;
    const report = runElection({ ...savedResult, params: { ...savedResult.params, gpsLat: params.latitude, gpsLon: params.longitude } },
      'trade', null, null, { westSchool: 'renaissance', tradeSide: 'sell', electionParams: {} });
    const restored = await prepareCaseTechniqueResults(source, ['election']);
    expect(restored.self.election.status).toBe('ready');
    expect(restored.self.election.content).toContain(buildElectionSnapshot(report).replace(
      '- 空亡口径：无入相即空（1647·现行）', '- 空亡口径：无入相即空（1647 · 现行）'));
    expect(restored.self.election.sourceNote).toContain('仅针对当前时刻，未比较其他候选时刻');
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it('缺盘、服务失败、选项损坏或事时不一致时不冒充判读', async () => {
    calculateChartNative.mockRejectedValue(Error('服务不可用'));
    expect((await prepareCaseTechniqueResults(quick, ['horary'])).self.horary.status).toBe('missing');
    expect((await prepareCaseTechniqueResults(saved('horary', {}, { chart: {} }), ['horary'])).self.horary.status).toBe('missing');
    expect((await prepareCaseTechniqueResults(saved('horary', { horarySchool: 'unknown' }), ['horary'])).self.horary.status).toBe('missing');
    const mismatch = saved('election', {}, { ...realResult, params: { ...params, date: '2002-02-03' } });
    expect((await prepareCaseTechniqueResults(mismatch, ['election'])).self.election.status).toBe('missing');
  });
});
