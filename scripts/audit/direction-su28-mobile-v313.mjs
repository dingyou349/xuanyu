// Real mobile-panel requests compared with the pinned 3.13 service.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_SU28_WEB||'http://127.0.0.1:5300';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_SU28_OUT||'.data/guo74-v313-temp/su28-mobile';
await mkdir(out,{recursive:true});
const profile={id:'su28-v313-audit',name:'宿制对照',gender:'male',date:'2000-01-01',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const page=await new BrowserSession().open(),report={cases:[],viewports:[],failures:[]};
const state={method:'harmonic',mode:0,gufa:'jiyuan',precess:0,anchor:'dongzhi'};
const select=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('missing ${label}');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const predicate=()=>`window.__suCalls?.some(c=>c.method===${JSON.stringify(state.method)}&&c.params.doubingSu28===${state.mode}&&c.params.guolaoTuibianMethod===${JSON.stringify(state.gufa)}&&c.params.guolaoGufaPrecess===${state.precess}&&c.params.guolaoEqTropicalAnchor===${JSON.stringify(state.anchor)}&&c.body?.Result?.chart?.chart?.fixedStarSu28?.length===28)`;
async function waitCall(){await page.waitFor(predicate(),{timeout:60000,label:`${state.method}/${state.mode}`});}
async function change(label,value,key){
 const current=await page.evaluate(`document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)})?.value`);
 if(current===String(value))return;
 state[key]=key==='mode'?Number(value):String(value);
 await page.evaluate(`window.__suCalls=[];true`);await page.evaluate(select(label,value));await waitCall();
}
async function checkPrecess(value){
 const current=await page.evaluate(`document.querySelector('[aria-label="古法宿界随岁差"]').checked`);
 if(current===!!value)return;
 state.precess=value;await page.evaluate(`window.__suCalls=[];document.querySelector('[aria-label="古法宿界随岁差"]').click();true`);await waitCall();
}
async function verify(label){
 await waitCall();
 const call=await page.evaluate(`window.__suCalls.filter(c=>c.method===${JSON.stringify(state.method)}&&c.params.doubingSu28===${state.mode}&&c.params.guolaoTuibianMethod===${JSON.stringify(state.gufa)}&&c.params.guolaoGufaPrecess===${state.precess}&&c.params.guolaoEqTropicalAnchor===${JSON.stringify(state.anchor)}).at(-1)`);
 const response=await fetch(`${api}/astroextra/${state.method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(call.params),signal:AbortSignal.timeout(120000)});
 const ref=(await response.json()).chart?.chart,local=call.body.Result?.chart?.chart;
 if(!response.ok||!ref||!local)throw Error(`missing chart ${label}`);
 const diff=[];
 for(const field of ['fixedStarSu28','su28Adjust','su28Virtual']){
  const a=ref[field],b=local[field];if(a?.length!==28||b?.length!==28){diff.push(`${field} count`);continue;}
  for(let i=0;i<28;i++){
   if(JSON.stringify(Object.keys(a[i]).sort())!==JSON.stringify(Object.keys(b[i]).sort()))diff.push(`${field} ${i} keys`);
   for(const [k,value] of Object.entries(a[i])){
    if(typeof value==='number'){
     if(typeof b[i][k]!=='number'||Math.abs(value-b[i][k])>=0.0003)diff.push(`${field} ${i} ${k}`);
    }else if(JSON.stringify(value)!==JSON.stringify(b[i][k]))diff.push(`${field} ${i} ${k}`);
   }
  }
 }
 for(const a of ref.objects){const b=local.objects.find(o=>o.id===a.id);if(!b||(a.su28??null)!==(b.su28??null))diff.push(`mansion ${a.id}`);}
 if(ref.objects.length!==local.objects.length||ref.displayCoord!==local.displayCoord)diff.push('objects or display coordinate');
 const summary=`[...document.querySelectorAll('[aria-label="派生盘和关系评分"] summary')].find(e=>e.innerText.includes('动态二十八宿起界'))`;
 await page.waitFor(`!!(${summary})`,{timeout:60000});
 if(!await page.evaluate(`(${summary}).parentElement.open`))await page.evaluate(`(${summary}).click();true`);
 const expected=local.fixedStarSu28.map(s=>[s.name,s.id,Number(s.lon).toFixed(6)+'°',Number(s.ra).toFixed(6)+'°']);
 await page.waitFor(`(()=>{const r=[...document.querySelectorAll('table[aria-label="二十八宿动态起界"] tbody tr')];return r.length===28&&r[0].cells[0].innerText.trim()===${JSON.stringify(expected[0][0])}&&r[0].cells[2].innerText.trim()===${JSON.stringify(expected[0][2])}})()`,{timeout:60000,label:'rendered mansion rows'});
 const rows=await page.evaluate(`([...document.querySelectorAll('table[aria-label="二十八宿动态起界"] tbody tr')].map(r=>[...r.cells].slice(0,4).map(c=>c.innerText.trim())))`);
 for(let i=0;i<28;i++)if(JSON.stringify(rows[i])!==JSON.stringify(expected[i]))diff.push(`display row ${i}`);
 report.cases.push({label,method:state.method,mode:state.mode,gufa:state.gufa,precess:state.precess,anchor:state.anchor,differences:diff});
 if(diff.length)report.failures.push({label,differences:diff});
}
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  const original=window.fetch;window.__suCalls=[];window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'null')}catch{}
   const response=await original.apply(this,arguments);if(p?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(p.method))window.__suCalls.push({method:p.method,params:p.params,body:await response.clone().json()});return response;};
 }`});
 await page.navigate(`${web}/#chart/direction`);await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&![...document.querySelectorAll('[aria-label="星历"] [role=status]')].some(e=>e.textContent.includes('正在计算'))`,{timeout:120000});
 await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});await page.settleNetwork(20000);
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);await waitCall();
 for(const method of ['harmonic','draconic','relocation']){
  await change('派生盘技法',method,'method');
  for(let mode=0;mode<=8;mode++){
   await change('二十八宿制式',mode,'mode');await verify(`${method}-mode-${mode}`);
   if(mode===6)for(const gufa of ['jiyuan','jintui','huiyuan'])for(const precess of [0,1]){
    await change('古法推变算法',gufa,'gufa');await checkPrecess(precess);await verify(`${method}-${gufa}-${precess}`);
   }
   if(mode===7||mode===8)for(const anchor of ['dongzhi','chunfen']){
    await change('赤道回归锚定',anchor,'anchor');await verify(`${method}-mode-${mode}-${anchor}`);
   }
  }
 }
 for(const width of [320,390]){
  await page.resize(width,844);const geometry=await page.evaluate(`(()=>{const r=document.querySelector('[aria-label="二十八宿制式"]').getBoundingClientRect();return{width:document.documentElement.scrollWidth,viewport:innerWidth,selectHeight:r.height}})()`);
  report.viewports.push(geometry);if(geometry.width>width||geometry.selectHeight<44)report.failures.push({width,geometry});
  await page.evaluate(`document.querySelector('table[aria-label="二十八宿动态起界"]').scrollIntoView({block:'center'});true`);await pause(200);await page.screenshot(`${out}/mobile-${width}.png`);
 }
}catch(error){report.failures.push({error:String(error),state});}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify({cases:report.cases.length,failures:report.failures,viewports:report.viewports}));
if(report.failures.length)process.exitCode=1;
