// Synthetic harmonic/draconic page results and snapshots from installed Starque.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const constants = readFileSync(path.join(source, 'utils/constants.js'), 'utf8');
const setting = name => new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
const aliases = {
  'opencc-js/dist/umd/cn2t.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/cn2t.js'),
  'opencc-js/dist/umd/t2cn.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/t2cn.js'),
};
async function bundle(contents, filename) {
  const out = await build({ stdin: { contents, resolveDir: source, loader: 'jsx' }, bundle: true,
    platform: 'node', format: 'cjs', write: false, logLevel: 'silent', loader: { '.js': 'jsx' }, alias: aliases });
  const mod = new Module(path.join(root, filename));
  mod.filename = path.join(root, filename); mod.paths = Module._nodeModulePaths(root);
  mod._compile(out.outputFiles[0].text, mod.filename);
  return mod.exports;
}
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { buildAstroSnapshotContent } = await bundle(`export {buildAstroSnapshotContent} from ${JSON.stringify(path.join(source, 'utils/astroAiSnapshot'))};`, '__transformed_reference.cjs');
const { decryptRSA } = await bundle(`export {decryptRSA} from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`, '__transformed_rsa.cjs');
async function request(endpoint, params) {
  const body = JSON.stringify(params);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`http://127.0.0.1:9999/astroextra/${endpoint}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const data = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  const result = data?.Result;
  if (!response.ok || data.ResultCode !== 0 || !result?.chart?.chart?.objects?.length || result.chart.chart.houses?.length !== 12 || !Array.isArray(result.positions))
    throw Error(`${endpoint}: reference response incomplete (${response.status})`);
  return result;
}
// Specialty lines follow the page closures in AstroHarmonicLab.js and AstroDraconicLab.js.
function specialty(method, result, params) {
  const out = [method === 'harmonic' ? '[调波盘]' : '[龙盘]'];
  if (method === 'harmonic') out.push(`调波数：H${result.harmonic || params.harmonic || ''}`);
  else {
    if (result.nodeLon != null) out.push(`北交点 ${Number(result.nodeLon).toFixed(2)}°（${params.westNodeType === 'true' || params.westNodeType === true ? '真交点' : '平交点'}） → 归零白羊 0°（龙盘基准）`);
    const mode = params.draconicHouses;
    out.push(`宫位口径：${mode === 'shift' ? '本命宫头平移(保留分宫制)，各星落宫与本命一致' : '整宫(随龙盘上升)'}`);
  }
  for (const row of result.positions || []) if (row?.id)
    out.push(`${row.id}：本命黄经 ${row.natalLon != null ? Number(row.natalLon).toFixed(2) : '—'}° → ${method === 'harmonic' ? '调波' : '龙盘'} ${row.sign || ''}${row.signlon != null ? Number(row.signlon).toFixed(2) + '°' : ''}`);
  for (const c of result.conjunctions || []) if (c?.a && c?.b)
    out.push(`同频：${c.a} 合 ${c.b}（误差 ${c.orb != null ? Number(c.orb).toFixed(3) : '—'}）`);
  return out.join('\n');
}
const inputs = [
  { id: 'default-h9', method: 'harmonic', date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '26n04', lon: '119e19', harmonic: 9 },
  { id: 'h1', method: 'harmonic', date: '1987/03/15', time: '12:00:00', zone: '+08:00', lat: '39n54:21', lon: '116e24:18', hsys: 3, harmonic: 1 },
  { id: 'h12-sidereal', method: 'harmonic', date: '1992/07/01', time: '08:35:12', zone: '-04:00', lat: '40n43', lon: '74w00', zodiacal: 1, siderealAyanamsa: 'lahiri', termsVariant: 1, harmonic: 12 },
  { id: 'h360', method: 'harmonic', date: '1904/02/29', time: '00:01:01', zone: '+05:30', lat: '13n05', lon: '80e17', harmonic: 360 },
  { id: 'dragon-whole-mean', method: 'draconic', date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '26n04', lon: '119e19', draconicHouses: 'whole' },
  { id: 'dragon-shift-true', method: 'draconic', date: '1985/11/10', time: '23:58:41', zone: '-03:00', lat: '33s27', lon: '70w40', hsys: 3, draconicHouses: 'shift', westNodeType: 'true' },
  { id: 'dragon-whole-sidereal', method: 'draconic', date: '1992/07/01', time: '08:35:12', zone: '-04:00', lat: '40n43', lon: '74w00', zodiacal: 1, siderealAyanamsa: 'lahiri', draconicHouses: 'whole' },
];
const cases = [];
for (const { id, method, ...birth } of inputs) {
  const params = { ad: 1, hsys: 1, zodiacal: 0, siderealAyanamsa: '', tradition: false, predictive: false, orb: 2, ...birth };
  const result = await request(method, params);
  const fields = Object.fromEntries(Object.entries({ ...params, after23NewDay: 1, lateZiHourUseNextDay: 1 }).map(([key, value]) => [key, { value }]));
  fields.date = { value: { format: fmt => fmt === 'YYYY/MM/DD' ? params.date : params.date.replace(/\//g, '-') } };
  fields.time = { value: { format: () => params.time } };
  const base = String(buildAstroSnapshotContent(result.chart, fields) || '').trim();
  const expected = [base, specialty(method, result, params)].filter(Boolean).join('\n\n');
  if (!base.includes('[宫位宫头]') || !base.includes('[星与虚点]') || !base.includes('[行星]'))
    throw Error(`${id}: reference snapshot incomplete`);
  cases.push({ id, method, params, result, expected });
  console.log(`${id}: ${expected.length} 字`);
}
writeFileSync(path.join(root, 'web/tests/fixtures/ai-transformed-mount-v313-oracle.json'), JSON.stringify({
  source: 'Installed Starque /astroextra/harmonic and /astroextra/draconic with page specialty sections; synthetic inputs',
  formatterSha256: createHash('sha256').update(readFileSync(path.join(source, 'utils/astroAiSnapshot.js'))).digest('hex'), cases,
}, null, 2) + '\n');
