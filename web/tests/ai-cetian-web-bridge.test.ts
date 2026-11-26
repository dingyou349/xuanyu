import { afterEach, describe, expect, it, vi } from 'vitest';
import oracle from '../../rust/horosa-cnyibu/test-data/ai-cetian-reference-v3132.json';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';

afterEach(() => vi.unstubAllGlobals());

describe('策天浏览器自动挂载', () => {
  it('通过 Web 预测接口发送当前命盘和算法选项', async () => {
    const item: any = oracle.cases[0];
    const pan = { ...item.expected, gender: item.expected.cetian.gender,
      cetian: { ...item.expected.cetian, completeCetianAvailable: true, coreChartAvailable: true } };
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      new Response(JSON.stringify({ ResultCode: 0, Result: pan }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await prepareSingleTechniqueResults({ id: 'synthetic', params: { ...item.params } }, ['cetian']);
    expect(result.self.cetian?.status).toBe('ready');
    expect(result.self.cetian?.content).toBe(item.expected.snapshot);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/v1/predict/native');
    expect(JSON.parse(String(init.body))).toMatchObject({
      endpoint: 'mingother/cetian/ai-mount',
      params: { date: item.params.date, gender: 'female', method: 'book', liunianYear: 2026 },
    });
  });
});
