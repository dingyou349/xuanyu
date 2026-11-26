// Import only authentic, public-domain Lingqi text and independently execute
// the reference StarQue JS casting functions for a golden oracle.
// Usage: node scripts/import-lingqi-original.mjs <reference/lingqi-directory>
// Never use fixtures or generated demo text as canonical input.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dir = process.argv[2];
if (!dir) throw new Error('Pass the original StarQue lingqi directory explicitly');
const corpusFile = path.join(dir, 'data', 'lingqiJing.js');
const coreFile = path.join(dir, 'core', 'lingqiCast.js');
const original = fs.readFileSync(corpusFile, 'utf8');
const originalCore = fs.readFileSync(coreFile, 'utf8');
const start = original.indexOf('export const LINGQI_GUA = [');
const end = original.indexOf('\n];', start);
if (start < 0 || end < 0) throw new Error('Original Lingqi corpus changed syntax');
const expr = original.slice(start, end + 3)
  .replace('export const LINGQI_GUA =', 'const LINGQI_GUA =') + '\nLINGQI_GUA';
const rawRows = vm.runInNewContext(expr, Object.create(null));
const guas = JSON.parse(JSON.stringify(rawRows));
if (guas.length !== 125) throw new Error('The source has not exactly 125 gua');
const seen = new Set();
for (const gua of guas) {
  const key = gua.counts.join(',');
  if (seen.has(key) || gua.counts.length !== 3 || !gua.counts.every(x=>Number.isInteger(x)&&x>=0&&x<=4)) throw new Error('Invalid canonical gua '+key);
  if (!gua.name || !gua.yao || !gua.zhu || !gua.shi) throw new Error('Incomplete original classical text');
  seen.add(key);
}
if (seen.size !== 125) throw new Error('Not all 0..4³ patterns exist');

const forge = { md: { sha256: { create: () => {
  let str = '';
  return { update: (input) => { str += input; },
    digest: () => ({ toHex: () => createHash('sha256').update(str, 'utf8').digest('hex') }) };
}}}};
const core = originalCore.replace(/^import.*$/gm, '').replace(/\bexport /g, '') +
  '\n({ castLingqi, facesFromCounts, sanCaiOf, computeTimeSeed, resolveLingqiSeed, isWuDay, splitVerse })';
const originalFns = vm.runInNewContext(core, { forge });
const seeds = ['', '42', '0', 'seed-甲子-1', 't-192810223', 'rnd-4294967295'];
for (let i=0; i<120; i++) seeds.push('starque-lingqi-' + i);
const cases = seeds.map(seed => ({ seed,
  expected: JSON.parse(JSON.stringify(originalFns.castLingqi(seed))) }));
const structuralCases = guas.map(gua => ({
  counts: gua.counts,
  expected: JSON.parse(JSON.stringify(originalFns.sanCaiOf(gua.counts))),
  expectedGuaId: gua.id,
  expectedGuaName: gua.name,
  expectedGuaYao: gua.yao,
}));
// Independent source execution: pinned time-seed, Wu-day warning and all
// original verses. The source accepts Moment-like date/time value objects.
const timeInputs=[
  ['2026-08-10','15:29:11'],['1969-07-20','20:17:00'],
  ['2000-02-29','00:00:00'],['1987-09-04','23:48:51'],
  ['2024-12-31','23:59:59'],['2026-10-10','06:07:33']
];
const timeCases=timeInputs.map(([date,time])=>{
  const [y,mo,da]=date.split('-');
  const [h,mi]=time.split(':');
  const fields={
    date:{value:{format:(mask)=>({YYYY:y,MM:mo,DD:da})[mask]}},
    time:{value:{format:(mask)=>({HH:h,mm:mi})[mask]}},
  };
  return {date,time,expectedSeed:'t-'+originalFns.computeTimeSeed(fields),
    expectedResolved:originalFns.resolveLingqiSeed('time_seed',null,fields)};
});
const wuInputs=[
  null, {}, {dayGanZi:'戊午'}, {dayGanZi:'甲午'},
  {bazi:{day:{stem:{cell:'戊'}}}}, {bazi:{day:{stem:{cell:'甲'}}}}
];
const wuCases=wuInputs.map(input=>({input,expected:originalFns.isWuDay(input)}));
const verseCases=guas.flatMap(gua=>
  [{id:gua.id,field:'shi',text:gua.shi},{id:gua.id,field:'shiEx',text:gua.shiEx}])
  .filter(item=>item.text)
  .map(item=>({...item,expected:JSON.parse(JSON.stringify(originalFns.splitVerse(item.text)))}));

// Original specialist character map for presentation only; never reinterpret
// the original corpus. The original rules deliberately preserve 乾 and 炁.
const simpFile = path.join(dir, 'data', 'lingqiT2S.js');
const simpSource = fs.readFileSync(simpFile, 'utf8');
const simpStart = simpSource.indexOf('export const LINGQI_T2S = {');
const simpEnd = simpSource.indexOf('\n};', simpStart);
if (simpStart < 0 || simpEnd < 0) throw new Error('Original simp mapping syntax changed');
const simpExpr = simpSource.slice(simpStart, simpEnd + 3)
  .replace('export const LINGQI_T2S =', 'const LINGQI_T2S =') + '\nLINGQI_T2S';
const simpMap = JSON.parse(JSON.stringify(vm.runInNewContext(simpExpr)));
if (Object.keys(simpMap).length < 400 || simpMap['乾'] || simpMap['炁'])
  throw new Error('Source T2S map is missing canonical glyph rules');
const simpPath = path.resolve(root, '../web/src/renderers/lingqi/lingqiT2SOriginal.json');
fs.writeFileSync(simpPath, JSON.stringify(simpMap, null, 2) + '\n', 'utf8');

const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
const generatedAt = {
  provenance: 'Original Horosa-Web / astrostudyui/src/components/lingqi, not mobile fixtures',
  sourceCorpusSha256: sha(Buffer.from(original)),
  sourceAlgorithmSha256: sha(Buffer.from(originalCore)),
};
const out = path.resolve(root, '../web/src-tauri/src/lingqi_gua_source.json');
const oracle = path.resolve(root, '../web/src-tauri/test-data/lingqi-original-oracle.json');
fs.writeFileSync(out, JSON.stringify(guas, null, 2) + '\n', 'utf8');
fs.writeFileSync(oracle, JSON.stringify({ ...generatedAt, seededCases:cases, structuralCases, timeCases, wuCases, verseCases }, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ guas:guas.length, seedCases:cases.length, structuralCases:structuralCases.length, ...generatedAt }));
