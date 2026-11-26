// Capture one synthetic same-chart comparison without replacing existing oracles.
// This reuses the independent reference-source generators and the live reference
// Java service; it does not import the mobile project's computation functions.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const referenceRoot = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root,
  '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const referenceRevision = execFileSync('git', ['-C', referenceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const base = `{ date: '1990-05-18', time: '16:30:00', zone: '+08:00', lat: 39.9, lon: 116.4,
  gpsLat: 39.9, gpsLon: 116.4, gender: 1, timeAlg: 0, phaseType: 0, godKeyPos: '年',
  after23NewDay: 1, lateZiHourUseNextDay: 1, adjustJieqi: 0 }`;

for (const kind of ['bazi', 'ziwei']) {
  const file = path.join(root, 'scripts/ai-oracle', `gen-${kind}-mount-v313.mjs`);
  let source = readFileSync(file, 'utf8');
  const replace = (pattern, value) => {
    if (!pattern.test(source)) throw Error(`Missing ${pattern} in ${file}`);
    source = source.replace(pattern, value);
  };
  replace(/const root = path\.resolve\(path\.dirname\(fileURLToPath\(import\.meta\.url\)\), '\.\.\/\.\.'\);/, `const root = ${JSON.stringify(root)};`);
  replace(/const base = \{[\s\S]*?\};\r?\nconst cases = \[[\s\S]*?\r?\n\];/, `const base = ${base};\nconst cases = [{ id: 'samechart-default', params: base, options: {} }];`);
  replace(new RegExp(`ai-${kind}-mount-v313-oracle\\.json`, 'g'), `ai-${kind}-samechart-reference.json`);
  if (kind === 'ziwei') {
    const esbuild = pathToFileURL(path.join(root, 'web/node_modules/esbuild/lib/main.js')).href;
    replace(/'\.\.\/\.\.\/web\/node_modules\/esbuild\/lib\/main\.js'/, JSON.stringify(esbuild));
    replace(/lat: '31n12', lon: '121e30'/, `lat: '39n54', lon: '116e24'`);
  }
  await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const target = path.join(root, 'web/tests/fixtures', `ai-${kind}-samechart-reference.json`);
  const fixture = JSON.parse(readFileSync(target, 'utf8'));
  fixture.source = kind === 'bazi' ? 'Reference workspace Bazi engine and formatter' :
    'Live reference Java /ziwei/birth and reference workspace Ziwei formatter';
  fixture.generation = 'node scripts/ai-oracle/gen-bazi-ziwei-samechart.mjs';
  fixture.referenceRevision = referenceRevision;
  fixture.referenceUi = 'This source-based oracle does not identify the separately built reference webpage';
  writeFileSync(target, JSON.stringify(fixture, null, 2) + '\n');
}
