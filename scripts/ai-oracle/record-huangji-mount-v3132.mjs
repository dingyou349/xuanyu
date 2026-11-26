#!/usr/bin/env node
/** Capture the reference backend and its own snapshot formatter, retaining only the selected classic text. */
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReferenceClient } from '../audit/lib/reference-client.mjs';

const root = path.resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const main = await readFile(path.join(root, 'astrostudyui/src/components/huangji/HuangJiMain.js'), 'utf8');
const human = await readFile(path.join(root, 'astrostudyui/src/utils/humanReadableFields.js'), 'utf8');
const start = main.indexOf('export function buildSnapshotText(pan, xinyi, opts)');
const end = main.indexOf('// 皇极经世 AI 快照(无头)', start);
if (start < 0 || end < 0) throw Error('Reference snapshot formatter not found');
const formatter = new Function(`${human.replace(/export function /g, 'function ')}\nfunction fmtValue(value){return formatHumanValue(value)}\n${main.slice(start, end).replace('export function ', 'function ')}\nreturn buildSnapshotText;`)();
const call = await createReferenceClient(root);
const cases = [
  { id: 'default', date: '1990-05-18', time: '16:30:00', options: {} },
  { id: 'selected', date: '1990-05-18', time: '16:30:00', options: { historyYear: 1949, classicKey: 'xinyi_fawei', classicSectionIndex: 1, xinyiMethod: 'number', upperNum: 7, lowerNum: 12 } },
  { id: 'lunar_year_boundary', date: '1990-01-01', time: '12:00:00', options: {} },
  { id: 'late_zi_default', date: '1984-02-04', time: '23:30:00', options: {} },
  { id: 'xinyi_datetime', date: '1990-05-18', time: '16:30:00', options: { xinyiMethod: 'datetime' } },
  { id: 'xinyi_direction', date: '1990-05-18', time: '16:30:00', options: { xinyiMethod: 'direction', objectGua: '震', direction: '西北' } },
  { id: 'xinyi_character', date: '1990-05-18', time: '16:30:00', options: { xinyiMethod: 'character', upperStrokes: 13, lowerStrokes: 5 } },
];
for (const item of cases) {
  const [year, month, day] = item.date.split('-').map(Number);
  const [hour, minute, second] = item.time.split(':').map(Number);
  const dt = { year, month, day, hour, minute, second, date: item.date, time: item.time, zone: '+08:00', after23NewDay: 1, lateZiHourUseNextDay: 1 };
  const o = item.options;
  const panRequest = { ...dt, historyYear: o.historyYear ?? year, classicKey: o.classicKey || 'huangji_jingshi_shu' };
  const response = await call('/wangji/pan', panRequest, true);
  if (response.status !== 200 || Number(response.data?.ResultCode) !== 0 || !response.data?.Result) throw Error(`${item.id} pan failed`);
  const pan = response.data.Result;
  let xinyi = null;
  if (o.xinyiMethod && o.xinyiMethod !== 'none') {
    const xinyiRequest = { ...dt, method: o.xinyiMethod, upperNum: o.upperNum ?? 5, lowerNum: o.lowerNum ?? 10,
      upperStrokes: o.upperStrokes ?? 5, lowerStrokes: o.lowerStrokes ?? 8, objectGua: o.objectGua || '離', direction: o.direction || '南' };
    const res = await call('/wangji/xinyi', xinyiRequest, true);
    if (res.status !== 200 || Number(res.data?.ResultCode) !== 0 || !res.data?.Result) throw Error(`${item.id} xinyi failed`);
    xinyi = res.data.Result;
  }
  item.expected = formatter(pan, xinyi, { classicSectionIndex: o.classicSectionIndex });
  const selectedIndex = Math.max(0, Math.min(Number(o.classicSectionIndex ?? 0), pan.classics.sections.length - 1));
  item.pan = { dateStr: pan.dateStr, timeStr: pan.timeStr, lunarDate: pan.lunarDate, historyYear: pan.historyYear,
    history: pan.history, sections: pan.sections,
    classics: { meta: pan.classics.meta, selectedKey: pan.classics.selectedKey,
      sections: pan.classics.sections.map((section, index) => ({ level: section.level, title: section.title, ...(index === selectedIndex ? { content: section.content } : {}) })) },
    ...(xinyi ? { xinyi } : {}) };
  console.log(`${item.id}: ${pan.classics.sections.length} sections, selected ${selectedIndex}`);
}
const sha256 = source => createHash('sha256').update(source).digest('hex');
await writeFile('web/tests/fixtures/ai-huangji-mount-v3132-oracle.json', JSON.stringify({
  source: 'v3.13.2 reference /wangji/pan, /wangji/xinyi and HuangJiMain.js buildSnapshotText',
  mainSha256: sha256(main), humanSha256: sha256(human), cases,
}, null, 2) + '\n');
