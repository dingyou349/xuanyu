// Read-only Java endpoint recorder. The service must already be running;
// this script never starts, stops, or reconfigures it.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createReferenceClient } from './audit/lib/reference-client.mjs';

const reference = process.env.HOROSA_CALENDAR_REFERENCE_ROOT || String.raw`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c`;
const java = process.env.HOROSA_CALENDAR_REFERENCE_JAVA || 'http://127.0.0.1:9999';
const python = process.env.HOROSA_CALENDAR_REFERENCE_PYTHON || 'http://127.0.0.1:8899';
const runtimeJar = process.env.HOROSA_CALENDAR_REFERENCE_JAR;
if (!runtimeJar) throw Error('Set HOROSA_CALENDAR_REFERENCE_JAR to the jar used by the already-running Java reference.');
const runtimeJarHash = createHash('sha256').update(await readFile(runtimeJar)).digest('hex');
const call = await createReferenceClient(reference, java, python);
const sourceFiles = [
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/JieQiController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/NongliController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/CalendarController.java',
  'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/CalendarHelper.java',
];
const sourceHashes = {};
for (const file of sourceFiles) sourceHashes[file] = createHash('sha256').update(await readFile(path.join(reference, file))).digest('hex');
const cases = [];
async function record(id, endpoint, params) {
  const result = await call(endpoint, params);
  if (result.status !== 200) throw Error(`${id}: HTTP ${result.status}: ${JSON.stringify(result.data)}`);
  if (result.data.ResultCode !== 0 || !result.data.Result) throw Error(`${id}: reference error ${JSON.stringify(result.data)}`);
  cases.push({ id, endpoint, params, expected: result.data.Result });
  console.log(id, Object.keys(result.data.Result), result.data.Result.params?.wireRev || '');
}
const base = { zone: '+08:00', lat: '39n54', lon: '116e28' };
await record('year-seed', '/jieqi/year', { ...base, year: '2024', date: '2024-01-01', time: '12:00:00', seedOnly: true });
await record('year-full', '/jieqi/year', { ...base, year: '2024', date: '2024-01-01', time: '12:00:00', jieqis: ['立春'] });
await record('year-full-all', '/jieqi/year', { ...base, year: '2024', date: '2024-01-01', time: '12:00:00' });
await record('year-full-south', '/jieqi/year', { year: '2024', date: '2024-01-01', time: '12:00:00', zone: '+10:00', lat: '33s52', lon: '151e12', jieqis: ['立春'], timeAlg: 1 });
for (const timeAlg of [0, 1, 2, 3]) {
  await record(`nongli-time-${timeAlg}`, '/nongli/time', { date: '2024-02-04', time: '23:30:00', zone: '+08:00', lon: '76e00', lat: '0n00', timeAlg, after23NewDay: 0, lateZiHourUseNextDay: 0 });
}
await record('calendar-reform', '/calendar/month', { date: '1582-10-01', zone: '+08:00', lon: '116e28' });
await record('calendar-bce', '/calendar/month', { date: '-44-03-01', zone: '+08:00', lon: '116e28' });
const output = process.env.HOROSA_CALENDAR_REFERENCE_OUTPUT || 'rust/horosa-contract/test-data/calendar-java-reference-candidate.json';
await writeFile(output, JSON.stringify({ meta: { reference, java, python, sourceHashes, runtimeJar, runtimeJarHash,
  // The operator must verify that the endpoint is built from these sources;
  // a running process alone is not proof of matching source revision.
  sourceBuildVerified: false }, cases }, null, 2) + '\n');
console.log('Recorded', cases.length, 'cases to', output);
