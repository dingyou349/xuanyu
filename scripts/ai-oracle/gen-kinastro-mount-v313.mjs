// Capture complete synthetic mount text from the running reference services.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const original = process.env.HOROSA_ORIGINAL_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const base = { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female' };
const cases = [];
for (const kind of ['fendjing', 'nanji', 'chunzi']) {
  for (const after23NewDay of [0, 1]) for (const lateZiHourUseNextDay of [0, 1]) {
    cases.push({ kind, params: base, options: { after23NewDay, lateZiHourUseNextDay } });
  }
}
// Civil 23:00 crosses both a solar-term date and the lunar new year.
for (const kind of ['fendjing', 'nanji', 'chunzi']) {
  for (const date of ['2024-02-03', '2024-02-09']) {
    for (const bit of [0, 1]) cases.push({ kind, params: { ...base, date, gender: 'male' }, options: { after23NewDay: bit, lateZiHourUseNextDay: bit } });
  }
}
cases.push({ kind: 'beiji', params: base, options: { beijiKeMode: 'manual', beijiKe: 1, beijiLookupCode: '1111', beijiKeyword: '姻緣' } });
for (const date of ['2024-02-03', '2024-02-09']) {
  cases.push({ kind: 'beiji', params: { ...base, date, gender: 'male' }, options: {} });
}
cases.push({ kind: 'fendjing', params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 0, stemOverride: true, yearStem: '甲', hourStem: '乙' } });
cases.push({ kind: 'nanji', params: base, options: { after23NewDay: 1, lateZiHourUseNextDay: 1, nanjiSection: '午部', nanjiJianchu: '執', nanjiXiu: '井', nanjiChart: 6, nanjiPalace: '亥', nanjiDegree: 0 } });
for (const [nanjiDay, nanjiDayZhi] of [[2, '子'], [20, '子'], [2, '丑']]) {
  cases.push({ kind: 'nanji', params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 1, nanjiMode: 'manual',
    nanjiLunarYear: 2000, nanjiSolarMonth: 4, nanjiDay, nanjiHourZhi: '卯', nanjiAfterLichun: '0', nanjiDayGan: '甲', nanjiDayZhi } });
}
cases.push({ kind: 'chunzi', params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 0, chunziKeMode: 'manual', chunziKe: 8, chunziLunarMode: 'manual', chunziLunarMonth: 5, chunziLunarDay: 12, chunziResultLimit: 10 } });
cases.push({ kind: 'nanji', params: base, options: { after23NewDay: 1, lateZiHourUseNextDay: 1, nanjiJianchu: '满', nanjiXiu: '氐', nanjiPasswordCode: '財勝局' } });
cases.push({ kind: 'nanji', params: base, options: { after23NewDay: 1, lateZiHourUseNextDay: 1, nanjiPasswordCode: '花牌同乾' } });
cases.push({ kind: 'chunzi', params: base, options: { after23NewDay: 1, lateZiHourUseNextDay: 1, chunziKeMode: 'none', chunziLunarMode: 'none',
  chunziLookupCode: '女紫15亥,井计17亥', chunziKeyword: '姻緣', chunziTags: '婚姻,事業', chunziMansion: '參', chunziHourBranch: '午', chunziResultLimit: 5 } });
for (const item of cases) {
  const [year, month, day] = item.params.date.split('-').map(Number);
  const [hour, minute, second] = item.params.time.split(':').map(Number);
  const payload = { ...item.params, ...item.options, year, month, day, hour, minute, second,
    lat: item.params.latitude, lon: item.params.longitude, gender: item.params.gender === 'female' ? '0' : '1', pos: '' };
  const response = await fetch(`http://127.0.0.1:8899/${item.kind}/pan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000) });
  const body = await response.json();
  if (!response.ok || body?.ResultCode !== 0 || typeof body?.Result?.snapshot !== 'string' || !body.Result.snapshot.trim()) throw Error(`${item.kind}: reference response unavailable`);
  item.snapshot = body.Result.snapshot;
  const { technique, dateStr, timeStr, timezone, gender, sections, dayBoundary } = body.Result;
  item.pan = { technique, dateStr, timeStr, timezone, gender, sections, ...(dayBoundary ? { dayBoundary } : {}) };
}
const hashes = Object.fromEntries(['fendjing', 'beiji', 'nanji', 'chunzi'].map(kind => {
  const bytes = readFileSync(path.join(original, `astropy/websrv/web${kind}srv.py`));
  return [kind, createHash('sha256').update(bytes).digest('hex')];
}));
const fixture = { source: 'Starque v3.13.2 reference /<kind>/pan', sourceSha256: hashes, cases };
writeFileSync(path.join(root, 'web/tests/fixtures/ai-kinastro-mount-v313-oracle.json'), JSON.stringify(fixture, null, 2) + '\n');
console.log(`Captured ${cases.length} reference snapshots`);
