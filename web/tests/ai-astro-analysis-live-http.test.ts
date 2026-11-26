import { afterAll, describe, expect, it, vi } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
const source = { id: 'live-astro-analysis', params: {
  date: '2000-01-01', time: '12:34:56', zone: '+08:00', latitude: 26.076417, longitude: 119.315161, hsys: 1,
} };

describe.runIf(Boolean(base))('西方本命挂载实际服务联调', () => {
  afterAll(() => { delete window.HOROSA_API_BASE_URL; vi.restoreAllMocks(); });

  it('同一真实本命输出四技法并发请求，分析和星限属于同一命盘', async () => {
    window.HOROSA_API_BASE_URL = base;
    const fetchReal = globalThis.fetch.bind(globalThis);
    const calls: Array<{ url: string; body: any }> = [];
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      if (typeof init?.body === 'string') calls.push({ url: String(input), body: JSON.parse(init.body) });
      return fetchReal(input, init);
    });
    try {
      const { prepareSingleTechniqueResults } = await import('../src/ai/pairComputation');
      const result = await prepareSingleTechniqueResults(source, ['natal', 'aspects', 'dignities', 'firdaria']);
      for (const key of ['natal', 'aspects', 'dignities', 'firdaria']) {
        expect(result.self[key]?.status, `${key}: ${result.self[key]?.content}`).toBe('ready');
      }
      const natal = result.self.natal!.content;
      expect(natal).toContain('[古典格局]');
      expect(natal).toContain('[可能性]');
      expect(natal).not.toContain('[古典格局未提供]');
      expect(result.self.aspects!.content).toContain('[相位]');
      expect(result.self.dignities!.content).toContain('尊贵与主宰');
      expect(result.self.firdaria!.content).toContain('2000-01-01');
      const chartCalls = calls.filter(c => c.url.includes('/pc/operations') && c.body.operation === 'astro.chart');
      const analysisCalls = calls.filter(c => c.url.includes('/predict/native') && c.body.endpoint === 'astroextra/analysis');
      expect(chartCalls).toHaveLength(1);
      expect(chartCalls[0].body.params).toMatchObject({ date: '2000/01/01', time: '12:34:56', zone: '+08:00', hsys: 1 });
      expect(analysisCalls, JSON.stringify(analysisCalls.map(c => c.body.params))).toHaveLength(1);
      expect(analysisCalls[0].body.params).toMatchObject({ date: '2000-01-01', time: '12:34:56', zone: '+08:00', hsys: 1 });
    } finally { spy.mockRestore(); }
  }, 60_000);

  it('真实分析接口对横线和斜线日期返回同一组结果', async () => {
    const endpoint = `${base}/api/v1/predict/native`;
    const params = { time: '12:34:56', zone: '+08:00', lat: 26.076417, lon: 119.315161, hsys: 1 };
    const request = async (date: string) => {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: 'astroextra/analysis', params: { ...params, date } }) });
      expect(response.ok).toBe(true);
      return response.json();
    };
    const dashed = await request('2000-01-01');
    const slashed = await request('2000/01/01');
    expect(dashed.ResultCode).toBe(0);
    expect(slashed.ResultCode).toBe(0);
    expect(dashed.Result).toEqual(slashed.Result);
    expect(dashed.Result.patterns).toBeInstanceOf(Array);
  }, 60_000);
});
