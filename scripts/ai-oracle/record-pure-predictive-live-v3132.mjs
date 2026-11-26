/** Capture five reference snapshot builders against the same live natal chart. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient } from '../audit/lib/reference-client.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ref = path.resolve(repo, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const read = rel => readFileSync(path.join(ref, rel), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');
function between(text, start, end) {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw Error(`Original source boundaries missing: ${start} / ${end}`);
  return text.slice(a, b);
}
const shared = read('utils/astroAiSnapshot.js');
const helpers = [
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst.js'))};`,
  `import { parseLocalDateTimeMs } from ${JSON.stringify(path.join(ref, 'utils/dateTimeParse.js'))};`,
  `import { polarMcOf, POLAR_MC_NOTE } from ${JSON.stringify(path.join(ref, 'utils/wholeSignRulers.js'))};`,
  between(shared, 'export function buildPredictiveBirthLines(', '\n// [方法说明]'),
  between(shared, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(shared, 'export function buildMethodNoteLines(', '\n}') + '\n}',
].join('\n');
const plugins = [{ name: 'original-snapshot-helpers', setup(api) {
  api.onResolve({ filter: /^\.\/astroAiSnapshot$|^reference-snapshot-helpers$/ }, args =>
    args.path === 'reference-snapshot-helpers' || args.importer.startsWith(path.join(ref, 'utils') + path.sep)
      ? { path: 'snapshot', namespace: 'ref' } : undefined);
  api.onLoad({ filter: /.*/, namespace: 'ref' }, () => ({ contents: helpers, resolveDir: ref, loader: 'js' }));
} }];
const persian = read('components/astro/AstroPersianDirected.js');
const entry = [
  `import { buildBalbillusSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/balbillus.js'))};`,
  `import { buildTriplicityRulersSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/triplicityRulers.js'))};`,
  `import { buildKeypointsSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/keypoints120.js'))};`,
  `import { buildLunationPhaseSnapshotText } from ${JSON.stringify(path.join(ref, 'utils/lunationPhase.js'))};`,
  `import moment from 'moment';`,
  `import { momentOfCivilDateTimeStr, civilDateAfterDays } from ${JSON.stringify(path.join(ref, 'utils/civilMoment.js'))};`,
  `import * as AstroConst from ${JSON.stringify(path.join(ref, 'constants/AstroConst.js'))};`,
  `import * as AstroText from ${JSON.stringify(path.join(ref, 'constants/AstroText.js'))};`,
  `import * as astroAiSnapshot from 'reference-snapshot-helpers';`,
  `const birthHeaderLines = c => astroAiSnapshot.buildPredictiveBirthHeaderLines(c);`,
  `const currentMomentLines = (c,x) => astroAiSnapshot.buildCurrentMomentLines(c,x);`,
  `const methodNoteLines = k => astroAiSnapshot.buildMethodNoteLines(k);`,
  // natalParams is in the extracted component segment but the snapshot never
  // calls it. Its UI/network dependency is deliberately not part of the test.
  `const natalClassicalParams = () => ({});`,
  between(persian, 'const RATE = ', '\nclass AstroPersianDirected'),
  `export { buildBalbillusSnapshotText, buildTriplicityRulersSnapshotText, buildKeypointsSnapshotText, buildLunationPhaseSnapshotText };`,
].join('\n');
const names = { balbillus: 'buildBalbillusSnapshotText', triplicityrulers: 'buildTriplicityRulersSnapshotText',
  keypoints: 'buildKeypointsSnapshotText', lunationphase: 'buildLunationPhaseSnapshotText', persiandirected: 'buildPersianDirectedSnapshotText' };
const oldTz = process.env.TZ;
try {
  process.env.TZ = 'Asia/Shanghai';
  const bundled = await build({ stdin: { contents: entry, resolveDir: ref, sourcefile: 'pure-source.mjs' }, plugins,
    write: false, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
  const original = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].contents).toString('base64')}`);
  const birth = { date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0,gender:1 };
  const source = { id:'pure-predictive-live-case',kind:'astrology',params:{
    date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0,
  } };
  const reference = await createReferenceClient(path.resolve(ref, '../..'));
  const remote = await reference('/chart', birth);
  const response = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', {
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({version:1,operation:'astro.chart',params:birth}),
    signal:AbortSignal.timeout(120000),
  });
  const local = await response.json();
  if (remote.status !== 200 || Number(remote.data.ResultCode) !== 0 || !response.ok || Number(local.response?.ResultCode) !== 0)
    throw Error('Live natal chart calculation failed');
  const natal = remote.data.Result, localNatal = local.response.Result;
  const frozenNow = '2026-11-10T04:00:00.000Z';
  const RealDate = globalThis.Date;
  const fixed = RealDate.parse(frozenNow);
  const cases = Object.keys(names).map(key => {
    const opts = {};
    globalThis.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [fixed])); } static now() { return fixed; } };
    let expected;
    try { expected = original[names[key]](natal, opts); } finally { globalThis.Date = RealDate; }
    if (!expected) throw Error(`Reference returned empty text for ${key}`);
    return { key, opts, expected, expectedSha256: hash(expected) };
  });
  const files = ['utils/balbillus.js', 'utils/triplicityRulers.js', 'utils/keypoints120.js', 'utils/lunationPhase.js',
    'components/astro/AstroPersianDirected.js', 'utils/astroAiSnapshot.js', 'utils/civilMoment.js',
    'utils/civilCalendar.js', 'utils/dateTimeParse.js', 'utils/timeLordYears.js', 'utils/wholeSignRulers.js',
    'constants/AstroConst.js', 'constants/AstroText.js', 'divination/data/hellenisticData.js'];
  const fixture = { meta: { generator: 'scripts/ai-oracle/record-pure-predictive-live-v3132.mjs', timezone: 'Asia/Shanghai',
    note: '同一合成案例的参考端和本机真实本命盘；参考正文由原版各技法源码与真实 moment、astronomy-engine 生成。',
    sourceSha256: Object.fromEntries(files.map(file => [file, hash(readFileSync(path.join(ref, file)))])),
    momentSha256: hash(readFileSync(path.join(ref, '../node_modules/moment/moment.js'))),
  }, birth, source, frozenNow, natal, localNatal, cases };
  const out = path.join(repo, 'web/tests/fixtures/ai-pure-predictive-live-v3132-oracle.json.gz');
  writeFileSync(out, gzipSync(JSON.stringify(fixture)));
  console.log(`wrote ${cases.length} complete source goldens to ${path.relative(repo, out)}`);
} finally {
  if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz;
}
