// Freeze the original Babylon headless builder using real reference /chart and ephemeris responses.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createReferenceClient } from './lib/reference-client.mjs';

const repo = process.cwd();
const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const src = path.join(root, 'astrostudyui/src');
const require = createRequire(import.meta.url);
const esbuild = require('../../web/node_modules/esbuild');
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (!build.commit) throw Error('Reference build identity missing');
const reference = await createReferenceClient(root);
const seen = [];
globalThis.__babylonOracleRequest = async (url, options) => {
  const input = JSON.parse(options.body);
  const response = await reference(url, input);
  if (response.status !== 200 || response.data.ResultCode !== 0 || !response.data.Result) throw Error(`${url}: ${response.status} ${JSON.stringify(response.data).slice(0, 200)}`);
  const value = response.data.Result;
  // The snapshot builder consumes only these fields; preserve each response's
  // provenance while keeping the frozen fixture reasonably small.
  const result = url === '/chart'
    ? { params: value.params, chart: { zodiacal: value.chart.zodiacal, siderealAyanamsa: value.chart.siderealAyanamsa, objects: value.chart.objects.filter(row => ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'].includes(row.id)) } }
    : { lunarPhases: value.lunarPhases, eclipses: value.eclipses, riseSet: value.riseSet };
  seen.push({ url, input, result });
  return { Result: result };
};
const stubs = {
  name: 'oracle-request',
  setup(b) {
    b.onResolve({ filter: /(?:^|\/)request$/ }, a => ({ path: a.path, namespace: 'oracle-request' }));
    b.onLoad({ filter: /.*/, namespace: 'oracle-request' }, () => ({ contents: 'export default (...args) => globalThis.__babylonOracleRequest(...args);', loader: 'js' }));
    b.onResolve({ filter: /(?:^|\/)constants$/ }, a => ({ path: a.path, namespace: 'oracle-constants' }));
    b.onLoad({ filter: /.*/, namespace: 'oracle-constants' }, () => ({ contents: "export const ServerRoot=''; export const ResultKey='Result';", loader: 'js' }));
  },
};
const bundle = await esbuild.build({
  stdin: { contents: `import DateTime from './components/comp/DateTime'; import * as snapshot from './utils/babylonAiSnapshot'; import * as schools from './divination/babylon/babylonSchools'; module.exports={DateTime,snapshot,schools};`, resolveDir: src, loader: 'js' },
  bundle: true, write: false, platform: 'node', format: 'cjs', target: 'node20', plugins: [stubs], logLevel: 'silent',
});
const Module = require('node:module');
const mod = new Module(path.join(src, '__babylon_mount_oracle.cjs'));
mod.filename = path.join(src, '__babylon_mount_oracle.cjs');
mod.paths = Module._nodeModulePaths(src);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const { DateTime, snapshot, schools } = mod.exports;
const inputs = [
  { id: 'default', birth: { date: '1989-12-31', time: '12:00:00', zone: '+08:00', lat: '26n04', lon: '119e19' }, settings: {} },
  { id: 'system-b-arsacid', birth: { date: '2024-04-01', time: '09:30:00', zone: '-05:00', lat: '40n43', lon: '74w00', hsys: 0 }, settings: { babylonScheme: 'systemB', babylonEra: 'arsacid' } },
  { id: 'bce', birth: { date: '-0300-04-09', time: '05:40:00', zone: '+03:00', lat: '32n33', lon: '44e25' }, settings: { babylonScheme: 'systemA' } },
];
const cases = [];
for (const row of inputs) {
  const { birth, settings } = row;
  const match = /^(-?)(\d+)-(\d+)-(\d+)$/.exec(birth.date);
  const [hour, minute, second] = birth.time.split(':').map(Number);
  const dt = new DateTime({ ad: match[1] ? -1 : 1, year: Number(match[2]), month: Number(match[3]), date: Number(match[4]), hour, minute, second, zone: birth.zone });
  const fields = Object.fromEntries(Object.entries({ ...birth, ad: dt.ad, hsys: birth.hsys ?? 1, gpsLat: 0, gpsLon: 0 }).map(([key, value]) => [key, { value }]));
  fields.date = { value: dt }; fields.time = { value: dt };
  const scheme = settings.babylonScheme, era = settings.babylonEra;
  const sc = schools.schemeOf(scheme || 'swissA10');
  const opts = scheme || era ? { ...schools.judgeOpts(scheme || 'swissA10', era ? { era } : {}), ephemerisSource: sc.backend.ephemerisSource, solstice: sc.backend.solstice, schemeCn: sc.cn } : undefined;
  seen.length = 0;
  const expected = await snapshot.buildBabylonSnapshotForFields(fields, opts);
  const required = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
  const chartRequest = seen.find(x => x.url === '/chart');
  const ids = chartRequest?.result?.chart?.objects?.map(x => x.id) || [];
  const expectedRequests = dt.ad < 0 ? 1 : 4;
  if (!expected.includes('[七曜按宫]') || !required.every(id => ids.includes(id)) || seen.length !== expectedRequests)
    throw Error(`${row.id}: incomplete reference responses; requests=${JSON.stringify(seen.map(x => x.url))}; ids=${ids.join(',')}`);
  cases.push({ ...row, expected, requests: structuredClone(seen) });
  process.stdout.write(`${row.id}: ${seen.map(x => x.url).join(', ')}\n`);
}
const sha256 = async file => createHash('sha256').update(await readFile(path.join(src, file))).digest('hex');
const fixture = { source: 'Original Starque buildBabylonSnapshotForFields with live reference /chart and /astroextra/ephemeris', commit: build.commit, sha256: { snapshot: await sha256('utils/babylonAiSnapshot.js'), schools: await sha256('divination/babylon/babylonSchools.js') }, cases };
await writeFile(path.join(repo, 'web/tests/fixtures/ai-babylon-mount-v313-oracle.json'), JSON.stringify(fixture, null, 2) + '\n');
