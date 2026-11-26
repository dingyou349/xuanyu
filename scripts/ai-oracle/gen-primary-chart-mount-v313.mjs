// Execute the installed headless primary chart builder using synthetic chart inputs.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../../web/node_modules/esbuild/lib/main.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const original=process.env.HOROSA_ORIGINAL_SRC||path.resolve(root,'../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const read=file=>readFileSync(path.join(original,file),'utf8');
const headless=read('utils/aiAnalysisContext/primaryDirection.js');
const page=read('components/astro/AstroPrimaryDirectionChart.js');
const imp=(names,file)=>`import ${names} from ${JSON.stringify(path.join(original,file))};`;
const entry=[
  imp('DateTime','components/comp/DateTime'),imp('* as AstroConst','constants/AstroConst'),
  imp('{buildStarAndLotPositionLines,buildHouseCuspLines}','utils/astroAiSnapshot'),
  imp('{getPdTimeKeyLabel,DEFAULT_PD_METHOD,DEFAULT_PD_TIME_KEY,DEFAULT_PD_TYPE,DEFAULT_PD_PROJECTION,DEFAULT_PD_FRAME,PD_FRAME_LABELS,pickPdExtraSettings,pdProjectionLabelWithGeometry,PD_EXTRA_SETTING_SPECS,pdExtraSettingValueLabel,pdChartDateRequestParams,pdDisplayMethod}','utils/primaryDirectionSync'),
  "const PD_DISPLAY_ZONE='+00:00';",
  page.slice(page.indexOf('const CORE_PD_SUPPORTED_BASE_IDS ='),page.indexOf('\nfunction ',page.indexOf('const CORE_PD_SUPPORTED_BASE_IDS ='))),
  page.slice(page.indexOf('function buildBirthDateTime('),page.indexOf('function normalizeSignDegree(')),
  page.slice(page.indexOf('export function defaultPdChartDateTime('),page.indexOf('\nclass AstroPrimaryDirectionChart')),
  'const Constants={ServerRoot:""}; let result, requestBody;',
  'async function request(_url,options){requestBody=JSON.parse(options.body);return {Result:result};}',
  'export function setResult(v){result=v;} export function getRequest(){return requestBody;}',
  'const PD_YEAR_DAYS_SPEC=PD_EXTRA_SETTING_SPECS.find(s=>s.key==="pdYearDays");',
  headless.slice(headless.indexOf('function pdSplitDegreeText(')),
].join('\n');
const bundle=await build({stdin:{contents:entry,resolveDir:original,loader:'jsx'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent',loader:{'.js':'jsx'},alias:{
  'opencc-js/dist/umd/cn2t.js':path.join(root,'web/node_modules/opencc-js/dist/umd/cn2t.js'),
  'opencc-js/dist/umd/t2cn.js':path.join(root,'web/node_modules/opencc-js/dist/umd/t2cn.js'),
}});
const mod=new Module(path.join(root,'__primary_chart_reference.cjs'));mod.filename=path.join(root,'__primary_chart_reference.cjs');mod.paths=Module._nodeModulePaths(root);mod._compile(bundle.outputFiles[0].text,mod.filename);
globalThis.localStorage={getItem:()=>null};
const fixture=JSON.parse(readFileSync(path.join(root,'web/tests/fixtures/ai-germany-mount-v313-oracle.json'),'utf8')).cases[0];
const base=fixture.chart;
const rows=[[3,'T_Sun_Moon','N_Asc_0','Z','2005-05-01 10:00:00'],[4,'N_Sun_0','N_MC_0','Z','2006-03-10 05:30:00']];
const cases=[
 {id:'default',chartObj:{...base,predictives:{}},options:{}},
 {id:'selected-datetime',chartObj:{...base,params:{...base.params,pdYearDays:1,pdSolarArcRegressive:1}},options:{datetime:'2030-08-20 10:15:00',pdMethod:'placidus',pdProjection:'placidus',pdFrame:'koch',pdGeometry:'classic',pdTimeKey:'Naibod',direction:'converse'}},
 {id:'first-visible-event',chartObj:{...base,predictives:{primaryDirection:rows}},options:{}},
];
for(const item of cases){
  // First run captures the exact request chosen by the installed builder.
  // The second uses the independently computed reference directed chart,
  // including its real arc, positions and houses (not a fabricated clone).
  mod.exports.setResult(null);
  await mod.exports.buildPrimaryDirChartSnapshotText(item.chartObj,item.options);
  item.referenceRequest=mod.exports.getRequest();
  const response=await fetch(`${process.env.HOROSA_REFERENCE_ORIGIN || 'http://127.0.0.1:8899'}/predict/pdchart`,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(item.referenceRequest),signal:AbortSignal.timeout(60000),
  });
  const result=await response.json();
  if(!response.ok||!result?.chart?.objects?.length||result?.chart?.houses?.length!==12||!Number.isFinite(result.arc))
    throw Error(`${item.id}: reference directed chart unavailable`);
  mod.exports.setResult(result);
  item.dirChart=result;
  item.expected=await mod.exports.buildPrimaryDirChartSnapshotText(item.chartObj,item.options);
}
writeFileSync(path.join(root,'web/tests/fixtures/ai-primary-chart-mount-v313-oracle.json'),JSON.stringify({note:'Synthetic natal inputs; installed Starque headless formatter and real reference /predict/pdchart responses.',formatterSha256:createHash('sha256').update(headless).digest('hex'),cases},null,2)+'\n');
