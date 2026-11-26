// Exercise conflicting old natal settings using isolated browser storage and the native service.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_FORECAST_WEB||'http://127.0.0.1:5313';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18935';
const out=process.env.HOROSA_FORECAST_OUT||'G:/CodexTemp/horosa-forecast-source-v313/browser';
const profile={id:'forecast-source-v313',name:'Forecast source audit',gender:'male',date:'1990-05-18',
 time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120+10/60,createdAt:1,updatedAt:1};
const source={date:'1990/05/18',time:profile.time,zone:profile.zone,lat:'30n15',lon:'120e10',
 hsys:1,zodiacal:0,westNodeType:null,options:{westNodeType:'true'}};
const id='55555555-5555-4555-8555-555555555555';
async function post(path,body){
 const response=await fetch(`${native}${path}`,{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const value=await response.json();if(!response.ok)throw Error(`${path}: ${response.status} ${JSON.stringify(value)}`);return value;
}
await mkdir(out,{recursive:true});
const report={cases:[],failures:[]};
const result=(await post('/api/v1/pc/operations',{version:1,operation:'astro.chart',params:source}))?.response?.Result;
if(!result?.chart?.objects?.length)throw Error('real natal fixture missing');
const record={formatVersion:1,id,name:profile.name,kind:'astrology',recordType:'chart',notes:'',settings:{},
 createdAt:'2026-11-02T00:00:00Z',updatedAt:'2026-11-02T00:00:00Z',chart:{kind:'astrology',name:profile.name,
  coreVersion:'rust-engine',calculatedAt:'2026-11-02T00:00:00Z',
  params:{...source,date:profile.date,gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude},result}};
const page=await new BrowserSession().open({width:1440,height:1000});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
  localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const oldFetch=window.fetch;window.__forecastSource=[];
  window.fetch=async function(input,init){let body;try{body=JSON.parse(init?.body||'null')}catch{}
   const kind=body?.endpoint==='astro_predictive_native'?body.method:body?.operation==='astro.chart'?'chart':'';
   const entry=kind?{kind,body,done:false}:null;if(entry)window.__forecastSource.push(entry);
   const response=await oldFetch.apply(this,arguments);
   if(entry){entry.status=response.status;entry.result=await response.clone().json();entry.done=true}return response;
  };
 }`});
 await page.navigate(`${web}/#/`);
 await page.evaluate(`new Promise((resolve,reject)=>{const request=indexedDB.open('horosa.archives',1);
  request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore('records',{keyPath:'id'});
   const summaries=db.createObjectStore('summaries',{keyPath:'id'});summaries.createIndex('legacyIdentity','legacyIdentity')};
  request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('records','readwrite');
   tx.objectStore('records').put(${JSON.stringify(record)});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)};
 })`);
 await page.navigate(`${web}/#chart/local/${id}`);
 await page.waitFor(`document.body.innerText.includes(${JSON.stringify(profile.name)})`,{timeout:120000,label:'archive visible'});
 await page.waitFor(`!![...document.querySelectorAll('*')].find(e=>{const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));
  for(let f=e[k];f;f=f.return)if(f.memoizedProps?.chart?.params?.options)return true;return false})`,{timeout:120000,label:'archive restored'});
 await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const item of [
  {name:'太阳返照',kind:'solar_lunar_return',type:'solar'},
  {name:'月亮返照',kind:'solar_lunar_return',type:'lunar'},
  {name:'流年法',kind:'transits'},
  {name:'产前朔望',kind:'chart'},
 ]){
  try{
   const start=await page.evaluate('window.__forecastSource.length');
   await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(item.name)})).click();true`);
   const match=`x=>x.done&&x.status===200&&x.kind===${JSON.stringify(item.kind)}${item.type?`&&x.body.params.returnType===${JSON.stringify(item.type)}`:''}`;
   await page.waitFor(`window.__forecastSource.slice(${start}).some(${match})`,{timeout:180000,label:item.name});
   if(item.kind==='chart')await page.waitFor(`!!document.querySelector('.prenatal-panel .prenatal-chart')`,{timeout:180000});
   const actual=await page.evaluate(`window.__forecastSource.slice(${start}).filter(${match}).at(-1)`);
   const params={...actual.body.params};
   if(item.kind==='chart')delete params.westNodeType;else params.westNodeType=null;
   const expected=await post(item.kind==='chart'?'/api/v1/pc/operations':'/api/v1/predict/native',
    {...actual.body,params});
   const actualResult=item.kind==='chart'?actual.result?.response?.Result:actual.result?.Result;
   const expectedResult=item.kind==='chart'?expected?.response?.Result:expected?.Result;
   const node=chart=>chart?.objects?.find(o=>o.id==='North Node')?.lon;
   const chartA=item.kind==='chart'?actualResult?.chart:actualResult?.dirChart?.chart;
   const chartB=item.kind==='chart'?expectedResult?.chart:expectedResult?.dirChart?.chart;
   const correctParam=item.kind==='chart'?!Object.hasOwn(actual.body.params,'westNodeType'):actual.body.params.westNodeType===null;
   const entry={name:item.name,requestValue:actual.body.params.westNodeType??null,hasField:Object.hasOwn(actual.body.params,'westNodeType'),
    actualNode:node(chartA),expectedNode:node(chartB),exactResponse:JSON.stringify(actualResult)===JSON.stringify(expectedResult),correctParam};
   report.cases.push(entry);console.log(JSON.stringify(entry));
   if(!correctParam||!entry.exactResponse)report.failures.push(`${item.name}: source mismatch`);
   if(item.kind==='chart'){
    const before=await page.evaluate('window.__forecastSource.length');
    await page.evaluate(`window.__forecastSnapshot={module:'prenatalsyzygy'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__forecastSnapshot}));true`);
    await page.waitFor('!!window.__forecastSnapshot.snapshotText',{timeout:180000,label:'prenatal snapshot'});
    const refresh=await page.evaluate(`window.__forecastSource.slice(${before}).filter(x=>x.done&&x.kind==='chart').at(-1)`);
    entry.snapshot={hasText:true,requestValue:refresh?.body?.params?.westNodeType??null,hasField:Object.hasOwn(refresh?.body?.params||{},'westNodeType')};
    if(!refresh||entry.snapshot.hasField)report.failures.push('产前朔望刷新快照来源错误');
   }
  }catch(error){report.failures.push(`${item.name}: ${String(error.stack||error)}`)}
 }
 await page.resize(390,844);
 const mobile=await page.evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);
 report.mobile=mobile;if(mobile.scroll>mobile.viewport+1)report.failures.push('390px horizontal overflow');
 await page.screenshot(`${out}/prenatal-mobile.png`);
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close()}
if(report.failures.length){console.error(JSON.stringify(report.failures));process.exitCode=1}
