// Reference prenatal-syzygy formatting with its two network responses supplied as fixtures.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ref = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source = readFileSync(path.join(ref, 'components/astro/AstroPrenatalSyzygy.js'), 'utf8');
const extra = readFileSync(path.join(ref, 'components/astro/AstroExtraCommon.js'), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex').toUpperCase();
if (hash(source) !== '9B521ABC08C4BD3D66B06B9B7D1155F18831BC5F36B8003E94FEA689E585C2F8') throw Error('Reference prenatal snapshot changed');
if (hash(extra) !== 'F7859C3C75143E17A0AC7F1366D3A90AFF8C4CDC642D2DA9A058366CE7BBCCFB') throw Error('Reference formatter changed');
const slice = (value, from, to) => value.split(/\r?\n/).slice(from - 1, to).join('\n');
const input = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-prog-oracle.json'), 'utf8'));
const fixture = input.cases.prenatalsyzygy.fixture;
const helpers = path.join(root, 'web/src/ai/original/astro/astroAiSnapshot');
const entry = [
  `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText'))};`,
  `import {buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines} from ${JSON.stringify(helpers)};`,
  'const astroAiSnapshot = {buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines};',
  slice(extra, 70, 89), slice(source, 31, 39),
  "export function render(chartObj, s, chart) { if (!chartObj || !s || !s.type) return '';",
  slice(source, 50, 57), slice(source, 66, 82), '}',
].join('\n');
const bundle = await build({ stdin: { contents: entry, resolveDir: root, sourcefile: 'prenatal-oracle.mjs' },
  bundle: true, format: 'esm', platform: 'node', target: 'node18', write: false, logLevel: 'silent' });
const { render } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const RealDate = globalThis.Date;
const fixed = RealDate.parse(input.meta.frozenNow);
const timezone = process.env.TZ;
process.env.TZ = 'Asia/Shanghai';
globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };
let expected;
try { expected = render(fixture.chartObj, fixture.syzygy, fixture.syzygyChart); }
finally { globalThis.Date = RealDate; if (timezone === undefined) delete process.env.TZ; else process.env.TZ = timezone; }
writeFileSync(path.join(root, 'web/tests/fixtures/ai-prenatal-automatic-v313-oracle.json'), JSON.stringify({
  frozenNow: input.meta.frozenNow, referenceSha256: hash(source), ...fixture, expected, expectedSha256: hash(expected),
}, null, 2) + '\n');
console.log(`Generated reference prenatal snapshot: ${hash(expected)}`);
