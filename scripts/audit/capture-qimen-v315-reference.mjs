import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const { build } = require('../../web/node_modules/esbuild');
const reference = path.resolve(process.argv[2] ?? path.join(root, '../Horosa-Web-App-comprehensively-improved-Windows'));
const tag = 'v3.15.0';
const commit = 'b4c252f0d8aa7844c2983baf4bc727f72e2670fc';
const prefix = 'local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui';
const ui = path.join(reference, prefix);
const git = (...args) => execFileSync('git', ['-C', reference, ...args], { encoding: 'utf8' }).trim();
if (git('rev-parse', tag + '^{commit}') !== commit) throw Error('Unexpected reference tag');
git('diff', '--quiet', commit, '--', prefix + '/src', prefix + '/package.json', prefix + '/package-lock.json');

const bundle = await build({
  stdin: {
    contents: "import { calcDunJia, buildDunJiaSnapshotText } from './DunJiaCalc.js'; module.exports = { calcDunJia, buildDunJiaSnapshotText };",
    loader: 'js',
    resolveDir: path.join(ui, 'src/components/dunjia'),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  plugins: [{
    name: 'reference-opencc-bundles',
    setup(builder) {
      builder.onResolve({ filter: /^opencc-js\/dist\/umd\/(cn2t|t2cn)\.js$/ },
        ({ path: specifier }) => ({ path: path.join(ui, 'node_modules', specifier) }));
    },
  }],
});
const compiled = { exports: {} };
new Function('module', 'require', bundle.outputFiles[0].text)(compiled, createRequire(path.join(ui, 'package.json')));
const { calcDunJia, buildDunJiaSnapshotText } = compiled.exports;

const file = readFileSync(path.join(root, 'rust/horosa-qimen/test-data/qimen-all-families-original-module-oracle.json.gz'));
const historical = JSON.parse(gunzipSync(file));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const sortedJson = value => JSON.stringify(value, (_key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
  ? Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]]))
  : entry);
const cases = historical.cases.map(({ id, inputs }) => {
  const { date, time, options, nongli, context } = inputs;
  const fields = { date: { value: { format: () => date } }, time: { value: { format: () => time } }, zone: { value: '+08:00' } };
  // Earlier captures passed the 23:00 choice as daySwitch. Send it explicitly to the newer entry.
  const replay = { ...options, after23NewDay: options.after23NewDay ?? options.daySwitch ?? 0,
    lateZiHourUseNextDay: options.lateZiHourUseNextDay ?? 1 };
  const pan = calcDunJia(fields, nongli, replay, context);
  const text = buildDunJiaSnapshotText(pan);
  if (!pan?.cells?.length || !text) throw Error(`No reference result for case ${id}`);
  return { id, pan: sha256(sortedJson(pan)), text: sha256(text) };
});
const capture = gzipSync(JSON.stringify({ tag, commit, historicalSha256: sha256(file), cases }));
const output = path.join(root, 'web/tests/fixtures/qimen-module-v315-reference.json.gz');
writeFileSync(output, capture);
console.log(`Captured ${cases.length} full reference charts and texts at ${tag}: ${sha256(capture)}`);
