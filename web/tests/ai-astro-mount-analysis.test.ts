import { afterEach, describe, expect, it, vi } from 'vitest';
import * as bridge from '../src/platform/tauriBridge';
import { appendAstroClassicalAnalysis, astroMountSettingsFingerprint } from '../src/ai/astroMountAnalysis';
import { __resetClassicalGlobalsCacheForTest, CLASSICAL_GLOBALS_STORAGE_KEY, setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { writeVoidClassical } from '../src/renderers/astroSettings/astroInfoDisplayStore';
import oracle from './fixtures/astroextra-original-source-oracle.json';

const base = oracle.analysis.cases.find(c => c.input.date === '1987/06/15' && c.variant === 'base')!;
const wide = oracle.analysis.cases.find(c => c.input.date === '1987/06/15' && c.variant === 'fixedStarOrb2p5')!;
const savedGlobal = localStorage.getItem(CLASSICAL_GLOBALS_STORAGE_KEY);
const savedSetup = localStorage.getItem('globalSetup');

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (savedGlobal === null) localStorage.removeItem(CLASSICAL_GLOBALS_STORAGE_KEY);
  else localStorage.setItem(CLASSICAL_GLOBALS_STORAGE_KEY, savedGlobal);
  if (savedSetup === null) localStorage.removeItem('globalSetup');
  else localStorage.setItem('globalSetup', savedSetup);
  __resetClassicalGlobalsCacheForTest();
});

describe('星盘按需古典分析', () => {
  it('以原版真实分析金标追加内容，并使用本盘恒星容许度', async () => {
    const rpc = vi.spyOn(bridge, 'invokeUniversalBackendRpc')
      .mockResolvedValueOnce({ ResultCode: 0, Result: base.data })
      .mockResolvedValueOnce({ ResultCode: 0, Result: wide.data });
    const a = await appendAstroClassicalAnalysis('[本命正文]', base.input);
    const b = await appendAstroClassicalAnalysis('[本命正文]', { ...base.input, starOrb: 2.5 });
    expect(a.complete).toBe(true);
    expect(a.content).toContain('[古典格局]');
    expect(a.content).toContain('T-Square');
    expect(a.content).toContain('Almuten 总主：水');
    expect(a.content).not.toContain('天狼星');
    expect(b.content).toContain('天狼星');
    expect(rpc.mock.calls[1][1]).toMatchObject({ ...base.input, starOrb: 2.5, fixedStarOrb: 2.5 });
  });

  it('源或全局设置改变分析请求和缓存身份', async () => {
    const rpc = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockResolvedValue({ ResultCode: 0, Result: base.data });
    setClassicalChartGlobal('fixedStarOrb', 2.5);
    setClassicalChartGlobal('fixedStarOrbMode', 'byMagnitude');
    writeVoidClassical(true);
    const first = astroMountSettingsFingerprint(['astrochart']);
    await appendAstroClassicalAnalysis('[正文]', { ...base.input, starOrb: 1.2, termsVariant: 1, zodiacal: 1 });
    expect(rpc.mock.calls[0][1]).toMatchObject({ fixedStarOrb: 1.2, fixedStarOrbMode: 'byMagnitude', voidClassical: true,
      termsVariant: 1, zodiacal: 1 });
    writeVoidClassical(false);
    expect(astroMountSettingsFingerprint(['astrochart'])).not.toBe(first);
    expect(astroMountSettingsFingerprint(['bazi'])).toBe('');
  });

  it('分析失败保留本命且标为不可缓存，缺少实际起盘参数不发请求', async () => {
    const rpc = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockRejectedValue(Error('offline'));
    expect(await appendAstroClassicalAnalysis('[正文]', base.input)).toEqual({ content: '[正文]', complete: false });
    expect(await appendAstroClassicalAnalysis('[正文]', { ...base.input, lon: null })).toEqual({ content: '[正文]', complete: false });
    expect(rpc).toHaveBeenCalledTimes(1);
    rpc.mockResolvedValueOnce({ ResultCode: 500, Result: base.data });
    expect(await appendAstroClassicalAnalysis('[正文]', base.input)).toEqual({ content: '[正文]', complete: false });
  });

  it('取消立即停止等待，超时只保留本命内容', async () => {
    vi.useFakeTimers();
    vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(() => new Promise(() => {}));
    const controller = new AbortController();
    const cancelled = appendAstroClassicalAnalysis('[正文]', base.input, controller.signal);
    controller.abort();
    await expect(cancelled).rejects.toThrow('计算已取消');
    const pending = appendAstroClassicalAnalysis('[正文]', base.input);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await pending).toEqual({ content: '[正文]', complete: false });
  });
});
