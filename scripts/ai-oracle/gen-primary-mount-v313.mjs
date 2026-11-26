// Synthetic cases rendered by the installed Starque formatter, without this app's builder.
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const original = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const source = readFileSync(path.join(original, 'components/direction/AstroDirectMain.js'), 'utf8');
const imp = (names, file) => `import ${names} from ${JSON.stringify(path.join(original, file))};`;
const entry = [
  imp('* as AstroConst', 'constants/AstroConst'), imp('* as AstroText', 'constants/AstroText'),
  imp('* as AstroHelper', 'components/astro/AstroHelper'),
  imp('{appendPlanetHouseInfoById}', 'utils/planetHouseInfo'),
  imp('{buildCurrentMomentLines,buildMethodNoteLines}', 'utils/astroAiSnapshot'),
  imp('{civilInstantMsOfStr}', 'utils/dateStrSafe'),
  imp('{getPdMethodLabel,getPdTimeKeyLabel,PD_FRAME_LABELS,PD_FRAMEWORK_LABELS,PD_TYPE_LABELS,normalizePdType,pdTypeBaselineNote,pdStarPointText,pdExtraSettingLines,PD_SIGNIFICATOR_OPTIONS,PD_PROMISSOR_TYPE_OPTIONS,pdExtensionLabels,pdProjectionLabelWithGeometry,pdDisplayMethod,isPdExtensionPromissorId}', 'utils/primaryDirectionSync'),
  'const safeHelperLines = (fn, ...args) => typeof fn === "function" ? fn(...args) : [];',
  'const readPdSphereStamp = () => null;',
  source.slice(source.indexOf('const AI_EXPORT_PLANET_INFO ='), source.indexOf('function buildFirdariaSnapshotText')),
  'export {buildPrimaryDirectSnapshotText};',
].join('\n');
const bundle = await build({stdin:{contents:entry, resolveDir:original, loader:'jsx'}, bundle:true, platform:'node', format:'cjs', write:false,
  logLevel:'silent', loader:{'.js':'jsx'}, alias:{
    'opencc-js/dist/umd/cn2t.js':path.join(root,'web/node_modules/opencc-js/dist/umd/cn2t.js'),
    'opencc-js/dist/umd/t2cn.js':path.join(root,'web/node_modules/opencc-js/dist/umd/t2cn.js'),
  }});
const mod = new Module(path.join(root,'__primary_mount_reference.cjs'));
mod.filename = path.join(root,'__primary_mount_reference.cjs'); mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const frozenNow = '2026-10-19T00:00:00Z';
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...args){super(...(args.length ? args : [frozenNow]));} static now(){return RealDate.parse(frozenNow);} };
globalThis.localStorage = {getItem:()=>null};
const cases = [
  {id:'default', options:{pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdFramework:'aspect',pdTimeKey:'Ptolemy',pdtype:0,pdDirect:1,pdConverse:1,pdAntiscia:0,pdTerms:0,pdParallel:0,pdRaptParallel:0,pdSignificators:[],pdPromissorTypes:[],showPdBounds:1}},
  {id:'configured', options:{pdMethod:'placidus',pdProjection:'placidus',pdGeometry:'classic',pdFrame:'koch',pdFramework:'aspect',pdTimeKey:'User',pdTimeKeyCustom:0.9,pdtype:1,pdDirect:0,pdConverse:1,pdAntiscia:1,pdTerms:1,pdParallel:1,pdRaptParallel:1,pdSignificators:['Desc','Cusps'],pdPromissorTypes:['stars'],showPdBounds:0,pdAspectSide:2,pdTradConverse:0,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1,pdSolarArcRegressive:1,pdYearDays:1,pdPromAspectLat:3,termsVariant:3}},
  {id:'empty', options:{pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdFramework:'aspect',pdTimeKey:'Ptolemy',pdtype:0,pdDirect:1,pdConverse:1,pdAntiscia:0,pdTerms:0,pdParallel:0,pdRaptParallel:0,pdSignificators:[],pdPromissorTypes:[],showPdBounds:1},rows:[]},
];
for(const c of cases){
  const request={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'31n14',lon:'121e28',hsys:0,zodiacal:0,
    predictive:true,includePrimaryDirection:c.id!=='empty',pdYears:100,...c.options};
  const response=await fetch(`${process.env.HOROSA_REFERENCE_ORIGIN || 'http://127.0.0.1:8899'}/`,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:AbortSignal.timeout(60000),
  });
  const base=await response.json();
  if(!response.ok||!base?.chart?.objects?.length||base.chart.houses?.length!==12||
     (c.id!=='empty'&&!Array.isArray(base.predictives?.primaryDirection))) throw Error(`${c.id}: reference chart unavailable`);
  c.rows=c.id==='empty'?[]:base.predictives.primaryDirection;
  c.chartObj={params:{...base.params,...c.options},chart:base.chart,predictives:{primaryDirection:c.rows}};
  c.expected=mod.exports.buildPrimaryDirectSnapshotText(c.chartObj);
}
globalThis.Date=RealDate;
writeFileSync(path.join(root,'web/tests/fixtures/ai-primary-mount-v313-oracle.json'),JSON.stringify({
  note:'Synthetic birth; real Starque natal and direction rows, formatted by the installed AstroDirectMain builder.',frozenNow,
  formatterSha256:createHash('sha256').update(source).digest('hex'),cases,
},null,2)+'\n');
