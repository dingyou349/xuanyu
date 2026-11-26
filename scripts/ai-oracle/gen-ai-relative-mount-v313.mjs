// Synthetic relationship charts and AI text from the installed Starque reference.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const file = path.join(source, 'components/astro/AstroRelative.js');
const contents = readFileSync(file, 'utf8');
const start = contents.indexOf('function round3(');
const end = contents.indexOf('// 合盘请求的古典口径段', start);
if (start < 0 || end < 0) throw Error('Reference snapshot function boundaries not found');
const code = `import {astroMsgText as msg} from ${JSON.stringify(path.join(source, 'components/astro/AstroHelper'))};
import * as AstroConst from ${JSON.stringify(path.join(source, 'constants/AstroConst'))};
import {buildAstroSnapshotContent} from ${JSON.stringify(path.join(source, 'utils/astroAiSnapshot'))};
${contents.slice(start, end)}`;
const out = await build({ stdin: { contents: code, resolveDir: source, loader: 'jsx' }, bundle: true,
  platform: 'node', format: 'cjs', write: false, logLevel: 'silent', loader: { '.js': 'jsx' }, alias: {
    'opencc-js/dist/umd/cn2t.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/cn2t.js'),
    'opencc-js/dist/umd/t2cn.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/t2cn.js'),
  } });
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const mod = new Module(path.join(root, '__relative_reference.cjs'));
mod.filename = path.join(root, '__relative_reference.cjs'); mod.paths = Module._nodeModulePaths(root);
mod._compile(out.outputFiles[0].text, mod.filename);

const pairs = {
  ordinary: [
    { date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: 26.066666666666666, lon: 119.31666666666666 },
    { date: '1987/03/15', time: '12:00:00', zone: '+08:00', lat: 39.9, lon: 116.4 },
  ],
  polar: [
    { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: 75, lon: 119.31666666666666 },
    { date: '1987/03/15', time: '12:00:00', zone: '+08:00', lat: 26.066666666666666, lon: 119.31666666666666 },
  ],
};
const inputs = [
  { id: 'compare-default', tab: 'Comp', pair: 'ordinary', options: { hsys: 1, zodiacal: 0 } },
  { id: 'compare-sidereal', tab: 'Comp', pair: 'ordinary', options: { hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', termsVariant: 1, triplicity: 'Ptolemaic' } },
  { id: 'composite-default', tab: 'Composite', pair: 'ordinary', options: { hsys: 1, zodiacal: 0 } },
  { id: 'composite-sidereal', tab: 'Composite', pair: 'ordinary', options: { hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', termsVariant: 1, triplicity: 'Ptolemaic' } },
  { id: 'composite-whole-family', tab: 'Composite', pair: 'ordinary', options: { hsys: 24, zodiacal: 0 } },
  { id: 'composite-polar', tab: 'Composite', pair: 'polar', options: { hsys: 3, zodiacal: 0 } },
  { id: 'influence-default', tab: 'Synastry', pair: 'ordinary', options: { hsys: 1, zodiacal: 0 } },
  { id: 'influence-sidereal', tab: 'Synastry', pair: 'ordinary', options: { hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', termsVariant: 1, triplicity: 'Ptolemaic' } },
  { id: 'score-default', tab: 'Score', pair: 'ordinary', options: { hsys: 1, zodiacal: 0 } },
  { id: 'score-sidereal', tab: 'Score', pair: 'ordinary', options: { hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri' } },
];
const cases = [];
for (const item of inputs) {
  const [inner, outer] = pairs[item.pair];
  const params = { inner, outer, ...item.options, ...(item.tab === 'Score' ? {} : { relative: item.tab === 'Comp' ? 0 : item.tab === 'Composite' ? 1 : 2 }) };
  const response = await fetch(`http://127.0.0.1:8899/${item.tab === 'Score' ? 'astroextra/relative' : 'modern/relative'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params), signal: AbortSignal.timeout(120000) });
  const result = await response.json();
  const complete = item.tab === 'Score' ? typeof result.score === 'number' : item.tab === 'Composite' ? result.chart : result.inner?.chart && result.outer?.chart;
  if (!response.ok || result.err || !complete)
    throw Error(`${item.id}: reference response incomplete (${response.status})`);
  const record = (name, birth) => ({ record: { name, birth: `${birth.date.replaceAll('/', '-')} ${birth.time}`, lon: birth.lon, lat: birth.lat } });
  const header = { hsys: params.hsys, zodiacal: params.zodiacal, siderealAyanamsa: params.siderealAyanamsa || '', unifiedByA: true };
  const snapshot = { currentTab: item.tab, chartA: record('合成甲', inner), chartB: record('合成乙', outer), params: header, result };
  const expected = mod.exports.buildRelativeSnapshotText(snapshot);
  const marker = { Comp: '[比较盘-星盘A]', Composite: '[合成图盘]', Synastry: '[影响图盘-星盘A]', Score: '[关系量化]' }[item.tab];
  if (!expected.includes('[关系起盘信息]') || !expected.includes(marker))
    throw Error(`${item.id}: reference text incomplete`);
  cases.push({ id: item.id, tab: item.tab, params, snapshot, expected });
  console.log(`${item.id}: ${expected.length} 字${result.compositeHouseNote ? `；${result.compositeHouseNote}` : ''}`);
}
const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex');
writeFileSync(path.join(root, 'web/tests/fixtures/ai-relative-mount-v313-oracle.json'), JSON.stringify({
  source: 'Installed Starque /modern/relative and AstroRelative.buildRelativeSnapshotText; synthetic inputs',
  relativeFormatterSha256: sha256(file), astroFormatterSha256: sha256(path.join(source, 'utils/astroAiSnapshot.js')), cases,
}, null, 2) + '\n');
