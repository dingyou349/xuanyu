import { invokeCnyibuNativeResult } from '../renderers/cnyibuNativeRpc';
import type { CaseTechniqueOutcome } from './caseTechniqueComputation';
import { timepointLocalDivinationCalendar } from './timepointOtherDivination';

const ensureActive = (signal?: AbortSignal) => { if (signal?.aborted) throw Error('计算已取消'); };
const rpcOptions = { requireFalse: ['completeModuleAvailable'], label: '皇极轨策' };

/** The reference uses the local lunar calendar for the default time-only cast. */
export async function buildTimepointGuiceContext(chart: any, signal?: AbortSignal): Promise<CaseTechniqueOutcome> {
  try {
    const calendar = await timepointLocalDivinationCalendar(chart, signal);
    const { pillars } = calendar;
    if (!pillars.every(value => /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/.test(value)))
      throw Error('未取得完整的同课四柱');
    const ctx = {
      yearZhi: pillars[0][1], monthZhi: pillars[1][1], lunarMonth: calendar.month, lunarDay: calendar.day,
      hourZhi: pillars[3][1], year: calendar.year, dayGan: pillars[2][0], pillars, askEvent: '',
    };
    ensureActive(signal);
    const gua = await invokeCnyibuNativeResult('cnyibu/guice-complete-native',
      { family: 'qigua', method: 'qiGua', args: ['time', ctx] }, rpcOptions);
    if (gua?.error || !gua?.up || !gua?.lo || !gua?.dongYao) throw Error(gua?.error || '未取得完整的皇极轨策卦象');
    ensureActive(signal);
    const pan = await invokeCnyibuNativeResult('cnyibu/guice-full-pan-native',
      { family: 'pan', method: 'buildGuicePan', args: [{ gua, ctx, settings: {}, shiyingInputs: {} }] }, rpcOptions);
    if (!pan?.yan || !pan?.bian || !pan?.duan || !pan?.ying) throw Error('未取得完整的皇极轨策盘面');
    ensureActive(signal);
    const snapshot = await invokeCnyibuNativeResult<string>('cnyibu/guice-full-pan-native',
      { family: 'snapshot', method: 'buildGuiceSnapshotText', args: [pan, {}] }, rpcOptions);
    ensureActive(signal);
    const content = typeof snapshot === 'string' ? snapshot.trim() : '';
    if (!content.includes('[占事直断]') || /\bundefined\b|\bNaN\b/.test(content)) throw Error('皇极轨策快照不完整');
    return { status: 'ready', content, sourceNote: `${calendar.origin}（年月日时起例；${calendar.basis}）` };
  } catch (error) {
    return { status: 'missing', content: `未提供：${error instanceof Error ? error.message : String(error)}` };
  }
}
