import { describe, expect, it } from 'vitest';
import { buildLocalQimenChart } from '../src/platform/qimen/route';
import { computeQimenFull } from '../src/platform/qimen/qimenAdapter';
import { buildDunJiaSnapshotText } from '../src/platform/qimen/DunJiaCalc';
import { formatQimenSnapshotOverview } from '../src/platform/qimen/qimenSnapshotOverview';
import { buildSavedQimenContext } from '../src/ai/savedQimenContext';

const params = { date: '2026-06-21', time: '23:30', zone: '+08:00', longitude: 116.4, latitude: 39.9, gender: 'male',
  options: { paiPanType: 3, qijuMethod: 'chaibu', school: '转盘' } };

describe('已保存奇门事盘挂载', () => {
  it.each([0, 1, 2, 3, 4, 6])('读取本地引擎保存的 %i 盘家，不另行起盘', (paiPanType) => {
    const chart = buildLocalQimenChart({ ...params, options: { ...params.options, paiPanType } }, { computeQimenFull });
    const result = buildSavedQimenContext({ ...chart, recordType: 'case' });
    expect(result.status).toBe('ready');
    expect(result.content).toBe(formatQimenSnapshotOverview(buildDunJiaSnapshotText(chart.result.pan)));
  });

  it('日期不符或九宫残缺时拒绝盘面', () => {
    const chart = buildLocalQimenChart(params, { computeQimenFull });
    expect(buildSavedQimenContext({ ...chart, recordType: 'case', params: { ...chart.params, date: '2000-01-01' } }).status).toBe('missing');
    expect(buildSavedQimenContext({ ...chart, recordType: 'case', result: { ...chart.result, pan: { ...chart.result.pan, cells: [] } } }).status).toBe('missing');
  });

  it('原生全文标识存在但全文丢失时不编造替代', () => {
    const chart = buildLocalQimenChart(params, { computeQimenFull });
    expect(buildSavedQimenContext({ ...chart, recordType: 'case', result: { ...chart.result, nativeOriginalSource: true,
      fullQimenModuleAvailable: true, snapshotEngine: 'rust-original-windows-five-families', snapshotText: '' } }).status).toBe('missing');
  });

  it('已保存的原生全文仅修正速览宫号，原始文本和盘面保持冻结', () => {
    const chart = buildLocalQimenChart(params, { computeQimenFull });
    const snapshotText = '[起盘信息]\n日期：2026-06-21 23:30\n\n[全局速览]\n九遁：风遁(巽1)\n\n[孤辰寡宿]\n原始存档正文';
    const result = { ...chart.result, nativeOriginalSource: true, fullQimenModuleAvailable: true,
      snapshotEngine: 'rust-original-windows-five-families', snapshotText };
    expect(buildSavedQimenContext({ ...chart, recordType: 'case', result })).toEqual({
      status: 'ready',
      content: '[起盘信息]\n日期：2026-06-21 23:30\n\n[全局速览]\n九遁：风遁(巽4宫)\n\n[孤辰寡宿]\n原始存档正文',
    });
    expect(result.snapshotText).toBe(snapshotText);
  });
});
