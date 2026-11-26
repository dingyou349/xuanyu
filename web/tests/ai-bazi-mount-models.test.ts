/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it } from "vitest";
import { prepareSingleTechniqueResults } from "../src/ai/pairComputation";
import { buildSingleTechniqueContext } from "../src/ai/pairContext";
import { loadTechniqueSnapshot, removeTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { buildAiExportDocument } from "../src/platform/aiExport";
import type { Chart } from "../src/types";
import oracle from "./fixtures/ai-bazi-mount-v313-oracle.json";
import { buildBaziSnapshotText } from "../src/ai/original/eastern/baziSnapshot";
import { filterTechniqueContent, techniqueContentStore } from "../src/ai/techniqueContentSettings";
import { computeBazi } from "../src/platform/offline/offlineBazi";

// 星阙 v3.15.0 b4c252f0，使用原版 BaZi.js 和 baziLunarLocal.js 实算同一批输入。
const guaShi = {
  standard: [
    '胎元 壬申:本卦 天泽履 · 互卦 风火家人 · 旁通 地山谦',
    '年柱 庚午:本卦 雷火丰 · 互卦 泽风大过 · 旁通 风水涣',
    '月柱 辛巳:本卦 风火家人 · 互卦 火水未济 · 旁通 雷水解',
    '日柱 癸未:本卦 坤为地 · 互卦 坤为地 · 旁通 乾为天',
    '时柱 丁巳:本卦 泽火革 · 互卦 天风姤 · 旁通 山水蒙',
  ],
  'late-today': [
    '胎元 庚辰:本卦 雷风恒 · 互卦 泽天夬 · 旁通 风雷益',
    '年柱 乙巳:本卦 地火明夷 · 互卦 雷水解 · 旁通 天水讼',
    '月柱 己丑:本卦 艮为山 · 互卦 雷水解 · 旁通 兑为泽',
    '日柱 己丑:本卦 艮为山 · 互卦 雷水解 · 旁通 兑为泽',
    '时柱 甲子:本卦 天水讼 · 互卦 风火家人 · 旁通 地火明夷',
  ],
  south: [
    '胎元 戊寅:本卦 水雷屯 · 互卦 山地剥 · 旁通 火风鼎',
    '年柱 庚午:本卦 雷火丰 · 互卦 泽风大过 · 旁通 风水涣',
    '月柱 丁亥:本卦 泽水困 · 互卦 风火家人 · 旁通 山火贲',
    '日柱 癸未:本卦 坤为地 · 互卦 坤为地 · 旁通 乾为天',
    '时柱 丁巳:本卦 泽火革 · 互卦 天风姤 · 旁通 山水蒙',
  ],
};

describe("ai-automatic-bazi-reference", () => {
const extraNotice = '小运表流年按排盘所用的出生月日取值；流年行运概略按大运流年表列示。立春前后两者可能不同。';

describe('八字自动挂载与星阙同案例正文', () => {
  it.each(oracle.cases)('$id 按出生资料及所选口径输出完整正文', async item => {
    const source = { id: `reference-${item.id}`, params: item.params };
    const output = (await prepareSingleTechniqueResults(source, ['bazi'])).self.bazi!;
    expect(output.status, output.content).toBe('ready');
    const rows = item.id === 'late-today' || item.id === 'south' ? guaShi[item.id] : guaShi.standard;
    const expected = item.expected.replace('[大运]', ['[卦释]', ...rows, '', '[大运]'].join('\n'));
    expect(output.sourceNote).toBe(extraNotice);
    if (output.content !== expected) {
      const actualLines = output.content.split('\n'), referenceLines = expected.split('\n');
      const first = actualLines.findIndex((line, index) => line !== referenceLines[index]);
      const onlyActual = actualLines.filter(line => !referenceLines.includes(line)).slice(0, 5);
      const onlyReference = referenceLines.filter(line => !actualLines.includes(line)).slice(0, 5);
      throw Error(`正文不一致，首个差异行 ${first + 1}\n本项目独有：${onlyActual.join(' / ')}\n参考独有：${onlyReference.join(' / ')}`);
    }
  });

  it('记录中的流年、流月、流日、流时选项按星阙解析去重后生效', async () => {
    const reference: any = oracle.cases.find(item => item.id === 'period');
    const { period: _period, ...params } = reference.params;
    const source = { id: 'bazi-record-period', params, settings: { bazi: {
      liunianSel: '2020, 2021, 2020', liuyueSel: '1，6 12', liuriSel: [1, '15', 1], liushiSel: [0, '6', 0],
    } } };
    const output = (await prepareSingleTechniqueResults(source, ['bazi'])).self.bazi!;
    expect(output.status, output.content).toBe('ready');
    const section = (text: string) => text.slice(text.indexOf('[多运限·指定时段]'));
    expect(output.content).toContain('[多运限·指定时段]');
    expect(section(output.content)).toBe(section(reference.expected));
  });
});
});

describe("ai-bazi-period-reference", () => {
it('八字多运限使用参考正文，并兼容记录中的去重选项', () => {
  const sample = oracle.cases.find(item => item.id === 'period')!;
  const { period, ...params } = sample.params;
  const result = computeBazi(params);
  const section = (text: string) => text.slice(text.indexOf('[多运限·指定时段]'));
  const expected = section(sample.expected);
  expect(expected).toContain('流年：');
  expect(expected).toContain('流月：');
  expect(expected).toContain('流日：');
  expect(expected).toContain('流时：');
  expect(section(buildBaziSnapshotText({ ...params, period }, result))).toBe(expected);
  expect(section(buildBaziSnapshotText({ ...params,
    liunianSel: '2020, 2021, 2020', liuyueSel: '1，6 12',
    liuriSel: [1, '15', 1], liushiSel: [0, '6', 0],
  }, result))).toBe(expected);
});
});

describe('八字卦释使用快照输入里的原盘卦象', () => {
  const params = oracle.cases[0]!.params;

  it('原版样例的五柱卦释进入 AI 挂载与导出，按偏好投影原始文本', async () => {
    const source = {
      id: 'v315-bazi-guashi',
      kind: 'bazi',
      name: '卦释样例',
      params: {
        date: '1990/06/15', time: '08:30:00', zone: '+08:00', lat: '39n54', lon: '116e23',
        gender: 1, ad: 1, timeAlg: 0, phaseType: 0, godKeyPos: '年', after23NewDay: 0,
        adjustJieqi: 0, byLon: 0, school: 'zonghe',
      },
    } as unknown as Chart;
    const expected = [
      '[卦释]',
      '胎元 癸酉:本卦 地泽临 · 互卦 地雷复 · 旁通 天山遁',
      '年柱 庚午:本卦 雷火丰 · 互卦 泽风大过 · 旁通 风水涣',
      '月柱 壬午:本卦 天火同人 · 互卦 天风姤 · 旁通 地水师',
      '日柱 辛亥:本卦 风水涣 · 互卦 山雷颐 · 旁通 雷火丰',
      '时柱 壬辰:本卦 天风姤 · 互卦 乾为天 · 旁通 地雷复',
      '',
      '[大运]',
    ].join('\n');
    const calculated = await prepareSingleTechniqueResults(source, ['bazi']);
    const content = calculated.self.bazi?.content;
    expect(calculated.self.bazi?.status).toBe('ready');
    expect(content).toContain(expected);
    expect(content!.indexOf('[干支合冲]')).toBeLessThan(content!.indexOf('[卦释]'));

    const mounted = () => buildSingleTechniqueContext(source, ['bazi'], { computed: calculated }).layers[0]?.content;
    const exported = () => buildAiExportDocument({ kind: 'bazi', chart: source }).text;
    saveTechniqueSnapshot('bazi', content);
    try {
      expect(mounted()).toContain(expected);
      expect(exported()).toContain(expected);
      techniqueContentStore.save({ 'bazi:卦释': false });
      expect(mounted()).not.toContain('[卦释]');
      expect(exported()).not.toContain('[卦释]');
      expect(loadTechniqueSnapshot('bazi')?.content).toBe(content);
    } finally {
      techniqueContentStore.reset();
      removeTechniqueSnapshot('bazi');
    }
  });

  it('只有干支的旧盘不生成卦象', () => {
    const result = { bazi: { fourColumns: { year: { ganzi: '庚午' } } } };
    expect(buildBaziSnapshotText(params, result)).not.toContain('[卦释]');
  });

  it('六爻缺失的旧盘沿用源卦名，其他没有卦象的柱不显示', () => {
    const result = { bazi: { fourColumns: {
      year: { ganzi: '庚午', gua64: { name: '震离' }, huGua: { name: '兑巽' }, tongGua: { name: '巽坎' } },
      month: { ganzi: '辛巳' },
    } } };
    const text = buildBaziSnapshotText(params, result);
    expect(text.split('[卦释]\n')[1]?.split('\n\n[')[0])
      .toBe('年柱 庚午:本卦 震离 · 互卦 兑巽 · 旁通 巽坎');
  });
});

describe('八字挂载和导出的分段偏好', () => {
  const legacyKey = 'horosa.ai.export.settings.v1';
  const full = '[起盘信息]\n出生时刻\n\n[干支合冲]\n合冲\n\n[卦释]\n卦象\n\n[大运]\n运限';
  const validKeys = ['bazi:起盘信息', 'bazi:干支合冲', 'bazi:卦释', 'bazi:大运'];

  it.each([
    [44, [], [true, true, true, true]],
    [55, ['起盘信息'], [true, true, true, false]],
    [65, ['起盘信息', '大运'], [true, false, true, true]],
    [65, [], [false, false, false, false]],
    [66, ['起盘信息', '大运'], [true, false, false, true]],
  ])('按星阙设置 v%i 保留选择并补齐对应新段', (version, selected, expected) => {
    const legacy = JSON.stringify({ version, sections: { bazi: selected } });
    localStorage.setItem(legacyKey, legacy);
    try {
      const settings = techniqueContentStore.read();
      expect(validKeys.map(key => settings[key])).toEqual(expected);
      expect(localStorage.getItem(legacyKey)).toBe(legacy);
    } finally {
      localStorage.removeItem(legacyKey);
      techniqueContentStore.reset();
    }
  });

  it('旧设置迁移一次，用户重新取消卦释后保留该选择', () => {
    localStorage.setItem(legacyKey, JSON.stringify({ version: 65, sections: { bazi: ['起盘信息', '大运'] } }));
    try {
      techniqueContentStore.save({ 'dongya:藏占': false });
      expect(filterTechniqueContent('bazi', full)).toBe('[起盘信息]\n出生时刻\n\n[卦释]\n卦象\n\n[大运]\n运限');
      techniqueContentStore.save({ 'bazi:卦释': false });
      expect(filterTechniqueContent('bazi', full)).toBe('[起盘信息]\n出生时刻\n\n[大运]\n运限');
      expect(techniqueContentStore.read()['dongya:藏占']).toBe(false);
      expect(JSON.parse(localStorage.getItem(techniqueContentStore.key)!).values['bazi:卦释']).toBe(false);
    } finally {
      localStorage.removeItem(legacyKey);
      techniqueContentStore.reset();
    }
  });
});
