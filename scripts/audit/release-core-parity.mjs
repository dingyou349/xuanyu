#!/usr/bin/env node
/** Replay recorded inputs against the live new reference and migrated Rust core. */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const option = (name, fallback) => { const index = argv.indexOf(`--${name}`); return index < 0 ? fallback : argv[index + 1]; };
const referenceRoot = path.resolve(option('reference-root', path.join(root, '.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c')));
const out = path.resolve(option('out', path.join(root, '.artifacts/v312-core')));
const api = option('api', 'http://127.0.0.1:8090');
const only = option('only', '').split(',').filter(Boolean);
const limit = Number(option('limit', '4'));
const dates = option('dates', '').split(',').filter(Boolean);
const civilDate = value => {
  const parts = String(value || '').match(/^(-?\d+)-(\d{1,2})-(\d{1,2})$/);
  if (!parts) throw Error(`Invalid audit date: ${value}`);
  return parts.slice(1).map(Number);
};
const client = await createReferenceClient(referenceRoot, option('java', 'http://127.0.0.1:9999'), option('python', 'http://127.0.0.1:8899'));
const source = await readFile(path.join(root, 'backend/cloud-node/src/catalog/modules.ts'), 'utf8');
const routes = new Map([...source.matchAll(/module\("([^"]+)",\s*"[^"]*",\s*"[^"]*",\s*"[^"]*",\s*(true|false),\s*"([^"]+)"/g)].map(match => [match[1], { python: match[2] === 'true', path: match[3] }]));
const catalog = JSON.parse(await readFile(path.join(root, 'rust/horosa-service/data/modules.json'), 'utf8'));
const direction = (value, latitude) => { const minutes = Math.round(Math.abs(value) * 60); return `${Math.floor(minutes / 60)}${latitude ? value < 0 ? 's' : 'n' : value < 0 ? 'w' : 'e'}${String(minutes % 60).padStart(2, '0')}`; };
function common(params, prefix = '') {
  const key = name => prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
  const date = params[key('date')];
  return { date, time: params[key('time')], zone: params[key('zone')], lat: direction(params[key('latitude')], true), lon: direction(params[key('longitude')], false), gender: params[key('gender')] === 'male', hsys: params.hsys ?? 0, zodiacal: params.zodiacal ?? 0, ad: civilDate(date)[0] < 0 ? -1 : 1 };
}
function argumentsOf(kind, params, route) {
  const metadata = catalog.find(module => module.kind === kind);
  const options = Object.fromEntries((metadata?.optionFields || []).filter(field => field.default !== undefined && field.default !== null).map(field => [field.key, field.default]));
  Object.assign(options, params.options || {});
  const args = common(params);
  if (route.python) {
    const [year, month, day] = civilDate(params.date);
    const [hour, minute, second = 0] = params.time.split(':').map(Number);
    Object.assign(args, { year, month, day, hour, minute, second });
  }
  if (kind === 'synastry' || kind === 'composite') return { inner: args, outer: { ...common(options, 'second'), hsys: args.hsys, zodiacal: args.zodiacal }, relative: kind === 'synastry' ? 2 : 1, hsys: args.hsys, zodiacal: args.zodiacal };
  if (kind === 'relocation') Object.assign(args, { relocLat: direction(options.relocationLatitude, true), relocLon: direction(options.relocationLongitude, false) });
  else if (['profection', 'solararc', 'solarreturn', 'lunarreturn', 'planetaryarc'].includes(kind)) {
    Object.assign(args, { datetime: `${options.targetDate} ${options.targetTime}`, dirZone: options.targetZone || params.zone, dirLat: direction(options.targetLatitude ?? params.latitude, true), dirLon: direction(options.targetLongitude ?? params.longitude, false) });
    if(kind === 'planetaryarc') args.arcSource = options.arcSource;
  } else Object.assign(args, options);
  if(kind === 'taiyi') args.sex = params.gender === 'male' ? '男' : '女';
  if(kind === 'geomancy') Object.assign(args, { castMethod: 'manual', questionType: 'custom' });
  return args;
}
const report = { schema: 'horosa.release-core/1', generatedAt: new Date().toISOString(), reference: 'v3.12.0 e31e684315804409818fcc9a89f7e7d714b03b19', source: 'live reference; old recorded requests supply inputs only', comparisons: [], unmappedKinds: [] };
await mkdir(out, { recursive: true });
const goldenDir = path.join(root, 'rust/server-rs/tests/goldens');
for(const filename of (await readdir(goldenDir)).filter(name => name.endsWith('.json.gz')).sort()) {
  const golden = JSON.parse(gunzipSync(await readFile(path.join(goldenDir, filename))));
  const kind = golden.kind;
  if (typeof kind !== 'string' || !Array.isArray(golden.cases)) continue;
  if (only.length && !only.includes(kind)) continue;
  const route = routes.get(kind);
  if(!route) { report.unmappedKinds.push(kind); continue; }
  const valid = golden.cases.filter(item => item.status === 200);
  // Include both normal births and the last valid option/boundary input.
  const cases = dates.length ? valid.slice(0, 1).flatMap(item => dates.map(date => ({ ...item, id: `${item.id}_${date}`, request: { ...item.request, params: { ...item.request.params, date } } }))) : [...valid.slice(0, Math.max(1, limit - 1)), ...valid.slice(-1)].filter((item, index, list) => list.findIndex(other => other.id === item.id) === index);
  for(const item of cases) {
    const entry = { kind, id: item.id, endpoint: route.path };
    const started = Date.now();
    try {
      const referenceParams = argumentsOf(kind, item.request.params, route);
      const original = await client(route.path, referenceParams, route.python);
      const response = await fetch(`${api}/api/v1/charts/calculate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item.request), signal: AbortSignal.timeout(120000) });
      const migrated = await response.json();
      entry.referenceStatus = original.status;
      entry.migratedStatus = response.status;
      if(original.status !== 200 || String(original.data.ResultCode) !== '0' || response.status !== 200) {
        entry.status = 'error';
        entry.error = { referenceCode: original.data.ResultCode, migratedCode: migrated.code, migratedMessage: migrated.message };
      } else {
        const differences = exactDifferences(original.data.Result, migrated.result);
        entry.status = differences.count === 0 ? 'exact' : 'different';
        entry.differences = differences;
      }
      await writeFile(path.join(out, `${kind}-${item.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`), JSON.stringify({ request: item.request, referenceParams, reference: original.data.Result ?? original.data, migrated: migrated.result ?? migrated }));
    } catch(error) { entry.status = 'error'; entry.error = error.message; }
    entry.elapsedMs = Date.now() - started;
    report.comparisons.push(entry);
    await writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(`${kind}/${entry.id}: ${entry.status}${entry.differences?.count ? ` (${entry.differences.count} fields)` : ''}`);
  }
}
console.log(`Report: ${out}`);
if(report.comparisons.some(item => item.status !== 'exact') || report.unmappedKinds.length) process.exitCode = 1;
