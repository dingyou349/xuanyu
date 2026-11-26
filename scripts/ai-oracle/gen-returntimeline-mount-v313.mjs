// Build a 12-year automatic-mount oracle from the reference formatter.
// Only the network response is replaced with the synthetic rows below.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ref = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source = readFileSync(path.join(ref, 'components/astro/AstroReturnTimeline.js'), 'utf8');
const extra = readFileSync(path.join(ref, 'components/astro/AstroExtraCommon.js'), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex').toUpperCase();
if (hash(source) !== '6CE110A28E832A96DF8676394B19028B67AB090410F21455DBF83A9C7AA5D923') throw Error('Reference return timeline changed');
if (hash(extra) !== 'F7859C3C75143E17A0AC7F1366D3A90AFF8C4CDC642D2DA9A058366CE7BBCCFB') throw Error('Reference formatter changed');
const slice = (value, from, to) => value.split(/\r?\n/).slice(from - 1, to).join('\n');
const input = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-prog-oracle.json'), 'utf8'));
const original = input.cases.returntimeline.fixture;
const rows = Array.from({ length: 12 }, (_, index) => {
  const row = structuredClone(original.rows[index % original.rows.length]);
  const year = 2026 + index;
  row.year = year;
  row.solarReturn.datetime = String(year) + row.solarReturn.datetime.slice(4);
  row.lunarReturn.datetime = String(year) + row.lunarReturn.datetime.slice(4);
  return row;
});
{
  const helpers = path.join(root, 'web/src/ai/original/astro/astroAiSnapshot');
  const entry = [
    `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText'))};`,
    `import {buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines} from ${JSON.stringify(helpers)};`,
    'const astroAiSnapshot = {buildPredictiveBirthHeaderLines, buildCurrentMomentLines, buildMethodNoteLines};',
    slice(extra, 70, 89), slice(source, 14, 16),
    "export function render(chartObj, rows) { if (!chartObj || !rows.length) return ''; const o = {startYear: 2026, count: 12};",
    slice(source, 31, 44), '}',
  ].join('\n');
  const bundle = await build({ stdin: { contents: entry, resolveDir: root, sourcefile: 'returntimeline-oracle.mjs' },
    bundle: true, format: 'esm', platform: 'node', target: 'node18', write: false, logLevel: 'silent' });
  const { render } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
  const RealDate = globalThis.Date;
  const fixed = RealDate.parse(input.meta.frozenNow);
  const timezone = process.env.TZ;
  process.env.TZ = 'Asia/Shanghai';
  globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };
  let expected;
  try { expected = render(original.chartObj, rows); }
  finally { globalThis.Date = RealDate; if (timezone === undefined) delete process.env.TZ; else process.env.TZ = timezone; }
  writeFileSync(path.join(root, 'web/tests/fixtures/ai-returntimeline-automatic-v313-oracle.json'), JSON.stringify({
    frozenNow: input.meta.frozenNow, referenceSha256: hash(source), chart: original.chartObj, rows, expected, expectedSha256: hash(expected),
  }, null, 2) + '\n');
  console.log(`Generated reference 12-year return timeline: ${rows.length} rows, ${hash(expected)}`);
}
