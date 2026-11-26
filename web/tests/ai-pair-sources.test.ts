import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPairSource } from '../src/ai/pairSources';

const { api, getLocal } = vi.hoisted(() => ({ api: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/api', async (original) => ({ ...await original<typeof import('../src/api')>(), api }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal } }));

const chart = { id: 'selected', kind: 'astrology', name: '甲', params: { date: '1990-01-01' }, result: { objects: { Sun: {} } } };
beforeEach(() => vi.resetAllMocks());

describe('合盘完整来源身份', () => {
  it.each([{ ...chart, id: 'other' }, { ...chart, id: undefined }])('拒绝云端缺少或不匹配的编号', async (returned) => {
    api.mockResolvedValue(returned);
    await expect(loadPairSource('cloud:selected', null)).rejects.toThrow();
  });

  it('拒绝本机读取返回了另一条存档', async () => {
    getLocal.mockResolvedValue({ id: 'other', name: '乙', recordType: 'chart', chart });
    await expect(loadPairSource('local:selected', null)).rejects.toThrow();
  });

  it('验证身份后加载完整记录并标记来源', async () => {
    api.mockResolvedValue(chart);
    await expect(loadPairSource('cloud:selected', null)).resolves.toMatchObject({ id: 'selected', aiSource: { namespace: 'cloud', id: 'selected' } });
    getLocal.mockResolvedValue({ id: 'selected', name: '甲', recordType: 'chart', chart });
    await expect(loadPairSource('local:selected', null)).resolves.toMatchObject({ id: 'selected', aiSource: { namespace: 'local', id: 'selected' } });
  });
});
