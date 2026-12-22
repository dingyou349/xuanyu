import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { calculate, listLocal, getLocal } = vi.hoisted(() => ({ calculate: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal } }));

const calendar = { nongli: { birth: '2001-02-03 04:05:06', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一',
  time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
  fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } } };
const params = { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male',
  options: { difen: '申', yuejiang: '丑', zhanshi: '亥', timeBasis: 'direct', after23NewDay: false, lateZiHourUseNextDay: true,
    schoolYueJiang: 'jiaojie', schoolGuiTable: 'liuren', schoolGuiPan: 'tian', panShi: 'yin', soilChangSheng: 'yin' } };
const result = { source: 'kinjinkou', dateStr: params.date, timeStr: params.time, difen: '申', yuejiang: '丑', zhanshi: '亥',
  ganzhi: { year: '庚辰', month: '己丑', day: '丁酉', time: '壬寅' },
  rows: ['人元', '贵神', '将神', '地分'].map((label, i) => ({ label, content: ['丁', '寅', '丑', '申'][i],
    ganZhi: ['丁', '甲寅', '乙丑', '申'][i], power: '土旺' })) };

beforeEach(() => {
  localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); vi.resetAllMocks();
  calculate.mockImplementation(async ({ kind }: any) => kind === 'astrology'
    ? { result: { chart: { isDiurnal: false } } } : { result: { liureng: calendar } });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body || '{}'));
    if (body.operation === 'astro.chart') return { ok: true, json: async () => ({ response: { ResultCode: 0, Result: { chart: { isDiurnal: false } } } }) };
    return { ok: true, json: async () => ({ result: { liureng: calendar } }) };
  }));
});
afterEach(() => vi.unstubAllGlobals());

it('在 AI 页面直接选择金口诀事盘并恢复对应流派', async () => {
  const chart = { id: 'jinkou-test', name: '合成金口诀事盘', kind: 'jinkou', recordType: 'case', params, result };
  const record = { id: chart.id, name: chart.name, recordType: 'case', chart, settings: {} };
  listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record);
  render(<AIPanel />);
  const d1 = await openAiTechniqueDetails(false, "source");
  await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成金口诀事盘/ });
  fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:jinkou-test' } });
  await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:jinkou-test'));
  await closeAiTechniqueDetails();
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析事盘' } });
  const preview = openAiContextPreview();
  await waitFor(() => expect(preview).toHaveTextContent('按存档参数重新计算'));
  expect(preview).toHaveTextContent('交节即换');
  expect(preview).toHaveTextContent('阴盘');
  expect(preview).toHaveTextContent('地分：申');
});
