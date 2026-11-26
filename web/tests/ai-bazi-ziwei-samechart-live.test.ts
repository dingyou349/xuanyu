import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import baziReference from './fixtures/ai-bazi-samechart-reference.json';
import ziweiReference from './fixtures/ai-ziwei-samechart-reference.json';

const source = { id: 'samechart-reference', params: { date: '1990-05-18', time: '16:30:00',
  zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' } };
const notice = '小运表流年按排盘所用的出生月日取值；流年行运概略按大运流年表列示。立春前后两者可能不同。';
// 星阙 v3.15.0 b4c252f0 的本命卦释，补到历史全文金标上的新增段。
const guaShi = [
  '[卦释]',
  '胎元 壬申:本卦 天泽履 · 互卦 风火家人 · 旁通 地山谦',
  '年柱 庚午:本卦 雷火丰 · 互卦 泽风大过 · 旁通 风水涣',
  '月柱 辛巳:本卦 风火家人 · 互卦 火水未济 · 旁通 雷水解',
  '日柱 癸未:本卦 坤为地 · 互卦 坤为地 · 旁通 乾为天',
  '时柱 庚申:本卦 雷泽归妹 · 互卦 水火既济 · 旁通 风山渐',
  '',
  '[大运]',
].join('\n');
beforeEach(() => localStorage.clear());

describe('同盘自动挂载与参考源码全文', () => {
  it('八字使用出生数据和默认设置计算完整正文', async () => {
    const actual = (await prepareSingleTechniqueResults(source, ['bazi'])).self.bazi!;
    expect(actual.status, actual.content).toBe('ready');
    const expected = baziReference.cases[0]!.expected.replace('[大运]', guaShi);
    expect(actual.content).toBe(expected);
    expect(actual.sourceNote).toBe(notice);
  });

  it('旧记录中的节气修正不声称本地引擎执行了它', async () => {
    const actual = (await prepareSingleTechniqueResults({ ...source, settings: { bazi: { adjustJieqi: 1 } } }, ['bazi'])).self.bazi!;
    expect(actual.status, actual.content).toBe('ready');
    expect(actual.content).toContain('节气修正：不调整节气');
    expect(actual.content).not.toContain('节气修正：节气按纬度调整');
  });

  it('八字全文对照真实参考网页，注明版本差异与经纬度表达', async () => {
    const recorded = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),
      'tests/fixtures/ai-bazi-web-v3132-oracle.json.gz'))).toString('utf8'));
    expect(recorded.build.commit).toBe('daab60ce05c8f0e78cc51b5e7974120f81aed79c');
    expect(recorded.result.status).toBe('ready');
    const web = recorded.result.content as string;
    // The d5ba source fixed the old web build's missing stem-based 天德贵人
    // and documents the selected 天医 school. The mobile mount labels
    // the small-luck table's year boundary in sourceNote and prints decimal coordinates.
    const expected = web.replace('经纬度：116e24 39n54', '经纬度：116.4 39.9')
      .replace('[大运]', guaShi)
      .replace('[神煞（四柱与三元）]\n', '[神煞（四柱与三元）]\n天医口径：协纪辨方书（正月起戌顺行，地医为其对冲）\n')
      .replace('月柱：整柱=亡神、病符、德秀贵人；', '月柱：整柱=亡神、病符、德秀贵人、天德贵人；');
    const actual = (await prepareSingleTechniqueResults(source, ['bazi'])).self.bazi!;
    expect(actual.status, actual.content).toBe('ready');
    expect(actual.content).toBe(expected);
    expect(actual.sourceNote).toBe(notice);
  });
});

const api = process.env.HOROSA_MOUNT_TEST_URL;
describe.runIf(Boolean(api))('同盘自动挂载经过真实紫微服务', () => {
  beforeAll(() => { window.HOROSA_API_BASE_URL = api; });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });
  it('真实服务输出十二宫和格局后，与参考源码和实际网页全文对照', async () => {
    const actual = (await prepareSingleTechniqueResults(source, ['ziwei'])).self.ziwei!;
    expect(actual.status, actual.content).toBe('ready');
    expect(actual.content).toBe(ziweiReference.cases[0]!.expected);
    const recorded = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),
      'tests/fixtures/ai-ziwei-web-v3132-oracle.json.gz'))).toString('utf8'));
    expect(recorded.build.commit).toBe('daab60ce05c8f0e78cc51b5e7974120f81aed79c');
    expect(recorded.result.status).toBe('ready');
    expect(actual.content).toBe(recorded.result.content.replace('经纬度：116e24 39n54', '经纬度：116.4 39.9').trim());
  }, 60_000);
});
