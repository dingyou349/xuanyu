import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { archiveRepository } from '../src/archive/repository';

// Explicitly opt in with the task's local test service. The partner is synthetic;
// the test never reads the user's archives or contacts a model.
const testBase = process.env.HOROSA_MOUNT_TEST_URL;
const cases: any[] = JSON.parse(gunzipSync(readFileSync(path.resolve(process.cwd(), 'tests/fixtures/ai-germany-mount-v314-oracle.json.gz'))).toString('utf8')).cases;

describe.runIf(Boolean(testBase))('3.14 量化盘自动挂载真实 HTTP 链路', () => {
  afterEach(() => {
    delete window.HOROSA_API_BASE_URL;
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it.each(['coordinate-seconds', 'composite-davison'])(
    '%s 从档案到真实计算结果与参考全文一致', async id => {
      const item = cases.find(row => row.id === id);
      expect(item).toBeDefined();
      window.HOROSA_API_BASE_URL = testBase;
      if (item.stored) localStorage.setItem('horosa.uranian.dial.v1', JSON.stringify(item.stored));
      if (item.partner) {
        vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue({
          recordType: 'chart', name: item.partner.name,
          chart: { kind: 'astrology', params: item.partner },
        } as any);
      }
      const source = { id: `synthetic-${id}`, params: { ...item.params }, settings: { germany: item.options } };
      const result = await prepareSingleTechniqueResults(source, ['germany']);
      expect(result.self.germany?.status, result.self.germany?.content).toBe('ready');
      expect(result.self.germany?.content).toBe(item.expected);
      if (item.partner) expect(archiveRepository.getLocal).toHaveBeenCalledWith('partner');
    }, 60_000,
  );

  it.each([
    { composite: true, davison: false, calls: 4, title: '组合盘', absent: '戴维森盘' },
    { composite: false, davison: true, calls: 2, title: '戴维森盘', absent: '组合盘' },
  ])('单独开启 $title 时只计算所选关系盘', async ({ composite, davison, calls, title, absent }) => {
    const item = cases.find(row => row.id === 'composite-davison');
    window.HOROSA_API_BASE_URL = testBase;
    localStorage.setItem('horosa.uranian.dial.v1', JSON.stringify({
      ...item.stored, showComposite: composite, showDavison: davison,
    }));
    vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue({
      recordType: 'chart', name: item.partner.name,
      chart: { kind: 'astrology', params: item.partner },
    } as any);
    const requests = vi.spyOn(globalThis, 'fetch');
    const source = { id: 'synthetic-pair', params: { ...item.params }, settings: { germany: item.options } };
    const result = await prepareSingleTechniqueResults(source, ['germany']);
    const text = result.self.germany?.content || '';
    expect(result.self.germany?.status, text).toBe('ready');
    const section = (body: string) => body.split(/\n(?=\[)/).find(part => part.startsWith(`[${title}]`));
    expect(section(text)).toBe(section(item.expected));
    expect(section(text)).toBeDefined();
    expect(text).not.toContain(`[${absent}]`);
    expect(requests).toHaveBeenCalledTimes(calls);
    const midpointRequest = requests.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
      .find(body => body.operation === 'astro.germany');
    expect(Boolean(midpointRequest.params.davison)).toBe(davison);
  }, 60_000);
});
