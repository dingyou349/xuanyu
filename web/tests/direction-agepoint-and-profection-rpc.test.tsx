import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { agepointV313 as oracle } from './fixtures/v313-fixtures';
import { chooseOpenValue, chooseSelectValue, openSelect } from './helpers/select';
import { setTimedYear, selectProfectionGrain } from './helpers/timedPredictive';
import { AstroAgePointOriginalPanel } from '../src/direction/AstroAgePointOriginalPanel';
import { AstroProfectionOriginalPanel } from '../src/direction/AstroProfectionOriginalPanel';
import { TechniqueVisibility } from '../src/pages/technique/TechniqueVisibility';
import { buildAgePointSnapshotText } from '../src/ai/original/predictive/agePointSnapshot';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot, resolveTechniqueSnapshotForChart, setDirectionSnapshotSource } from '../src/ai/techniqueSnapshots';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));

const stubMobile = (withTablet = false) => vi.stubGlobal('matchMedia', (query: string) => ({
  media: query, matches: query === '(max-width: 767px)' || (withTablet && query === '(max-width: 1023px)'),
  addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
}));
const profChart: any = {
  kind: 'astrology',
  params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 1, zodiacal: 0 },
  result: { chart: { isDiurnal: true, objects: [{ id: 'Sun', lon: 280 }, { id: 'Moon', lon: 320 }, { id: 'Asc', lon: 15 }, { id: 'MC', lon: 290 }, { id: 'Pars Fortuna', lon: 80 }], houses: [] } },
};

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots(); rpc.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); __resetTechniqueSnapshots(); });

describe('年龄推进点移动端抽屉', () => {
  const objects = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'North Node', 'Pars Fortuna', 'Asc', 'MC', 'Desc', 'IC'].map((id, i) => ({ id, lon: 10 + i }));
  const chart = { params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, result: { chart: { objects } } };
  beforeEach(() => {
    stubMobile(true);
    rpc.mockImplementation(async (_endpoint, payload) => ({
      asc: 22, kochCusps: [], maxAge: 72, settings: payload.params, crossings: [],
      points: [
        { age: 0, date: '1990-01-01', apLon: 22, sign: 'Aries', signlon: 22, house: 1, cuspCrossing: true, aspects: [] },
        { age: 26, date: '2016-01-01', apLon: 145, sign: 'Leo', signlon: payload.params.apMethod === 'equal5' ? 25 : 15, house: 5, cuspCrossing: false, aspects: [{ aspectTo: 'Sun', aspect: 90, aspectAge: 26.4 }] },
        { age: 27, date: '2017-01-01', apLon: 150, sign: 'Virgo', signlon: 0, house: 5, cuspCrossing: false, aspects: [] },
      ],
    }));
  });

  it('手机首屏按目标年龄展示数据，可切换年龄、逐年选择和修改推进方式', async () => {
    const view = render(<TechniqueVisibility.Provider value><AstroAgePointOriginalPanel chart={chart} /></TechniqueVisibility.Provider>);
    let selected = await screen.findByRole('region', { name: '年龄推进点当前结果' });
    expect(within(selected).getByText('2016-01-01')).toBeVisible();
    expect(within(selected).getByText(/26.4岁/)).toBeVisible();
    expect(screen.queryByRole('combobox', { name: '年龄推进点推进方式' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '下一岁' }));
    expect(within(selected).getByText('2017-01-01')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '年龄推进点逐年表' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: '年龄推进点逐年表' })).getByRole('button', { name: /选择 0 岁/ }));
    expect(screen.queryByRole('dialog', { name: '年龄推进点逐年表' })).toBeNull();
    selected = screen.getByRole('region', { name: '年龄推进点当前结果' });
    expect(within(selected).getByText('1990-01-01')).toBeVisible();
    fireEvent.change(screen.getByLabelText('Huber 目标年龄'), { target: { value: '26' } });
    fireEvent.click(screen.getByRole('button', { name: '年龄推进点参数' }));
    const settings = screen.getByRole('dialog', { name: '年龄推进点参数' });
    chooseSelectValue('年龄推进点推进方式', 'equal5');
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    await waitFor(() => expect(screen.getByRole('region', { name: '年龄推进点当前结果' })).toHaveTextContent('25°'));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('astro_predictive_native', expect.objectContaining({ params: expect.objectContaining({ apMethod: 'equal5' }) })));
    view.rerender(<TechniqueVisibility.Provider value={false}><AstroAgePointOriginalPanel chart={chart} /></TechniqueVisibility.Provider>);
    expect(screen.queryByRole('button', { name: '年龄推进点逐年表' })).toBeNull();
  });

  it('缺少本命数据时不显示虚构年龄点', () => {
    render(<AstroAgePointOriginalPanel />);
    expect(screen.getByRole('status')).toHaveTextContent(/出生|本命/);
    expect(screen.queryByRole('region', { name: '年龄推进点当前结果' })).toBeNull();
  });

  it('首次计算年龄推进点时显示骨架，完成后展示结果', async () => {
    let finish!: (value: unknown) => void;
    rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<AstroAgePointOriginalPanel chart={chart} />);
    expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算年龄推进点');
    expect(screen.queryByRole('region', { name: '年龄推进点当前结果' })).toBeNull();
    await act(async () => finish({ asc: 22, settings: {}, crossings: [], points: [{ age: 26, date: '2016-01-01', apLon: 145, sign: 'Leo', signlon: 15, house: 5, cuspCrossing: false, aspects: [] }] }));
    expect(await screen.findByRole('region', { name: '年龄推进点当前结果' })).toBeVisible();
    expect(screen.queryByTestId('technique-skeleton')).toBeNull();
  });
});

describe('年龄推进点 3.13', () => {
  const sample = oracle.cases[0];
  const split = sample.chart.chart.objects;
  const chart = {
    params: sample.chart.params,
    result: { chart: { objects: split.filter(x => !['Asc', 'MC', 'Desc', 'IC'].includes(x.id)), angles: split.filter(x => ['Asc', 'MC', 'Desc', 'IC'].includes(x.id)) } },
  };
  beforeEach(() => {
    rpc.mockImplementation(async (_endpoint, payload) => ({
      ...sample.agepoint,
      settings: { apMethod: payload.params.apMethod, apEvents: payload.params.apEvents, apYear: payload.params.apYear, apMaxAge: payload.params.apMaxAge },
    }));
  });

  it('完整快照等于安装版源码在各口径和历史日期下的输出', () => {
    for (const c of oracle.cases) {
      vi.useFakeTimers(); vi.setSystemTime(new Date(c.frozenNow));
      expect(buildAgePointSnapshotText(c.chart, c.agepoint, c.opts), c.profile).toBe(c.expected);
      vi.useRealTimers();
    }
  });

  it('四项设置请求、显示相位与日期、持久化并进入 AI 快照', async () => {
    const view = render(<AstroAgePointOriginalPanel chart={chart} />);
    await screen.findByRole('table');
    for (const [label, expected, value] of [
      ['年龄推进点推进方式', ['koch', 'equal5'], 'equal5'],
      ['年龄推进点事件', ['full', 'conj'], 'conj'],
      ['年龄推进点年长', ['tropical', 'sidereal'], 'sidereal'],
      ['年龄推进点年限', ['72', '100', '120', '144'], '120'],
    ] as const) {
      openSelect(label);
      expect(screen.getAllByRole('option').map(o => o.getAttribute('data-value'))).toEqual(expected);
      chooseOpenValue(value);
      await waitFor(() => expect(screen.getByRole('combobox', { name: label })).toHaveAttribute('data-value', value));
    }
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({
      params: expect.objectContaining({ apMethod: 'equal5', apEvents: 'conj', apYear: 'sidereal', apMaxAge: 120, natalObjects: expect.arrayContaining([{ id: 'Asc', lon: expect.any(Number) }, { id: 'IC', lon: expect.any(Number) }]) }),
    })));
    expect(screen.getByRole('columnheader', { name: '日期' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: '事件（穿越岁数）' })).toBeInTheDocument();
    expect(screen.getByText(/关键岁数（合 \/ 冲/)).toBeInTheDocument();
    await waitFor(() => expect(loadTechniqueSnapshot('agepoint')?.content).toContain('推进方式=等速'));
    expect(resolveTechniqueSnapshotForChart('agepoint', chart)?.content).toContain('推进方式=等速');
    expect(resolveTechniqueSnapshotForChart('agepoint', { ...chart, params: { ...chart.params, lon: '121e00' } })).toBeNull();
    expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({ apMethod: 'equal5', apEvents: 'conj', apYear: 'sidereal', apMaxAge: 120 });
    view.unmount(); render(<AstroAgePointOriginalPanel chart={chart} />);
    expect(screen.getByRole('combobox', { name: '年龄推进点推进方式' })).toHaveAttribute('data-value', 'equal5');
    expect(screen.getByRole('combobox', { name: '年龄推进点年限' })).toHaveAttribute('data-value', '120');
  });

  it('刷新事件返回未裁剪的原始快照，存储仍保留规范化文本', async () => {
    render(<AstroAgePointOriginalPanel chart={chart} />);
    await screen.findByRole('table');
    await waitFor(() => expect(loadTechniqueSnapshot('agepoint')?.content).toBeTruthy());
    const detail = { module: 'agepoint', snapshotText: '' };
    window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail }));
    expect(detail.snapshotText.endsWith('\n')).toBe(true);
    expect(loadTechniqueSnapshot('agepoint')?.content).toBe(detail.snapshotText.trim());
  });

  it('来源门禁改变后刷新不返回旧年龄点快照', async () => {
    const old = { ...chart, calculationId: 'old' }, next = { ...chart, calculationId: 'next' };
    setDirectionSnapshotSource(old);
    render(<AstroAgePointOriginalPanel chart={old} />);
    await screen.findByRole('table');
    await waitFor(() => expect(resolveTechniqueSnapshotForChart('agepoint', old)).not.toBeNull());
    const detail = { module: 'agepoint', snapshotText: '' };
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    expect(detail.snapshotText.trim()).toBe(loadTechniqueSnapshot('agepoint')?.content);
    expect(detail.snapshotText).not.toBe('');
    act(() => setDirectionSnapshotSource(next));
    detail.snapshotText = '';
    act(() => window.dispatchEvent(new CustomEvent('xuanyu:refresh-module-snapshot', { detail })));
    expect(detail.snapshotText).toBe('');
  });

  it('在窄屏可完整显示较长的推进方式，并随选择切换', async () => {
    const view = render(<AstroAgePointOriginalPanel chart={chart} />);
    await screen.findByRole('table');
    const description = () => view.container.querySelector('.direction-agepoint-choice-description');
    expect(description()).toHaveTextContent('Koch 宫（每宫 6 年，宫内匀速）');
    chooseSelectValue('年龄推进点推进方式', 'equal5');
    expect(description()).toBeNull();
    chooseSelectValue('年龄推进点推进方式', 'koch');
    expect(description()).toHaveTextContent('Koch 宫（每宫 6 年，宫内匀速）');
  });

  it('新请求先返回时，旧请求不会覆盖结果或 AI 快照', async () => {
    const pending: Array<(value: any) => void> = [];
    rpc.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
    render(<AstroAgePointOriginalPanel chart={chart} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    chooseSelectValue('年龄推进点推进方式', 'equal5');
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1]({ ...sample.agepoint, settings: { ...sample.opts, apMethod: 'equal5' } });
    await screen.findByRole('table');
    await waitFor(() => expect(loadTechniqueSnapshot('agepoint')?.content).toContain('推进方式=等速'));
    pending[0](sample.agepoint);
    await waitFor(() => expect(loadTechniqueSnapshot('agepoint')?.content).toContain('推进方式=等速'));
  });
});

describe('小限 AI 快照与竞态保护', () => {
  const result = (lon: number) => ({ date: '2026-10-30 12:00', chart: { objects: [{ id: 'Sun', lon }], aspects: [] }, lots: [] });

  it('实际小限快照覆盖全部粒度和起点，并绑定本命来源', async () => {
    rpc.mockResolvedValue(result(305));
    render(<AstroProfectionOriginalPanel chart={profChart} />);
    await screen.findByRole('img', { name: /小限双盘/ });
    for (const [grain, grainLabel] of [['y', '年'], ['m', '月'], ['d', '日']]) {
      for (const [start, startLabel] of [['asc', '上升'], ['sect', '区分光'], ['fortune', '福点'], ['moon', '月亮'], ['mc', '天顶']]) {
        selectProfectionGrain(grain);
        chooseSelectValue('小限起算点', start);
        await waitFor(() => {
          const snapshot = resolveTechniqueSnapshot('profection');
          expect(snapshot?.meta).toMatchObject({ grain, start, sourceSignature: sourceSignature(profChart) });
          expect(snapshot?.content).toContain(`${grainLabel}小限（自${startLabel}）`);
        });
      }
    }
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('目标变动时阻止旧快照挂载；失败保留原记录，重试成功才恢复', async () => {
    let fail!: (error: Error) => void;
    rpc.mockResolvedValueOnce(result(305)).mockImplementationOnce(() => new Promise((_r, reject) => { fail = reject; })).mockResolvedValueOnce(result(306));
    render(<AstroProfectionOriginalPanel chart={profChart} />);
    await screen.findByRole('img', { name: /小限双盘/ });
    await waitFor(() => expect(resolveTechniqueSnapshot('profection')).not.toBeNull());
    const previous = loadTechniqueSnapshot('profection')?.content;
    setTimedYear('小限', 2027);
    await waitFor(() => expect(fail).toBeTypeOf('function'));
    expect(resolveTechniqueSnapshot('profection')).toBeNull();
    expect(loadTechniqueSnapshot('profection')?.content).toBe(previous);
    await act(async () => fail(new Error('小限服务失败')));
    expect(await screen.findByText(/小限服务失败/)).toBeTruthy();
    expect(resolveTechniqueSnapshot('profection')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '确定' }));
    await waitFor(() => expect(resolveTechniqueSnapshot('profection')?.meta).toMatchObject({ target: expect.stringMatching(/^2027-/), sourceSignature: sourceSignature(profChart) }));
  });

  it('换命盘时旧请求迟到不能覆盖新结果；未重排的出生资料也不能使用快照', async () => {
    let finishOld!: (value: any) => void;
    rpc.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockResolvedValueOnce(result(306));
    const view = render(<AstroProfectionOriginalPanel chart={profChart} />);
    await waitFor(() => expect(finishOld).toBeTypeOf('function'));
    const other = { ...profChart, params: { ...profChart.params, lon: '121e00' } };
    view.rerender(<AstroProfectionOriginalPanel chart={other} />);
    await waitFor(() => expect(resolveTechniqueSnapshot('profection')?.meta?.sourceSignature).toBe(sourceSignature(other)));
    const fresh = resolveTechniqueSnapshot('profection')?.content;
    await act(async () => finishOld(result(305)));
    expect(resolveTechniqueSnapshot('profection')?.content).toBe(fresh);
    view.rerender(<AstroProfectionOriginalPanel chart={other} chartParams={{ ...other.params, date: '1991/01/01' }} />);
    await waitFor(() => expect(resolveTechniqueSnapshot('profection')).toBeNull());
    expect(screen.queryByRole('img', { name: /小限双盘/ })).toBeNull();
  });
});

describe('小限移动端抽屉', () => {
  beforeEach(() => {
    stubMobile(false);
    rpc.mockResolvedValue({
      date: '2026-01-01 12:00:00',
      chart: { objects: [{ id: 'Sun', lon: 305 }], aspects: [{ directId: 'Sun', objects: [{ natalId: 'Moon', aspect: 90, delta: 0.125 }] }] },
      lots: [],
    });
  });

  it('手机先显示小限双盘，参数与判读保持选择并使用真实相位', async () => {
    render(<AstroProfectionOriginalPanel chart={profChart} />);
    expect(await screen.findByRole('img', { name: /小限双盘/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: '小限法参数' }));
    const settings = screen.getByRole('dialog', { name: '小限法参数' });
    chooseSelectValue('小限相位容许度', '2.5');
    await waitFor(() => expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({ method: 'profection', params: expect.objectContaining({ asporb: 2.5 }) })));
    fireEvent.click(within(settings).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '小限法判读' }));
    const details = screen.getByRole('dialog', { name: '小限法判读' });
    fireEvent.click(within(details).getByRole('tab', { name: '月' }));
    chooseSelectValue('小限起算点', 'moon');
    expect(within(details).getByRole('tabpanel', { name: /小限摘要/ })).toHaveTextContent('当前月小限（自月亮）');
    expect(within(details).getByRole('table', { name: '小限对本命相位' })).toHaveTextContent('0.125');
    fireEvent.click(within(details).getByRole('button', { name: '关闭' }));
    fireEvent.click(screen.getByRole('button', { name: '小限法判读' }));
    expect(screen.getByRole('tab', { name: '月' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox', { name: '小限起算点' })).toHaveAttribute('data-value', 'moon');
  });
});

describe('小限骨架加载与失败重试', () => {
  it('初次请求进行时显示骨架，结果返回后显示小限盘', async () => {
    let finish!: (value: unknown) => void;
    rpc.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    render(<AstroProfectionOriginalPanel chart={profChart} />);
    expect(screen.getByTestId('technique-skeleton')).toHaveTextContent('正在计算小限盘');
    expect(screen.queryByRole('img', { name: /小限双盘/ })).not.toBeInTheDocument();
    await act(async () => finish({ chart: { objects: [{ id: 'Sun', lon: 305 }], aspects: [] }, lots: [] }));
    expect(await screen.findByRole('img', { name: /小限双盘/ })).toBeVisible();
    expect(screen.queryByTestId('technique-skeleton')).not.toBeInTheDocument();
  });

  it('初次请求失败后移除骨架并显示错误和重试入口', async () => {
    rpc.mockRejectedValue(new Error('网络中断'));
    render(<AstroProfectionOriginalPanel chart={profChart} />);
    expect(screen.getByTestId('technique-skeleton')).toBeVisible();
    expect(await screen.findByText(/网络中断/)).toBeVisible();
    expect(screen.queryByTestId('technique-skeleton')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '确定' })).toBeVisible();
  });
});
