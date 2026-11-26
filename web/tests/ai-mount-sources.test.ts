import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadMountedSource, loadPairSource, pairSourceOptions } from '../src/ai/pairSources';

const { api, getLocal } = vi.hoisted(() => ({ api: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/api', async (original) => ({ ...await original<typeof import('../src/api')>(), api }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal } }));

const chart = { kind: 'guazhan', name: '合成事盘', params: { date: '2026-01-01' }, result: { guaName: '测试卦' } };

beforeEach(() => vi.resetAllMocks());

describe('AI 案例挂载来源', () => {
  it('列表包含本机与云端命盘、事盘，同时不把摘要当作结果', () => {
    const options = pairSourceOptions(null, [
      { id: 'a', name: '命盘甲', recordType: 'chart', chart },
      { id: 'b', name: '事盘乙', recordType: 'case', chart },
    ] as any, [
      { id: 'c', name: '事盘丙', recordType: 'case', kind: 'guazhan', params: {} },
    ] as any);
    expect(options.map(option => [option.key, option.recordType])).toEqual([
      ['local:a', 'chart'], ['local:b', 'case'], ['cloud:c', 'case'],
    ]);
  });

  it('可作为主体读取完整事盘，但不能作为合盘对方', async () => {
    getLocal.mockResolvedValue({ id: 'case1', name: '合成事盘', recordType: 'case', chart, settings: {} });
    expect(await loadMountedSource('local:case1', null)).toMatchObject({
      id: 'case1', recordType: 'case', result: { guaName: '测试卦' }, aiSource: { namespace: 'local', id: 'case1' },
    });
    await expect(loadPairSource('local:case1', null)).rejects.toThrow(/事盘/);
  });

  it('云端主体加载核对实际记录的编号和完整结果', async () => {
    api.mockResolvedValue({ ...chart, id: 'different', recordType: 'case' });
    await expect(loadMountedSource('cloud:case1', null)).rejects.toThrow(/不一致/);
    api.mockResolvedValue({ ...chart, id: 'case1', recordType: 'case', result: null });
    await expect(loadMountedSource('cloud:case1', null)).rejects.toThrow(/完整/);
    api.mockResolvedValue({ ...chart, id: 'case1', recordType: 'case' });
    expect(await loadMountedSource('cloud:case1', null)).toMatchObject({ recordType: 'case', aiSource: { namespace: 'cloud', id: 'case1' } });
  });
});
