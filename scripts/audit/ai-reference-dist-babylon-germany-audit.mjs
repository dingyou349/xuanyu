// Exercise the exact 8004 webpack Babylon builder without opening a browser.
// All birth data are synthetic; reference services are read-only.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { gunzipSync } from 'node:zlib';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';

const root = resolve('.');
const referenceRoot = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const dist = resolve(referenceRoot, 'astrostudyui/dist-file');
const reqNode = createRequire(resolve(root, 'web/package.json'));
const parser = reqNode('@babel/parser');
const files = readdirSync(dist).filter(name => name.endsWith('.js')).map(name => ({ name, path: resolve(dist, name) }));
const filesByName = new Map(files.map(file => [file.name, file]));
const used = new Set();
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const reference = await createReferenceClient(referenceRoot);
const fixture = JSON.parse(gunzipSync(readFileSync('web/tests/fixtures/ai-babylon-live-v3132-oracle.json.gz')).toString('utf8'));
const globals = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.localStorage = globals;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'Node audit', platform: 'Win32' } });
globalThis.window = { localStorage: globals, location: { href: 'http://127.0.0.1:8004/' }, navigator: globalThis.navigator };
window.requestAnimationFrame = callback => setTimeout(callback, 16);
window.cancelAnimationFrame = clearTimeout;
const cache = new Map();
const observed = [];

function textOf(file) { return file.text ??= readFileSync(file.path, 'utf8'); }
function factoryFrom(file, id, offset) {
  file.ast ??= parser.parse(textOf(file), { sourceType: 'unambiguous' });
  function find(node) {
    if (!node || typeof node !== 'object' || node.start > offset || node.end < offset) return null;
    if (node.type === 'ObjectProperty' && (node.key?.name ?? node.key?.value) === id && node.value?.type === 'FunctionExpression') return node.value;
    for (const value of Object.values(node)) {
      if (!value || typeof value !== 'object') continue;
      for (const child of Array.isArray(value) ? value : [value]) {
        const hit = find(child);
        if (hit) return hit;
      }
    }
    return null;
  }
  const node = find(file.ast.program);
  return node ? (0, eval)(`(${textOf(file).slice(node.start, node.end)})`) : null;
}
function webpack(id) {
  if (id === 't3Un') return { default: async (url, options) => {
    const params = JSON.parse(options.body), response = await reference(url, params);
    if (response.status !== 200 || Number(response.data.ResultCode) !== 0 || !response.data.Result) throw Error(`Reference ${url} failed`);
    observed.push({ endpoint: url, input: params, result: response.data.Result });
    return response.data;
  } };
  if (id === 'ydnR') return { ServerRoot: '', ResultKey: 'Result' };
  if (cache.has(id)) return cache.get(id).exports;
  const re = new RegExp(`(?:^|[,\\{])(?:"${escape(id)}"|'${escape(id)}'|${escape(id)}):function\\(`);
  for (const file of files) {
    const match = re.exec(textOf(file));
    if (!match) continue;
    const start = match.index + 1, factory = factoryFrom(file, id, start);
    if (!factory) continue;
    used.add(file.name);
    const mod = { exports: {} };
    cache.set(id, mod);
    factory(mod, mod.exports, webpack);
    return mod.exports;
  }
  throw Error(`Missing webpack module ${id}`);
}
webpack.d = (exports, name, getter) => { if (!Object.prototype.hasOwnProperty.call(exports, name)) Object.defineProperty(exports, name, { enumerable: true, get: getter }); };
webpack.r = exports => { Object.defineProperty(exports, '__esModule', { value: true }); };
webpack.o = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
webpack.n = module => { const getter = module && module.__esModule ? () => module.default : () => module; webpack.d(getter, 'a', getter); return getter; };
function changedLines(leftText, rightText) {
  const left = leftText.split('\n'), right = rightText.split('\n');
  const dp = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
  for (let i = left.length - 1; i >= 0; i--) for (let j = right.length - 1; j >= 0; j--)
    dp[i][j] = left[i] === right[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const changes = [], push = (side, value) => {
    const previous = changes.at(-1);
    if (!previous || previous.side !== side) changes.push({ side, lines: [value], count: 1 });
    else { if (previous.lines.length < 4) previous.lines.push(value); previous.count++; }
  };
  let i = 0, j = 0;
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) { i++; j++; continue; }
    if (j === right.length || (i < left.length && dp[i + 1][j] >= dp[i][j + 1])) push('dist', left[i++]);
    else push('source', right[j++]);
  }
  return changes;
}

const snapshot = webpack('SOkm');
const date = { format: fmt => fmt === 'YYYY/MM/DD' ? '1990/05/18' : '16:30:00', year: () => 1990, month: () => 4, date: () => 18 };
const fields = Object.fromEntries(Object.entries({ date, time: date, ad: 1, zone: '+08:00', lat: '39n54', lon: '116e24', gpsLat: 0, gpsLon: 0, hsys: 1, zodiacal: 0, gender: 1 }).map(([k, value]) => [k, { value }]));
const settings = [undefined, { dodecaVariant: 'B', cubitDeg: 2.2, era: 'arsacid', ephemerisSource: 'systemB', solstice: 'B8', schemeCn: '数理复原·锯齿(System B)' }];
for (let i = 0; i < settings.length; i++) {
  observed.length = 0;
  const actual = await snapshot.buildBabylonSnapshotForFields(fields, settings[i]);
  const expected = fixture.cases[i].expected;
  const linesA = actual.split('\n'), linesB = expected.split('\n');
  const differences = [];
  for (let j = 0; j < Math.max(linesA.length, linesB.length); j++) if (linesA[j] !== linesB[j]) differences.push({ line: j + 1, dist: linesA[j], source: linesB[j] });
  console.log(JSON.stringify({ id: fixture.cases[i].id, requests: observed.length, equal: !differences.length, differences: differences.slice(0, 8), count: differences.length }));
}
const germanyFixture = JSON.parse(gunzipSync(readFileSync('web/tests/fixtures/ai-germany-live-v3132-oracle.json.gz')).toString('utf8'));
const germany = webpack('L1Qb');
const defaultDisplay = webpack('4CzX').d();
for (const item of germanyFixture.cases) {
  const natalRequest = item.requests.find(row => row.operation === 'astro.chart').params;
  const midpointRequest = item.requests.find(row => row.operation === 'astro.germany').params;
  const natal = await reference('/chart', { ...natalRequest, cid: null });
  const midpoint = await reference('/germany/midpoint', midpointRequest);
  if (natal.status !== 200 || natal.data.ResultCode !== 0 || midpoint.status !== 200 || midpoint.data.ResultCode !== 0) throw Error(`Germany ${item.id} reference failed`);
  const inputFields = Object.fromEntries(Object.entries(natalRequest).map(([key, value]) => [key, { value }]));
  inputFields.date = { value: { format: fmt => fmt === 'YYYY/MM/DD' ? natalRequest.date : natalRequest.date.replaceAll('/', '-') } };
  inputFields.time = { value: { format: () => natalRequest.time } };
  const actual = String(germany.buildGermanySnapshotText(natalRequest, structuredClone(natal.data.Result), structuredClone(midpoint.data.Result), inputFields, null, { ...defaultDisplay, ...item.settings })).trim();
  observed.length = 0;
  const headless = await germany.buildGermanySnapshotForFields(inputFields, item.settings);
  const headlessRequests = observed.map(row => ({ endpoint: row.endpoint, mpCoord: row.input.mpCoord ?? null }));
  const expected = item.expected, linesA = actual.split('\n'), linesB = expected.split('\n'), differences = [];
  for (let i = 0; i < Math.max(linesA.length, linesB.length); i++) if (linesA[i] !== linesB[i]) differences.push({ line: i + 1, dist: linesA[i], source: linesB[i] });
  const withoutDeclination = text => text.replace(/\n\n\[赤纬接触\][\s\S]*?(?=\n\n\[[^\]]+\]|$)/g, '');
  const remaining = changedLines(withoutDeclination(actual), withoutDeclination(expected));
  console.log(JSON.stringify({ id: `germany-${item.id}`, headlessEqual: headless === actual, headlessRequests,
    equal: !differences.length, differences: differences.slice(0, 8), count: differences.length,
    equalWithoutDeclination: !remaining.length, remainingDiff: remaining.slice(0, 8),
    referenceNatalDiff: exactDifferences(natal.data.Result, item.referenceChart, 2), referenceMidpointDiff: exactDifferences(midpoint.data.Result, item.referenceMidpoint, 2) }));
}
for (const name of used) {
  const local = textOf(filesByName.get(name));
  const response = await fetch(`http://127.0.0.1:8004/${name}`);
  if (!response.ok || createHash('sha256').update(local).digest('hex') !== createHash('sha256').update(await response.text()).digest('hex')) throw Error(`8004 content does not match ${name}`);
}
console.log(JSON.stringify({ modules: cache.size, verifiedFiles: [...used] }));
await new Promise(resolve => process.stdout.write('', resolve));
process.exit(0); // The imported reference React scheduler keeps its own timer alive.
