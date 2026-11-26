// Synthetic chart13/chart12 outputs and snapshot text from the installed Starque UI.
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
const { buildAstroSnapshotContent } = await bundle(`export {buildAstroSnapshotContent} from ${JSON.stringify(path.join(source, 'utils/astroAiSnapshot'))};`, '__divisional_reference.cjs');
const { decryptRSA } = await bundle(`export {decryptRSA} from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`, '__divisional_rsa.cjs');

async function request(endpoint, params) {
  const body = JSON.stringify(params);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`http://127.0.0.1:9999/${endpoint}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const data = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  if (!response.ok || data.ResultCode !== 0 || !data.Result?.chart?.objects?.length || data.Result.chart.houses?.length !== 12)
    throw Error(`${endpoint}: reference response incomplete (${response.status})`);
  return data.Result;
}
const inputs = [
  { id: 'default', date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '26n04', lon: '119e19' },
  { id: 'seconds-strong', date: '1987/03/15', time: '12:00:00', zone: '+08:00', lat: '39n54:21', lon: '116e24:18', hsys: 3, strongRecption: 1 },
  { id: 'sidereal', date: '1992/07/01', time: '08:35:12', zone: '-04:00', lat: '40n43', lon: '74w00', zodiacal: 1, siderealAyanamsa: 'lahiri', termsVariant: 1, triplicity: 'Ptolemaic' },
  { id: 'late-zi-southwest', date: '1985/11/10', time: '23:58:41', zone: '-03:00', lat: '33s27', lon: '70w40', after23NewDay: 0, lateZiHourUseNextDay: 0 },
  { id: 'leap-day-india', date: '1904/02/29', time: '00:01:01', zone: '+05:30', lat: '13n05', lon: '80e17', hsys: 0 },
  { id: 'custom-bounds', date: '1976/04/24', time: '16:17:18', zone: '+09:00', lat: '35n41', lon: '139e41',
    termsVariant: 4,
    customTermsDay: Array.from({ length: 12 }, () => [['Mercury', 7], ['Venus', 6], ['Jupiter', 6], ['Mars', 5], ['Saturn', 6]]),
    customTermsNight: Array.from({ length: 12 }, () => [['Saturn', 6], ['Mars', 5], ['Jupiter', 6], ['Venus', 6], ['Mercury', 7]]) },
];
const cases = [];
for (const input of inputs) for (const method of ['chart13', 'chart12']) {
  const { id, ...birth } = input;
  const params = { ad: 1, gpsLat: 0, gpsLon: 0, hsys: 1, zodiacal: 0, siderealAyanamsa: '', tradition: 0,
    strongRecption: 0, simpleAsp: 0, virtualPointReceiveAsp: 0, predictive: 0, name: '', pos: '',
    after23NewDay: 1, lateZiHourUseNextDay: 1, ...birth };
  const chart = await request(method, params);
  const fields = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, { value }]));
  fields.date = { value: { format: fmt => fmt === 'YYYY/MM/DD' ? params.date : params.date.replace(/\//g, '-') } };
  fields.time = { value: { format: () => params.time } };
  const expected = String(buildAstroSnapshotContent(chart, fields) || '').trim();
  if (!expected.includes('[宫位宫头]') || !expected.includes('[星与虚点]') || !expected.includes('[行星]'))
    throw Error(`${id}/${method}: reference snapshot incomplete`);
  cases.push({ id: `${id}-${method}`, method, params, chart, expected });
  console.log(`${id}/${method}: ${expected.length} 字`);
}
writeFileSync(path.join(root, 'web/tests/fixtures/ai-divisional-mount-v313-oracle.json'), JSON.stringify({
  source: 'Installed Starque /chart13 and /chart12 plus utils/astroAiSnapshot.buildAstroSnapshotContent; synthetic inputs',
  formatterSha256: createHash('sha256').update(readFileSync(path.join(source, 'utils/astroAiSnapshot.js'))).digest('hex'), cases,
}, null, 2) + '\n');
