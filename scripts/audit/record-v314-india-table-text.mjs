// Execute only original v3.14 text builders, never our native or frontend port.
// Usage: node scripts/audit/record-v314-india-table-text.mjs <reference-root>
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const require=createRequire(new URL('../../web/package.json',import.meta.url));
const {build}=require('esbuild');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
if(!process.argv[2])throw Error('Pass the v3.14 reference root');
const src=path.resolve(process.argv[2],'astrostudyui/src');
const built=await build({stdin:{contents:`export {buildYogaTableLines,buildExtraTableLines,buildTransitEventLines} from './utils/indiaExtraTables.js';`,resolveDir:src,sourcefile:'v314-india-text-oracle.js'},
  bundle:true,write:false,platform:'node',format:'cjs',packages:'external',treeShaking:true,metafile:true,logLevel:'silent'});
const mod={exports:{}};
vm.runInThisContext(`(function(require,module,exports){${built.outputFiles[0].text}\n})`)(require,mod,mod.exports);
const r=mod.exports;
const native=JSON.parse(await fs.readFile(path.join(root,'rust/horosa-india/test-data/india-tables-v314.json'),'utf8'));
const sources={};
for(const f of Object.keys(built.metafile.inputs)){
  const abs=path.resolve(f);
  if(abs.startsWith(src+path.sep)&&!abs.endsWith('v314-india-text-oracle.js'))sources[path.relative(src,abs).replaceAll('\\','/')]=createHash('sha256').update(await fs.readFile(abs)).digest('hex');
}
const cases=native.cases.map(c=>({name:c.name,extra:c.extra,yoga:c.yoga,
  extraLines:r.buildExtraTableLines(c.extra),yogaLines:r.buildYogaTableLines(c.yoga)}));
const transits=native.transits.map(c=>{
  const entry={start:c.params.transitStart||c.params.date,transitPlanet:c.params.transitPlanet||'all',transitKind:c.params.transitKind||'sign',transitDays:c.result.days,
    ayanamsa:c.params.siderealAyanamsa||c.params.siderealMode||'lahiri',result:c.result};
  return {name:c.name,entry,lines:r.buildTransitEventLines(entry)};
});
const output=path.join(root,'web/tests/fixtures/india-table-text-v314.json');
await fs.writeFile(output,JSON.stringify({schema:1,basis:'Original v3.14 text functions over independent Python reference payloads.',sources,cases,transits}));
console.log(JSON.stringify({cases:cases.length,transits:transits.length,sources:Object.keys(sources).length,bytes:(await fs.stat(output)).size}));
