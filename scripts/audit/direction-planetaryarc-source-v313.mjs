// Check saved natal option precedence through the production planetary arc.
// Archives and profiles exist only in each temporary browser context.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_ARC_SOURCE_WEB||'http://127.0.0.1:5311';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18935';
const out=process.env.HOROSA_ARC_SOURCE_OUT||'G:/CodexTemp/horosa-planetary-source-v313/browser';
const profile={id:'arc-source-v313',name:'Arc source audit',gender:'male',date:'1990-05-18',
  time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120+10/60,createdAt:1,updatedAt:1};
const base={date:'1990/05/18',time:profile.time,zone:profile.zone,lat:'30n15',lon:'120e10',hsys:1};
const cases=[
  {name:'null-node',id:'44444444-4444-4444-8444-444444444447',point:'North Node',
    source:{...base,zodiacal:0,westNodeType:null,options:{westNodeType:'true'}},key:'westNodeType'},
  {name:'null-ayanamsa',id:'44444444-4444-4444-8444-444444444448',point:'Sun',
    source:{...base,zodiacal:1,siderealAyanamsa:null,ayanamsa:'raman',options:{siderealAyanamsa:'raman'}},key:'siderealAyanamsa'},
];
async function post(path,body){
  const r=await fetch(`${native}${path}`,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
  const data=await r.json();if(!r.ok)throw Error(`${path}: ${r.status} ${JSON.stringify(data)}`);return data;
}
await mkdir(out,{recursive:true});
const report={cases:[],failures:[]};
for(const c of cases){
  let page;
  try{
    const result=(await post('/api/v1/pc/operations',{version:1,operation:'astro.chart',params:c.source}))?.response?.Result;
    const natalLon=result?.chart?.objects?.find(x=>x.id===c.point)?.lon;
    if(!Number.isFinite(natalLon))throw Error(`${c.name}: natal point missing`);
    const record={formatVersion:1,id:c.id,name:profile.name,kind:'astrology',recordType:'chart',notes:'',settings:{},
      createdAt:'2026-11-02T00:00:00Z',updatedAt:'2026-11-02T00:00:00Z',chart:{kind:'astrology',name:profile.name,
        coreVersion:'rust-engine',calculatedAt:'2026-11-02T00:00:00Z',
        params:{...c.source,date:profile.date,gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude},result}};
    page=await new BrowserSession().open({width:1440,height:1000});
    await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
      localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
      localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
      const oldFetch=window.fetch;window.__arcSource=[];
      window.fetch=async function(input,init){let body;try{body=JSON.parse(init?.body||'null')}catch{}
        const res=await oldFetch.apply(this,arguments);
        if(body?.endpoint==='astro_predictive_native'&&body?.method==='planetary_arc')
          window.__arcSource.push({body,result:await res.clone().json(),status:res.status});return res;
      };
    }`});
    await page.navigate(`${web}/#/`);
    await page.evaluate(`new Promise((resolve,reject)=>{
      const request=indexedDB.open('horosa.archives',1);
      request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore('records',{keyPath:'id'});
        const summaries=db.createObjectStore('summaries',{keyPath:'id'});summaries.createIndex('legacyIdentity','legacyIdentity');};
      request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;
        const tx=db.transaction('records','readwrite');tx.objectStore('records').put(${JSON.stringify(record)});
        tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)};
    })`);
    await page.navigate(`${web}/#chart/local/${c.id}`);
    await page.waitFor(`document.body.innerText.includes(${JSON.stringify(profile.name)})`,{timeout:120000,label:'archive visible'});
    await page.waitFor(`!![...document.querySelectorAll('*')].find(e=>{const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));
      for(let f=e[k];f;f=f.return)if(f.memoizedProps?.chart?.params?.options)return true;return false})`,{timeout:120000,label:'archive restored'});
    await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
    await page.waitFor(`!![...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星弧')`,{timeout:120000});
    await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星弧')).click();true`);
    await page.waitFor(`window.__arcSource.some(x=>x.status===200&&x.result?.Result?.natalChart?.chart?.objects?.length)&&!!document.querySelector('[aria-label^="行星弧双盘"] [data-chart="本命"][data-body="Sun"]')`,{timeout:120000,label:'planetary arc result'});
    const actual=await page.evaluate(`window.__arcSource.at(-1)`);
    const returnedLon=actual.result?.Result?.natalChart?.chart?.objects?.find(x=>x.id===c.point)?.lon;
    const shownSun=await page.evaluate(`document.querySelector('[aria-label^="行星弧双盘"] [data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')`);
    const expectedParams={...actual.body.params,[c.key]:null};
    const expected=await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:'planetary_arc',params:expectedParams});
    const expectedLon=expected?.Result?.natalChart?.chart?.objects?.find(x=>x.id===c.point)?.lon;
    const entry={name:c.name,point:c.point,natalLon,returnedLon,expectedLon,shownSun,
      requestValue:actual.body.params[c.key]??null,exactResponse:JSON.stringify(actual.result.Result)===JSON.stringify(expected.Result)};
    report.cases.push(entry);console.log(JSON.stringify(entry));
    if(actual.body.params[c.key]!==null||Math.abs(returnedLon-natalLon)>1e-8||Math.abs(expectedLon-natalLon)>1e-8||!entry.exactResponse)
      throw Error(`${c.name}: planetary arc differs from natal source`);
    if(c.point==='Sun'&&Math.abs(Number(shownSun)-natalLon)>0.00000051)throw Error('wheel shows another natal Sun');
    await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="行星弧向运"]')`,{timeout:120000});
    entry.mobile=await page.evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);
    if(entry.mobile.scroll>entry.mobile.viewport+1)throw Error(`${c.name}: mobile overflow ${JSON.stringify(entry.mobile)}`);
    await page.screenshot(`${out}/${c.name}-mobile.png`);
  }catch(error){report.failures.push({case:c.name,error:String(error.stack||error)});if(page)try{await page.screenshot(`${out}/${c.name}-failure.png`)}catch{}}
  finally{if(page)await page.close();}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
if(report.failures.length){console.error(JSON.stringify(report.failures));process.exitCode=1;}
