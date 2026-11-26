// Exercise the shipped mobile panel and compare its actual requests/responses
// with the installed 3.13 Python endpoints. Uses an isolated browser profile.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_GUO_WEB||'http://127.0.0.1:5299';
const reference=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_GUO_OUT||'.data/guo74-v313-temp/mobile';
await mkdir(out,{recursive:true});
const profile={id:'guo74-v313-audit',name:'斗柄对照',gender:'male',date:'2000-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report={cases:[],viewports:[],failures:[]};
const touch=async selector=>{
 const point=await page.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
 await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(200);
};
const select=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
try {
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});
  localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const fetch0=window.fetch;window.__guoCalls=[];window.__guoFailures=[];
  window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'null')}catch{}
   try{const response=await fetch0.apply(this,arguments);
    if(p?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(p.method)){
     const body=await response.clone().json();window.__guoCalls.push({method:p.method,params:p.params,status:response.status,body});
    }return response;
   }catch(error){if(p?.endpoint==='astro_predictive_native')window.__guoFailures.push({method:p.method,error:String(error)});throw error}
  };
 }`});
 await page.navigate(`${web}/#chart/direction`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="星历开始日期"]')`,{timeout:120000});
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))`,{timeout:120000,label:'initial natal and ephemeris calculations'});
 await page.resize(390,844);
 await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
 await page.settleNetwork(20000);
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="二十八宿制式"]')`);
 if(await page.evaluate(`document.querySelector('[aria-label="二十八宿制式"] option[value="1"]').disabled`))throw Error('mode 1 is disabled');
 await page.evaluate(select('二十八宿制式','1'));
 for(const method of ['harmonic','draconic','relocation']){
  if(method!=='harmonic')await page.evaluate(select('派生盘技法',method));
  await page.waitFor(`window.__guoCalls.some(c=>c.method===${JSON.stringify(method)}&&c.params?.doubingSu28===1&&c.body?.Result?.chart?.chart?.fixedStarSu28?.length===28)`,{timeout:45000,label:`${method} native chart`});
  const call=await page.evaluate(`window.__guoCalls.filter(c=>c.method===${JSON.stringify(method)}&&c.params?.doubingSu28===1).at(-1)`);
  const response=await fetch(`${reference}/astroextra/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(call.params),signal:AbortSignal.timeout(120000)});
  const source=await response.json(), a=source.chart?.chart, b=call.body.Result?.chart?.chart;
  if(!response.ok||!a||!b)throw Error(`${method} missing source/native chart`);
  const sourceStars=a.fixedStarSu28,nativeStars=b.fixedStarSu28;
  const differences=[];
  if(sourceStars.length!==28||nativeStars.length!==28)differences.push('star count');
  for(let i=0;i<28;i++){
   for(const key of ['id','name'])if(sourceStars[i][key]!==nativeStars[i][key])differences.push(`star ${i} ${key}`);
   for(const key of ['ra','decl','lon','lat'])if(Math.abs(sourceStars[i][key]-nativeStars[i][key])>=0.0003)differences.push(`star ${i} ${key}`);
  }
  if(a.objects.length!==b.objects.length)differences.push('object count');
  for(const x of a.objects){
   const y=b.objects.find(o=>o.id===x.id);
   if(!y||(x.su28??null)!==(y.su28??null))differences.push(`${x.id} mansion`);
  }
  await page.waitFor(`!!document.querySelector('[aria-label="派生盘和关系评分"] summary')`,{timeout:120000});
  const summary=`[...document.querySelectorAll('[aria-label="派生盘和关系评分"] summary')].find(e=>e.innerText.includes('动态二十八宿起界'))`;
  if(!await page.evaluate(`(${summary})?.parentElement.open`))await page.evaluate(`(${summary}).click();true`);
  await page.waitFor(`document.querySelectorAll('table[aria-label="二十八宿动态起界"] tbody tr').length===28`);
  const rows=await page.evaluate(`([...document.querySelectorAll('table[aria-label="二十八宿动态起界"] tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim())))`);
  for(let i=0;i<28;i++)if(rows[i][0]!==nativeStars[i].name||rows[i][1]!==nativeStars[i].id||
   Math.abs(parseFloat(rows[i][2])-nativeStars[i].lon)>0.000001||Math.abs(parseFloat(rows[i][3])-nativeStars[i].ra)>0.000001)
    differences.push(`display row ${i}`);
  const assigned=`[...document.querySelectorAll('[aria-label="派生盘和关系评分"] summary')].find(e=>e.innerText.trim()==='动态置宿结果')`;
  if(!await page.evaluate(`(${assigned})?.parentElement.open`))await page.evaluate(`(${assigned}).click();true`);
  const displayedObjects=await page.evaluate(`document.querySelectorAll('table[aria-label="动态置宿星体"] tbody tr').length`);
  if(displayedObjects!==a.objects.filter(o=>o.su28).length)differences.push('displayed mansion count');
  report.cases.push({method,params:call.params,stars:rows.length,displayedObjects,differences});
  if(differences.length)report.failures.push({method,differences});
 }
 for(const width of [320,390]){
  await page.resize(width,844);
  const geometry=await page.evaluate(`(()=>{const e=document.querySelector('[aria-label="二十八宿制式"]'),r=e.getBoundingClientRect();return{width:document.documentElement.scrollWidth,viewport:innerWidth,select:{width:r.width,height:r.height},value:e.value}})()`);
  report.viewports.push(geometry);
  if(geometry.width>width||geometry.value!=='1')report.failures.push({width,error:'overflow or lost mode'});
  await page.evaluate(`document.querySelector('[aria-label="二十八宿制式"]').scrollIntoView({block:'center'});true`);
  await pause(200);await page.screenshot(`${out}/mobile-${width}-controls.png`);
  await page.evaluate(`document.querySelector('table[aria-label="二十八宿动态起界"]').scrollIntoView({block:'center'});true`);
  await pause(200);await page.screenshot(`${out}/mobile-${width}-stars.png`);
 }
}catch(e){
 let diagnostics;try{diagnostics=await page.evaluate(`({select:document.querySelector('[aria-label="二十八宿制式"]')?.value,
  checked:document.querySelector('[aria-label="展开谐波龙首迁移"]')?.checked,
  alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.textContent),
  calls:window.__guoCalls?.map(c=>({method:c.method,mode:c.params?.doubingSu28,status:c.status,code:c.body?.ResultCode})),failures:window.__guoFailures})`)}catch{}
 report.failures.push({error:String(e),diagnostics});
}finally{
 await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();
}
console.log(JSON.stringify({cases:report.cases.map(c=>({method:c.method,stars:c.stars,differences:c.differences})),viewports:report.viewports,failures:report.failures}));
if(report.failures.length)process.exitCode=1;
