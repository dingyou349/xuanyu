// Restore a real natal result with saved settings, then compare the production
// direction page's derived star/antiscia tables with the installed service.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_DERIVED_WEB||'http://127.0.0.1:5312';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18752';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_DERIVED_OUT||'.data/derived-inherited-orbs-v313';
const traditional=process.env.HOROSA_DERIVED_TRADITION==='1';
const id='11111111-1111-4111-8111-111111111111';
const profile={id:'derived-inherited-v313',name:'随盘古典设置',gender:'male',date:'2000-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const birth={date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,zodiacal:0};
const settings={antisciaOrb:3,fixedStarOrb:5,fixedStarOrbMode:'byMagnitude',termsVariant:1,triplicity:'Ptolemaic'};
const referenceSettings={antisciaOrb:3,starOrb:5,starOrbMode:'byMagnitude',termsVariant:1,triplicity:'Ptolemaic'};
const natalResponse=await fetch(`${native}/api/v1/pc/operations`,{method:'POST',headers:{'content-type':'application/json'},
 body:JSON.stringify({version:1,operation:'astro.chart',params:{...birth,...referenceSettings,guolaoLifeMode:'asc'}})});
const natalEnvelope=await natalResponse.json();
const natalResult=natalEnvelope?.response?.Result;
if(!natalResponse.ok||!natalResult?.chart?.objects?.length)throw Error('native natal fixture missing');
const savedChart={kind:'astrology',name:profile.name,coreVersion:'rust-engine',calculatedAt:'2026-11-01T00:00:00Z',
 params:{...birth,date:profile.date,gender:profile.gender,latitude:profile.latitude,longitude:profile.longitude,options:settings,
  ...(traditional?{tradition:true}:{})},result:natalResult};
const record={id,name:profile.name,recordType:'birth',notes:'',settings:{},chart:savedChart};
const page=await new BrowserSession().open();
const report={source:'saved natal with nested classical settings',traditional,cases:[],failures:[]};
const setSelect=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing ${label}');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const setInput=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing ${label}');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`;
function compare(a,b,path='root'){
 if(typeof a==='number'&&typeof b==='number'){
  if(Math.abs(a-b)>0.0003)throw Error(`${path}: ${a} != ${b}`);return;
 }
 if(Array.isArray(a)&&Array.isArray(b)){
  if(a.length!==b.length)throw Error(`${path}: length ${a.length} != ${b.length}`);
  a.forEach((x,i)=>compare(x,b[i],`${path}[${i}]`));return;
 }
 if(a&&b&&typeof a==='object'&&typeof b==='object'){
  const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();
  if(JSON.stringify(ak)!==JSON.stringify(bk))throw Error(`${path}: keys differ`);
  ak.forEach(k=>compare(a[k],b[k],`${path}.${k}`));return;
 }
 if(a!==b)throw Error(`${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}
async function check(method,mode,star,anti){
 const predicate=`c.method===${JSON.stringify(method)}&&c.params.starOrbMode===${JSON.stringify(mode)}&&c.params.starOrb===${star}&&c.params.antisciaOrb===${anti}`;
 await page.waitFor(`window.__derivedCalls.some(c=>${predicate}&&c.body?.Result?.chart?.chart?.objects?.length)`,{timeout:120000,label:`${method} ${mode} ${star} ${anti}`});
 const call=await page.evaluate(`window.__derivedCalls.filter(c=>${predicate}).at(-1)`);
 if(traditional&&call.params.tradition!==true)throw Error(`${method} did not pass the natal tradition setting`);
 for(const [key,value] of Object.entries({termsVariant:1,triplicity:'Ptolemaic'}))if(call.params[key]!==value)throw Error(`${method} lost ${key}`);
 const query={...birth,termsVariant:1,triplicity:'Ptolemaic',starOrbMode:mode,starOrb:star,antisciaOrb:anti,
  ...(traditional?{tradition:true}:{}),
  ...(method==='harmonic'?{harmonic:9,orb:2}:{}),...(method==='draconic'?{orb:2}:{}),
  ...(method==='relocation'?{relocLat:'31N14',relocLon:'121E28'}:{})};
 const response=await fetch(`${ref}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(query),signal:AbortSignal.timeout(120000)});
 const expected=await response.json();
 if(!response.ok||!expected?.chart?.chart?.objects?.length)throw Error(`reference ${method} failed`);
 const actual=call.body.Result.chart.chart;
 report.last={method,params:call.params,actualStarIds:actual.stars.map(row=>row.id),expectedStarIds:expected.chart.chart.stars.map(row=>row.id)};
 compare(actual.antiscias,expected.chart.chart.antiscias,`${method}.antiscias`);
 compare(actual.stars,expected.chart.chart.stars,`${method}.stars`);
 for(const [key,value] of Object.entries(expected.chart.params))compare(call.body.Result.chart.params[key],value,`${method}.params.${key}`);
 const names={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星',Uranus:'天王星',Neptune:'海王星',Pluto:'冥王星','Pars Fortuna':'福点',Asc:'上升',MC:'中天'};
 const expectedRows=expected.chart.chart.stars.flatMap(row=>row.stars.map(star=>[names[row.id]||row.id,`${star[4]}（${star[0]}）`,`${Number(star[3]).toFixed(6)}°`]));
 await page.waitFor(`!!document.querySelector('table[aria-label="派生盘恒星合相"]')`,{timeout:120000,label:`${method} star table`});
 await page.evaluate(`(()=>{const d=document.querySelector('table[aria-label="派生盘恒星合相"]').closest('details');if(!d.open)d.querySelector('summary').click();return true})()`);
 await page.waitFor(`JSON.stringify([...document.querySelectorAll('table[aria-label="派生盘恒星合相"] tbody tr')].map(tr=>[...tr.cells].map(c=>c.textContent.trim())))===${JSON.stringify(JSON.stringify(expectedRows))}`,
  {timeout:120000,label:`${method} visible reference star contacts`});
 report.cases.push({method,mode,starOrb:star,antisciaOrb:anti,antisciaContacts:actual.antiscias.antiscia.length+actual.antiscias.cantiscia.length,
  fixedStarContacts:actual.stars.reduce((sum,row)=>sum+(row.stars?.length||0),0),visibleRowsVerified:expectedRows.length,referenceParamsVerified:true});
 delete report.last;
}
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
  localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const original=window.fetch;window.__derivedCalls=[];window.__savedChartRead=false;
  window.fetch=async function(input,init){const url=String(input?.url||input);
   if(url.includes('/archives/${id}')){window.__savedChartRead=true;return new Response(${JSON.stringify(JSON.stringify(record))},{status:200,headers:{'content-type':'application/json'}});}
   let p;try{p=JSON.parse(init?.body||'null')}catch{}
   const response=await original.apply(this,arguments);
   if(p?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(p.method)){
    const body=await response.clone().json();window.__derivedCalls.push({method:p.method,params:p.params,body});
   }return response;
  };
 }`});
 await page.navigate(`${web}/#chart/local/${id}`);
 await page.waitFor('window.__savedChartRead===true',{timeout:120000,label:'saved chart read'});
 await page.waitFor(`document.body.innerText.includes('随盘古典设置')`,{timeout:120000,label:'restored natal'});
 await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000,label:'direction workbench'});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&!document.querySelector('[aria-label="星历"] [role=status]')`,{timeout:120000});
 await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
 const ui=await page.evaluate(`({anti:document.querySelector('[aria-label="派生盘映点容许度"]').value,mode:document.querySelector('[aria-label="派生盘恒星星等轨档"]').value})`);
 if(ui.anti!=='3'||ui.mode!=='byMagnitude'){
  report.debug=await page.evaluate(`({calls:window.__derivedCalls,location:location.href,body:document.body.innerText.slice(0,1500)})`);
  throw Error(`saved values not shown ${JSON.stringify(ui)}`);
 }
 for(const method of ['harmonic','draconic','relocation']){
  await page.evaluate(setSelect('派生盘技法',method));await check(method,'byMagnitude',5,3);
 }
 await page.evaluate(setSelect('派生盘恒星星等轨档','flat'));
 await page.evaluate(setInput('派生盘恒星容许度','2'));
 await page.evaluate(setInput('派生盘映点容许度','0.5'));
 for(const method of ['harmonic','draconic','relocation']){
  await page.evaluate(setSelect('派生盘技法',method));await check(method,'flat',2,0.5);
 }
 report.shown=ui;
}catch(error){report.failures.push(String(error));}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
