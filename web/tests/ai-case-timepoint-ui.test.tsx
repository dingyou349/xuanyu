import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { buildLocalJieqiYearSeed } from '../src/platform/qimen/DunJiaCalc';
import taiyiFixture from './fixtures/taiyi-historical-v312.json';
import { writeGlobalSettings } from '../src/shell/globalSettings';
import { loadTongshuSettings, saveTongshuSettings } from '../src/platform/calendar/tongshuSettings';

const { calculate, seed, listLocal } = vi.hoisted(() => ({ calculate: vi.fn(), seed: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/platform/tauriBridge', async original => ({ ...await original<typeof import('../src/platform/tauriBridge')>(), calculateChartNative: calculate }));
vi.mock('../src/platform/mundane/nativeRequest', () => ({ fetchPreciseJieqiSeed: seed }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal } }));

const calendar = { nongli: { birth: '2001-02-03 03:36:54', year: '辛巳', yearJieqi: '庚辰', month: '正月', day: '十一',
  time: '壬寅', monthGanZi: '己丑', dayGanZi: '丁酉', jiedelta: '小寒后第29天' },
  fourColumns: { year: { ganzi: '庚辰' }, month: { ganzi: '己丑' }, day: { ganzi: '丁酉' }, time: { ganzi: '壬寅' } },
  xun: { 旬首: '甲子', 旬空: '戌亥' }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {} };
const shenyishu = { dateStr: '2001-02-03', timeStr: '04:05:06', hour: 4, hourSource: 'auto', season: '冬', seasonSource: 'auto',
  shenyishu: { total: 267, pillars: ['庚辰', '己丑', '丁酉', '壬寅'].map(ganzhi => ({ ganzhi })) },
  snapshot: '[起盘]\n起盘时间：2001-02-03 04:05:06\n\n[干支与五行]\n丁酉\n\n[神卦]\n总数：267\n\n[吉凶]\n吉凶参半' };
const jingjue = { dateStr: '2001-02-03', timeStr: '04:05:06', seed: 102030405,
  jingjue: { seed: 102030405, key: '132', gua: { name: '寅', text: '山有玄木' }, remainders: [1, 3, 2] },
  snapshot: '[起课]\n起筮种子：102030405\n卦键：132\n\n[卦辞]\n干卦：寅\n\n[三分]\n余数：1、3、2' };
const taixuan = { dateStr: '2001-02-03', timeStr: '04:05:06', seed: 102030405,
  taixuan: { gua: { name: '瞢', text: '陰征南' }, guaNumber: 3222, digits: [3, 2, 2, 2],
    allLines: Array.from({ length: 9 }, (_, i) => ({ name: `第${i + 1}赞`, content: `赞辞${i + 1}` })) },
  snapshot: '[起盘]\n起筮种子：102030405\n\n[玄首]\n筮得：3222\n首：瞢\n\n[方州部家]\n筮数：3、2、2、2\n\n[表]\n赞辞' };
const wuzhaoPositions = ['兆', '木乡', '火乡', '土乡', '金乡', '水乡'].map((label, i) => ({ label, number: [4, 2, 1, 2, 3, 5][i], element: ['金', '火', '水', '火', '木', '土'][i] }));
const wuzhao = { dateStr: '2001-02-03', timeStr: '04:05:06', mode: 'ganzhi', number: 0, positions: wuzhaoPositions,
  ganzhi: { year: '庚辰', month: '己丑', day: '丁酉', hour: '壬寅', minute: '辛卯' },
  snapshot: '[起盘]\n起盘时间：2001-02-03 04:05:06\n起盘方式：干支起盘\n报数：0\n\n[揲筮]\n上柱：壬寅\n下柱：辛卯\n\n' + wuzhaoPositions.map(p => `[${p.label}]\n数字：${p.number}\n五行：${p.element}`).join('\n\n') + '\n\n[断辞]\n断语' };

beforeEach(() => {
  localStorage.clear(); vi.resetAllMocks(); listLocal.mockResolvedValue([]);
  // Vite may resolve a second dynamic import to the real bridge; exercise its
  // HTTP branch with an isolated synthetic response as well as the mock.
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body || '{}'));
    if (body.operation === 'astro.chart') return { ok: true, json: async () => ({ response: { ResultCode: 0,
      Result: { chart: { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267 }] } } } }) };
    const result = body.kind === 'taiyi' ? { ...taiyiFixture.cases[0].result,
      dateStr: '2001-02-03', timeStr: '04:05:06', clockTime: '2001-02-03 04:05:06', calculationTime: '2001-02-03 04:05:06' }
      : body.kind === 'liureng-gods' ? { liureng: calendar }
      : body.kind === 'shenyishu' ? shenyishu
      : body.kind === 'jingjue' ? jingjue
      : body.kind === 'taixuan' ? taixuan
      : body.kind === 'wuzhao' ? wuzhao
      : null;
    if (!result) throw Error('unexpected synthetic request');
    return { ok: true, json: async () => ({ result }) };
  }));
  seed.mockImplementation(async ({ year, zone }: { year: number; zone: string }) => buildLocalJieqiYearSeed(year, zone));
  calculate.mockImplementation(async ({ kind }: any) => kind === 'astrology'
    ? { result: { chart: { isDiurnal: true, objects: [{ id: 'Sun', sign: 'Sagittarius', lon: 267 }] } } }
    : kind === 'taiyi' ? { result: { ...taiyiFixture.cases[0].result, dateStr: '2001-02-03', timeStr: '04:05:06',
      clockTime: '2001-02-03 04:05:06', calculationTime: '2001-02-03 04:05:06' } }
    : kind === 'shenyishu' ? { result: shenyishu }
    : kind === 'jingjue' ? { result: jingjue }
    : kind === 'taixuan' ? { result: taixuan }
    : kind === 'wuzhao' ? { result: wuzhao }
    : { result: { liureng: calendar } });
});
afterEach(() => vi.unstubAllGlobals());

async function openMountPreview() {
  fireEvent.click(screen.getByRole('button', { name: /^挂载设置(?: \(\d+\))?$/ }));
  const sheet = await screen.findByRole('dialog', { name: '挂载设置' });
  return within(sheet).getByRole('region', { name: '本轮挂载上下文预览' });
}

async function selectSheetTechniques(names: string[]) {
  const sheet = screen.getByRole('dialog', { name: '挂载设置' });
  const menu = within(sheet).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(menu);
  fireEvent.click(menu);
  for (const name of names) fireEvent.click(await screen.findByRole('option', { name }));
  fireEvent.keyDown(menu, { key: 'Escape' });
}


it('AI 页面选择起课时间后同时挂载六壬、金口诀、奇门与太乙，并在挂载设置展示各项当前上下文', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('[三传]'));
  await selectSheetTechniques(['奇门遁甲', '太乙', '金口诀']);
  await waitFor(() => expect(preview).toHaveTextContent('[九宫方盘]'));
  await waitFor(() => expect(preview).toHaveTextContent('[太乙盘]'));
  await waitFor(() => expect(preview).toHaveTextContent('[金口诀四位]'));
  expect(preview).toHaveTextContent('[三传]');
  expect(preview).toHaveTextContent('2001-02-03');
});

it('添加较慢的技法时，已完成的事盘上下文保持可见', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('[三传]'));
  const previousCalculate = calculate.getMockImplementation()!;
  const previousFetch = globalThis.fetch;
  let releaseRequests!: () => void;
  const blocked = new Promise<void>(resolve => { releaseRequests = resolve; });
  const requests = vi.fn();
  calculate.mockImplementation(async (...args: any[]) => {
    requests(args[0]?.kind);
    await blocked;
    return previousCalculate(...args);
  });
  vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
    requests(JSON.parse(String(args[1]?.body || '{}')).kind);
    await blocked;
    return previousFetch(...args);
  });
  try {
    await selectSheetTechniques(['奇门遁甲']);
    await waitFor(() => expect(requests).toHaveBeenCalledWith('liureng-gods'));
    expect(preview).toHaveTextContent('[三传]');
    expect(preview).not.toHaveTextContent('[九宫方盘]');
  } finally {
    releaseRequests();
  }
  await waitFor(() => expect(preview).toHaveTextContent('[九宫方盘]'));
  expect(preview).toHaveTextContent('[三传]');
});

it('即时六爻随全局日界变化重算，并更新同一页面的挂载预览', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2026-11-06' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '23:05:00' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '120e00' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '30n00' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '六爻' }));
  fireEvent.click(screen.getByRole('option', { name: '飞宫小奇门' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('干支：年丙午 月戊戌 日乙酉 时丙子'));
  await waitFor(() => expect(preview).toHaveTextContent('主(日干乙)'));
  act(() => { writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' }); });
  await waitFor(() => expect(preview).toHaveTextContent('干支：年丙午 月戊戌 日甲申 时甲子'));
  await waitFor(() => expect(preview).toHaveTextContent('主(日干甲)'));
  expect(preview).not.toHaveTextContent('干支：年丙午 月戊戌 日乙酉 时丙子');
  expect(preview).not.toHaveTextContent('主(日干乙)');
});

it('即时小六壬和小成图可从菜单挂载，修改时间后预览切换为新盘', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2026-02-17' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '11:00:00' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '120e00' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '30n00' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '小六壬' }));
  fireEvent.click(screen.getByRole('option', { name: '小成图' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  let preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('三数:1、1、6'));
  await waitFor(() => expect(preview).toHaveTextContent('下卦:15 配数'));
  fireEvent.click(within(screen.getByRole('dialog', { name: '挂载设置' })).getByRole('button', { name: '完成' }));
  fireEvent.click(within(bar).getByRole('button', { name: '编辑时间' }));
  const nextForm = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(nextForm).getByLabelText('时间'), { target: { value: '13:00:00' } });
  fireEvent.click(within(nextForm).getByRole('button', { name: '挂载此时间' }));
  preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('三数:1、1、7'));
  await waitFor(() => expect(preview).toHaveTextContent('下卦:16 配数'));
  expect(preview).not.toHaveTextContent('下卦:15 配数');
});

it('即时黄历和通书可从菜单挂载，通书设置变动时更新当前预览', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2026-11-06' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '23:05:00' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '120e00' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '30n00' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '老黄历日课' }));
  fireEvent.click(screen.getByRole('option', { name: '通书择日' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('[今日宜忌]'));
  await waitFor(() => expect(preview).toHaveTextContent('流派：董公'));
  act(() => { saveTongshuSettings({ ...loadTongshuSettings(), school: 'qimen' }); });
  await waitFor(() => expect(preview).toHaveTextContent('流派：奇门'));
  expect(preview).not.toHaveTextContent('流派：董公');
  expect(preview).toHaveTextContent('[今日宜忌]');
});

it('即时三式合一展示同课三盘，并在日界不支持时清除旧盘', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '三式合一' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('[大六壬]'));
  expect(preview).toHaveTextContent('[奇门九宫方盘]');
  expect(preview).toHaveTextContent('[太乙]');
  act(() => { writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' }); });
  await waitFor(() => expect(preview).toHaveTextContent('三式即时起课暂不支持当前日界或晚子时设置'));
  expect(preview).not.toHaveTextContent('[奇门九宫方盘]');
});

it('即时神易数可从菜单挂载，并随日界设置重算', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '神易数' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('[干支与五行]'));
  expect(preview).toHaveTextContent('总数：267');
  act(() => { writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' }); });
  await waitFor(() => expect(preview).toHaveTextContent('24 时换日、晚子时当日干'));
  expect(preview).toHaveTextContent('总数：267');
});

it('即时荆诀与太玄可从菜单挂载，太玄随日界设置重算', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '荆诀' }));
  fireEvent.click(screen.getByRole('option', { name: '太玄筮法' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('干卦：寅'));
  await waitFor(() => expect(preview).toHaveTextContent('[玄首]'));
  expect(preview).not.toHaveTextContent('[太玄经全文]');
  act(() => { writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' }); });
  await waitFor(() => expect(preview).toHaveTextContent('24 时换日、晚子时当日干'));
  expect(preview).toHaveTextContent('干卦：寅');
  expect(preview).toHaveTextContent('[玄首]');
});

it('即时五兆从菜单显示六位，并随日界设置重算', async () => {
  render(<AIPanel />);
  fireEvent.click(screen.getByRole('button', { name: '起课时间' }));
  const form = screen.getByRole('region', { name: '起课时间' });
  fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
  fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
  fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
  fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
  fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
  const bar = screen.getByRole('region', { name: '案例与技法选择' });
  const techniqueMenu = within(bar).getByLabelText('选择事盘技法');
  fireEvent.mouseDown(techniqueMenu);
  fireEvent.click(techniqueMenu);
  fireEvent.click(await screen.findByRole('option', { name: '五兆' }));
  fireEvent.keyDown(techniqueMenu, { key: 'Escape' });
  const preview = await openMountPreview();
  await waitFor(() => expect(preview).toHaveTextContent('[水乡]'));
  expect(preview).toHaveTextContent('起盘方式：干支起盘');
  act(() => { writeGlobalSettings({ dayBoundary: 'after24', lateZiHourMode: 'today' }); });
  await waitFor(() => expect(preview).toHaveTextContent('24 时换日、晚子时随日柱'));
  expect(preview).toHaveTextContent('[水乡]');
});
