import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { buildSavedLiurengContext } from '../src/ai/savedLiurengContext';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';
import { __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import { buildLiurenWorkbenchPan } from '../src/platform/liureng/workbench';
import { optionsFrom, serializeLiurengFrozenCourse } from '../src/renderers/liuren/liurenSource';

const { calculate, listLocal, getLocal } = vi.hoisted(() => ({ calculate: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal } }));

const liureng = {
  nongli: { year: '己巳', monthGanZi: '丙子', dayGanZi: '丙寅', time: '甲午' },
  fourColumns: { year: { ganzi: '己巳' }, month: { ganzi: '丙子' }, day: { ganzi: '丙寅' }, time: { ganzi: '甲午' } },
  xun: { 旬首: '甲子', 旬空: '戌亥' }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {},
};
const astro = { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267 }] };
const params = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 26.0666667, longitude: 119.3166667,
  gender: 'male', options: { timeAlg: 1, castMethod: 'bake3', zodiacal: 1, siderealAyanamsa: 'lahiri', liurengBirth: '' } };
const chart = { id: 'course-a', name: '合成六壬事盘', kind: 'liureng-gods', recordType: 'case', params, result: { liureng } };

beforeEach(() => {
  localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); vi.resetAllMocks();
  calculate.mockImplementation(async ({ kind }: any) => kind === 'astrology' ? { result: { chart: astro } } : { result: { liureng } });
});

describe('AI 挂载已保存六壬事盘', () => {
  it('按存档的时地、起课法和黄道设置恢复同课四柱与三传', async () => {
    const result = await buildSavedLiurengContext(chart);
    expect(result.status).toBe('ready');
    expect(result.sourceNote).toContain('按存档参数重新计算');
    expect(result.sourceNote).toContain('时间算法：直接时间');
    expect(result.content).toContain('起课法：十二客·太岁加月建');
    expect(result.content).toContain('四柱：己巳年 丙子月 丙寅日 甲午时');
    expect(result.content).toContain('[三传]');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'liureng-gods', params: expect.objectContaining({
      date: '1990-01-01', options: expect.objectContaining({ timeAlg: 1 }) }) }));
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({
      date: '1990-01-01', zodiacal: 1, siderealAyanamsa: 'lahiri' }) }));
  });

  it('需要本命的起课法使用单独出生资料的真实年柱', async () => {
    const birth = { date: '1988-06-02', time: '03:00:00', zone: '+08:00', latitude: 31.2, longitude: 121.5,
      cityName: '合成地点', gender: 'female', after23NewDay: false, lateZiHourUseNextDay: false };
    const input = { ...chart, params: { ...params, options: { ...params.options, castMethod: 'bake9', liurengBirth: JSON.stringify(birth) } } };
    expect((await buildSavedLiurengContext(input)).status).toBe('ready');
    expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ name: '六壬卜卦人', params: expect.objectContaining({
      date: birth.date, gender: 'female', options: { after23NewDay: false, lateZiHourUseNextDay: false } }) }));
  });

  it('存档含冻结课盘时直接恢复完整盘面，不重复请求同课或星历', async () => {
    const options = optionsFrom(params);
    const course = buildLiurenWorkbenchPan(liureng, astro, options, { date: params.date }, null);
    const frozen = serializeLiurengFrozenCourse(params, options, course);
    const saved = { ...chart, params: { ...params, options: { ...params.options, liurengFrozenCourse: frozen } } };
    calculate.mockReset();
    const result = await buildSavedLiurengContext(saved);
    expect(result.status).toBe('ready');
    expect(result.sourceNote).toContain('按保存时冻结课盘恢复，不重新计算');
    for (const [index, value] of course.sanChuan.cuang.entries()) {
      expect(result.content).toContain(`| ${['初传', '中传', '末传'][index]} | ${value} |`);
    }
    expect(calculate).not.toHaveBeenCalled();
  });

  it('冻结课盘与当前起课参数不一致时明确缺失并拒绝旧结果', async () => {
    const options = optionsFrom(params);
    const course = buildLiurenWorkbenchPan(liureng, astro, options, { date: params.date }, null);
    const frozen = serializeLiurengFrozenCourse(params, options, course);
    const changed = { ...chart, params: { ...params, date: '1990-01-02', options: { ...params.options, liurengFrozenCourse: frozen } } };
    calculate.mockReset();
    const result = await buildSavedLiurengContext(changed);
    expect(result.status).toBe('missing');
    expect(calculate).not.toHaveBeenCalled();
  });

  it('时间、流派或核心结果无效时明确缺失，且已取消的计算不返回内容', async () => {
    expect((await buildSavedLiurengContext({ ...chart, params: { ...params, date: '1990-02-30' } })).status).toBe('missing');
    expect((await buildSavedLiurengContext({ ...chart, params: { ...params, options: { ...params.options, castMethod: 'unknown' } } })).status).toBe('missing');
    expect((await buildSavedLiurengContext({ ...chart, params: { ...params, options: { ...params.options, castMethod: 'bake9' } } })).status).toBe('missing');
    calculate.mockResolvedValueOnce({ result: {} });
    expect((await buildSavedLiurengContext(chart)).status).toBe('missing');
    const controller = new AbortController(); controller.abort();
    expect((await buildSavedLiurengContext(chart, controller.signal)).status).toBe('missing');
  });

  it('从真实 AI 页面选择存档后，预览只展示该事盘恢复的内容', async () => {
    const record = { id: chart.id, name: chart.name, recordType: 'case', chart, settings: {} };
    listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record);
    render(<AIPanel />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成六壬事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:course-a' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:course-a'));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析事盘' } });
    const preview = openAiContextPreview();
    await waitFor(() => expect(preview).toHaveTextContent('四柱：己巳年 丙子月 丙寅日 甲午时'));
    expect(preview).toHaveTextContent('按存档参数重新计算');
  });

  it('切换档案后，迟到的上一盘同课结果不会进入当前预览', async () => {
    const second = { ...chart, id: 'course-b', name: '合成第二事盘', params: { ...params, date: '1990-01-02' } };
    const records = [chart, second].map(item => ({ id: item.id, name: item.name, recordType: 'case', chart: item, settings: {} }));
    listLocal.mockResolvedValue(records); getLocal.mockImplementation(async id => records.find(record => record.id === id));
    let release: (value: any) => void = () => {};
    calculate.mockImplementation(({ kind, params: requested }: any) => {
      if (kind === 'astrology') return Promise.resolve({ result: { chart: astro } });
      if (requested.date === '1990-01-01') return new Promise(resolve => { release = resolve; });
      return Promise.resolve({ result: { liureng: { ...liureng,
        nongli: { ...liureng.nongli, dayGanZi: '丁卯' }, fourColumns: { ...liureng.fourColumns, day: { ganzi: '丁卯' } } } } });
    });
    render(<AIPanel />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成六壬事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:course-a' } });
    await waitFor(() => expect(calculate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'liureng-gods', params: expect.objectContaining({ date: '1990-01-01' }) })));
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:course-b' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:course-b'));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析第二盘' } });
    const preview = openAiContextPreview();
    await waitFor(() => expect(preview).toHaveTextContent('四柱：己巳年 丙子月 丁卯日 甲午时'));
    release({ result: { liureng } });
    await waitFor(() => expect(preview).not.toHaveTextContent('四柱：己巳年 丙子月 丙寅日 甲午时'));
  });
});
