// Verify global settings are used by the real auto-created natal chart and
// inherited by a derived chart; compare the latter with the installed service.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_DERIVED_WEB||'http://127.0.0.1:5322';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18789';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_DERIVED_OUT||'.data/auto-classical-v313-audit';
const profile={id:'auto-classical-v313',name:'自动本命古典设置',gender:'male',date:'2000-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const row=[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]];
const day=Array.from({length:12},()=>row.map(cell=>[...cell]));
const common={triplicity:'Ptolemaic',antisciaOrb:3,fixedStarOrb:5,fixedStarOrbMode:'byMagnitude'};
const cases=[
 {name:'ptolemaic',globals:{...common,termsVariant:1},expected:{termsVariant:1,triplicity:'Ptolemaic',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude'}},
 {name:'custom-invalid-night',globals:{...common,termsVariant:4},terms:{day,night:[['invalid']]},expected:{termsVariant:4,triplicity:'Ptolemaic',antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',customTermsDay:day}},
];
function compare(a,b,path='root'){
 if(typeof a==='number'&&typeof b==='number'){
  if(Math.abs(a-b)>0.0003)throw Error(`${path}: ${a} != ${b}`);return;
 }
 if(Array.isArray(a)&&Array.isArray(b)){
  if(a.length!==b.length)throw Error(`${path}: length ${a.length} != ${b.length}`);
  a.forEach((v,i)=>compare(v,b[i],`${path}[${i}]`));return;
 }
 if(a&&b&&typeof a==='object'&&typeof b==='object'){
  const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
  if(JSON.stringify(ak)!==JSON.stringify(bk))throw Error(`${path}: keys differ`);
  ak.forEach(k=>compare(a[k],b[k],`${path}.${k}`));return;
 }
 if(a!==b)throw Error(`${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}
const report={cases:[],failures:[]};
await mkdir(out,{recursive:true});
for(const test of cases){
 const page=await new BrowserSession().open();
 try{
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
   localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
   localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
   localStorage.setItem('horosa.chart.classicalGlobals.v1',${JSON.stringify(JSON.stringify(test.globals))});
   ${test.terms?`localStorage.setItem('horosa.astro.customTerms.v1',${JSON.stringify(JSON.stringify(test.terms))});`:''}
   const fetch0=window.fetch;window.__natalCalls=[];window.__derivedCalls=[];
   window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'null')}catch{}
    const response=await fetch0.apply(this,arguments);
    if(p?.operation==='astro.chart')window.__natalCalls.push({params:p.params,body:await response.clone().json()});
    if(p?.endpoint==='astro_predictive_native'&&p.method==='harmonic')window.__derivedCalls.push({params:p.params,body:await response.clone().json()});
    return response;
   };
  }`});
  await page.navigate(`${web}/#chart/direction`);
  await page.waitFor(`window.__natalCalls.some(c=>c.body?.response?.Result?.chart?.objects?.length)`,{timeout:120000,label:`${test.name} natal`});
  const natal=await page.evaluate(`window.__natalCalls.find(c=>c.body?.response?.Result?.chart?.objects?.length)`);
  for(const [key,value] of Object.entries(test.expected))compare(natal.params[key],value,`${test.name}.natal.${key}`);
  if(test.terms&&natal.params.customTermsNight!=null)throw Error('invalid night table reached natal request');
  await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
  await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&!document.querySelector('[aria-label="星历"] [role=status]')`,{timeout:120000});
  await page.resize(390,844);
  await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
  await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
  await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
  await page.waitFor(`window.__derivedCalls.some(c=>c.body?.Result?.chart?.chart?.objects?.length)`,{timeout:120000,label:`${test.name} harmonic`});
  const derived=await page.evaluate(`window.__derivedCalls.find(c=>c.body?.Result?.chart?.chart?.objects?.length)`);
  for(const [key,value] of Object.entries(test.expected))compare(derived.params[key],value,`${test.name}.harmonic.${key}`);
  const shown=await page.evaluate(`({anti:document.querySelector('[aria-label="派生盘映点容许度"]').value,mode:document.querySelector('[aria-label="派生盘恒星星等轨档"]').value})`);
  if(shown.anti!=='3'||shown.mode!=='byMagnitude')throw Error(`settings not shown ${JSON.stringify(shown)}`);
  const query={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:1,zodiacal:0,harmonic:9,orb:2,...test.expected};
  const response=await fetch(`${ref}/astroextra/harmonic`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(query),signal:AbortSignal.timeout(120000)});
  const expected=await response.json();if(!response.ok||!expected?.chart?.chart?.objects?.length)throw Error('installed harmonic unavailable');
  const a=derived.body.Result.chart.chart,b=expected.chart.chart;
  compare(a.stars,b.stars,`${test.name}.stars`);compare(a.antiscias,b.antiscias,`${test.name}.antiscias`);
  for(const id of ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn']){
   const actual=a.objects.find(x=>x.id===id),original=b.objects.find(x=>x.id===id);
   compare(actual?.dignities,original?.dignities,`${test.name}.${id}.dignities`);
  }
  report.cases.push({name:test.name,natalSettingsReceived:true,derivedSettingsReceived:true,
   starAndAntisciaRowsCompared:true,dignityPlanetsCompared:7,invalidNightUsedDay:!!test.terms,shown});
 }catch(error){report.failures.push({case:test.name,error:String(error)});}
 finally{await page.close();}
}
// A saved chart can contain older nested options alongside newer top-level
// choices. Rebuilding must keep the same precedence as its original request.
{
 const id='22222222-2222-4222-8222-222222222222';
 const birth={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,zodiacal:0};
 const selected={termsVariant:3,triplicity:'Ptolemaic',antisciaOrb:3};
 const old={termsVariant:1,triplicity:'Dorothean',antisciaOrb:0.5};
 const response=await fetch(`${native}/api/v1/pc/operations`,{method:'POST',headers:{'content-type':'application/json'},
  body:JSON.stringify({version:1,operation:'astro.chart',params:{...birth,...selected,guolaoLifeMode:'asc'}})});
 const envelope=await response.json(),result=envelope?.response?.Result;
 if(!response.ok||!result?.chart?.objects?.length)throw Error('saved natal fixture unavailable');
 const params={...birth,date:profile.date,gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude,...selected,options:old};
 const record={id,name:profile.name,recordType:'birth',notes:'',settings:{},
  chart:{kind:'astrology',name:profile.name,coreVersion:'rust-engine',calculatedAt:'2026-11-01T00:00:00Z',params,result}};
 const page=await new BrowserSession().open();
 try{
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
   localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
   localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
   const fetch0=window.fetch;window.__savedRead=false;window.__natalCalls=[];window.__derivedCalls=[];
   window.fetch=async function(input,init){const url=String(input?.url||input);
    if(url.includes('/archives/${id}')){window.__savedRead=true;return new Response(${JSON.stringify(JSON.stringify(record))},{status:200,headers:{'content-type':'application/json'}});}
    let p;try{p=JSON.parse(init?.body||'null')}catch{}
    const res=await fetch0.apply(this,arguments);
    if(p?.operation==='astro.chart')window.__natalCalls.push({params:p.params,body:await res.clone().json()});
    if(p?.endpoint==='astro_predictive_native'&&p.method==='harmonic')window.__derivedCalls.push({params:p.params,body:await res.clone().json()});
    return res;
   };
  }`});
  await page.navigate(`${web}/#chart/local/${id}`);
  await page.waitFor('window.__savedRead===true',{timeout:120000});
  await page.waitFor(`document.body.innerText.includes('自动本命古典设置')`,{timeout:120000});
  await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
  await page.waitFor(`!!document.querySelector('[aria-label="星运工具（桌面）"]')`,{timeout:120000});
  await page.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
  await page.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
  await page.waitFor(`!!document.querySelector('.pd-modal-dialog')`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='重排并保存基准盘')).click();true`);
  await page.waitFor(`window.__natalCalls.some(c=>c.body?.response?.Result?.chart?.objects?.length)&&!document.querySelector('.pd-modal-dialog')`,{timeout:120000,label:'saved natal rebuilt'});
  const rebuilt=await page.evaluate(`window.__natalCalls.at(-1)`);
  for(const [key,value] of Object.entries(selected))compare(rebuilt.params[key],value,`rebuilt.${key}`);
  await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
  await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&!document.querySelector('[aria-label="星历"] [role=status]')`,{timeout:120000});
  await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
  await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
  await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
  await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
  await page.waitFor(`window.__derivedCalls.some(c=>c.body?.Result?.chart?.chart?.objects?.length)`,{timeout:120000});
  const derived=await page.evaluate(`window.__derivedCalls.at(-1)`);
  for(const [key,value] of Object.entries(selected))compare(derived.params[key],value,`rebuilt.harmonic.${key}`);
  const refResponse=await fetch(`${ref}/astroextra/harmonic`,{method:'POST',headers:{'content-type':'application/json'},
   body:JSON.stringify({...birth,...selected,harmonic:9,orb:2,starOrb:1,starOrbMode:'flat'}),signal:AbortSignal.timeout(120000)});
  const reference=await refResponse.json();if(!refResponse.ok||!reference?.chart?.chart?.objects?.length)throw Error('installed harmonic unavailable');
  const a=derived.body.Result.chart.chart,b=reference.chart.chart;
  compare(a.stars,b.stars,'rebuilt.stars');compare(a.antiscias,b.antiscias,'rebuilt.antiscias');
  for(const id of ['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'])
   compare(a.objects.find(x=>x.id===id)?.dignities,b.objects.find(x=>x.id===id)?.dignities,`rebuilt.${id}.dignities`);
  report.cases.push({name:'saved-chart-rebuild',topLevelPreserved:true,derivedSettingsReceived:true,starAndAntisciaRowsCompared:true,dignityPlanetsCompared:7});
 }catch(error){report.failures.push({case:'saved-chart-rebuild',error:String(error)});}
 finally{await page.close();}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));
console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
