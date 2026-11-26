// Capture complete synthetic AI-mount responses from the running reference.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const original = process.env.HOROSA_ORIGINAL_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const frameworkSource = readFileSync(path.join(original, 'astrostudyui/src/utils/tiebanFrameworkLocal.js'), 'utf8');
const framework = await import(`data:text/javascript;base64,${Buffer.from(frameworkSource).toString('base64')}`);
const base = { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female' };
const cases = [];
for (const kind of ['shaozi', 'tieban']) {
  for (const after23NewDay of [0, 1]) for (const lateZiHourUseNextDay of [0, 1]) {
    cases.push({ kind, params: base, options: { after23NewDay, lateZiHourUseNextDay } });
  }
  for (const date of ['2024-02-03', '2024-02-09']) for (const bit of [0, 1]) {
    cases.push({ kind, params: { ...base, date, gender: 'male' }, options: { after23NewDay: bit, lateZiHourUseNextDay: bit } });
  }
}
cases.push({ kind: 'shaozi', params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 1, ke: '五刻', useKey: false } });
cases.push({ kind: 'shaozi', params: base, options: { after23NewDay: 1, lateZiHourUseNextDay: 0, ke: '八刻', useKey: true } });
cases.push({ kind: 'tieban', params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 1, method: 'kunji', startAge: 9, dayunSteps: 3 } });
for (const gender of ['female', 'male']) cases.push({ kind: 'tieban', params: { ...base, gender }, options: {
  after23NewDay: 1, lateZiHourUseNextDay: 0, method: 'suanpan', startAge: 9, dayunSteps: 3,
} });
// Five 纳音 departments exercise independent verse tables, including direct
// number matches and the reference's sorted-table fallback.
for (const date of ['1984-06-01', '1986-06-01', '1988-06-01', '1990-06-01', '1996-06-01']) {
  cases.push({ kind: 'tieban', params: { ...base, date, time: '12:20:00', gender: 'male' }, options: {
    after23NewDay: 1, lateZiHourUseNextDay: 1, method: 'suanpan', startAge: 0, dayunSteps: 2,
  } });
}
// One full 60-year cycle protects the year-pillar 纳音 lookup and all five
// departments against subtle source table spelling or lookup drift.
for (let year = 1984; year <= 2043; year++) cases.push({ kind: 'tieban',
  params: { ...base, date: `${year}-06-01`, time: '12:20:00', gender: year % 2 ? 'female' : 'male' },
  options: { after23NewDay: 1, lateZiHourUseNextDay: 1, method: 'suanpan', startAge: 4, dayunSteps: 1 } });
for (const tiebanKe of [1, 8, 9, 12]) cases.push({ kind: 'tieban', params: base,
  options: { after23NewDay: 0, lateZiHourUseNextDay: 1 },
  frameworkOptions: { tiebanSchool: 'north', tiebanKeSystem: 'dou12', tiebanKe } });
cases.push({ kind: 'tieban', params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 1 },
  frameworkOptions: { tiebanSchool: 'south', tiebanKeSystem: 'qing8', tiebanKe: 12 } });

for (const item of cases) {
  const [year, month, day] = item.params.date.split('-').map(Number);
  const [hour, minute, second] = item.params.time.split(':').map(Number);
  const payload = { ...item.params, ...item.options, year, month, day, hour, minute, second,
    lat: item.params.latitude, lon: item.params.longitude, gender: item.params.gender === 'female' ? '0' : '1', pos: '' };
  const response = await fetch(`http://127.0.0.1:8899/${item.kind}/pan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000) });
  const body = await response.json();
  if (!response.ok || body?.ResultCode !== 0 || typeof body?.Result?.snapshot !== 'string' || !body.Result.snapshot.trim()) throw Error(`${item.kind}: reference response unavailable`);
  const { technique, dateStr, timeStr, gender, sections, dayBoundary, pillars, tieban, ke, useKey } = body.Result;
  item.snapshot = body.Result.snapshot;
  item.pan = { technique, dateStr, timeStr, gender, sections, dayBoundary, pillars,
    ...(tieban ? { tieban } : {}), ...(ke ? { ke, useKey } : {}) };
  if (item.kind === 'tieban') {
    const ov = item.frameworkOptions || {};
    const p = Object.fromEntries(pillars.map(x => [x.key, x.ganzhi]));
    const fw = framework.buildTiebanFramework(p, { school: ov.tiebanSchool || 'south', keSystem: ov.tiebanKeSystem || 'qing8',
      ke: ov.tiebanKe ?? 1, gender: item.params.gender === 'female' ? '0' : '1', birthYear: year });
    item.frameworkSnapshot = framework.buildTiebanFrameworkSnapshot(fw);
    item.mountedSnapshot = `${item.snapshot}\n\n${item.frameworkSnapshot}`;
  }
}
const sourceSha256 = Object.fromEntries(['shaozi', 'tieban'].map(kind => [kind, createHash('sha256').update(readFileSync(path.join(original, `astropy/websrv/web${kind}srv.py`))).digest('hex')]));
sourceSha256.tiebanFramework = createHash('sha256').update(frameworkSource).digest('hex');
writeFileSync(path.join(root, 'web/tests/fixtures/ai-shaozi-tieban-mount-v313-oracle.json'), JSON.stringify({ source: 'Starque v3.13.2 /<kind>/pan', sourceSha256, cases }, null, 2) + '\n');
console.log(`Captured ${cases.length} complete reference snapshots`);
