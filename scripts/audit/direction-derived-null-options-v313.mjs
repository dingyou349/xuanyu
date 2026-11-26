// Check conflicting saved natal options in the mobile ephemeris derived charts.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_DERIVED_NULL_WEB||'http://127.0.0.1:5315';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18935';
const reference=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const referenceWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_DERIVED_NULL_OUT||'G:/CodexTemp/horosa-derived-null-v313/red';
const useAlias=process.env.HOROSA_DERIVED_NULL_ALIAS==='1';
const width=Number(process.env.HOROSA_DERIVED_NULL_WIDTH||390);
const id='66666666-6666-4666-8666-666666666666';
const profile={id:'derived-null-v313',name:'Derived source audit',gender:'male',date:'1990-05-18',
 time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120+10/60,createdAt:1,updatedAt:1};
const source={date:'1990/05/18',time:profile.time,zone:profile.zone,lat:'30n15',lon:'120e10',hsys:1,zodiacal:0,
 westNodeType:null,antisciaOrb:null,starOrb:null,starOrbMode:null,stationMarking:null,
 options:{westNodeType:'true',antisciaOrb:3,stationMarking:'exactWindow',
  ...(useAlias?{fixedStarOrb:5,fixedStarOrbMode:'byMagnitude'}:{starOrb:5,starOrbMode:'byMagnitude'})}};
async function postTo(base,path,body){
 const r=await fetch(`${base}${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const v=await r.json();if(!r.ok)throw Error(`${path}: ${r.status} ${JSON.stringify(v)}`);return v;
}
const post=(path,body)=>postTo(native,path,body);
function compare(referenceValue,actual,path,differences){
 if(differences.length>=100)return;
 if(typeof referenceValue==='number'&&typeof actual==='number'){
  if(!Number.isFinite(referenceValue)||!Number.isFinite(actual)||Math.abs(referenceValue-actual)>0.0003)
   differences.push([path,referenceValue,actual]);
  return;
 }
 if(Array.isArray(referenceValue)&&Array.isArray(actual)){
  if(referenceValue.length!==actual.length)differences.push([`${path}.length`,referenceValue.length,actual.length]);
  for(let i=0;i<Math.min(referenceValue.length,actual.length);i++)compare(referenceValue[i],actual[i],`${path}[${i}]`,differences);
  return;
 }
 if(referenceValue&&actual&&typeof referenceValue==='object'&&typeof actual==='object'&&!Array.isArray(referenceValue)&&!Array.isArray(actual)){
  for(const [key,value] of Object.entries(referenceValue))
   if(!(key in actual))differences.push([`${path}.${key}`,'present','missing']);
   else compare(value,actual[key],`${path}.${key}`,differences);
  return;
 }
 if(JSON.stringify(referenceValue)!==JSON.stringify(actual))differences.push([path,referenceValue,actual]);
}
const build=await(await fetch(`${referenceWeb}/build-info.json`)).json();
if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('unexpected reference build');
const natal=(await post('/api/v1/pc/operations',{version:1,operation:'astro.chart',params:source}))?.response?.Result;
if(!natal?.chart?.objects?.length)throw Error('real natal missing');
const record={formatVersion:1,id,name:profile.name,kind:'astrology',recordType:'chart',notes:'',settings:{},
 createdAt:'2026-11-02T00:00:00Z',updatedAt:'2026-11-02T00:00:00Z',chart:{kind:'astrology',name:profile.name,
  coreVersion:'rust-engine',calculatedAt:'2026-11-02T00:00:00Z',params:{...source,date:profile.date,
   gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude},result:natal}};
const page=await new BrowserSession().open({width:1440,height:1000}),report={useAlias,referenceCommit:build.commit,cases:[],failures:[]};
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const old=window.fetch;window.__derivedNull=[];window.fetch=async function(input,init){let body;try{body=JSON.parse(init?.body||'null')}catch{}
   const response=await old.apply(this,arguments);if(body?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(body.method))
    window.__derivedNull.push({body,result:await response.clone().json(),status:response.status});return response;};
 }`});
 await page.navigate(`${web}/#/`);
 await page.evaluate(`new Promise((resolve,reject)=>{const request=indexedDB.open('horosa.archives',1);request.onupgradeneeded=()=>{const db=request.result;
  db.createObjectStore('records',{keyPath:'id'});const s=db.createObjectStore('summaries',{keyPath:'id'});s.createIndex('legacyIdentity','legacyIdentity')};
  request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('records','readwrite');
   tx.objectStore('records').put(${JSON.stringify(record)});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)}})`);
 await page.navigate(`${web}/#chart/local/${id}`);
 await page.waitFor(`document.body.innerText.includes(${JSON.stringify(profile.name)})`,{timeout:120000,label:'archive visible'});
 await page.waitFor(`!![...document.querySelectorAll('*')].find(e=>{const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));
  for(let f=e[k];f;f=f.return)if(f.memoizedProps?.chart?.params?.options)return true;return false})`,{timeout:120000,label:'archive restored'});
 await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="星历"]')`,{timeout:120000});
 await page.resize(width,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
 for(const method of ['harmonic','draconic','relocation']){
  if(method!=='harmonic')await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="派生盘技法"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(method)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`window.__derivedNull.some(x=>x.status===200&&x.body.method===${JSON.stringify(method)}&&x.result?.Result?.chart?.chart?.objects?.length)`,{timeout:120000,label:method});
  const actual=await page.evaluate(`window.__derivedNull.filter(x=>x.body.method===${JSON.stringify(method)}).at(-1)`);
  const params={...actual.body.params,westNodeType:null,antisciaOrb:1,starOrb:1,starOrbMode:'flat',stationMarking:'off'};
  const expected=await post('/api/v1/predict/native',{...actual.body,params});
  const referenceQuery={date:source.date,time:source.time,zone:source.zone,lat:source.lat,lon:source.lon,
   hsys:source.hsys,zodiacal:source.zodiacal,westNodeType:null,antisciaOrb:1,starOrb:1,starOrbMode:'flat',stationMarking:'off',
   doubingSu28:0,guolaoTuibianMethod:'jiyuan',guolaoGufaPrecess:0,guolaoEqTropicalAnchor:'dongzhi',
   ...(method==='harmonic'?{harmonic:9,orb:2}:method==='draconic'?{orb:2}:{relocLat:'31N14',relocLon:'121E28'})};
  const referenceResult=await postTo(reference,`/astroextra/${method}`,referenceQuery);
  const differences=[];compare(referenceResult,actual.result.Result,'result',differences);
  const position=(r,id)=>r?.chart?.chart?.objects?.find(x=>x.id===id)?.lon;
  const key=`horosa.ai.snapshot.module.v1.${method}`;
  await page.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null');return !!s&&!s.invalidated&&!!s.content})()`,{timeout:120000,label:`${method} snapshot`});
  const snapshot=await page.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')`);
  const sun=expected.Result.chart.chart.objects.find(o=>o.id==='Sun');
  const signs={Aries:'牡羊',Taurus:'金牛',Gemini:'双子',Cancer:'巨蟹',Leo:'狮子',Virgo:'室女',Libra:'天秤',Scorpio:'天蝎',Sagittarius:'射手',Capricorn:'摩羯',Aquarius:'宝瓶',Pisces:'双鱼'};
  const sunText=`${Math.floor(sun.signlon)}˚${signs[sun.sign]}${Math.floor((sun.signlon%1)*60)}分`;
  const snapshotSun=snapshot.content.split('\n').find(line=>line.startsWith('| 日 ('))||'';
  const ui=await page.evaluate(`({anti:document.querySelector('[aria-label="派生盘映点容许度"]')?.value,
   star:document.querySelector('[aria-label="派生盘恒星容许度"]')?.value,mode:document.querySelector('[aria-label="派生盘恒星星等轨档"]')?.value,
   station:document.querySelector('[aria-label="派生盘留驻判定"]')?.value})`);
  const entry={method,request:{westNodeType:actual.body.params.westNodeType,antisciaOrb:actual.body.params.antisciaOrb,
   starOrb:actual.body.params.starOrb,starOrbMode:actual.body.params.starOrbMode,stationMarking:actual.body.params.stationMarking},ui,
   actualNode:position(actual.result.Result,'North Node'),expectedNode:position(expected.Result,'North Node'),
   actualSun:position(actual.result.Result,'Sun'),expectedSun:position(expected.Result,'Sun'),
   exactResponse:JSON.stringify(actual.result.Result)===JSON.stringify(expected.Result),
   referenceDifferences:differences.length,referenceSamples:differences.slice(0,5),snapshotMatchesSun:snapshotSun.includes(sunText)};
  report.cases.push(entry);console.log(JSON.stringify(entry));
  if(JSON.stringify(entry.request)!==JSON.stringify({westNodeType:null,antisciaOrb:1,starOrb:1,starOrbMode:'flat',stationMarking:'off'})||
   JSON.stringify(ui)!==JSON.stringify({anti:'1',star:'1',mode:'flat',station:'off'})||!entry.exactResponse||
   entry.referenceDifferences||!entry.snapshotMatchesSun)report.failures.push(method);
 }
 report.mobile=await page.evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);
 if(report.mobile.scroll>report.mobile.viewport)report.failures.push('mobile horizontal overflow');
 await page.screenshot(`${out}/mobile.png`);
}catch(error){report.failures.push(String(error.stack||error))}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close()}
if(report.failures.length){console.error(JSON.stringify(report.failures));process.exitCode=1}
