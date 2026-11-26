// Production page: saved natal setting -> derived request -> reference state,
// rendered S/D markers and actual AI snapshot (including natal-cache feral).
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_DERIVED_WEB||'http://127.0.0.1:5325';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18791';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_DERIVED_OUT||'.data/derived-station-v313-audit';
const day=process.env.HOROSA_STATION_DAY||'02',expectedMotion=process.env.HOROSA_STATION_MOTION||'S';
const id='33333333-3333-4333-8333-333333333333';
const profile={id:'station-v313',name:'留驻与野逸对照',gender:'male',date:`2024-04-${day}`,time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const birth={date:`2024/04/${day}`,time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,zodiacal:0,stationMarking:'exactWindow'};
const post=(url,data)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(120000)}).then(r=>r.json());
const natal=(await post(`${native}/api/v1/pc/operations`,{version:1,operation:'astro.chart',params:birth}))?.response?.Result;
if(!natal?.chart?.objects?.length)throw Error('natal fixture unavailable');
const chart={kind:'astrology',name:profile.name,coreVersion:'rust-engine',calculatedAt:'2026-11-01T00:00:00Z',params:{...birth,date:profile.date,gender:profile.gender,options:{stationMarking:'exactWindow'}},result:natal};
const record={id,name:profile.name,recordType:'birth',notes:'',settings:{},chart};
const snapshot=k=>`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${k}')||'null')`;
const select=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing ${label}');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const page=await new BrowserSession().open(),report={cases:[],failures:[]};
async function check(method,mode){
 const predicate=`c.method===${JSON.stringify(method)}&&c.params.stationMarking===${JSON.stringify(mode)}`;
 await page.waitFor(`window.__derivedCalls.some(c=>${predicate}&&c.body?.Result?.chart?.chart?.objects?.length)&&${snapshot(method)}&&!${snapshot(method)}.invalidated`,{timeout:120000,label:`${method} ${mode}`});
 const call=await page.evaluate(`window.__derivedCalls.filter(c=>${predicate}).at(-1)`);
 const expected=await post(`${ref}/astroextra/${method}`,call.params);
 const a=call.body.Result.chart.chart.objects,b=expected?.chart?.chart?.objects;
 if(!b)throw Error(`reference ${method} failed`);
 for(const obj of b){const local=a.find(x=>x.id===obj.id);for(const k of ['feral','stationState']){
  if(JSON.stringify(local?.[k])!==JSON.stringify(obj[k]))throw Error(`${method} ${mode} ${obj.id}.${k}: ${JSON.stringify(local?.[k])} != ${JSON.stringify(obj[k])}`);
 }}
 const mercury=a.find(o=>o.id==='Mercury');if(mercury.stationState!==expectedMotion)throw Error(`${method} expected Mercury ${expectedMotion}`);
 await page.waitFor(`document.querySelector('[aria-label="派生盘和关系评分"] [data-natal-motion="Mercury"]')?.textContent===${JSON.stringify(expectedMotion)}`,{timeout:120000,label:`Mercury ${expectedMotion} marker`});
 const snap=await page.evaluate(snapshot(method));
 const expectedMode={exactWindow:'距留点≤1日',relSpeed:'日速<3%均速',distance:'距留点≤2′'}[mode];
 if(!snap.content.includes(`留驻判定=${expectedMode}`))throw Error(`${method} ${mode} snapshot lacks actual station setting`);
 const expectedFeral=a.filter(o=>o.feral&&['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'].includes(o.id));
 const cn={Sun:'日',Moon:'月',Mercury:'水',Venus:'金',Mars:'火',Jupiter:'木',Saturn:'土'};
 for(const obj of expectedFeral)if(!snap.content.split('\n').some(line=>line.startsWith(`${cn[obj.id]}：`)&&line.includes('野逸')))throw Error(`${method} missing ${obj.id} feral in snapshot`);
 if(!expectedFeral.length)throw Error(`${method} case lacks true feral`);
 report.cases.push({method,mode,objects:b.length,feral:expectedFeral.map(x=>x.id),mercury:mercury.stationState,marker:true,snapshotFeral:true,snapshotMode:true});
}
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const original=window.fetch;window.__derivedCalls=[];window.__savedChartRead=false;
  window.fetch=async function(input,init){const url=String(input?.url||input);if(url.includes('/archives/${id}')){window.__savedChartRead=true;return new Response(${JSON.stringify(JSON.stringify(record))},{status:200,headers:{'content-type':'application/json'}});}
   let p;try{p=JSON.parse(init?.body||'null')}catch{} const response=await original.apply(this,arguments);
   if(p?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(p.method))window.__derivedCalls.push({method:p.method,params:p.params,body:await response.clone().json()});return response;};
 }`});
 await page.navigate(`${web}/#chart/local/${id}`);await page.waitFor('window.__savedChartRead===true',{timeout:120000});
 await page.waitFor(`document.body.innerText.includes('留驻与野逸对照')`,{timeout:120000});
 await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&!document.querySelector('[aria-label="星历"] [role=status]')`,{timeout:120000});
 await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
 await page.waitFor(`window.__derivedCalls.some(c=>c.body?.Result?.chart?.chart?.objects?.length)`,{timeout:120000,label:'initial derived request'});
 const shown=await page.evaluate(`document.querySelector('[aria-label="派生盘留驻判定"]').value`);
 if(shown!=='exactWindow')throw Error(`saved station mode not shown: ${shown} ${JSON.stringify(await page.evaluate('window.__derivedCalls.at(-1)?.params'))}`);
 for(const method of ['harmonic','draconic','relocation']){await page.evaluate(select('派生盘技法',method));await check(method,'exactWindow');}
 const extraMode=expectedMotion==='D'?'distance':'relSpeed';
 await page.evaluate(select('派生盘留驻判定',extraMode));await check('relocation',extraMode);
 for(const width of [320,390]){await page.resize(width,844);await pause(150);const g=await page.evaluate(`(()=>{const r=document.querySelector('[aria-label="派生盘留驻判定"]').getBoundingClientRect();return{width:document.documentElement.scrollWidth,viewport:innerWidth,height:r.height}})()`);if(g.width>g.viewport||g.height<44)throw Error(`layout ${width} ${JSON.stringify(g)}`);report[`width${width}`]=g;}
}catch(error){report.failures.push(String(error));}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
