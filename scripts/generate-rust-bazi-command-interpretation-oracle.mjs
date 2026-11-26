/** Test-only original JS analyses using independently generated Java birth metadata. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const reference = path.resolve(option('--reference-root', ''));
if (!option('--reference-root')) throw new Error('--reference-root is required');
const output = path.resolve(option('--output', 'web/src-tauri/test-data/bazi-command-interpretation-oracle.json'));
if (output === reference || output.startsWith(reference + path.sep)) throw new Error('Read-only reference');
const hash = raw => crypto.createHash('sha256').update(raw).digest('hex');
const sources = [];
function load(name, exports, dependencies = {}) {
  const file = 'astrostudyui/src/utils/' + name + '.js';
  const raw = fs.readFileSync(path.join(reference, file));
  sources.push({file, sha256: hash(raw)});
  const adapted = raw.toString('utf8').replace(/^import[^\r\n]+;\r?\n/gm, '')
    .replace(/export default \w+;/g, '').replace(/export function /g, 'function ');
  return new Function(...Object.keys(dependencies), adapted + '\nreturn {' + exports.join(',') + '};')(...Object.values(dependencies));
}
const tiao = load('baziTiaoHou', ['computeTiaoHou']);
const za = load('baziZaGe', ['computeZaGe']);
const wx = load('baziWuxing', ['computeWuxingStrength']);
const ge = load('baziGejuYongShen', ['computeGejuYongShen'], {...tiao, ...za});
const fen = load('baziFenYe', ['computeFenYe']);
const calendarFile = option('--calendar-oracle', 'web/src-tauri/test-data/bazi-calendar-oracle.json');
const columnsFile = option('--columns-oracle', 'rust/horosa-bazi/test-data/bazi-columns-oracle.json');
const calendarBytes = fs.readFileSync(calendarFile), columnsBytes = fs.readFileSync(columnsFile);
const births = JSON.parse(calendarBytes), columns = JSON.parse(columnsBytes);
const cases = [];
for (const [index, birth] of births.cases.entries()) {
  const phaseType = index % 3, minggongMethod = index % 2 ? 'xingming' : 'shufa';
  const natal = columns.cases.find(row => row.id === `birth-${birth.id}-phase-${phaseType}-${minggongMethod}`);
  if (!natal) throw new Error('Missing natal source ' + birth.id);
  for (const mode of ['derived-common', 'derived-fajue', 'explicit-null']) {
    const params = {...birth.params, phaseType, minggongMethod,
      cangVersion: mode === 'derived-common' ? 'common' : 'fenye',
      fenyeVersion: mode === 'derived-fajue' ? 'fajue' : 'common'};
    if (mode === 'explicit-null') params.daysAfterJie = null;
    // This verifies the Java-calendar command adapter. Full lunarLocal calendar
    // migration is a separate source contract and cannot be inferred from it.
    const elapsed = birth.expected.basisJd - birth.expected.prevJieJd;
    const fenYe = mode === 'explicit-null' ? null : fen.computeFenYe(natal.expected.month.branch.cell, elapsed, params.fenyeVersion);
    const wuxingStat = wx.computeWuxingStrength(natal.expected, {...params, siLingGan: fenYe ? fenYe.ruler.gan : ''});
    cases.push({id: `${birth.id}-${mode}`, params, elapsed,
      expected: {wuxingStat, gejuYongShen: ge.computeGejuYongShen(natal.expected, wuxingStat), fenYe}});
  }
}
const result = {generator: 'generate-rust-bazi-command-interpretation-oracle.mjs',
  method: 'Unchanged original JS helpers plus actual Java calendar/FourColumns inputs; command integration only',
  sources, inputs: [{file:calendarFile,sha256:hash(calendarBytes)},{file:columnsFile,sha256:hash(columnsBytes)}], cases};
fs.mkdirSync(path.dirname(output), {recursive:true});
fs.writeFileSync(output, JSON.stringify(result));
console.log(JSON.stringify({cases:cases.length,sha256:hash(fs.readFileSync(output))}));
