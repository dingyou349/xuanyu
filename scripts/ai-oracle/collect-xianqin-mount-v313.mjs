// Capture synthetic cases from the running reference service and its own
// yanqinSnapshot.js. Usage: node scripts/ai-oracle/collect-xianqin-mount-v313.mjs <reference-root>
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const reference = process.argv[2];
if (!reference) throw Error('Pass the reference project root');
const require = createRequire(new URL('../../web/package.json', import.meta.url));
const { build } = require('esbuild');
const bundled = await build({
  entryPoints: [path.join(reference, 'astrostudyui/src/components/yanqin/yanqinSnapshot.js')],
  bundle: true, platform: 'node', format: 'cjs', write: false,
});
const mod = { exports: {} };
new Function('module', 'exports', 'require', bundled.outputFiles[0].text)(mod, mod.exports, require);
const buildYanfa = mod.exports.buildYanqinYanfaSnapshot;
const cases = [
  { date: '1988-04-30', time: '10:15:00', zone: '+08:00', gender: 'female' },
  { date: '2008-01-01', time: '12:30:00', zone: '+08:00', gender: 'male' },
  { date: '2023-03-25', time: '23:50:00', zone: '-05:00', gender: 'female' },
  { date: '1988-04-30', time: '10:15:00', zone: '+08:00', gender: 'female', calendarMode: 'manualLunar', lunarYear: 1990, lunarMonth: 6, lunarDay: 18 },
  { date: '1988-04-30', time: '10:15:00', zone: '+08:00', gender: 'male', calendarMode: 'solarAsLunar' },
  { date: '1988-04-30', time: '10:15:00', zone: '+08:00', gender: 'male' },
];
async function request(params) {
  const response = await fetch('http://127.0.0.1:8899/xianqin/pan', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, gender: params.gender === 'female' ? '0' : '1' }),
  });
  const body = await response.json();
  if (!response.ok || body.ResultCode !== 0) throw Error(JSON.stringify(body));
  return body.Result;
}
const captured = await Promise.all(cases.map(async params => {
  const pan = await request(params);
  const auto = params.calendarMode ? await request({ date: params.date, time: params.time, zone: params.zone, gender: params.gender }) : pan;
  const [year, month, day] = params.date.split('-').map(Number);
  const [hour, minute, second] = params.time.split(':').map(Number);
  const yanfa = buildYanfa({ year, month, day, hour, minute, second, lunarMonth: auto.lunar.month });
  const { lunar, calendarMode, calendarModeLabel, gender, xianqin, sections, snapshot, technique, dateStr, timeStr, timezone } = pan;
  return { params, expected: { lunar, calendarMode, calendarModeLabel, gender, xianqin, sections, snapshot, technique, dateStr, timeStr, timezone }, yanfa };
}));
await writeFile(new URL('../../rust/horosa-contract/tests/fixtures/ai-xianqin-reference-v3132.json', import.meta.url), JSON.stringify({
  source: 'Synthetic requests to /xianqin/pan and reference yanqinSnapshot.js', cases: captured,
}, null, 2));
console.log(`Captured ${captured.length} reference cases`);
