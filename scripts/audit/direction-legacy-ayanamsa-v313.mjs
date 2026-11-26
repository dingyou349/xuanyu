// Exercise an old ayanamsa field through the real archive, editor and native distributions request.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_LEGACY_WEB||'http://127.0.0.1:5308';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18935';
const out=process.env.HOROSA_LEGACY_OUT||'G:/CodexTemp/horosa-ayanamsa-v313/browser';
const id='44444444-4444-4444-8444-444444444444';
const profile={id:'legacy-ayanamsa-v313',name:'Legacy ayanamsa audit',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120+10/60,createdAt:1,updatedAt:1};
const source={date:'1990/05/18',time:profile.time,zone:profile.zone,lat:'30n15',lon:'120e10',hsys:1,zodiacal:1,ayanamsa:'raman'};
const response=await fetch(`${native}/api/v1/pc/operations`,{method:'POST',headers:{'content-type':'application/json'},
 body:JSON.stringify({version:1,operation:'astro.chart',params:source}),signal:AbortSignal.timeout(120000)});
const envelope=await response.json(),result=envelope?.response?.Result;
const natalAsc=result?.chart?.objects?.find(o=>o.id==='Asc')?.lon;
if(!response.ok||!Number.isFinite(natalAsc))throw Error('Native Raman natal chart unavailable');
const record={formatVersion:1,id,name:profile.name,kind:'astrology',recordType:'chart',notes:'',settings:{},
 createdAt:'2026-11-02T00:00:00Z',updatedAt:'2026-11-02T00:00:00Z',chart:{kind:'astrology',name:profile.name,
 coreVersion:'rust-engine',calculatedAt:'2026-11-02T00:00:00Z',params:{...source,date:profile.date,gender:profile.gender,
 latitude:profile.latitude,longitude:profile.longitude},result}};
await mkdir(out,{recursive:true});
const page=await new BrowserSession().open();let report={};
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
  localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const oldFetch=window.fetch;window.__legacyArchiveRead=false;window.__legacyNatal=[];window.__legacyDist=[];
  window.__legacyProgress=[];
  window.fetch=async function(input,init){const url=String(input?.url||input);
   if(url.includes('/health'))return new Response('{}',{status:200,headers:{'content-type':'application/json'}});
   if(url.includes('/archives/${id}')){window.__legacyArchiveRead=true;return new Response(${JSON.stringify(JSON.stringify(record))},{status:200,headers:{'content-type':'application/json'}});}
   let body;try{body=JSON.parse(init?.body||'null')}catch{}
   const res=await oldFetch.apply(this,arguments);
   if(body?.operation==='astro.chart')window.__legacyNatal.push({body,result:await res.clone().json(),status:res.status});
   if(body?.endpoint==='astro_predictive_native'&&body?.method==='term_distributions')window.__legacyDist.push({body,result:await res.clone().json(),status:res.status});
   if(body?.endpoint==='astro_predictive_native'&&body?.method==='progressions')window.__legacyProgress.push({body,result:await res.clone().json(),status:res.status});
   return res;
  };
 }`});
 await page.navigate(`${web}/#/`);
 await page.evaluate(`new Promise((resolve,reject)=>{
  const request=indexedDB.open('horosa.archives',1);
  request.onupgradeneeded=()=>{const db=request.result;db.createObjectStore('records',{keyPath:'id'});const summaries=db.createObjectStore('summaries',{keyPath:'id'});summaries.createIndex('legacyIdentity','legacyIdentity');};
  request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;const tx=db.transaction('records','readwrite');tx.objectStore('records').put(${JSON.stringify(record)});tx.oncomplete=()=>{db.close();resolve(true)};tx.onerror=()=>reject(tx.error)};
 })`);
 await page.navigate(`${web}/#chart/local/${id}`);
 await page.waitFor(`document.body.innerText.includes(${JSON.stringify(profile.name)})`,{timeout:120000,label:'archive visible'});
 await page.waitFor(`!![...document.querySelectorAll('*')].find(e=>{const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));for(let f=e[k];f;f=f.return)if(f.memoizedProps?.chart?.params?.ayanamsa==='raman')return true;return false})`,{timeout:120000,label:'saved chart restored'});
 await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 await page.waitFor(`!!document.querySelector('[aria-label="星运工具（桌面）"]')`,{timeout:120000,label:'direction workbench'});
 await page.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await page.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="星运岁差制"]')`,{timeout:30000,label:'sidereal natal editor'});
 const editor=await page.evaluate(`document.querySelector('[aria-label="星运岁差制"]').getAttribute('data-value')`);
 if(editor!=='raman')throw Error(`Wrong saved editor value: ${editor}`);
 await page.evaluate(`document.querySelector('.pd-modal-dialog .close-btn').click();true`);
 await page.waitFor(`!document.querySelector('.pd-modal-dialog')`,{timeout:30000,label:'close natal editor'});
 const desktopSize=await page.evaluate(`({width:window.innerWidth,height:window.innerHeight})`);
 const natalBeforeProgress=await page.evaluate(`window.__legacyNatal.length`);
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='恒星推运')).click();true`);
 await page.waitFor(`!!document.querySelector('[data-testid="sidereal-native-wheel"]')&&window.__legacyProgress.some(c=>c.status===200&&c.result?.Result?.methods?.length)&&window.__legacyNatal.length>=${natalBeforeProgress+2}`,{timeout:120000,label:'desktop sidereal progression'});
 const desktopProgression=await page.evaluate(`({request:window.__legacyProgress.at(-1),charts:window.__legacyNatal.slice(${natalBeforeProgress})})`);
 if(desktopProgression.request.body?.params?.siderealAyanamsa!=='raman'||
    desktopProgression.charts.length<2||desktopProgression.charts.some(c=>c.status!==200||c.body?.params?.siderealAyanamsa!=='raman'||c.result?.response?.Result?.params?.siderealAyanamsa!=='raman'))
  throw Error(`Wrong desktop sidereal progression source ${JSON.stringify(desktopProgression)}`);
 const progressBeforeMobile=await page.evaluate(`window.__legacyProgress.length`);
 await page.resize(390,844);
 await page.waitFor(`document.querySelector('[aria-label="岁差制式"]')?.getAttribute('data-value')==='raman'&&window.__legacyProgress.length>${progressBeforeMobile}&&window.__legacyProgress.at(-1)?.result?.Result?.methods?.length`,{timeout:120000,label:'mobile sidereal progression'});
 const mobileProgression=await page.evaluate(`({shown:document.querySelector('[aria-label="岁差制式"]').getAttribute('data-value'),request:window.__legacyProgress.at(-1)})`);
 if(mobileProgression.request.body?.params?.siderealAyanamsa!=='raman')
  throw Error(`Wrong mobile sidereal progression source ${JSON.stringify(mobileProgression)}`);
 await page.resize(desktopSize.width,desktopSize.height);
 await page.waitFor(`!!document.querySelector('[aria-label="恒星推运面板"]')`,{timeout:30000,label:'restore desktop layout'});
 await page.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await page.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:30000});
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="星运岁差制"]')`,{timeout:30000});
 const natalBefore=await page.evaluate(`window.__legacyNatal.length`);
 await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='重排并保存基准盘')).click();true`);
 await page.waitFor(`window.__legacyNatal.length>${natalBefore}&&!document.querySelector('.pd-modal-dialog')`,{timeout:120000,label:'rebuild natal'});
 const rebuilt=await page.evaluate(`window.__legacyNatal.at(-1)`);
 const rebuiltAsc=rebuilt.result?.response?.Result?.chart?.objects?.find(o=>o.id==='Asc')?.lon;
 if(rebuilt.status!==200||rebuilt.body?.params?.siderealAyanamsa!=='raman'||Math.abs(rebuiltAsc-natalAsc)>1e-8)
  throw Error(`Wrong rebuilt source ${JSON.stringify({status:rebuilt.status,mode:rebuilt.body?.params?.siderealAyanamsa,rebuiltAsc,natalAsc})}`);
 await page.waitFor(`!![...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
 await page.waitFor(`window.__legacyDist.length>0&&!!document.querySelector('.direction-distributions tbody tr')`,{timeout:120000,label:'distributions result'});
 const dist=await page.evaluate(`window.__legacyDist.at(-1)`),params=dist.body?.params;
 if(dist.status!==200||params?.siderealAyanamsa!=='raman'||Math.abs(params.asc-natalAsc)>1e-8||!dist.result?.Result?.dist?.length)
  throw Error(`Wrong distributions source ${JSON.stringify({status:dist.status,mode:params?.siderealAyanamsa,asc:params?.asc,natalAsc})}`);
 await page.resize(390,844);
 await page.waitFor(`!!document.querySelector('.direction-distributions select')`,{timeout:120000});
 const mobile=await page.evaluate(`(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,
  controls:[...document.querySelectorAll('.direction-distributions select')].map(e=>{const r=e.getBoundingClientRect();return{width:r.width,height:r.height}})}))()`);
 if(mobile.scrollWidth>mobile.width+1||mobile.controls.length!==4||mobile.controls.some(r=>r.height<40))
  throw Error(`Mobile controls or page overflow: ${JSON.stringify(mobile)}`);
 report={legacySource:'ayanamsa:raman',natalAsc,editorValue:editor,rebuiltAsc,
  distributions:{mode:params.siderealAyanamsa,asc:params.asc,rows:dist.result.Result.dist.length},
  progression:{desktopMode:desktopProgression.request.body.params.siderealAyanamsa,
   desktopChartModes:desktopProgression.charts.map(c=>c.result.response.Result.params.siderealAyanamsa),
   mobileShown:mobileProgression.shown,mobileMode:mobileProgression.request.body.params.siderealAyanamsa,
   methods:desktopProgression.request.result.Result.methods.length},mobile,failures:[]};
}catch(error){report={failures:[String(error)]};try{await page.screenshot(`${out}/failure.png`)}catch{}}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
