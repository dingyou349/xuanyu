import { LUOSHU_NUM } from './DunJiaFaDoc.js';

/** Format the overview in older local/native texts using v3.14 palace numbers. */
export function formatQimenSnapshotOverview(text: string): string {
  const overview = /^\[全局速览\]\r?$/m.exec(text);
  if (!overview) return text;
  const start = overview.index;
  const next = text.indexOf('\n[', start + overview[0].length);
  const end = next === -1 ? text.length : next;
  const section = text.slice(start, end).replace(/^(?:九遁：|[吉凶]格 \d+ 例：)[^\r\n]*/gm,
    line => line.replace(/\(([坎坤震巽中乾兑艮离])[1-9]\)/g, (_match, name: string) =>
      '(' + name + LUOSHU_NUM[name] + '宫)'));
  return text.slice(0, start) + section + text.slice(end);
}
