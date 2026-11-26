import { describe, expect, it } from 'vitest';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { validateKinastroOptions } from '../src/ai/kinastroOptionValidation';
import oracle from './fixtures/ai-kinastro-mount-v313-oracle.json';

const cases: any[] = oracle.cases;
const examples = {
  fendjing: cases.find(x => x.kind === 'fendjing' && x.options.stemOverride),
  beiji: cases.find(x => x.kind === 'beiji' && x.options.beijiKeMode === 'manual'),
  nanji: cases.find(x => x.kind === 'nanji' && x.options.nanjiMode === 'manual' && x.options.nanjiDayZhi === '子'),
  nanjiQuery: cases.find(x => x.kind === 'nanji' && x.options.nanjiChart === 6),
  nanjiPassword: cases.find(x => x.kind === 'nanji' && x.options.nanjiPasswordCode === '財勝局'),
  nanjiQian: cases.find(x => x.kind === 'nanji' && x.options.nanjiPasswordCode === '花牌同乾'),
  chunzi: cases.find(x => x.kind === 'chunzi' && x.options.chunziKeMode === 'manual'),
  chunziSearch: cases.find(x => x.kind === 'chunzi' && x.options.chunziKeMode === 'none'),
};

async function mount(item: any, options: Record<string, unknown>) {
  const source = { id: 'synthetic', params: item.params, settings: { [item.kind]: options } };
  const calculate = async () => ({ result: { ...item.pan, snapshot: item.snapshot } });
  return (await prepareSingleTechniqueResults(source, [item.kind], { calculate })).self[item.kind];
}

describe('自动挂载核对参考端返回的数术选项', () => {
  it('缺失的星图宿度不当作数值零', () => {
    const item = examples.nanjiQuery;
    const pan = structuredClone(item.pan);
    pan.sections.find((section: any) => section.title === '星图推演').rows.find((row: any) => row.label === '宿度').value = null;
    expect(() => validateKinastroOptions('nanji', pan, item.options, [1988, 5, 20, 23, 30, 0])).toThrow();
  });
  it.each(Object.entries(examples))('%s 的实际参考结果按原选项可挂载', async (_label, item) => {
    expect(item).toBeDefined();
    expect((await mount(item, item.options))?.status).toBe('ready');
  });

  it.each([
    ['fendjing', 'stemOverride', false], ['fendjing', 'yearStem', '乙'], ['fendjing', 'hourStem', '丙'],
    ['beiji', 'beijiKeMode', 'auto'], ['beiji', 'beijiKe', 2], ['beiji', 'beijiLookupCode', '1112'], ['beiji', 'beijiKeyword', '婚姻'],
    ['nanji', 'nanjiMode', 'solar'], ['nanji', 'nanjiLunarYear', 2001], ['nanji', 'nanjiSolarMonth', 5],
    ['nanji', 'nanjiAfterLichun', '1'], ['nanji', 'nanjiHourZhi', '亥'], ['nanji', 'nanjiDayGan', '丙'], ['nanji', 'nanjiDayZhi', '寅'],
    ['nanjiQuery', 'nanjiSection', '亥部'], ['nanjiQuery', 'nanjiJianchu', '收'], ['nanjiQuery', 'nanjiXiu', '角'],
    ['nanjiQuery', 'nanjiChart', 5], ['nanjiQuery', 'nanjiPalace', '子'], ['nanjiQuery', 'nanjiDegree', 1],
    ['nanjiPassword', 'nanjiPasswordCode', '陰盛'],
    ['chunzi', 'chunziKeMode', 'auto'], ['chunzi', 'chunziKe', 1], ['chunzi', 'chunziLunarMode', 'none'],
    ['chunzi', 'chunziLunarMonth', 6], ['chunzi', 'chunziLunarDay', 13], ['chunzi', 'chunziResultLimit', 20],
    ['chunziSearch', 'chunziLookupCode', '井计17亥'], ['chunziSearch', 'chunziKeyword', '婚姻'],
    ['chunziSearch', 'chunziTags', '婚姻,财运'], ['chunziSearch', 'chunziMansion', '角'], ['chunziSearch', 'chunziHourBranch', '亥'],
  ] as const)('%s 的 %s 改变时不接受旧选项的真实回包', async (name, key, value) => {
    const item = examples[name];
    expect((await mount(item, { ...item.options, [key]: value }))?.status).toBe('missing');
  });
});
