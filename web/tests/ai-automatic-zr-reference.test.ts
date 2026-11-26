import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as bridge from '../src/platform/tauriBridge';
import fixtures from './fixtures/ai-zr-fixtures.json';
import oracle from './fixtures/ai-zr-oracle.json';

const natal = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-zr-decennials-real-v3132-oracle.json.gz'))).toString('utf8')).localNatal;

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('命盘自动挂载的黄道星释', () => {
  it.each([
    ['zodialrelease', 'zr_l1_all_fortuna', 'zodialrelease'],
    ['zodialrelease', 'zr_l4_in_l3', 'zodialrelease'],
    ['zodiacalrelease', 'zr_l1_all_fortuna', 'zodialrelease'],
    ['zodiacalrelease', 'zr_l4_in_l3', 'zodialrelease'],
    ['zodiacalrelease', 'zr_l4_in_l3', 'zodiacalrelease'],
  ] as const)(
    '%s / %s / %s 使用本命福点、真实期表和所选层级', async (selectedKey, key, settingsKey) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(oracle.meta.frozenNow));
      const testCase = fixtures.cases[key];
      const rows = fixtures.lists[testCase.listRef as keyof typeof fixtures.lists];
      let index = 0;
      const native = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (_method, params: any) => {
        const row = rows[index++]!;
        expect(params.method).toBe('zr-level');
        expect(params.sign).toBe(row.sign);
        return { ResultCode: 0, completeWesternTimingAvailable: false, Result: row } as any;
      });
      const chartObj = fixtures.chartObj;
      const source = { id: 'zr', params: chartObj.params, settings: { [settingsKey]: testCase.opts }, result: {} };
      // Retain the synthetic signs used by this legacy fixture, while supplying
      // a real same-source location, twelve houses and the missing planets to
      // satisfy the source-validation boundary.
      const existingIds = new Set(chartObj.chart.objects.map(item => item.id));
      const needed = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Asc', 'MC']);
      const chart = { ...chartObj.chart, geo:natal.chart.geo, houses:natal.chart.houses,
        objects:[...chartObj.chart.objects, ...natal.chart.objects.filter((item:any) => needed.has(item.id) && !existingIds.has(item.id))] };
      const calculate = vi.fn(async (kind: string) => ({ kind, params: chartObj.params,
        result: { params:chartObj.params, chart, lots:chartObj.lots } }));
      const result = await prepareSingleTechniqueResults(source, [selectedKey], { calculate });
      expect(result.self[selectedKey]?.status, result.self[selectedKey]?.content).toBe('ready');
      expect(result.self[selectedKey]?.content).toBe(oracle.cases[key].expected);
      expect(calculate).toHaveBeenCalledWith('astrology', expect.anything(), undefined);
      expect(native).toHaveBeenCalledTimes(rows.length);
    },
  );
});
