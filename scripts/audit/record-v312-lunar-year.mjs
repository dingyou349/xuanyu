import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';
const call = await createReferenceClient(resolve('.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c'));
const cases = [];
for (const year of [1500, -44]) for (const zone of ['+08:00', '-05:00']) {
  const response = await call('/jieqi/nongli', { year: String(year), zone, lat: '39n54', lon: '116e28' }, true);
  if (response.status !== 200 || !Array.isArray(response.data.months)) throw Error('Source lunar year failed');
  const fields = (value) => ({ date: value.date || value.time.split(' ')[0], time: value.time.includes(' ') ? value.time.split(' ')[1] : value.time, jd: value.jdn });
  const expected = { months: response.data.months.map((value) => ({ ...fields(value), name: value.name, leap: !!value.leap })), dongzi: fields(response.data.dongzi), prevDongzi: fields(response.data.prevDongzi) };
  cases.push({ year, zone, expected }); console.log(JSON.stringify({ year, zone, months: expected.months.length }));
}
await mkdir('rust/horosa-bazi/test-data', { recursive: true });
await writeFile('rust/horosa-bazi/test-data/release-v312-lunar-year.json', JSON.stringify({ sourceRelease: 'v3.12.0', sourceCommit: 'e31e684315804409818fcc9a89f7e7d714b03b19', generatedAt: new Date().toISOString(), endpoint: '/jieqi/nongli', cases }, null, 2));
