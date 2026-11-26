// Generate complete headless mount texts using the current reference formatter.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ref = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const original = readFileSync(path.join(ref, 'utils/predictiveAiSnapshot.js'), 'utf8');
const sha = value => createHash('sha256').update(value).digest('hex').toUpperCase();
if (sha(original) !== '6316762409AD0836CFE96B7400409014FA9ADE40A9335127ED8E0EF528967204') throw Error('Reference predictive formatter changed');
const input = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-predictive-oracle.json'), 'utf8'));
const helpers = path.join(root, 'web/src/ai/original');
const body = original.slice(original.indexOf('const DEFAULT_PLANET_INFO_EXPORT'));
const entry = [
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst'))};`,
  `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText'))};`,
  `import {buildHouseCuspLines, buildStarAndLotPositionLines, buildInfoSection, buildPredictiveBirthLines, buildMethodNoteLines} from ${JSON.stringify(path.join(helpers, 'predictive/predictiveBase'))};`,
  `import {appendPlanetHouseInfoById} from ${JSON.stringify(path.join(helpers, 'astro/planetHouseInfo'))};`,
  `import {buildProfectionSummaryLines} from ${JSON.stringify(path.join(helpers, 'astro/profectionSummary'))};`,
  body,
].join('\n');
const bundle = await build({ stdin: { contents: entry, resolveDir: root, sourcefile: 'timed-predictive-oracle.mjs' },
  bundle: true, format: 'esm', platform: 'node', target: 'node18', write: false, logLevel: 'silent' });
const { buildPredictiveSnapshotText } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const cases = {};
for (const key of ['profection', 'solararc', 'solarreturn', 'lunarreturn', 'givenyear']) {
  const fixture = input.cases[key].fixture.predictive;
  const [date, time] = fixture.natalChartObj.params.birth.split(' ');
  const params = { ...fixture.natalChartObj.params, date, time, datetime: '2026-10-18 12:00:00',
    dirZone: ['solarreturn', 'lunarreturn', 'givenyear'].includes(key) ? '-08:00' : fixture.natalChartObj.params.zone,
    ...(['solarreturn', 'lunarreturn', 'givenyear'].includes(key) ? { dirLat: '34n03', dirLon: '118w15' } : {}),
    tmType: 'y', asporb: 2, nodeRetrograde: true,
    ...(key === 'profection' ? { profGrain: 'm', profStart: 'moon' } : {}) };
  cases[key] = { natal: fixture.natalChartObj, result: fixture.result, params,
    expected: buildPredictiveSnapshotText(fixture.natalChartObj, params, fixture.result, key) };
}
writeFileSync(path.join(root, 'web/tests/fixtures/ai-timed-predictive-automatic-v313-oracle.json'),
  JSON.stringify({ referenceSha256: sha(original), cases }, null, 2) + '\n');
console.log(`Generated reference texts for ${Object.keys(cases).join(', ')}`);
