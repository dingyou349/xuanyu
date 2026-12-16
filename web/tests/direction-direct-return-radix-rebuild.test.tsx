import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NativeDirectionBoard as AstroDirectBoard } from './support/nativeDirectionHarness';
import { TestDirectionBoard } from './support/directionRadixFixture';
import { calculateChartNative, isTauri, invokeUniversalBackendRpc } from '../src/platform/tauriBridge';
import { DEFAULT_PROFILES, type UserProfile } from '../src/profile/profileManager';
import { primaryNatalKey, readPrimaryEvent, writePrimaryEvent } from '../src/direction/primaryEventSelection';
import { __resetReturnSettingsSession } from '../src/renderers/astroSettings/returnSettingsSession';
import { chooseSelectValue } from './helpers/select';

const probeCfg = vi.hoisted(() => ({ testId: 'return-panel-probe' }));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri: vi.fn(() => false),
  invokeUniversalBackendRpc: vi.fn(async () => ({})),
  calculateChartNative: vi.fn(),
}));
vi.mock('../src/direction/AstroSolarLunarReturnOriginalPanel', () => ({
  AstroSolarLunarReturnOriginalPanel: ({ chart, chartParams }: any) => (
    <div
      data-testid={probeCfg.testId}
      data-date={chart?.params?.date || ''}
      data-time={chart?.params?.time || ''}
      data-planet={chart?.result?.chart?.objects?.[0]?.lon || 0}
      data-profile-name={chart?.name || ''}
      data-house={String(chartParams?.hsys ?? '')}
      data-zodiac={String(chartParams?.zodiacal ?? '')}
      data-ayanamsa={chartParams?.siderealAyanamsa || chartParams?.ayanamsa || ''}
      data-t0={String(chartParams?.userAyanT0 ?? '')}
      data-deg={String(chartParams?.userAyanDeg ?? '')}
      data-key={chartParams?.pdTimeKey || ''}
    >
      返照所用已验证本命基准
    </div>
  ),
}));

const openBenchmarkEditor = async () => {
  fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
  await waitFor(() => expect(screen.getByRole('button', { name: /设定本命基准/ })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: /设定本命基准/ }));
};
const clickRecomputeBenchmark = () => fireEvent.click(screen.getByRole('button', { name: '重排并保存基准盘' }));
const chooseSolarReturn = async () => {
  fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
  return screen.findByTestId(probeCfg.testId);
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  __resetReturnSettingsSession();
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({});
  vi.mocked(calculateChartNative).mockReset();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); sessionStorage.clear(); });

describe('星运板块各项技法：直接使用已选择的档案自动计算，无需手动设定本命基准', () => {
  const mkCalculated = (profile: UserProfile, lon: number) => ({
    kind: 'astrology', name: profile.name,
    params: { date: profile.date, time: profile.time, zone: profile.zone, lat: profile.latitude, lon: profile.longitude },
    result: { chart: { objects: [{ id: 'Sun', lon }] } },
  });

  beforeEach(() => {
    probeCfg.testId = 'return-panel-probe';
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(calculateChartNative).mockImplementation(async (body: any) => ({
      kind: body.kind, name: body.name || '星运本命基准盘', params: body.params,
      coreVersion: 'real-v1', calculatedAt: new Date().toISOString(),
      result: {
        chart: {
          objects: [
            { id: 'Sun', lon: 280.11, sign: 'Capricorn', signlon: 10.11 },
            { id: 'Moon', lon: 125.8, sign: 'Leo', signlon: 5.8 },
            { id: 'Asc', lon: 100.5, sign: 'Cancer', signlon: 10.5 },
          ],
          houses: [{ id: 'House1', lon: 100.5 }, { id: 'House2', lon: 130.0 }],
        },
      },
    }));
  });

  it('当已选择档案且未排命盘（chart为null）时，直接基于该档案计算并驱动各项推运技法', async () => {
    const profile = DEFAULT_PROFILES[0];
    render(<AstroDirectBoard chart={null} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ name: profile.name })));
    const probe = await chooseSolarReturn();
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-date')).toBe('1990-01-01'));
    expect(probe.getAttribute('data-time')).toBe('12:00:00');
    expect(Number(probe.getAttribute('data-planet'))).toBeGreaterThan(0);
  });

  it('当传入非占星盘（如八字或紫微）时，星运工作台自动使用选中的档案重算占星本命基准', async () => {
    const profile = DEFAULT_PROFILES[1];
    render(<AstroDirectBoard chart={{ kind: 'bazi', name: '八字排盘', params: { date: '1998-08-18', time: '09:15:00' }, result: { fourColumns: {} } }} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ name: profile.name })));
    await chooseSolarReturn();
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-date')).toBe('1998-08-18'));
    expect(screen.getByTestId('return-panel-probe').getAttribute('data-time')).toBe('09:15:00');
    expect(Number(screen.getByTestId('return-panel-probe').getAttribute('data-planet'))).toBeGreaterThan(0);
  });

  it('当档案发生切换时，星运工作台各技法能够自动跟随新档案重新计算', async () => {
    const view = render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    await chooseSolarReturn();
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-date')).toBe('1990-01-01'));
    view.rerender(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[1]} />);
    await waitFor(() => {
      const next = screen.getByTestId('return-panel-probe');
      expect(next.getAttribute('data-date')).toBe('1998-08-18');
      expect(next.getAttribute('data-time')).toBe('09:15:00');
    });
  });

  it('初始本命仍在排盘时禁止编辑，加载结束后才能安全重排', async () => {
    let finish!: (value: any) => void;
    vi.mocked(calculateChartNative).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const profile = DEFAULT_PROFILES[0];
    render(<AstroDirectBoard chart={null} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    const edit = screen.getByRole('button', { name: '设定本命基准' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(true);
    await act(async () => finish({ kind: 'astrology', name: profile.name, params: { date: profile.date, time: profile.time, zone: profile.zone, lat: profile.latitude, lon: profile.longitude }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } }));
    await waitFor(() => expect(edit.disabled).toBe(false));
    fireEvent.click(edit);
    expect(screen.getByLabelText('星运黄道模式')).toBeTruthy();
  });

  it('切换档案后立即隐藏旧本命，直到新档案的真实排盘返回', async () => {
    const pending = new Map<string, (value: any) => void>();
    vi.mocked(calculateChartNative).mockImplementation((body: any) => new Promise(resolve => { pending.set(body.name, resolve); }));
    const first = DEFAULT_PROFILES[0], second = DEFAULT_PROFILES[1];
    const view = render(<AstroDirectBoard chart={null} activeProfile={first} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(() => expect(pending.has(first.name)).toBe(true));
    await act(async () => pending.get(first.name)!(mkCalculated(first, 100)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('100'));
    view.rerender(<AstroDirectBoard chart={null} activeProfile={second} />);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    expect((screen.getByRole('button', { name: '设定本命基准' }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(pending.has(second.name)).toBe(true));
    await act(async () => pending.get(second.name)!(mkCalculated(second, 200)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('200'));
  });

  it('旧档案的自动排盘迟到时不会覆盖新档案', async () => {
    const pending = new Map<string, (value: any) => void>();
    vi.mocked(calculateChartNative).mockImplementation((body: any) => new Promise(resolve => pending.set(body.name, resolve)));
    const first = DEFAULT_PROFILES[0], second = DEFAULT_PROFILES[1];
    const view = render(<AstroDirectBoard chart={null} activeProfile={first} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(() => expect(pending.has(first.name)).toBe(true));
    view.rerender(<AstroDirectBoard chart={null} activeProfile={second} />);
    await waitFor(() => expect(pending.has(second.name)).toBe(true));
    await act(async () => pending.get(second.name)!(mkCalculated(second, 200)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('200'));
    await act(async () => pending.get(first.name)!(mkCalculated(first, 100)));
    expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('200');
  });

  it('自动排盘失败后允许打开本命编辑器重试', async () => {
    vi.mocked(calculateChartNative).mockRejectedValue(new Error('backend unavailable'));
    render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    expect(await screen.findByText(/自动排盘失败/)).toBeVisible();
    const edit = screen.getByRole('button', { name: '设定本命基准' }) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    fireEvent.click(edit);
    expect(screen.getByLabelText('星运黄道模式')).toBeTruthy();
  });

  it('相同出生时间但地点不同的旧盘不能冒充选中档案', async () => {
    let finish!: (value: any) => void;
    vi.mocked(calculateChartNative).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const profile = DEFAULT_PROFILES[0];
    render(<AstroDirectBoard chart={{ kind: 'astrology', name: '旧地点', params: { date: profile.date, time: profile.time, zone: profile.zone, lat: '33s52', lon: '151e13', gender: 'male' }, result: { chart: { objects: [{ id: 'Sun', lon: 123 }] } } }} activeProfile={profile} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    await act(async () => finish(mkCalculated(profile, 280)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('280'));
  });

  it('出生资料完全一致的现有星盘提供参数，但仍经原生重算', async () => {
    const profile = DEFAULT_PROFILES[0];
    const chart = { kind: 'astrology', name: '同地点', params: { date: '1990/01/01', time: '12:00', zone: '+08:00', lat: '30n00', lon: '120e00', gender: true }, result: { chart: { objects: [{ id: 'Sun', lon: 280 }] } } };
    render(<AstroDirectBoard chart={chart} activeProfile={profile} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', name: '同地点', fullAstrology: true, params: expect.objectContaining(chart.params) })));
    await waitFor(() => expect(Number(screen.getByTestId('return-panel-probe').getAttribute('data-planet'))).toBeGreaterThan(0));
  });

  it('切换出生资料相同的不同档案时不会复用原档案命盘，重新挂载后仍如此', async () => {
    const pending = new Map<string, (value: any) => void>();
    vi.mocked(calculateChartNative).mockImplementation((body: any) => new Promise(resolve => { pending.set(body.name, resolve); }));
    const first = DEFAULT_PROFILES[0], second = { ...first, id: 'same-birth-2', name: '第二位' }, third = { ...first, id: 'same-birth-3', name: '第三位' };
    const chart = { kind: 'astrology', name: '用户保存的自定义标题', params: { date: first.date, time: first.time, zone: first.zone, lat: first.latitude, lon: first.longitude, gender: first.gender }, result: { chart: { objects: [{ id: 'Sun', lon: 123 }] } } };
    const res = (profile: UserProfile, lon: number) => ({ kind: 'astrology', name: profile.name, params: chart.params, result: { chart: { objects: [{ id: 'Sun', lon }] } } });
    const view = render(<AstroDirectBoard chart={chart} activeProfile={first} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(() => expect(pending.has('用户保存的自定义标题')).toBe(true));
    await act(async () => pending.get('用户保存的自定义标题')!({ ...res(first, 123), name: '用户保存的自定义标题' }));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe')).toHaveAttribute('data-profile-name', '用户保存的自定义标题'));
    view.rerender(<AstroDirectBoard chart={chart} activeProfile={second} />);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(() => expect(pending.has(second.name)).toBe(true));
    view.rerender(<AstroDirectBoard chart={chart} activeProfile={third} />);
    await waitFor(() => expect(pending.has(third.name)).toBe(true));
    await act(async () => pending.get(second.name)!(res(second, 200)));
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await act(async () => pending.get(third.name)!(res(third, 300)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe')).toHaveAttribute('data-profile-name', third.name));
    view.unmount(); pending.clear();
    render(<AstroDirectBoard chart={chart} activeProfile={third} chartBelongsToActiveProfile={false} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(() => expect(pending.has(third.name)).toBe(true));
  });

  it('向宿主同步当前星运技法', async () => {
    const onActiveTechniqueChange = vi.fn();
    render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} onActiveTechniqueChange={onActiveTechniqueChange} />);
    expect(onActiveTechniqueChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(() => expect(onActiveTechniqueChange).toHaveBeenLastCalledWith('solarreturn'));
  });

  it('通过星运工具能够触发切换档案回调', async () => {
    const onSwitchProfile = vi.fn();
    render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} onSwitchProfile={onSwitchProfile} />);
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    fireEvent.click(screen.getByRole('button', { name: '切换当前档案' }));
    expect(onSwitchProfile).toHaveBeenCalledTimes(1);
  });
});

describe('legacy ayanamsa editor and event identity', () => {
  const base = { date: '1990/05/18', time: '10:00:00', zone: '+08:00', lat: '30n15', lon: '120e10', gender: 'male', hsys: 1, zodiacal: 1 };
  const chart = (extra: Record<string, any>) => ({
    kind: 'astrology', name: 'legacy chart', params: { ...base, ...extra },
    result: { chart: { objects: [{ id: 'Sun', lon: 34.60624697611036 }, { id: 'Moon', lon: 307.77757225273507 }] } },
  });
  beforeEach(() => { probeCfg.testId = 'return-probe'; vi.mocked(isTauri).mockReturnValue(true); });

  it.each([[{ ayanamsa: 'raman' }, 'raman'], [{ options: { ayanamsa: 'kp' } }, 'krishnamurti']] as const)('opens and saves the actual saved setting %#', async (extra, expected) => {
    const saved = chart(extra); vi.mocked(calculateChartNative).mockResolvedValue(saved);
    render(<AstroDirectBoard chart={saved} />); await openBenchmarkEditor();
    vi.mocked(calculateChartNative).mockClear();
    expect(screen.getByRole('combobox', { name: '星运岁差制' })).toHaveTextContent(expected);
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: expected }) })));
  });

  it('does not reuse an event or panel across different legacy ayanamsas', async () => {
    const raman = chart({ ayanamsa: 'raman' }), lahiri = chart({ ayanamsa: 'lahiri' });
    expect(primaryNatalKey(raman.params)).not.toBe(primaryNatalKey(lahiri.params));
    expect(primaryNatalKey(lahiri.params)).toBe(primaryNatalKey({ ...base, options: { ayanamsa: 'chitrapaksha' } }));
    writePrimaryEvent({ degree: 12.5, date: '2002-08-20 08:00:00', promittorId: 'N_Sun_0', significatorId: 'N_MC_0', natalKey: primaryNatalKey(raman.params), frame: 'alcabitius', projection: 'ptolemy', timeKey: 'Ptolemy' });
    expect(readPrimaryEvent(raman.params)).not.toBeNull();
    expect(readPrimaryEvent(lahiri.params)).toBeNull();
    const view = render(<TestDirectionBoard chart={raman} />);
    const first = await chooseSolarReturn();
    view.rerender(<TestDirectionBoard chart={lahiri} />);
    await waitFor(() => expect(screen.getByTestId('return-probe')).not.toBe(first));
    const second = screen.getByTestId('return-probe');
    expect(second).not.toBe(first);
    expect(second).toHaveAttribute('data-ayanamsa', 'lahiri');
  });
});

describe('星运本命修改必须真正原生重排，28技法禁止旧盘与新参数混用', () => {
  const natal = (date = '1990/02/28', lon = 100) => ({
    kind: 'astrology', name: '真实测试盘',
    params: {
      date, time: '23:31:00', zone: '+08:00', lat: 0, lon: 0, gender: 'male',
      hsys: 24, zodiacal: 1, siderealAyanamsa: 'true_citra', pdTimeKey: 'Naibod',
      options: { solarReturnVariant: 'precise', returnLatitudeMode: 'ecliptic' },
    },
    result: { chart: { objects: [{ id: 'Sun', lon }, { id: 'Moon', lon: 180 }] } },
  });
  beforeEach(() => { probeCfg.testId = 'return-probe'; vi.mocked(isTauri).mockReturnValue(true); });

  it.each([['Tropical', 0], ['Sidereal', 1]] as const)('保存盘黄道 %s 可回显、传递技法并用于重排', async (name, code) => {
    const saved = natal(); (saved.params as any).zodiacal = name;
    vi.mocked(calculateChartNative).mockResolvedValue(saved);
    render(<AstroDirectBoard chart={saved} />);
    expect((await chooseSolarReturn()).getAttribute('data-zodiac')).toBe(String(code));
    vi.mocked(calculateChartNative).mockClear(); await openBenchmarkEditor();
    expect(screen.getByRole('combobox', { name: '星运黄道模式' })).toHaveAttribute('data-value', String(code));
    if (code === 1) expect(screen.getByRole('combobox', { name: '星运岁差制' })).toHaveAttribute('data-value', 'true_citra');
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ zodiacal: code, siderealAyanamsa: 'true_citra' }) })));
  });

  it('公元前本命以纪元还原为有符号日期，原样重排', async () => {
    const saved = natal('0300/04/09'); Object.assign(saved.params, { ad: -1, birth: '-0300-04-09 23:31:00' });
    vi.mocked(calculateChartNative).mockResolvedValue(saved);
    render(<AstroDirectBoard chart={saved} />); await openBenchmarkEditor();
    expect((document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement).value).toBe('-0300-04-09');
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '-300/04/09', ad: -1, birth: '-300-04-09 23:31:00', options: expect.objectContaining({ date: '-300/04/09', ad: -1 }) }) })));
  });

  it('带正号的旧公元前年份在编辑器中恢复为负年份', async () => {
    const saved = natal('+0300/04/09'); Object.assign(saved.params, { ad: -1, birth: '+0300-04-09 23:31:00' });
    vi.mocked(calculateChartNative).mockResolvedValue(saved);
    render(<AstroDirectBoard chart={saved} />); await openBenchmarkEditor();
    expect((screen.getByLabelText('星运出生日期') as HTMLInputElement).value).toBe('-0300-04-09');
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '-300/04/09', ad: -1 }) })));
  });

  it('从公元前改到公元后时重排使用新纪元，不沿用旧纪元', async () => {
    const saved = natal('0300/04/09'); Object.assign(saved.params, { ad: -1, birth: '-0300-04-09 23:31:00' }); Object.assign(saved.params.options, { ad: -1 });
    vi.mocked(calculateChartNative).mockResolvedValue(saved);
    render(<AstroDirectBoard chart={saved} />); await openBenchmarkEditor();
    fireEvent.change(document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement, { target: { value: '1990-02-28' } });
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '1990/02/28', ad: 1, birth: '1990-02-28 23:31:00', options: expect.objectContaining({ date: '1990/02/28', ad: 1 }) }) })));
  });

  it('现代日期可切换为历史日期输入并重排儒略历闰日', async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(natal());
    render(<AstroDirectBoard chart={natal()} />); await openBenchmarkEditor();
    fireEvent.click(screen.getByRole('button', { name: '输入历史日期' }));
    fireEvent.change(document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement, { target: { value: '1500-02-29' } });
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '1500/02/29', ad: 1, birth: '1500-02-29 23:31:00', options: expect.objectContaining({ date: '1500/02/29', ad: 1 }) }) })));
  });

  it('历法切换前的 1582 年日期采用历史日期输入，切换缺失日不允许排盘', async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(natal('1582/10/04'));
    render(<AstroDirectBoard chart={natal('1582/10/04')} />); await openBenchmarkEditor();
    vi.mocked(calculateChartNative).mockClear();
    const date = document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement;
    expect(date.type).toBe('text'); expect(date.value).toBe('1582-10-04');
    fireEvent.change(date, { target: { value: '1582-10-10' } }); clickRecomputeBenchmark();
    expect(within(document.querySelector('.pd-modal-dialog') as HTMLElement).getByRole('alert')).toHaveTextContent('请输入完整有效的出生日期');
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it('当前公元档案不会误用同一年月日的公元前本命盘', async () => {
    const bce = natal('0300/04/09'); Object.assign(bce.params, { ad: -1, gender: 'male' });
    const profile = { id: 'ce', name: '公元档案', gender: 'male' as const, date: '0300-04-09', time: '23:31:00', zone: '+08:00', latitude: 0, longitude: 0, createdAt: 1, updatedAt: 1 };
    vi.mocked(calculateChartNative).mockResolvedValue(natal('0300/04/09', 120));
    render(<AstroDirectBoard chart={bce} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ date: '300-04-09', birth: '300-04-09 23:31:00' }) })));
  });

  it('基准盘重排以顶层随盘参数为准，不被旧的嵌套选项覆盖', async () => {
    const saved = natal();
    Object.assign(saved.params, { termsVariant: 3, triplicity: 'Ptolemaic', antisciaOrb: 3 });
    Object.assign(saved.params.options, { termsVariant: 1, triplicity: 'Dorothean', antisciaOrb: 0.5 });
    vi.mocked(calculateChartNative).mockResolvedValue(saved);
    render(<AstroDirectBoard chart={saved} />); await openBenchmarkEditor();
    vi.mocked(calculateChartNative).mockClear(); clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    expect(vi.mocked(calculateChartNative).mock.calls[0][0].params).toMatchObject({ termsVariant: 3, triplicity: 'Ptolemaic', antisciaOrb: 3, options: { termsVariant: 3, triplicity: 'Ptolemaic', antisciaOrb: 3 } });
  });

  it('基准重排使用本次在星运中修改的返照设置，而非旧档案选项', async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(natal());
    render(<AstroDirectBoard chart={natal()} />);
    await waitFor(() => expect(screen.queryByText('正在计算本命盘，请稍候')).toBeNull());
    vi.mocked(calculateChartNative).mockClear();
    fireEvent.click(screen.getByRole('button', { name: '星运工具（桌面）' }));
    fireEvent.click(screen.getByRole('button', { name: '显示与样式' }));
    fireEvent.click(screen.getByRole('radio', { name: '希腊式（月定上升）' }));
    fireEvent.click(screen.getByRole('button', { name: '关闭抽屉' }));
    await openBenchmarkEditor(); clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ solarReturnVariant: 'hellenistic', options: expect.objectContaining({ solarReturnVariant: 'hellenistic' }) }) })));
  });

  it('草稿编辑期间沿用当前盘；提交后等待新盘并整体切换', async () => {
    let finish: (result: any) => void = () => {};
    vi.mocked(calculateChartNative).mockResolvedValueOnce(natal()).mockImplementation(() => new Promise(r => { finish = r; }));
    render(<AstroDirectBoard chart={natal()} />);
    const probe = await chooseSolarReturn();
    vi.mocked(calculateChartNative).mockClear();
    expect(probe.getAttribute('data-date')).toBe('1990/02/28'); expect(probe.getAttribute('data-planet')).toBe('100');
    await openBenchmarkEditor();
    fireEvent.change(document.querySelector('.pd-modal-dialog input[type=date]') as HTMLInputElement, { target: { value: '1992-03-05' } });
    chooseSelectValue('星运分宫制', '3'); chooseSelectValue('星运黄道模式', '0');
    expect(probe.getAttribute('data-date')).toBe('1990/02/28'); expect(probe.getAttribute('data-house')).toBe('24');
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({ date: '1992/03/05', birth: '1992-03-05 23:31:00', hsys: 3, zodiacal: 0, lat: '0', lon: '0', siderealAyanamsa: 'true_citra', pdTimeKey: 'Naibod', options: expect.objectContaining({ birth: '1992-03-05 23:31:00', hsys: 3, zodiacal: 0, pdTimeKey: 'Naibod' }) }) }));
    expect(screen.queryByTestId('return-probe')).toBeNull();
    await act(async () => finish(natal('1992/03/05', 180)));
    await waitFor(() => expect(screen.getByTestId('return-probe').getAttribute('data-planet')).toBe('180'));
    expect(screen.getByTestId('return-probe').getAttribute('data-date')).toBe('1992/03/05');
    expect(screen.getByTestId('return-probe').getAttribute('data-house')).toBe('24');
    expect(screen.queryByRole('button', { name: '重排并保存基准盘' })).toBeNull();
  });

  it('星运自定义岁差必须录入参考历元 JD 和岁差角后才允许原生重排', async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(natal());
    render(<AstroDirectBoard chart={natal()} />); await openBenchmarkEditor();
    vi.mocked(calculateChartNative).mockClear();
    chooseSelectValue('星运岁差制', 'user'); clickRecomputeBenchmark();
    expect(within(document.querySelector('.pd-modal-dialog') as HTMLElement).getByRole('alert').textContent).toMatch(/参考历元/);
    expect(calculateChartNative).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('星运自定义岁差参考历元JD'), { target: { value: '2451545' } });
    fireEvent.change(screen.getByLabelText('星运自定义岁差基准角度'), { target: { value: '23.75' } });
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: 'user', userAyanT0: 2451545, userAyanDeg: 23.75, options: expect.objectContaining({ userAyanT0: 2451545, userAyanDeg: 23.75 }) }) })));
  });

  it('编辑器提供标准对话框，选择草稿不会提前重排', async () => {
    vi.mocked(calculateChartNative).mockResolvedValue(natal());
    render(<AstroDirectBoard chart={natal()} />); await openBenchmarkEditor();
    expect(screen.getByRole('dialog', { name: '设定星运本命基准盘' })).toHaveAttribute('data-slot', 'dialog-popup');
    vi.mocked(calculateChartNative).mockClear();
    chooseSelectValue('星运分宫制', '3');
    expect(screen.getByRole('combobox', { name: '星运分宫制' })).toHaveAttribute('data-value', '3');
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it('网页端修改本命同样走 calculateChartNative 真实重排，不直接替换参数', async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(calculateChartNative).mockResolvedValueOnce(natal()).mockResolvedValue(natal('1997/01/12', 111));
    render(<AstroDirectBoard chart={natal()} />); await chooseSolarReturn();
    vi.mocked(calculateChartNative).mockClear(); await openBenchmarkEditor();
    fireEvent.change(document.querySelector('.pd-modal-dialog input[type=date]')!, { target: { value: '1997-01-12' } });
    clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({ kind: 'astrology', params: expect.objectContaining({ date: '1997/01/12' }) })));
    await waitFor(() => expect(screen.getByTestId('return-probe').getAttribute('data-date')).toBe('1997/01/12'));
  });

  it('原生返回失败或空壳盘时禁用旧本命，不泄露修改草稿', async () => {
    vi.mocked(calculateChartNative).mockResolvedValueOnce(natal()).mockResolvedValue({ result: { chart: { objects: [] } } });
    render(<AstroDirectBoard chart={natal()} />); await chooseSolarReturn(); await openBenchmarkEditor();
    clickRecomputeBenchmark();
    expect((await within(document.querySelector('.pd-modal-dialog') as HTMLElement).findByRole('alert')).textContent).toContain('没有返回真实星体');
    expect(screen.queryByTestId('return-probe')).toBeNull();
  });

  it('自定义岁差或界表改变必须使28个星运面板丢弃旧盘状态，旧事件不能复用', async () => {
    const old = natal(), newer = natal();
    old.params.siderealAyanamsa = 'user'; (old.params as any).userAyanT0 = 2451545; (old.params as any).userAyanDeg = 20;
    newer.params.siderealAyanamsa = 'user'; (newer.params as any).userAyanT0 = 2451545; (newer.params as any).userAyanDeg = 24;
    expect(primaryNatalKey(old.params)).not.toBe(primaryNatalKey(newer.params));
    const view = render(<TestDirectionBoard chart={old} />);
    const first = await chooseSolarReturn(); expect(first.getAttribute('data-deg')).toBe('20');
    view.rerender(<TestDirectionBoard chart={newer} />);
    const second = screen.getByTestId('return-probe');
    expect(second.getAttribute('data-deg')).toBe('24'); expect(second).not.toBe(first);
    expect(primaryNatalKey({ ...old.params, customTermsDay: [[1]] })).not.toBe(primaryNatalKey({ ...old.params, customTermsDay: [[2]] }));
  });

  it('旧档案的异步计算完成后，不能覆盖已经切换的新档案', async () => {
    let finish: (result: any) => void = () => {};
    const initial = natal(), next = natal('1999/09/09', 275);
    vi.mocked(calculateChartNative).mockResolvedValueOnce(initial).mockImplementationOnce(() => new Promise(r => { finish = r; })).mockResolvedValueOnce(next);
    const view = render(<AstroDirectBoard chart={initial} />); await chooseSolarReturn();
    vi.mocked(calculateChartNative).mockClear(); await openBenchmarkEditor(); clickRecomputeBenchmark();
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    view.rerender(<AstroDirectBoard chart={next} />);
    await waitFor(() => expect(screen.getByTestId('return-probe').getAttribute('data-date')).toBe('1999/09/09'));
    await act(async () => finish(natal('2011/01/01', 40)));
    expect(screen.getByTestId('return-probe').getAttribute('data-planet')).toBe('275');
  });
});
