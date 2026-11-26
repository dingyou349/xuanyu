// Generate the current reference ephemeris text using a synthetic complete response.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ref = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source = readFileSync(path.join(ref, 'components/astro/AstroEphemeris.js'), 'utf8');
const extra = readFileSync(path.join(ref, 'components/astro/AstroExtraCommon.js'), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex').toUpperCase();
if (hash(source) !== '5D7CD5529CFEE9FB7CC4EC090E77298CA816D56A3B56125232CC7A5834B939CD') throw Error('Reference ephemeris changed');
if (hash(extra) !== 'F7859C3C75143E17A0AC7F1366D3A90AFF8C4CDC642D2DA9A058366CE7BBCCFB') throw Error('Reference formatter changed');
const slice = (value, from, to) => value.split(/\r?\n/).slice(from - 1, to).join('\n');
const input = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-prog-oracle.json'), 'utf8'));
const fixture = structuredClone(input.cases.ephemeris.fixture);
const ingress = fixture.ephemerisResult.ingresses[0];
delete ingress.sign; delete ingress.signlon; ingress.lon = 209.9999;
const station = fixture.ephemerisResult.stations[0];
delete station.sign; delete station.signlon; station.lon = 246.54;
const helpers = path.join(root, 'web/src/ai/original/astro/astroAiSnapshot');
const entry = [
  `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText'))};`,
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst'))};`,
  `import {buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines} from ${JSON.stringify(helpers)};`,
  'const astroAiSnapshot = {buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines};',
  slice(extra, 70, 89), slice(source, 23, 29), slice(source, 118, 130), slice(source, 133, 149),
  "export function render(chartObj, o, r) { if (!chartObj || !r) return '';",
  slice(source, 53, 99), '}',
].join('\n');
const bundle = await build({ stdin: { contents: entry, resolveDir: root, sourcefile: 'ephemeris-oracle.mjs' },
  bundle: true, format: 'esm', platform: 'node', target: 'node18', write: false, logLevel: 'silent' });
const { render } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const RealDate = globalThis.Date;
const fixed = RealDate.parse(input.meta.frozenNow);
const timezone = process.env.TZ;
process.env.TZ = 'Asia/Shanghai';
globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };
let expected;
try { expected = render(fixture.chartObj, fixture.opts, fixture.ephemerisResult); }
finally { globalThis.Date = RealDate; if (timezone === undefined) delete process.env.TZ; else process.env.TZ = timezone; }
writeFileSync(path.join(root, 'web/tests/fixtures/ai-ephemeris-automatic-v313-oracle.json'), JSON.stringify({
  frozenNow: input.meta.frozenNow, referenceSha256: hash(source), ...fixture, expected, expectedSha256: hash(expected),
}, null, 2) + '\n');
console.log(`Generated reference ephemeris snapshot: ${hash(expected)}`);
