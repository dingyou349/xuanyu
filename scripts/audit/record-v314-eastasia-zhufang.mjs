// Execute the reference's original front-end modules; never import our port.
// Usage: node scripts/audit/record-v314-eastasia-zhufang.mjs <reference-root>
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';

const require = createRequire(new URL('../../web/package.json', import.meta.url));
const {build} = require('esbuild');
const root = path.resolve(new URL('../..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const reference = process.argv[2];
if (!reference) throw Error('Pass the v3.14 reference root');
const src = path.resolve(reference, 'astrostudyui/src');
const entry = `
export {buildEastAsiaModel,eastAsiaSnapshotLines} from './utils/eastAsiaSnapshot.js';
export {tibetanDateOfDayNumber,tibetanCivilDayNumber,degreeHexagram,ichingRows,mergeTrigram,kingWen} from './utils/eastAsiaArts.js';
export {localZhufangModel,zhufangSnapshotLines,gregorianToJdn,mayanDate,dreamspell} from './utils/zhufangArts.js';
export {pairBranchRelations,eastAsiaPillarFacts} from './utils/baziLunarLocal.js';
export {civilYmdExists} from './utils/civilCalendar.js';
export * as zibaiFunctions from './components/fengshui/zibai.js';`;
const built = await build({
  stdin:{contents:entry,resolveDir:src,sourcefile:'v314-calendar-oracle.js'},
  bundle:true,write:false,platform:'node',format:'cjs',packages:'external',
  treeShaking:true,metafile:true,logLevel:'silent',
  // Exclude only the two field/geo adapters. Their browser-state dependency
  // imports dva. Every model, date, rule, and text body below stays verbatim.
  plugins:[{name:'pure-reference-slice',setup(b){
    b.onLoad({filter:/[\\/]components[\\/]gua[\\/]GuaConst\.js$/},async args=>({
      contents:(await fs.readFile(args.path,'utf8')).replace(/^import .* from '\.\.\/\.\.\/utils\/helper';\r?\n/,''),loader:'js',
    }));
    b.onLoad({filter:/[\\/]utils[\\/]eastAsiaSnapshot\.js$/},async args=>{
      let contents=await fs.readFile(args.path,'utf8');
      contents=contents.replace(/import .* from '\.\/kinAstroFieldsSync';\r?\n/,'')
        .replace(/import .* from '\.\/timezone';\r?\n/,'')
        .replace(/import .* from '\.\/geoName';\r?\n/,'')
        .replace(/import .* from '\.\.\/components\/astro\/AstroHelper';\r?\n/,'');
      const start=contents.indexOf('// 左栏选地点');
      const end=contents.indexOf('// label 是');
      if(start<0||end<=start) throw Error('Reference field-adapter slice changed');
      return {contents:contents.slice(0,start)+contents.slice(end),loader:'js'};
    });
  }}],
});
const mod = {exports:{}};
const wrapped = vm.runInThisContext(`(function(require,module,exports){${built.outputFiles[0].text}\n})`);
try { wrapped(require,mod,mod.exports); }
catch(error) {
  console.error('External dependencies:',Object.entries(built.metafile.inputs)
    .filter(([,value])=>value.imports.some(i=>i.external))
    .map(([file,value])=>({file,imports:value.imports.filter(i=>i.external).map(i=>i.path)})));
  throw error;
}
const r = mod.exports;
const sources = {};
for (const f of Object.keys(built.metafile.inputs)) {
  const abs = path.resolve(f);
  if (!abs.startsWith(src + path.sep)) continue;
  if(abs===path.join(src,'v314-calendar-oracle.js')) continue;
  sources[path.relative(src,abs).replaceAll('\\','/')] = createHash('sha256').update(await fs.readFile(abs)).digest('hex');
}
const now = Date.UTC(2026,10,14,10,30,0);
const births = [
  ['modern','1990/01/01','12:00:00','+08:00',120,30],
  ['female','1984/02/04','00:00:00','+08:00',0,0],
  ['before-five','2000/02/29','04:59:59','+08:00',120,30],
  ['at-five','2000/02/29','05:00:00','+08:00',120,30],
  ['before-midnight','2000/02/28','23:59:59','+08:00',120,30],
  ['midnight','2000/02/29','00:00:00','+08:00',120,30],
  ['south','1988/07/25','03:24:58','-03:00',-58.3816,-34.6037],
  ['fractional','2001/07/26','23:37:19','+05:45',85.324,27.7172],
  ['newyear','2025/12/31','20:00:00','-05:00',-74.006,40.7128],
  ['old','1900/02/28','12:00:00','+00:00',0,51.5],
  ['latezi','1997/05/19','23:30:00','+08:00',119.3167,26.0667],
  ['early-epoch','1000/01/01','12:00:00','+08:00',120,30],
];
const chart = {objects:[
  {id:'Sun',lon:0,house:'House1'},{id:'Moon',lon:359.999999,house:'House12'},
  {id:'Mercury',lon:5.625,house:'House6'},{id:'Venus',lon:180,house:'House7'},
  {id:'Mars',lon:90,house:'House4'},{id:'Jupiter',lon:270,house:'House10'},
  {id:'Saturn',lon:33.75,house:'House2'},{id:'Uranus',lon:180,house:'House8'},
]};
const eastasia = [];
for (const [name,date,time,zone,lon,lat] of births) {
  for (const gender of [0,1]) for (const fenyeVersion of ['common','fajue']) for (const ichingMerge of ['horizon','upper','lower']) {
    const params = {date,time,zone,lon,lat,gender,ad:1};
    const settings = {fenyeVersion,ichingMerge};
    const value = r.buildEastAsiaModel(params,chart,settings,now);
    eastasia.push({name:`${name}-${gender}-${fenyeVersion}-${ichingMerge}`,params,chart,settings,now,value,lines:r.eastAsiaSnapshotLines(value)});
  }
}
for (const [name,params,settings,clock,chartObj] of [
  ['beforebirth',{date:'2026/01/01',time:'12:00:00',zone:'+08:00',lon:120,lat:30,gender:1},{flowYear:2020},now,chart],
  ['civil-newyear',{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lon:120,lat:30,gender:1},{},Date.UTC(2025,11,31,17),chart],
  ['no-natal',{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lon:120,lat:30,gender:1},{},now,null],
  ['bce',{date:'0044/03/15',time:'12:00:00',zone:'+02:00',lon:30,lat:40,ad:-1},{},now,null],
]) {
  const value=r.buildEastAsiaModel(params,chartObj,settings,clock);
  eastasia.push({name,params,chart:chartObj,settings,now:clock,value,lines:r.eastAsiaSnapshotLines(value)});
}
const tibetan=[];
for(let n=2458850;n<=2461950;n++) tibetan.push({dayNumber:n,value:r.tibetanDateOfDayNumber(n)});
const branches=[];
for(const a of '子丑寅卯辰巳午未申酉戌亥') for(const b of '子丑寅卯辰巳午未申酉戌亥') branches.push({a,b,value:r.pairBranchRelations(a,b)});
const iching=[];
for(let n=0;n<64;n++) for(const delta of [-1e-9,0,1e-9]) {
  const lon=n*5.625+delta;
  iching.push({lon,value:r.degreeHexagram(lon)});
}
const zhufang=[];
const dates=['1987/07/26','1987/07/25','2000/02/28','2000/02/29','2000/03/01','2024/07/24','2024/07/25','2024/07/26','1900/02/28','1500/02/29','1582/10/04','1582/10/15','1000/01/01','0044/03/15'];
for(const date of dates) for(const mayanCorrelation of [584283,584285,584286]) for(const ad of [1,-1]) {
  const params={date,ad}; const settings={mayanCorrelation};
  const value=r.localZhufangModel(params,settings);
  const [y,m,d]=date.split('/').map(Number);
  zhufang.push({params,settings,validCivil:r.civilYmdExists(y*ad,m,d),value,lines:r.zhufangSnapshotLines(value,null,settings)});
}
const oldFengshui=JSON.parse(await fs.readFile(path.join(root,'web/tests/fixtures/fengshui-remainder-original-source-oracle.json'),'utf8'));
const zibaiReplay=oldFengshui.cases.filter(c=>['zibai','dayCenter','hourCenter'].includes(c.fn)).map(c=>({fn:c.fn,args:c.args,expected:r.zibaiFunctions[c.fn](...c.args)}));
const zibaiDays=[];
for(let n=0;n<3653;n++) {
  const date=new Date(Date.UTC(2020,0,1)+n*86400000);
  const args=[date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate()];
  zibaiDays.push({args,expected:r.zibaiFunctions.dayCenter(...args)});
}
const result={schema:1,basis:'Original v3.14 model/rule/text bodies executed with esbuild in memory. Only eastAsiaSnapshot field/geo adapters and their imports, plus the unused helper import in GuaConst, are excluded. chart is synthetic for pure I-Ching mapping; native astronomy is tested separately.',sources,eastasia,tibetan,branches,iching,zhufang,zibaiReplay,zibaiDays};
const output=path.join(root,'web/tests/fixtures/eastasia-zhufang-v314.json');
await fs.writeFile(output,JSON.stringify(result));
console.log(JSON.stringify({eastasia:eastasia.length,tibetan:tibetan.length,branches:branches.length,iching:iching.length,zhufang:zhufang.length,sources:Object.keys(sources).length,bytes:(await fs.stat(output)).size}));
