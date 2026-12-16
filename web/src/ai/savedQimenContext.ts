import { buildDunJiaSnapshotText } from '../platform/qimen/DunJiaCalc';
import { formatQimenSnapshotOverview } from '../platform/qimen/qimenSnapshotOverview';

type Outcome = { status: 'ready' | 'missing'; content: string };
const missing = (reason: string): Outcome => ({ status: 'missing', content: `未提供：${reason}` });
const moment = (value: unknown) => typeof value === 'string' && /^\d\d:\d\d$/.test(value) ? `${value}:00` : value;

type DataRecord = Record<string, unknown>;
const asRec = (value: unknown): DataRecord => (value && typeof value === 'object' && !Array.isArray(value) ? (value as DataRecord) : {});

/** Read the saved nine-palace result; never silently cast a replacement case. */
export function buildSavedQimenContext(chart: unknown): Outcome {
  try {
    const chartRec = asRec(chart);
    const result = asRec(chartRec.result), pan = asRec(result.pan), params = asRec(chartRec.params);
    if (chartRec.recordType !== 'case' || !['qimen', 'dunjia'].includes(String(chartRec.kind || '')) || !result.pan || !chartRec.params ||
        !Array.isArray(pan.cells) || pan.cells.length !== 9)
      return missing('奇门事盘缺少完整九宫结果');
    if (String(pan.dateStr || '') !== String(params.date || '') || moment(pan.timeStr) !== moment(params.time))
      return missing('奇门事盘的起盘时间与保存盘面不一致');
    let content = '';
    if (result.nativeOriginalSource === true && result.fullQimenModuleAvailable === true) {
      if (result.snapshotEngine !== 'rust-original-windows-five-families' || typeof result.snapshotText !== 'string' ||
          !result.snapshotText.startsWith('[起盘信息]') || !result.snapshotText.includes('\n[孤辰寡宿]\n') ||
          !result.snapshotText.includes(String(pan.dateStr))) return missing('原生奇门全文缺失或与盘面不一致');
      content = result.snapshotText;
    } else if (result.nativeOriginalSource === true && pan.isJinhan) {
      if (result.snapshotEngine !== 'rust-original-windows-jinhan' || typeof result.snapshotText !== 'string' ||
          !result.snapshotText.includes(String(pan.dateStr))) return missing('原生金函全文缺失或与盘面不一致');
      content = result.snapshotText;
    } else {
      content = buildDunJiaSnapshotText(pan);
    }
    if (!content?.trim() || /\bundefined\b|\bNaN\b/.test(content)) return missing('奇门事盘无法生成完整快照');
    return { status: 'ready', content: formatQimenSnapshotOverview(content) };
  } catch { return missing('奇门事盘的保存盘面无效'); }
}
