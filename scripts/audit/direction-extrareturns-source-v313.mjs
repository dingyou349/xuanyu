// Check conflicting saved natal options against a real native chart and return.
// Each browser owns an isolated profile and archive; no user archive is changed.
import { BrowserSession } from './lib/browser-session.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const web = process.env.HOROSA_EXTRA_SOURCE_WEB || 'http://127.0.0.1:5310';
const native = process.env.HOROSA_NATIVE_API || 'http://127.0.0.1:18935';
const out = process.env.HOROSA_EXTRA_SOURCE_OUT || 'G:/CodexTemp/horosa-extra-source-v313/browser';
const profile = { id:'extra-source-v313', name:'Extra source audit', gender:'male',
  date:'1990-05-18', time:'10:00:00', zone:'+08:00', latitude:30.25,
  longitude:120+10/60, createdAt:1, updatedAt:1 };
const base = { date:'1990/05/18', time:profile.time, zone:profile.zone,
  lat:'30n15', lon:'120e10', hsys:1 };
const cases = [
  { name:'null-node', id:'44444444-4444-4444-8444-444444444445', body:'Node', natal:'North Node',
    source:{ ...base, zodiacal:0, westNodeType:null, options:{westNodeType:'true'} }, label:'平交点' },
  { name:'null-ayanamsa', id:'44444444-4444-4444-8444-444444444446', body:'Sun', natal:'Sun',
    source:{ ...base, zodiacal:1, siderealAyanamsa:null, ayanamsa:'raman', options:{siderealAyanamsa:'raman'} }, label:'恒星黄道' },
];
async function post(path, body) {
  const r=await fetch(`${native}${path}`, {method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
  const data=await r.json();
  if(!r.ok) throw Error(`Native ${path}: ${r.status} ${JSON.stringify(data)}`);
  return data;
}
await mkdir(out,{recursive:true});
const report={cases:[],failures:[]};
for (const c of cases) {
  let page;
  try {
    const envelope=await post('/api/v1/pc/operations',{version:1,operation:'astro.chart',params:c.source});
    const result=envelope?.response?.Result;
    const natalLon=result?.chart?.objects?.find(x=>x.id===c.natal)?.lon;
    if(!Number.isFinite(natalLon)) throw Error(`${c.name}: missing natal longitude`);
    const direct=await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:'planetreturn',
      params:{...c.source,body:c.body,count:5}});
    if(!Array.isArray(direct?.Result?.returns)) throw Error(`${c.name}: missing direct return`);
    const record={formatVersion:1,id:c.id,name:profile.name,kind:'astrology',recordType:'chart',notes:'',settings:{},
      createdAt:'2026-11-02T00:00:00Z',updatedAt:'2026-11-02T00:00:00Z',chart:{kind:'astrology',name:profile.name,
        coreVersion:'rust-engine',calculatedAt:'2026-11-02T00:00:00Z',
        params:{...c.source,date:profile.date,gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude},result}};
    page=await new BrowserSession().open({width:1440,height:1000});
    await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
      localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
      localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
      const oldFetch=window.fetch;window.__extraSource=[];
      window.fetch=async function(input,init){let body;try{body=JSON.parse(init?.body||'null')}catch{}
        const res=await oldFetch.apply(this,arguments);
        if(body?.endpoint==='astro_predictive_native'&&body?.method==='planetreturn')
          window.__extraSource.push({body,result:await res.clone().json(),status:res.status});
        return res;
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
      for(let f=e[k];f;f=f.return)if(f.memoizedProps?.chart?.params?.options)return true;return false})`,
      {timeout:120000,label:'saved chart restored'});
    await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
    await page.waitFor(`!![...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')`,{timeout:120000});
    await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')).click();true`);
    await page.waitFor(`!!document.querySelector('[aria-label="多重回归星体"]')`,{timeout:120000});
    await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="多重回归星体"]');
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(c.body)});
      e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    await page.waitFor(`(()=>{const r=window.__extraSource.findLast(x=>x.body.params.body===${JSON.stringify(c.body)});
      return r?.status===200&&r.result?.Result?.returns?.length===5&&document.querySelector('.extra-returns-foot')?.innerText.includes(${JSON.stringify(c.label)})})()`,
      {timeout:120000,label:'return request and footer'});
    await page.waitFor(`(()=>{const r=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.extrareturns')||'{}');
      return r.content?.includes('月交返照（平交点）')&&!r.invalidated&&!!r.meta?.sourceSignature})()`,
      {timeout:120000,label:'matching snapshot'});
    const actual=await page.evaluate(`window.__extraSource.findLast(x=>x.body.params.body===${JSON.stringify(c.body)})`);
    const p=actual.body.params;
    if(c.name==='null-node'&&p.westNodeType!==null) throw Error(`null node not retained: ${JSON.stringify(p)}`);
    if(c.name==='null-ayanamsa'&&p.siderealAyanamsa!=='lahiri') throw Error(`wrong effective ayanamsa: ${JSON.stringify(p)}`);
    if(JSON.stringify(actual.result.Result)!==JSON.stringify(direct.Result)) throw Error(`${c.name}: return differs from raw natal parameters`);
    const delta=Math.abs(actual.result.Result.natalLon-natalLon);
    if(delta>0.00051) throw Error(`${c.name}: return longitude ${actual.result.Result.natalLon} differs from natal ${natalLon}`);
    await page.resize(390,844);
    await page.waitFor(`!!document.querySelector('.extra-returns-foot')`,{timeout:120000});
    const mobile=await page.evaluate(`({viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);
    if(mobile.scroll>mobile.viewport+1) throw Error(`${c.name}: mobile overflow ${JSON.stringify(mobile)}`);
    await page.screenshot(`${out}/${c.name}-mobile.png`);
    report.cases.push({name:c.name,body:c.body,natalLon,returnNatalLon:actual.result.Result.natalLon,
      requestNode:p.westNodeType??null,requestAyanamsa:p.siderealAyanamsa??null,
      returns:actual.result.Result.returns.length,snapshot:'平交点',mobile});
    console.log(JSON.stringify(report.cases.at(-1)));
  } catch(error) {
    report.failures.push({case:c.name,error:String(error.stack||error)});
    if(page) try{await page.screenshot(`${out}/${c.name}-failure.png`)}catch{}
    break;
  } finally { if(page) await page.close(); }
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
if(report.failures.length){console.error(JSON.stringify(report.failures));process.exitCode=1;}
