import { expect, it } from 'vitest';
import { extractChartTechniqueContext } from '../src/aiTechniqueContext';

it('缺少技法结果时明确标记缺失，不把输入参数或其他盘的数据当成实算', () => {
  const chart = { name: '合成盘', kind: 'astrology', params: { date: '2000-01-01', options: { ganzhi: '甲子' } },
    result: { objects: { Sun: { sign: 'Aries', signLon: 1 } } } };
  const context = extractChartTechniqueContext(chart, ['natal', 'aspects', 'bazi', 'qimen', 'vedic'],
    { snapshots: [], includeMountedSnapshots: false });
  expect(context.fullText).toContain('太阳');
  expect(context.fullText).toContain('时间未提供');
  expect(context.fullText).not.toContain('12:00:00');
  expect(context.fullText).not.toContain('四柱干支：甲子');
  expect(context.fullText).not.toContain('Lahiri Ayanamsa ≈ 24°00');
  expect(context.missingTechniques).toEqual(expect.arrayContaining([
    '相位格局与出入相', '八字四柱与十神', '奇门遁甲九宫格局', '印度吠陀占星',
  ]));
});

it('空的相位列表与没有取得列表可区分', () => {
  const base = { name: '合成盘', kind: 'astrology', params: {}, result: {} };
  const empty = extractChartTechniqueContext({ ...base, result: { aspects: [] } }, ['aspects'],
    { snapshots: [], includeMountedSnapshots: false });
  const missing = extractChartTechniqueContext(base, ['aspects'], { snapshots: [], includeMountedSnapshots: false });
  expect(empty.fullText).toContain('当前列表为空');
  expect(empty.missingTechniques).not.toContain('相位格局与出入相');
  expect(missing.missingTechniques).toContain('相位格局与出入相');
});

it('空的排盘容器不被当作已取得的技法结果', () => {
  const options = { snapshots: [], includeMountedSnapshots: false };
  const qimen = extractChartTechniqueContext({ kind: 'qimen', result: { palaces: [] } }, ['qimen'], options);
  const qizheng = extractChartTechniqueContext({ kind: 'qizheng', result: { objects: {} } }, ['qizheng'], options);
  expect(qimen.missingTechniques).toContain('奇门遁甲九宫格局');
  expect(qizheng.missingTechniques).toContain('七政四余');
  expect(qimen.techniquesUsed).not.toContain('奇门遁甲九宫格局');
  expect(qizheng.techniquesUsed).not.toContain('七政四余');
  const actual = extractChartTechniqueContext({ kind: 'qimen', result: { palaces: [{ name: '合成宫' }] } }, ['qimen'], options);
  expect(actual.techniquesUsed).toContain('奇门遁甲九宫格局');
  expect(actual.fullText).toContain('合成宫');
});
