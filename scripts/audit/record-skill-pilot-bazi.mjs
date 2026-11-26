/** Independently execute original UI BaZi source; never load candidate code. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const esbuild = require('../../web/node_modules/esbuild');
const args = process.argv.slice(2);
const option = name => { const at = args.indexOf(name); if (at < 0 || !args[at + 1]) throw Error(`${name} is required`); return path.resolve(args[at + 1]); };
const reference = option('--reference-root');
const lunar = option('--lunar-module');
const output = option('--output');
if (fs.existsSync(output)) throw Error('Refusing to overwrite an original capture');
if (output === reference || output.startsWith(reference + path.sep)) throw Error('Capture must be outside the original source');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const entry = path.join(reference, 'astrostudyui/src/utils/baziLunarLocal.js');
const built = esbuild.buildSync({ entryPoints: [entry], bundle: true, write: false, format: 'cjs', platform: 'node',
  metafile: true, logLevel: 'silent', alias: { 'lunar-javascript': path.join(lunar, 'index.js') } });
const sources = Object.keys(built.metafile.inputs).map(file => ({ file: path.resolve(file), sha256: hash(fs.readFileSync(file)) }));
const source = built.outputFiles[0].text;
const common = { date: '1990-05-18', time: '23:30:00', zone: '+08:00', lat: '31n38', lon: '118e27', phaseType: 0, minggongMethod: 'shufa' };
const inputs = [
  { id: 'option-1-1-1-1-0-shufa', input: { ...common, gender: 1, timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1 } },
  { id: 'option-0-0-0-0-0-shufa', input: { ...common, gender: 0, timeAlg: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 } },
];
class OriginalClock extends Date { constructor(...values) { super(...(values.length ? values : [Date.UTC(2026, 5, 15, 12)])); } }
const cases = inputs.map(({ id, input }) => {
  const module = { exports: {} };
  vm.runInNewContext(source, { module, exports: module.exports, Date: OriginalClock }, { timeout: 30_000 });
  const result = module.exports.buildLocalBaziResult(input);
  if (!result?.bazi?.fourColumns) throw Error(`Original source failed: ${id}`);
  return { id, input, result, resultSha256: hash(Buffer.from(JSON.stringify(result))) };
});
const record = { recordedAt: new Date().toISOString(), method: 'original source bundled in memory, fresh VM per explicit birth, only no-argument Date fixed to 2026-06-15T12:00Z',
  referenceRoot: reference, sources,
  lunar: { version: JSON.parse(fs.readFileSync(path.join(lunar, 'package.json'), 'utf8')).version, sha256: hash(fs.readFileSync(path.join(lunar, 'lunar.js'))) }, cases };
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, zlib.gzipSync(JSON.stringify(record)), { flag: 'wx' });
console.log(`Recorded ${cases.length} original cases and ${sources.length} source hashes: ${output}`);
