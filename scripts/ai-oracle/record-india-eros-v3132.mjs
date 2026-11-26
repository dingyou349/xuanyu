// Capture the reference service's India lots for independent day and night charts.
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
const bundled = await build({ stdin: {
  contents: `export { decryptRSA } from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`,
  resolveDir: source, loader: 'js',
}, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const module = new Module(path.join(root, '__india_eros_rsa.cjs'));
module.filename = path.join(root, '__india_eros_rsa.cjs');
module.paths = Module._nodeModulePaths(root);
module._compile(bundled.outputFiles[0].text, module.filename);
const { decryptRSA } = module.exports;

const common = { date: '1990/05/18', ad: 1, zone: '+08:00', lat: '39n54', lon: '116e24',
  gpsLat: 0, gpsLon: 0, hsys: 0, indiaHsys: 0, indiaAyanamsa: 'lahiri', ayanamsa: 'lahiri',
  siderealMode: 'lahiri', zodiacal: 1, tradition: 0, predictive: 0, chartnum: 1,
  transitDate: '2026/11/10', tajakaYear: 2026 };
const cases = [];
for (const [id, time] of [['beijing-day', '16:30:00'], ['beijing-night', '02:00:00']]) {
  const params = { ...common, time };
  const body = JSON.stringify(params);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch('http://127.0.0.1:9999/india/chart', { method: 'POST', headers, body, signal: AbortSignal.timeout(120000) });
  const raw = await response.text();
  const data = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  if (!response.ok || data.ResultCode !== 0 || !Array.isArray(data.Result?.lots)) throw Error(`Reference ${id}: ${response.status}`);
  const selected = data.Result.lots.filter(lot => ['Pars Eros', 'Pars Venus'].includes(lot.id));
  if (selected.length !== 2) throw Error(`Reference ${id}: missing lots`);
  cases.push({ id, params, isDiurnal: data.Result.chart.isDiurnal, lots: selected });
  console.log(JSON.stringify({ id, isDiurnal: data.Result.chart.isDiurnal,
    lots: selected.map(({ id: name, lon, sign, house }) => ({ id: name, lon, sign, house })) }));
}
writeFileSync(path.join(root, 'rust/horosa-india/test-data/india-eros-live-v3132.json'), JSON.stringify({
  source: '9999 reference /india/chart, synthetic Beijing day and night',
  cases,
}, null, 2) + '\n');
