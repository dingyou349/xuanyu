/** Record real, same-input reference/native calculations and reference AI text. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import { createReferenceClient, exactDifferences } from '../audit/lib/reference-client.mjs';

const refRoot = resolve('../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const src = join(refRoot, 'astrostudyui/src');
const read = file => readFileSync(join(src, file), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');
const between = (text, start, end) => {
  const a = text.indexOf(start), b = text.indexOf(end, a + start.length);
  if (a < 0 || b < 0) throw Error(`Reference boundary missing: ${start} / ${end}`);
  return text.slice(a, b);
};
const shared = read('utils/astroAiSnapshot.js');
const entry = [
  `import * as AstroConst from ${JSON.stringify(join(src, 'constants/AstroConst.js'))};`,
  `import { parseLocalDateTimeMs } from ${JSON.stringify(join(src, 'utils/dateTimeParse.js'))};`,
  `import { polarMcOf, POLAR_MC_NOTE } from ${JSON.stringify(join(src, 'utils/wholeSignRulers.js'))};`,
  `import { buildDirectedFigureText } from ${JSON.stringify(join(src, 'utils/directedFigures.js'))};`,
  between(shared, 'export function buildPredictiveBirthLines(', '// [方法说明]'),
  between(shared, 'export const PREDICTIVE_METHOD_NOTES =', '\nexport function buildMethodNoteLines('),
  between(shared, 'export function buildMethodNoteLines(', '\n}') + '\n}',
  `export function snapshot(key, chart, result) {
    const body = buildDirectedFigureText(key, result);
    return [...buildPredictiveBirthHeaderLines(chart), body, '', ...buildCurrentMomentLines(chart),
      ...buildMethodNoteLines(key)].join('\\n').trim();
  }`,
].join('\n');
const bundle = await build({ stdin:{ contents:entry,resolveDir:src,sourcefile:'directed-figures-audit.mjs' },
  bundle:true,platform:'node',format:'esm',write:false,logLevel:'silent' });
const original = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`);

// Same synthetic case as collect-directed-figures-v3132.py BASE, with an
// explicit target time and default/alternative options for each method.
const birth = { date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0 };
const source = { id:'synthetic-directed-figures',kind:'astrology',params:{...birth,date:'1990-01-01'} };
const target = { targetDate:'2010/06/01',targetTime:'12:00:00',withChart:0 };
const cases = [
  {key:'neroman',opts:{nerK:273.18,nerT0:.75,nerKeepDec:0,orb:1}},
  {key:'neroman',opts:{nerK:260,nerT0:1.1,nerKeepDec:1,orb:2}},
  {key:'bezzafigure',opts:{orb:1}}, {key:'bezzafigure',opts:{orb:2}},
  {key:'jayprofection',opts:{jayFrom:-1}}, {key:'jayprofection',opts:{jayFrom:24}},
  {key:'michon',opts:{orb:1,mzSwap:0,mzEqual:0}}, {key:'michon',opts:{orb:1.5,mzSwap:1,mzEqual:1}},
];
const post = async (url, body) => {
  const response = await fetch(url, { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000) });
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}`);
  return response.json();
};
const reference = await createReferenceClient(refRoot);
const refChart = await reference('/chart', birth);
const localChart = await post('http://127.0.0.1:8090/api/v1/pc/operations', {version:1,operation:'astro.chart',params:birth});
const partnerChart = await post('http://127.0.0.1:8090/api/v1/pc/operations',
  {version:1,operation:'astro.chart',params:{...birth,date:'2000/01/01'}});
if (refChart.status !== 200 || Number(refChart.data.ResultCode) !== 0 || Number(localChart.response?.ResultCode) !== 0 ||
    Number(partnerChart.response?.ResultCode) !== 0)
  throw Error('Reference or native natal chart failed');
const natal = refChart.data.Result, localNatal = localChart.response.Result;
const frozenNow = '2026-11-10T04:00:00.000Z';
const RealDate = globalThis.Date, previousTz = process.env.TZ;
process.env.TZ = 'Asia/Shanghai';
class FixedDate extends RealDate { constructor(...args) { super(...(args.length ? args : [frozenNow])); } static now() { return RealDate.parse(frozenNow); } }
try {
  for (const c of cases) {
    const params = {...birth,...target,...c.opts};
    const ref = await reference(`/astroextra/${c.key}`,params,true);
    const nativeParams = {...params,lat:40+43/60,lon:-73.75};
    const local = await post('http://127.0.0.1:8090/api/v1/predict/native', {endpoint:'astro_predictive_native',method:c.key,params:nativeParams});
    if (ref.status !== 200 || !ref.data?.technique || Number(local.ResultCode) !== 0 || !local.Result)
      throw Error(`Calculation failed: ${c.key}`);
    c.params=params; c.reference=ref.data; c.local=local.Result;
    globalThis.Date=FixedDate;
    try { c.expected=original.snapshot(c.key,natal,c.reference); } finally { globalThis.Date=RealDate; }
    c.expectedSha256=hash(c.expected);
  }
} finally {
  globalThis.Date=RealDate;
  if(previousTz===undefined) delete process.env.TZ; else process.env.TZ=previousTz;
}
const files=['utils/directedFigures.js','components/astro/AstroDirectedFigures.js','utils/astroAiSnapshot.js',
  'constants/AstroConst.js','constants/AstroText.js'];
const fixture={source:'Reference live /chart and /astroextra/<method>; local live astro.chart and native methods',
  generator:'scripts/ai-oracle/record-directed-figures-live-v3132.mjs',baseline:'scripts/ai-oracle/collect-directed-figures-v3132.py BASE',
  frozenNow,birth,source,natal,localNatal,partnerNatal:partnerChart.response.Result,cases,
  sourceSha256:Object.fromEntries(files.map(file=>[file,hash(readFileSync(join(src,file)))]))};
const out=resolve('web/tests/fixtures/ai-directed-figures-live-v3132-oracle.json.gz');
writeFileSync(out,gzipSync(JSON.stringify(fixture)));
console.log(JSON.stringify(cases.map(c=>({key:c.key,opts:c.opts,length:c.expected.length,diff:exactDifferences(c.reference,c.local,2)}))));
