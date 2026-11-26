import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as bridge from '../src/platform/tauriBridge';
import { appendAstroChartDetails, buildChartDetailsText } from '../src/ai/astroChartDetailsMount';
import { chartDetailSettingsFor } from '../src/renderers/deck/astroChartDetailSettings';
import { validMundo, type Mundo } from '../src/renderers/deck/astroChartDetailsCore';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS } from '../src/ai/aiWorkspaceStore';
import reference from '../../rust/horosa-western/test-data/chart-details-v314.json';
import perfections from '../../rust/horosa-western/test-data/perfections-v314.json';

const params = { date: '1980-01-15', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' };
const details = reference.cases[0].expected;
const perfect = perfections.cases[0].expected;

beforeEach(() => localStorage.removeItem('horosa.astro.details.v1'));
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe('3.14 盘面细节 AI 挂载', () => {
  it('接受参考端世俗相位并列后保留的顺序，仍拒绝实际失序', () => {
    const nearTie = structuredClone(details.inMundo) as Mundo;
    const pair = nearTie.aspects.slice(0, 2);
    const setOrb = (orb: number) => {
      const second = pair[1]!;
      second.orb = orb;
      second.distance = second.aspect === 180 ? 180 - orb : second.aspect + orb;
    };
    nearTie.aspects = pair;
    setOrb(pair[0]!.orb - 5e-10);
    expect(validMundo(nearTie, nearTie.system)).toBe(true);
    setOrb(pair[0]!.orb - 1e-7);
    expect(validMundo(nearTie, nearTie.system)).toBe(false);
  });

  it('使用页面保存的五项算法，并仅让合法的命盘设置覆盖', () => {
    localStorage.setItem('horosa.astro.details.v1', JSON.stringify({ v: 1, values: {
      detailFaces: 'element', detailVariant: 'classic', detailLunar: 'centered', detailMundo: 'placidus', detailMidpoint: 'ra',
    } }));
    expect(chartDetailSettingsFor({ detailFaces: 'chaldean', detailVariant: 'bad', detailMidpoint: 'azimuth' })).toMatchObject({
      detailFaces: 'chaldean', detailVariant: 'classic', detailLunar: 'centered', detailMundo: 'placidus', detailMidpoint: 'azimuth',
    });
  });

  it('保留真正的参考表正文，在发送说明里解释传统标记的局限', () => {
    const text = buildChartDetailsText({ ...details, faces: 'chaldean', variant: 'improved', perfections: perfect });
    expect(text).toContain('[盘面细节]');
    for (const section of ['命主星：', '气质：', '寿主：', '与日相位：', '世俗相位(', '月亮日(', '成相表:', 'AstroDynes 力量:', '行星细节:', '受孕期(']) {
      expect(text).toContain(section);
    }
    const fertility = text.split('\n').find(line => line.startsWith('受孕期('));
    expect(fertility).toMatch(/^受孕期\(日月角距 48\.31°\):2026-12-13 19:59:55 男、2027-01-12 14:40:15 女、/);
    const request = buildAiSendContext({ userPrompt: '请说明传统表中标记的含义', techniqueText: text,
      materials: [], conversationMessages: [], template: null, settings: DEFAULT_ADVANCED_SETTINGS });
    expect(request.sourceText).toBe(text);
    expect(request.systemPrompt.split(text)[0]).toContain('不能用于判断受孕或胎儿性别');
    expect(text).not.toMatch(/undefined|NaN/);
    expect(buildChartDetailsText({ ...details, persian: null })).toBe('');
  });

  it('用同盘和选项分别取普通细节与成相表，失败时不标记完整', async () => {
    const rpc = vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(async (_endpoint, body: any) =>
      ({ ResultCode: 0, Result: body.params.detailTable === 'perfections' ? { perfections: perfect } : details }));
    const result = await appendAstroChartDetails('[本命正文]', params);
    expect(result.complete).toBe(true);
    expect(result.content).toContain('[盘面细节]');
    expect(result.content).toContain('成相表:');
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[0]).toMatchObject(['astro_predictive_native', { method: 'chartdetails', params: {
      ...params, detailFaces: 'chaldean', variant: 'improved', lunarMethod: 'traditional',
    } }]);
    expect(rpc.mock.calls[1][1]).toMatchObject({ method: 'chartdetails', params: { ...params, detailTable: 'perfections', variant: 'improved' } });
    rpc.mockRejectedValue(Error('offline'));
    const failed = await appendAstroChartDetails('[本命正文]', params);
    expect(failed).toEqual({ content: '[本命正文]', complete: false });
  });

  it('中途取消不将迟到的计算当作成功', async () => {
    vi.spyOn(bridge, 'invokeUniversalBackendRpc').mockImplementation(() => new Promise(() => {}));
    const controller = new AbortController();
    const pending = appendAstroChartDetails('[本命正文]', params, controller.signal);
    controller.abort();
    await expect(pending).rejects.toThrow('计算已取消');
  });
});
