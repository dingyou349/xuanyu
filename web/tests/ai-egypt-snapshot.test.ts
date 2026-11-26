import { beforeEach, describe, expect, it } from 'vitest';
import results from './fixtures/module-results.json';
import { buildEgyptSectionLines } from '../src/ai/original/astro/astroEgyptLines';
import { buildAstroSnapshotContent } from '../src/ai/original/astro/astroAiSnapshot';
import { astroChartObjectOf, astroSnapshotFieldsOf } from '../src/ai/original/astro/astroSnapshotPersist';
import { persistEgyptSchool } from '../src/renderers/astroEgypt/egyptianSchools.js';

// The point and date match the reference-derived Egypt view oracle.
const chart = {
  chart: {
    objects: [{ id: 'Sun', lon: 15 }, { id: 'Moon', lon: 90 }],
    angles: [{ id: 'Asc', lon: 99 }],
    date: { jd: 2451544.5, utcoffset: { value: 8 } },
  },
};

beforeEach(() => localStorage.clear());

describe('本命 AI 快照的埃及历', () => {
  it('按真实盘面输出旬、上升护符和民用历，不输出静态表', () => {
    const lines = buildEgyptSectionLines(chart, null);
    expect(lines).toContain('上升：第10旬 巨蟹1(90–100°)·埃及名 Sepṭet·面主金·塔罗圣杯2「爱 Love」');
    expect(lines).toContain('第10旬 巨蟹1(90–100°)·原位(古代恒星序)第1旬·星认定 天狼星 Sirius / Sothis');
    expect(lines).toContain('护符：秘名 Sotheir;身体部位 胸/乳/胃(上段);主管疾病 胸/乳/胃 部位(按宫 melothesia 推定)');
    expect(lines).toContain('1862 年 收获季第 1 月(Pachon) 13 日(锚点：公元 139 年重合点)·第26旬列');
    expect(lines).toContain('Sothic 周期：距锚点 1860.4 年,周期内位置 400.4/1460 年(27.4%);民用历较锚点已漂 465.1 日');
    expect(lines.join('\n')).not.toMatch(/对角星钟全表|undefined|NaN/);
  });

  it('切换名录与旬序时显示实际口径，无点位时不造正文', () => {
    const lines = buildEgyptSectionLines(chart, { decanNaming: 'coptic', decanAnchor: 'ancient' });
    expect(lines[0]).toContain('旬序锚定=古代恒星');
    expect(lines[0]).toContain('旬名录传统=科普特-希腊名');
    expect(lines).toContain('上升：第1旬 巨蟹1(90–100°)·科普特-希腊名 Sopdet·面主金·塔罗圣杯2「爱 Love」');
    expect(buildEgyptSectionLines({ chart: {} }, null)).toEqual([]);
  });

  it('真实本命快照包含该段，随盘口径优先于全局口径', () => {
    const recorded: any = (results as any).relocation;
    const natal = { kind: 'astrology', name: '录制盘', params: recorded.chart.params,
      result: { chart: recorded.chart.chart, params: recorded.chart.params } };
    const obj = astroChartObjectOf(natal);
    const fields = astroSnapshotFieldsOf(natal);
    persistEgyptSchool({ decanNaming: 'hermes' });
    const output = buildAstroSnapshotContent(obj, { ...fields, egypt_decanNaming: { value: 'coptic' } });
    expect(output).toContain('[埃及历]');
    expect(output).toContain('旬名录传统=科普特-希腊名');
    expect(output).toContain('·科普特-希腊名 ');
    expect(output).not.toContain('旬名录传统=赫尔墨斯名');
  });
});
