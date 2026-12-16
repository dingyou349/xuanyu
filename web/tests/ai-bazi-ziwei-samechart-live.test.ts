import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import baziReference from './fixtures/ai-bazi-samechart-reference.json';
import ziweiReference from './fixtures/ai-ziwei-samechart-reference.json';

const source = { id: 'samechart-reference', params: { date: '1990-05-18', time: '16:30:00',
  zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male' } };
// Reference Horosa-Web-App-comprehensively-improved-Windows (BaZi.js + baziLunarLocal.js) updates over the frozen v3.13.2/v3.15 fixture:
// - 钟表时间 (BaZi.js:440), 调候：辛 (BaZi.js:446), 三元神煞 (baziLunarLocal.js:711-721)
// - [卦释] GAN_GUA/ZHI_GUA (baziLunarLocal.js:220-227: 壬申=天地否, 辛巳=巽为风, 庚申=雷地豫)
// - 起运精度省去 0小时 (baziLunarLocal.js:965) & 大运起运前单列 (BaZi.js:640-650)
const guaShi = [
  '[卦释]',
  '胎元 壬申:本卦 天地否 · 互卦 风山渐 · 旁通 地天泰',
  '年柱 庚午:本卦 雷火丰 · 互卦 泽风大过 · 旁通 风水涣',
  '月柱 辛巳:本卦 巽为风 · 互卦 火泽睽 · 旁通 震为雷',
  '日柱 癸未:本卦 坤为地 · 互卦 坤为地 · 旁通 乾为天',
  '时柱 庚申:本卦 雷地豫 · 互卦 水山蹇 · 旁通 风天小畜',
  '',
  '[大运]',
].join('\n');
function syncHistoricalBaziExpected(text: string): string {
  return text
    .replace('直接时间：1990-05-18 16:30:00　真太阳时：1990-05-18 16:19:13', '钟表时间：1990-05-18 16:30:00　真太阳时：1990-05-18 16:19:13')
    .replace('立夏后第13天； 调候：无', '立夏后第13天； 调候：辛')
    .replace('胎元：整柱=无；天干=无；地支=无；太岁=无', '胎元：整柱=红艳、驿马、孤辰、丧门；天干=无；地支=无；太岁=无')
    .replace('命宫：整柱=无；天干=无；地支=无；太岁=无', '命宫：整柱=国印贵人、寡宿、吊客、血支、月德贵人、德秀贵人；天干=无；地支=无；太岁=无')
    .replace('身宫：整柱=无；天干=无；地支=无；太岁=无', '身宫：整柱=太极贵人、沐浴、流霞；天干=无；地支=无；太岁=无')
    .replace('[大运]', guaShi)
    .replace('起运：出生后6年2个月10天0小时起运', '起运：出生后6年2个月10天起运')
    .replace(
      '| 第1步 | 1990 |  |\n| 第2步 | 1996 | 壬午 |\n| 第3步 | 2006 | 癸未 |\n| 第4步 | 2016 | 甲申 |\n| 第5步 | 2026 | 乙酉 |\n| 第6步 | 2036 | 丙戌 |\n| 第7步 | 2046 | 丁亥 |\n| 第8步 | 2056 | 戊子 |\n| 第9步 | 2066 | 己丑 |\n| 第10步 | 2076 | 庚寅 |',
      '| 起运前 | 1990 | 未起运（行小运） |\n| 第1步 | 1996 | 壬午 |\n| 第2步 | 2006 | 癸未 |\n| 第3步 | 2016 | 甲申 |\n| 第4步 | 2026 | 乙酉 |\n| 第5步 | 2036 | 丙戌 |\n| 第6步 | 2046 | 丁亥 |\n| 第7步 | 2056 | 戊子 |\n| 第8步 | 2066 | 己丑 |\n| 第9步 | 2076 | 庚寅 |',
    );
}
beforeEach(() => localStorage.clear());

describe('同盘自动挂载与参考源码全文', () => {
  it('八字使用出生数据和默认设置计算完整正文', async () => {
    const actual = (await prepareSingleTechniqueResults(source, ['bazi'])).self.bazi!;
    expect(actual.status, actual.content).toBe('ready');
    const expected = syncHistoricalBaziExpected(baziReference.cases[0]!.expected);
    expect(actual.content).toBe(expected);
    expect(actual.sourceNote).toBeUndefined();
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
    const expected = syncHistoricalBaziExpected(
      web.replace('经纬度：116e24 39n54', '经纬度：116.4 39.9')
        .replace('[神煞（四柱与三元）]\n', '[神煞（四柱与三元）]\n天医口径：协纪辨方书（正月起戌顺行，地医为其对冲）\n')
        .replace('月柱：整柱=亡神、病符、德秀贵人；', '月柱：整柱=亡神、病符、德秀贵人、天德贵人；'),
    );
    const actual = (await prepareSingleTechniqueResults(source, ['bazi'])).self.bazi!;
    expect(actual.status, actual.content).toBe('ready');
    expect(actual.content).toBe(expected);
    expect(actual.sourceNote).toBeUndefined();
  });
});

const api = process.env.XUANYU_MOUNT_TEST_URL;
describe.runIf(Boolean(api))('同盘自动挂载经过真实紫微服务', () => {
  beforeAll(() => { window.XUANYU_API_BASE_URL = api; });
  afterAll(() => { delete window.XUANYU_API_BASE_URL; });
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
