import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TestDirectionBoard } from './support/directionRadixFixture';
import { NativeDirectionBoard } from './support/nativeDirectionHarness';
import { AstroExtraReturnsOriginalPanel, AstroPrenatalSyzygyOriginalPanel } from '../src/direction/AstroPredictiveOriginalPanels';
import { PrimaryDirChartPanel } from '../src/direction/AstroPrimarySkyOriginalPanels';
import { calculateChartNative, invokeUniversalBackendRpc } from '../src/platform/tauriBridge';
import { DEFAULT_PROFILES, type UserProfile } from '../src/profile/profileManager';
import { __resetClassicalGlobalsCacheForTest, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { natalChatObjFrom } from '../src/ai/original/predictive/panelAdapters';
import { buildPredictiveBirthHeaderLines } from '../src/ai/original/astro/astroAiSnapshot';
import { openSelect } from './helpers/select';

const bridge = vi.hoisted(() => ({ tauri: true }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: () => bridge.tauri,
  invokeUniversalBackendRpc: vi.fn(async () => ({})),
  calculateChartNative: vi.fn(),
}));

beforeEach(() => {
  localStorage.clear();
  __resetClassicalGlobalsCacheForTest();
  bridge.tauri = false;
  vi.mocked(invokeUniversalBackendRpc).mockReset().mockResolvedValue({});
  vi.mocked(calculateChartNative).mockReset();
});
afterEach(() => {
  cleanup();
  localStorage.clear();
  __resetClassicalGlobalsCacheForTest();
  vi.clearAllMocks();
});

describe('Windows 占星星运：全部推运不可使用假出生地与空壳本命', () => {
  const good = {
    kind: 'astrology',
    params: { date: '2000/01/01', time: '00:00:00', zone: '+00:00', lat: 0, lon: 0, hsys: 24, zodiacal: 1, siderealAyanamsa: 'true_citra' },
    result: { chart: { objects: [{ id: 'Sun', lon: 0 }, { id: 'Moon', lon: 90 }] } },
  };
  const deficient = { ...good, params: { date: '2000/01/01', time: '00:00:00', zone: '+08:00' } };
  beforeEach(() => { bridge.tauri = true; });

  it('产前朔望、行星回归和主限天球缺原生经纬度时均拒绝虚假后端推运', () => {
    render(<>
      <AstroPrenatalSyzygyOriginalPanel chart={deficient} chartParams={{ date: '2000/01/01', time: '00:00:00', zone: '+08:00', lat: '0n00', lon: '0e00' }} />
      <AstroExtraReturnsOriginalPanel chart={deficient} />
      <PrimaryDirChartPanel chart={deficient} />
    </>);
    expect(screen.getAllByRole('status').length).toBeGreaterThanOrEqual(3);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it('无真实出生时区且查询覆盖UTC0，也不能从默认值获得原生结果', () => {
    const unzoned = { ...good, params: { date: '2000/01/01', time: '00:00:00', lat: 0, lon: 0 } };
    render(<>
      <AstroPrenatalSyzygyOriginalPanel chart={unzoned} chartParams={{ zone: '+00:00' }} />
      <PrimaryDirChartPanel chart={unzoned} />
    </>);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it.each([['Tropical', '0'], ['Sidereal', '1']])('编辑文字黄道模式 %s 的命盘时保留实际选项', (name, code) => {
    const chart = { ...good, params: { ...good.params, zodiacal: name }, result: { ...good.result, params: { zodiacal: name } } };
    render(<TestDirectionBoard chart={chart} />);
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    fireEvent.click(screen.getByRole('button', { name: '设定本命基准' }));
    expect(screen.getByRole('combobox', { name: '星运黄道模式' })).toHaveAttribute('data-value', code);
    if (code === '1') expect(screen.getByRole('combobox', { name: '星运岁差制' })).toHaveAttribute('data-value', 'true_citra');
  });

  it('星运本命编辑继承全25分宫制与恒星岁差；切换真实本命清除前一盘参数', async () => {
    const { rerender } = render(<TestDirectionBoard chart={good} />);
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    fireEvent.click(screen.getByRole('button', { name: /设定本命基准/ }));
    const house = openSelect('星运分宫制');
    expect(screen.getAllByRole('option')).toHaveLength(25);
    expect(house).toHaveAttribute('data-value', '24');
    fireEvent.keyDown(house, { key: 'Escape' });
    expect(screen.getByRole('combobox', { name: '星运黄道模式' })).toHaveAttribute('data-value', '1');
    expect(screen.getByRole('combobox', { name: '星运岁差制' })).toHaveAttribute('data-value', 'true_citra');
    fireEvent.click(screen.getByRole('button', { name: '重排并保存基准盘' }));
    rerender(<TestDirectionBoard chart={{ ...good, params: { date: '1999/08/19', time: '12:31:00', zone: '-07:00', lat: '34n03', lon: '118w15', hsys: 3, zodiacal: 0 } }} />);
    await waitFor(() => expect(screen.queryByLabelText('星运黄道模式')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    fireEvent.click(screen.getByRole('button', { name: /设定本命基准/ }));
    expect((document.querySelector('.pd-modal-dialog input[type=date]') as HTMLInputElement).value).toBe('1999-08-19');
    expect(screen.getByDisplayValue('-07:00')).toBeTruthy();
    expect(screen.getByRole('combobox', { name: '星运黄道模式' })).toHaveAttribute('data-value', '0');
  });
});

describe('星运基准盘上层交接', () => {
  it('把已确认的星运基准盘交给上层，换档案时先清空再交付新盘', async () => {
    const pending = new Map<string, (value: any) => void>();
    vi.mocked(calculateChartNative).mockImplementation((body: any) => new Promise(resolve => pending.set(body.name, resolve)));
    const first = DEFAULT_PROFILES[0], second = DEFAULT_PROFILES[1], notify = vi.fn();
    const result = (profile: UserProfile, lon: number) => ({
      kind: 'astrology', name: profile.name,
      params: { date: profile.date, time: profile.time, zone: profile.zone, lat: profile.latitude, lon: profile.longitude },
      result: { chart: { objects: [{ id: 'Sun', lon }] } },
    });
    const props = (profile: UserProfile) => ({ chart: null, activeProfile: profile, onEffectiveChartChange: notify } as any);
    const view = render(<NativeDirectionBoard {...props(first)} />);
    await waitFor(() => expect(pending.has(first.name)).toBe(true));
    expect(notify).toHaveBeenLastCalledWith(null);
    const firstChart = result(first, 100);
    await act(async () => pending.get(first.name)!(firstChart));
    await waitFor(() => expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({ ...firstChart, calculationId: expect.any(String) })));
    view.rerender(<NativeDirectionBoard {...props(second)} />);
    expect(notify).toHaveBeenLastCalledWith(null);
    await waitFor(() => expect(pending.has(second.name)).toBe(true));
    const secondChart = result(second, 200);
    await act(async () => pending.get(second.name)!(secondChart));
    await waitFor(() => expect(notify).toHaveBeenLastCalledWith(expect.objectContaining({ ...secondChart, calculationId: expect.any(String) })));
  });
});

describe('星运自动本命使用全局古典设置', () => {
  const row = [['jupiter', 6], ['venus', 6], ['mercury', 6], ['mars', 6], ['saturn', 6]];
  const day = Array.from({ length: 12 }, () => row.map(cell => [...cell]));
  const night = Array.from({ length: 12 }, () => [...row].reverse().map(cell => [...cell]));
  beforeEach(() => {
    vi.mocked(calculateChartNative).mockImplementation(async (body: any) => ({
      kind: 'astrology', name: body.name, params: body.params,
      result: { params: { birth: `${String(body.params.date).replace(/\//g, '-')} ${body.params.time}` }, chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [] } },
    }));
  });

  it('新档案基准盘和下游本命继承非默认值', async () => {
    setClassicalChartGlobal('termsVariant', 1); setClassicalChartGlobal('triplicity', 'Ptolemaic');
    setClassicalChartGlobal('antisciaOrb', 3); setClassicalChartGlobal('fixedStarOrb', 5); setClassicalChartGlobal('fixedStarOrbMode', 'byMagnitude');
    const onChart = vi.fn();
    render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} onEffectiveChartChange={onChart} />);
    const expected = { termsVariant: 1, triplicity: 'Ptolemaic', antisciaOrb: 3, starOrb: 5, starOrbMode: 'byMagnitude' };
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      fullAstrology: true, params: expect.objectContaining({ ...expected, options: expect.objectContaining(expected) }),
    })));
    await waitFor(() => expect(onChart).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining(expected) })));
  });

  it.each([['-0300-07-05', '-300-07-05'], ['0001-01-05', '1-01-05'], ['1990-05-18', '1990-05-18']])(
    '自动创建 %s 本命时，快照出生时间使用参考端年份 %s', async (date, referenceDate) => {
      const onChart = vi.fn();
      render(<NativeDirectionBoard chart={null} activeProfile={{ ...DEFAULT_PROFILES[0], date, time: '12:00:00' }} onEffectiveChartChange={onChart} />);
      await waitFor(() => expect(onChart.mock.calls.some(([chart]) => chart?.result?.chart?.objects?.length)).toBe(true));
      const chart = onChart.mock.calls.find(([value]) => value?.result?.chart?.objects?.length)?.[0];
      expect(buildPredictiveBirthHeaderLines(natalChatObjFrom(chart))).toContain(`出生时间：${referenceDate} 12:00:00`);
      expect(chart.params.date).toBe(referenceDate);
    },
  );

  it('新盘使用已保存的自定义昼夜界表，缺表时回退默认界系', async () => {
    setClassicalChartGlobal('termsVariant', 4);
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify({ day, night }));
    const view = render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      params: expect.objectContaining({ termsVariant: 4, customTermsDay: day, customTermsNight: night }),
    })));
    view.unmount(); vi.mocked(calculateChartNative).mockClear();
    localStorage.removeItem('horosa.astro.customTerms.v1');
    render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    const params = vi.mocked(calculateChartNative).mock.calls[0][0].params as Record<string, unknown>;
    expect(params.termsVariant).toBeUndefined();
    expect(params.customTermsDay).toBeUndefined();
  });

  it('夜表无效时沿用有效昼表，昼表含无效星体时回退默认', async () => {
    setClassicalChartGlobal('termsVariant', 4);
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify({ day, night: [['invalid']] }));
    const view = render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    const first = vi.mocked(calculateChartNative).mock.calls[0][0].params as Record<string, unknown>;
    expect(first.termsVariant).toBe(4);
    expect(first.customTermsDay).toEqual(day);
    expect(first.customTermsNight).toBeUndefined();
    view.unmount(); vi.mocked(calculateChartNative).mockClear();
    const badDay = day.map(r => r.map(cell => [...cell])); badDay[0][0][0] = 'sun';
    localStorage.setItem('horosa.astro.customTerms.v1', JSON.stringify({ day: badDay, night }));
    render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    expect((vi.mocked(calculateChartNative).mock.calls[0][0].params as Record<string, unknown>).termsVariant).toBeUndefined();
  });

  it('已验证本命盘的设置优先，并用这些设置重新排盘', async () => {
    setClassicalChartGlobal('termsVariant', 1);
    const profile = DEFAULT_PROFILES[0];
    const saved = { kind: 'astrology', params: { date: profile.date, time: profile.time, zone: profile.zone, lat: profile.latitude, lon: profile.longitude, gender: profile.gender, termsVariant: 3 }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } };
    const onChart = vi.fn();
    render(<NativeDirectionBoard chart={saved} activeProfile={profile} onEffectiveChartChange={onChart} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ fullAstrology: true, params: expect.objectContaining({ termsVariant: 3 }) })));
    await waitFor(() => expect(onChart).toHaveBeenCalledWith(expect.objectContaining({ calculationId: expect.any(String), params: expect.objectContaining({ termsVariant: 3 }) })));
  });

  it('默认全局设置不在请求里附加非默认古典参数', async () => {
    render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    const params = vi.mocked(calculateChartNative).mock.calls[0][0].params as Record<string, unknown>;
    for (const key of ['termsVariant', 'customTermsDay', 'customTermsNight', 'triplicity', 'antisciaOrb', 'starOrb', 'starOrbMode']) {
      expect(params[key]).toBeUndefined();
      expect((params.options as Record<string, unknown> | undefined)?.[key]).toBeUndefined();
    }
  });

  it.each([
    ['损坏的 JSON', '{'],
    ['缺少昼表', JSON.stringify({ night })],
    ['界宽不为正', JSON.stringify({ day: day.map((r, i) => (i === 0 ? [['jupiter', 0], ['venus', 12], ...r.slice(2)] : r)), night })],
    ['每宫界宽不合计 30', JSON.stringify({ day: day.map((r, i) => (i === 0 ? [['jupiter', 7], ...r.slice(1)] : r)), night })],
  ])('%s 时不发送自定义界系', async (_name, raw) => {
    setClassicalChartGlobal('termsVariant', 4);
    localStorage.setItem('horosa.astro.customTerms.v1', raw);
    render(<NativeDirectionBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    const params = vi.mocked(calculateChartNative).mock.calls[0][0].params as Record<string, unknown>;
    for (const key of ['termsVariant', 'customTermsDay', 'customTermsNight']) {
      expect(params[key]).toBeUndefined();
      expect((params.options as Record<string, unknown> | undefined)?.[key]).toBeUndefined();
    }
  });

  it('切换档案后，旧请求迟到不能取代新档案及其古典设置', async () => {
    let finishFirst: (chart: any) => void = () => {};
    vi.mocked(calculateChartNative).mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
    setClassicalChartGlobal('termsVariant', 1);
    const first = DEFAULT_PROFILES[0], second = { ...first, id: 'second-classical', name: '第二档案', date: '1985-09-13' };
    const onChart = vi.fn();
    const view = render(<NativeDirectionBoard chart={null} activeProfile={first} onEffectiveChartChange={onChart} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    setClassicalChartGlobal('termsVariant', 3);
    view.rerender(<NativeDirectionBoard chart={null} activeProfile={second} onEffectiveChartChange={onChart} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onChart).toHaveBeenCalledWith(expect.objectContaining({ name: '第二档案', params: expect.objectContaining({ date: '1985-09-13', termsVariant: 3 }) })));
    const before = onChart.mock.calls.length;
    finishFirst({ kind: 'astrology', name: '旧档案', params: { termsVariant: 1 }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(onChart.mock.calls.slice(before).some(([value]) => value?.name === '旧档案')).toBe(false);
  });
});

describe('automatic natal historical years', () => {
  beforeEach(() => {
    vi.mocked(calculateChartNative).mockImplementation(async (body: any) => ({
      kind: 'astrology', name: body.name, params: body.params,
      result: { params: { birth: `${String(body.params.date).replace(/\//g, '-')} ${body.params.time}` }, chart: { objects: [{ id: 'Sun', lon: 280 }], houses: [] } },
    }));
  });

  it.each([['-0300-07-05', '-300-07-05'], ['0001-01-05', '1-01-05'], ['1990-05-18', '1990-05-18']])(
    'uses reference year %s as %s in the request and predictive snapshot', async (date, referenceDate) => {
      const onChart = vi.fn();
      render(<NativeDirectionBoard chart={null} activeProfile={{ ...DEFAULT_PROFILES[0], date, time: '12:00:00' }} onEffectiveChartChange={onChart} />);
      await waitFor(() => expect(onChart.mock.calls.some(([chart]) => chart?.result?.chart?.objects?.length)).toBe(true));
      const chart = onChart.mock.calls.find(([value]) => value?.result?.chart?.objects?.length)?.[0];
      expect(buildPredictiveBirthHeaderLines(natalChatObjFrom(chart))).toContain(`出生时间：${referenceDate} 12:00:00`);
      expect(chart.params.date).toBe(referenceDate);
      expect(chart.params.birth).toBe(`${referenceDate} 12:00:00`);
      expect(chart.params.options).toMatchObject({ date: referenceDate, birth: `${referenceDate} 12:00:00` });
    },
  );
});
