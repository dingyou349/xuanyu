// Execute only original text builders over independent Python reference results.
// Usage: node scripts/audit/record-v314-mundane-babylon-text.mjs <reference-root>
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(new URL('../../web/package.json',import.meta.url));
const {build}=require('esbuild');
if(!process.argv[2])throw Error('Pass the v3.14 reference root');
const src=path.resolve(process.argv[2],'astrostudyui/src');
const hash=s=>createHash('sha256').update(s).digest('hex');
const babylon=await fs.readFile(path.join(src,'utils/babylonAiSnapshot.js'),'utf8');
const slice=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<=i)throw Error(`Missing source boundary ${a}`);return s.slice(i,j);};
const pureBabylon=slice(babylon,'const SKY_PLANET_CN =','export async function fetchBabylonSkyTables')+'\n'+slice(babylon,'export function buildBabylonSkySection','// 命盘挂载 headless');
const built=await build({stdin:{contents:`export * from './utils/mundaneCycles.js';\n${pureBabylon}`,resolveDir:src,sourcefile:'v314-cycle-text-oracle.js'},bundle:true,write:false,platform:'node',format:'cjs',packages:'external',metafile:true,logLevel:'silent'});
const mod={exports:{}};
vm.runInThisContext(`(function(require,module,exports){${built.outputFiles[0].text}\n})`)(require,mod,mod.exports);
const r=mod.exports,sources={'utils/babylonAiSnapshot.js':hash(babylon)};
for(const name of Object.keys(built.metafile.inputs)){
  const abs=path.resolve(name);
  if(abs.startsWith(src+path.sep)&&!abs.endsWith('v314-cycle-text-oracle.js'))sources[path.relative(src,abs).replaceAll('\\','/')]=hash(await fs.readFile(abs));
}
const native=async name=>JSON.parse(await fs.readFile(path.join(root,`rust/horosa-western/test-data/${name}-v314.json`),'utf8'));
const mundane=await native('mundane-cycles'),sky=await native('babylon-tables');
const cases=mundane.cases.map(c=>({name:c.name,text:r.buildMundaneCycleText(c.result,c.params)}));
const skies=sky.cases.map(c=>({name:c.name,lines:r.buildBabylonSkySection(c.result)}));
const stamps=['-0501-12-27 14:25:34','0001-01-01 00:02:00','2026-11-14 04:20:00','unknown',''];
const visibility=[null,{polar:true},{visible:null},{visible:false,since:'-0501-12-27 14:25:34'}, {visible:true,since:'1950-01-01 05:00:00',visibleByTwilight:true,twilight:2}];
const output={schema:1,basis:'Original v3.14 JavaScript text over independent Python reference payloads; no native or local port executed.',sources,cases,skies,
  stamps:stamps.map(value=>({value,minute:r.babylonStampMinute(value),monthDay:r.babylonMonthDayMinute(value)})),visibility:visibility.map(value=>({value,text:r.babylonVisibilityNote(value)}))};
const out=path.join(root,'web/tests/fixtures/mundane-babylon-text-v314.json');
await fs.writeFile(out,JSON.stringify(output));
console.log(JSON.stringify({cases:cases.length,skies:skies.length,sources:Object.keys(sources).length,bytes:(await fs.stat(out)).size}));
