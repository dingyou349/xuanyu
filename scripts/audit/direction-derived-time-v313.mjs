// Production browser: compare time fields with installed Windows reference,
// then verify the enabled wheel-center line and saved AI snapshot.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_DERIVED_WEB||'http://127.0.0.1:5327';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18793';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_DERIVED_OUT||'.data/derived-time-v313-audit';
const id='33333333-3333-4333-8333-333333333333';
const profile={id:'time-v313',name:'派生盘时间对照',gender:'male',date:'1987-03-15',time:'12:00:00',zone:'+08:00',latitude:39.9,longitude:116.4,createdAt:1,updatedAt:1};
const birth={date:'1987/03/15',time:'12:00:00',zone:'+08:00',lat:'39n54',lon:'116e24',hsys:3,zodiacal:0};
const post=(url,data)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(120000)}).then(r=>r.json());
const natal=(await post(`${native}/api/v1/pc/operations`,{version:1,operation:'astro.chart',params:birth}))?.response?.Result;
if(!natal?.chart?.objects?.length)throw Error('natal fixture unavailable');
const chart={kind:'astrology',name:profile.name,coreVersion:'rust-engine',calculatedAt:'2026-11-01T00:00:00Z',params:{...birth,date:profile.date,gender:profile.gender},result:natal};
const record={id,name:profile.name,recordType:'birth',notes:'',settings:{},chart};
const snapshot=k=>`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.${k}')||'null')`;
const select=(label,value)=>`(()=>{const e=document.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const names={Sun:'日',Moon:'月',Mercury:'水',Venus:'金',Mars:'火',Jupiter:'木',Saturn:'土'};
const wheelNames={Sun:'太阳',Moon:'月亮',Mercury:'水星',Venus:'金星',Mars:'火星',Jupiter:'木星',Saturn:'土星'};
const keys=['dayofweek','dayerStar','timerStar','sunRiseTime','sunSetTime'];
const page=await new BrowserSession().open(),report={cases:[],failures:[]};
async function check(method,viewport='mobile'){
 await page.waitFor(`window.__derivedCalls.some(c=>c.method===${JSON.stringify(method)}&&c.body?.Result?.chart?.chart?.objects?.length)&&${snapshot(method)}&&!${snapshot(method)}.invalidated`,{timeout:120000,label:method});
 const call=await page.evaluate(`window.__derivedCalls.filter(c=>c.method===${JSON.stringify(method)}).at(-1)`);
 const expected=await post(`${ref}/astroextra/${method}`,call.params);
 const local=call.body.Result.chart.chart,reference=expected?.chart?.chart;
 if(!reference)throw Error(`reference ${method} missing chart`);
 for(const k of keys)if(local[k]!==reference[k])throw Error(`${method} ${k}: ${local[k]} != ${reference[k]}`);
 const line=`时主 ${wheelNames[reference.timerStar]} · 日主 ${wheelNames[reference.dayerStar]}`;
 await page.waitFor(`document.querySelector('[aria-label="派生盘和关系评分"] [data-center-extra="hours"]')?.textContent===${JSON.stringify(line)}`,{timeout:120000,label:`${method} center`});
 const saved=await page.evaluate(snapshot(method));
 for(const [label,key] of [['日主星','dayerStar'],['时主星','timerStar']])if(!saved.content.includes(`${label}：${names[reference[key]]}`))throw Error(`${method} snapshot missing ${label}`);
 report.cases.push({viewport,method,fields:Object.fromEntries(keys.map(k=>[k,local[k]])),line,snapshot:true});
}
await mkdir(out,{recursive:true});
try{
 await page.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){
  localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});
  localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256,8388608]));
  const original=window.fetch;window.__derivedCalls=[];window.__savedChartRead=false;
  window.fetch=async function(input,init){const url=String(input?.url||input);if(url.includes('/archives/${id}')){window.__savedChartRead=true;return new Response(${JSON.stringify(JSON.stringify(record))},{status:200,headers:{'content-type':'application/json'}});}
   let p;try{p=JSON.parse(init?.body||'null')}catch{} const response=await original.apply(this,arguments);
   if(p?.endpoint==='astro_predictive_native'&&['harmonic','draconic','relocation'].includes(p.method))window.__derivedCalls.push({method:p.method,params:p.params,body:await response.clone().json()});return response;};
 }`});
 await page.navigate(`${web}/#chart/local/${id}`);await page.waitFor('window.__savedChartRead===true',{timeout:120000});
 await page.waitFor(`document.body.innerText.includes('派生盘时间对照')`,{timeout:120000});
 await page.evaluate(`history.pushState({horosa:{page:'chart',step:'input',mode:'direction',menu:'direction'}},'', '#chart/direction');window.dispatchEvent(new PopStateEvent('popstate'));true`);
 await page.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='星历')).click();true`);
 await page.waitFor(`!!document.querySelector('table[aria-label="入座"] tbody tr')&&!document.querySelector('[aria-label="星历"] [role=status]')`,{timeout:120000});
 await page.resize(390,844);await page.waitFor(`!!document.querySelector('[aria-label="星历类型"]')`,{timeout:120000});
 await page.evaluate(`([...document.querySelectorAll('[aria-label="星历类型"] button')].find(e=>e.innerText.trim()==='月表与扩展')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开谐波龙首迁移"]')`,{timeout:120000});
 await page.evaluate(`document.querySelector('[aria-label="展开谐波龙首迁移"]').click();true`);
 for(const method of ['harmonic','draconic','relocation']){await page.evaluate(select('派生盘技法',method));await check(method);}
 for(const width of [320,390]){
  await page.resize(width,844);await pause(200);
  const geometry=await page.evaluate(`(()=>{const n=document.querySelector('[aria-label="派生盘和关系评分"] [data-center-extra="hours"]');const b=n.getBoundingClientRect(),s=n.ownerSVGElement.getBoundingClientRect();return{width:document.documentElement.scrollWidth,viewport:innerWidth,text:n.textContent,inside:b.left>=s.left&&b.right<=s.right&&b.top>=s.top&&b.bottom<=s.bottom}})()`);
  if(geometry.width>geometry.viewport||!geometry.inside)throw Error(`layout ${width}: ${JSON.stringify(geometry)}`);
  report[`width${width}`]=geometry;
  await page.evaluate(`document.querySelector('[aria-label="派生盘和关系评分"] [data-center-extra="hours"]').scrollIntoView({block:'center'});true`);
  await page.screenshot(`${out}/wheel-${width}.png`);
 }
 const prior=await page.evaluate(`window.__derivedCalls.length`);
 await page.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256]));window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);
 await page.waitFor(`!document.querySelector('[aria-label="派生盘和关系评分"] [data-center-extra="hours"]')`,{timeout:10000,label:'hours hidden'});
 await pause(300);if(await page.evaluate(`window.__derivedCalls.length`)!==prior)throw Error('display change caused recalculation');
 report.hideWithoutRecalculation=true;
 // At desktop widths, the reference-derived charts live in the auxiliary
 // workbench. Enter through the actual picker; the mobile-only ephemeris
 // expansion unmounts when the viewport crosses the breakpoint.
 await page.resize(1440,900);
 await page.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([1,2,16,32,128,8192,256,8388608]));window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));window.__derivedCalls=[];true`);
 await page.evaluate(`document.querySelector('[aria-label="导航：切换技法与页面"]').click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="展开「辅盘」的子技法"]')`,{timeout:10000});
 await page.evaluate(`document.querySelector('[aria-label="展开「辅盘」的子技法"]').click();true`);
 await page.waitFor(`[...document.querySelectorAll('.xy-picker-subtab')].some(e=>e.textContent.trim()==='调波盘')`,{timeout:10000});
 await page.evaluate(`([...document.querySelectorAll('.xy-picker-subtab')].find(e=>e.textContent.trim()==='调波盘')).click();true`);
 await page.waitFor(`!!document.querySelector('[aria-label="派生盘技法"]')`,{timeout:120000});
 await check('harmonic','desktop');
 for(const method of ['draconic','relocation']){
  await page.evaluate(`window.__derivedCalls=[];true`);await page.evaluate(select('派生盘技法',method));await check(method,'desktop');
 }
 const desktop=await page.evaluate(`(()=>{const n=document.querySelector('[aria-label="派生盘和关系评分"] [data-center-extra="hours"]');const b=n.getBoundingClientRect(),s=n.ownerSVGElement.getBoundingClientRect();return{width:document.documentElement.scrollWidth,viewport:innerWidth,text:n.textContent,inside:b.left>=s.left&&b.right<=s.right&&b.top>=s.top&&b.bottom<=s.bottom}})()`);
 if(desktop.width>desktop.viewport||!desktop.inside)throw Error(`desktop layout ${JSON.stringify(desktop)}`);
 report.width1440=desktop;
 await page.evaluate(`document.querySelector('[aria-label="派生盘和关系评分"] [data-center-extra="hours"]').scrollIntoView({block:'center'});true`);
 await page.screenshot(`${out}/wheel-1440.png`);
}catch(error){report.failures.push(String(error));}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await page.close();}
console.log(JSON.stringify(report));if(report.failures.length)process.exitCode=1;
