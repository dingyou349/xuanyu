// Synthetic birth cases against the running reference /cetian/pan.
import { writeFile } from 'node:fs/promises';

const cases = [
  { date: '1988-04-30', time: '10:15:00', zone: '+08:00', latitude: 31.2, longitude: 121.5, gender: 'female', method: 'book', liunianYear: 2026 },
  { date: '2023-03-25', time: '23:50:00', zone: '-05:00', latitude: 40.7, longitude: -74, gender: 'male', method: 'book', liunianYear: 2026, shenGongMode: 'literal', daxianMode: 'legacy', brightnessSchool: 'quanji', tianluoMode: 'zhongtian', liunianQishaMode: 'suishu' },
  { date: '2008-01-01', time: '12:30:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'female', method: 'kentang', liunianYear: 2026, lunarMode: 'sxtwl', starOrder: 'forward' },
];
const captured = await Promise.all(cases.map(async params => {
  const body = await (await fetch('http://127.0.0.1:8899/cetian/pan', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, gender: params.gender === 'female' ? '0' : '1' }),
  })).json();
  if (body.ResultCode !== 0) throw Error(JSON.stringify(body));
  return { params, expected: body.Result };
}));
await writeFile(new URL('../../rust/horosa-cnyibu/test-data/ai-cetian-reference-v3132.json', import.meta.url), JSON.stringify({
  source: 'Synthetic requests to reference /cetian/pan', cases: captured,
}, null, 2));
console.log(`Captured ${captured.length} reference cases`);
