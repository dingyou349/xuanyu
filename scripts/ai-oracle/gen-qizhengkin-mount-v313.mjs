// Capture real Starque v3.13.2 qizhengkin results for synthetic natal charts.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const original = process.env.HOROSA_ORIGINAL_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const specs = [];
for (const [date, time, zone, latitude, longitude] of [
  ['1988-05-20', '23:30:00', '+08:00', 31.2, 121.5],
  ['1990-01-01', '12:00:00', '+08:00', 39.9, 116.4],
]) for (const gender of ['female', 'male']) {
  specs.push({ params: { date, time, zone, latitude, longitude, gender }, options: {} });
}
const base = { date: '1988-05-20', time: '23:30:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female' };
for (const after23NewDay of [0, 1]) for (const lateZiHourUseNextDay of [0, 1])
  specs.push({ params: base, options: { after23NewDay, lateZiHourUseNextDay } });
specs.push({ params: base, options: { after23NewDay: 0, lateZiHourUseNextDay: 1, qizhengKinCurrentYear: 2004,
  qizhengKinTransitMode: 'same', qizhengKinElectionalStartDate: '2021-01-01', qizhengKinElectionalCriteria: 'marriage', qizhengKinElectionalDays: 7 } });
specs.push({ params: { ...base, gender: 'male' }, options: { after23NewDay: 1, lateZiHourUseNextDay: 0,
  qizhengKinTransitMode: 'custom', qizhengKinTransitDate: '2005-12-11', qizhengKinTransitTime: '07:45:00' } });
for (const [days, criteria] of [[1, 'travel'], [45, 'business'], [60, 'moving']])
  specs.push({ params: base, options: { qizhengKinCurrentYear: 2004, qizhengKinElectionalStartDate: '2021-12-15',
    qizhengKinElectionalCriteria: criteria, qizhengKinElectionalDays: days } });
specs.push({ params: base, options: { qizhengKinCurrentYear: 2004, qizhengKinTransitMode: 'now' } });

const cases = [];
for (const { params, options } of specs) {
  const { date, time, zone, latitude, longitude, gender } = params;
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute, second] = time.split(':').map(Number);
  const coord = (degrees, positive, negative) => `${Math.floor(Math.abs(degrees))}${degrees < 0 ? negative : positive}${String(Math.round((Math.abs(degrees) % 1) * 60)).padStart(2, '0')}`;
  const payload = { ...params, year, month, day, hour, minute, second, gender: gender === 'female' ? '0' : '1',
    lat: coord(latitude, 'n', 's'), lon: coord(longitude, 'e', 'w'), qizhengKinCurrentYear: 2026, ...options };
  const response = await fetch('http://127.0.0.1:8899/qizhengkin/pan', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(60000),
  });
  const body = await response.json();
  const pan = body?.Result;
  if (!response.ok || body?.ResultCode !== 0 || typeof pan?.snapshot !== 'string' || !pan.snapshot.trim())
    throw Error(`reference qizhengkin response unavailable: ${date} ${gender}`);
  cases.push({ params, options, pan: { dateStr: pan.dateStr, timeStr: pan.timeStr, gender: pan.gender, timezone: pan.timezone,
    latitude: pan.latitude, longitude: pan.longitude, dayBoundary: pan.dayBoundary, sections: pan.sections,
    qizheng: { chart: pan.qizheng.chart, bazi: pan.qizheng.bazi, houses: pan.qizheng.houses, planets: pan.qizheng.planets,
      dasha: pan.qizheng.dasha, transit: pan.qizheng.transit, electional: pan.qizheng.electional, zhangguo: pan.qizheng.zhangguo } }, snapshot: pan.snapshot });
}
const source = path.join(original, 'astropy/websrv/webqizhengkinsrv.py');
const sourceSha256 = createHash('sha256').update(readFileSync(source)).digest('hex');
writeFileSync(path.join(root, 'rust/horosa-contract/tests/data/ai-qizhengkin-mount-v313.json'), JSON.stringify({ source: 'Starque v3.13.2 /qizhengkin/pan', sourceSha256, cases }, null, 2) + '\n');
console.log(`Captured ${cases.length} reference qizhengkin results`);
