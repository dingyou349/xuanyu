// Execute untouched reference modules. No local port is loaded to create these expectations.
// Usage: node scripts/audit/record-v314-acg-layers.mjs <reference-root>
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
if(!process.argv[2])throw Error('Pass the reference root');
const src=path.resolve(process.argv[2],'astrostudyui/src');
const localRequire=createRequire(new URL('../../web/package.json',import.meta.url));
const refRequire=createRequire(path.join(src,'../package.json'));
const {build}=localRequire('esbuild');
const built=await build({stdin:{contents:`export * from './utils/acgLayers';\nexport {buildBands} from './utils/astroClassicalDerived';\nexport * from './utils/civilMoment';\nexport * from './components/acg/acgLabelClamp';`,resolveDir:src,sourcefile:'v314-acg-layers-oracle.js'},
  bundle:true,write:false,platform:'node',format:'cjs',packages:'external',metafile:true,logLevel:'silent'});
const mod={exports:{}};
vm.runInThisContext(`(function(require,module,exports){${built.outputFiles[0].text}\n})`)(
  name=>name==='moment'?refRequire(name):localRequire(name),mod,mod.exports);
const r=mod.exports;
const sources={};
for(const name of Object.keys(built.metafile.inputs)){
  const abs=path.resolve(name);
  if(abs.startsWith(src+path.sep)&&!abs.endsWith('v314-acg-layers-oracle.js'))sources[path.relative(src,abs).replaceAll('\\','/')]=createHash('sha256').update(await fs.readFile(abs)).digest('hex');
}
const latitude=[];
for(const hours of [null,'',-1,11.999999,12,12.25,13,13.5,14,14.5,15,15.5,16,18,18.5,20,21,24,24.000001,'bad']){
  for(const obliquity of [null,0,-23.44,23.44,23.85,r.PTOLEMY_OBLIQUITY])latitude.push({hours,obliquity,expected:r.latitudeForLongestDay(hours,obliquity)});
}
const climes=[];
for(const mode of ['off','klimata','parallels','bogus'])for(const obliquityMode of ['date','ptolemy'])for(const obliquity of [null,0,-1,22.5,23.44,23.856,24.5,'bad']){
  climes.push({mode,obliquityMode,obliquity,lines:r.climesLines(mode,obliquityMode,obliquity),summary:r.climesSummaryLines(mode,obliquityMode,obliquity)});
}
const eclipse=JSON.parse(await fs.readFile(path.join(root,'rust/horosa-western/test-data/acg-eclipse-v314.json'),'utf8'));
const eclipses=eclipse.cases.map(c=>({name:c.name,value:c.expected,summary:r.eclipseSummaryLines(c.expected),width:r.eclipseBandWidthKm(c.expected)}));
for(const value of [null,{}, {central:true,greatest:{lat:0,lon:179},north:[{lat:1,lon:178},{lat:1,lon:-179}],south:[{lat:-1,lon:178},{lat:-1,lon:-179}]},
  {central:false,greatest:{lat:0,lon:0},track:[],type:'partial'},
  {...eclipse.cases[0].expected,north:[]}])eclipses.push({name:'boundary-'+eclipses.length,value,summary:r.eclipseSummaryLines(value),width:r.eclipseBandWidthKm(value)});
const dates=['1990/01/01','0001/01/31','-0001/12/31','-0300/03/10','0050/03/10','1500/02/29','1582/10/04','2024/02/29','12000/01/31','0000/01/01','garbage'].map(value=>{
  const m=r.labelMomentOfCivilDateStr(value);
  return {value,valid:m.isValid(),label:m.isValid()?m.format('YYYY/MM/DD'):'',next:m.isValid()?r.addLabelMonths(m,1).format('YYYY/MM/DD'):''};
});
const clamps=[];
for(const [x,y,w,h] of [[1,2,320,160],[319,159,320,160],[100,60,320,160],[0,0,10,10],[2,3,0,0]]){
  const box={x:-24,y:-7,width:48,height:14},pad={x:3.5,y:2};
  clamps.push({x,y,w,h,box,pad,expected:r.clampChipTranslate(x,y,box,pad,w,h)});
}
const out={basis:'Untouched reference v3.14 JS over independent Python eclipse captures',sources,
  constants:{PTOLEMY_OBLIQUITY:r.PTOLEMY_OBLIQUITY,CLIMES_MODES:r.CLIMES_MODES,CLIMES_OBLIQUITY:r.CLIMES_OBLIQUITY,ECLIPSE_MODES:r.ECLIPSE_MODES,ECLIPSE_FILTERS:r.ECLIPSE_FILTERS},
  steps:r.longestDaySteps(),bands:r.buildBands(),latitude,climes,eclipses,dates,clamps};
await fs.writeFile(path.join(root,'web/tests/fixtures/acg-layers-v314.json'),JSON.stringify(out));
console.log(JSON.stringify({latitude:latitude.length,climes:climes.length,eclipses:eclipses.length,dates:dates.length,clamps:clamps.length,sources:Object.keys(sources).length}));
