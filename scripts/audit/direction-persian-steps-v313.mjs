// Compare Persian date stepping, tables, and complete responses with the installed reference.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5348';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_PERSIAN_OUT||'G:/CodexTemp/horosa-progressions-verify/persian-steps-v313';
const historical=process.env.HOROSA_PERSIAN_STEPS_HISTORICAL==='1';
const birth=historical?'1500-01-01':'1990-01-01';
const zone=process.env.HOROSA_PERSIAN_STEPS_ZONE||'+08:00';
const profile={id:'persian-steps-v313',name:'波斯步进对照',gender:'male',date:birth,time:'12:00:00',zone,latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000});
const local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-persiandirected"]')`,lp=`document.querySelector('.direction-persian')`;
const instance=`(()=>{const t=${rp}?.querySelector('table');const k=Object.keys(t||{}).find(k=>k.startsWith('__reactFiber'));for(let f=t?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownDirChart&&s.changeRate&&s.changeDirection)return s}return null})()`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__persianCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='persianchart'?{body:b,done:false}:null;if(e)window.__persianCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const rows=`(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim())))`;
const report={cases:[],failures:[]};
await mkdir(out,{recursive:true});
async function chooseStep(label,value){
 await ref.evaluate(`(()=>{const a=[...${rp}.querySelectorAll('.ant-select')].filter(e=>e.getBoundingClientRect().width>0);const e=a.find(e=>e.textContent.trim()==='年'||e.textContent.trim()==='月'||e.textContent.trim()==='天'||e.textContent.trim()==='小时'||e.textContent.trim()==='四分钟');if(!e)throw Error('reference step selector missing');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="波斯向运步长"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function seed(date,time){
 const [year,month,day]=date.split('-').map(Number),[hour,minute]=time.split(':').map(Number);
 // An immediately preceding step can already leave the local UI at the next
 // seed. React then correctly makes no request for the unchanged values.
 const alreadyAtSeed=(await read())[1].date===date+' '+time;
 const before=await local.evaluate('window.__persianCalls.length');
 await ref.evaluate(`(()=>{const p=${instance},d=p.state.params.datetime.clone();d.setDate(${year},${month},${day});d.setTime(${hour},${minute},0);p.handleTimeChanged({time:d});return true})()`);
 await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="波斯向运目标年份"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(year))});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));return true})()`);
 await pause(100);
 for(const [label,value] of [['月',month],['日',day],['小时',hour],['分钟',minute]]){
  await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="波斯向运目标${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await pause(80);
 }
 await Promise.all([
  ref.waitFor(`window.__persianRefCalls.at(-1)?.done&&${instance}.state.params.datetime.format('YYYY-MM-DD HH:mm')===${JSON.stringify(date+' '+time)}`,{timeout:120000}),
  local.waitFor(`window.__persianCalls.slice(${alreadyAtSeed?0:before}).some(x=>x.done&&x.status===200&&x.body.params.datetime===${JSON.stringify(date+' '+time)})`,{timeout:120000})
 ]);
}
async function read(){return Promise.all([
 ref.evaluate(`({date:${instance}.state.params.datetime.format('YYYY-MM-DD HH:mm'),count:window.__persianRefCalls.length})`),
 local.evaluate(`(()=>{const v=n=>${lp}.querySelector('[aria-label="波斯向运目标'+n+'"]').value;return {date:v('年份').padStart(4,'0')+'-'+v('月').padStart(2,'0')+'-'+v('日').padStart(2,'0')+' '+v('小时').padStart(2,'0')+':'+v('分钟').padStart(2,'0'),count:window.__persianCalls.length}})()`)
]);}
async function compare(stage){
 const [params,call]=await Promise.all([ref.evaluate('window.__persianRefCalls.at(-1).params'),local.evaluate('window.__persianCalls.findLast(x=>x.done&&x.status===200)')]);
 const api=await reference('/predict/persianchart',params);if(api.status!==200||!api.data?.Result)throw Error('reference request failed');
 const backend=exactDifferences(api.data.Result,call.response?.Result);
 const [a,b]=await Promise.all([
  ref.evaluate(`(()=>{const t=[...${rp}.querySelectorAll('table')];return ['距今','日期'].map(h=>${rows}(t.find(x=>x.querySelector('thead')?.innerText.includes(h))))})()`),
  local.evaluate(`['波斯向运邻近应期表','波斯向运应期年表'].map(n=>${rows}(document.querySelector('[aria-label="'+n+'"]')))`)
 ]);
 for(const p of [ref,local])await p.evaluate(`window.__snap={module:'persiandirected',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__snap}));true`);
 const [rs,ls]=await Promise.all([ref.evaluate('window.__snap.snapshotText'),local.evaluate('window.__snap.snapshotText')]);
 const same={requestTime:params.datetime===call.body.params.datetime,backend:backend.count,tables:a.map((x,i)=>JSON.stringify(x)===JSON.stringify(b[i])),snapshot:!!rs&&rs===ls};
 if(!same.requestTime||backend.count||same.tables.some(x=>!x)||!same.snapshot)report.failures.push({stage,error:'data',backend,...same});
 return same;
}
let reference;
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:trace+`;if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth+' 12:00:00')},ad:1,zone:${JSON.stringify(zone)},lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth+' 12:00:00')}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="persiandirected"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')&&window.__persianCalls.some(x=>x.done&&x.status===200)`,{timeout:180000})]);
 await ref.evaluate(`(()=>{const p=${instance},f=p.requestDirection.bind(p);window.__persianRefCalls=[];p.requestDirection=(params)=>{const x={params,done:false};window.__persianRefCalls.push(x);return Promise.resolve(f(params)).finally(()=>x.done=true)};return true})()`);
 reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 const steps=historical?[
  {label:'年',value:'1y',date:'1581-10-10'},{label:'年',value:'1y',date:'1583-10-10'},
  {label:'月',value:'1mo',date:'1582-09-10'},{label:'月',value:'1mo',date:'1582-11-10'},
  {label:'天',value:'1d',date:'1582-10-04'},{label:'天',value:'1d',date:'1582-10-15'},
 ]:[...['年','月','天','小时','四分钟'].map((label,i)=>({label,value:['1y','1mo','1d','1h','4m'][i],date:'2024-01-31'})),{label:'年',value:'1y',date:'2024-02-29'}];
 for(const {label,value,date} of steps)for(const direction of [-1,1]){
  await seed(date,'23:59');await chooseStep(label,value);const before=await read();
  await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('button')].filter(e=>e.classList.contains('ant-btn-icon-only'))[${direction<0?0:1}]).click();true`),local.evaluate(`${lp}.querySelector('[aria-label="波斯向运${direction<0?'向前':'向后'}一步"]').click();true`)]);
  await Promise.all([ref.waitFor(`window.__persianRefCalls.length>${before[0].count}&&window.__persianRefCalls.at(-1).done`,{timeout:120000}),local.waitFor(`window.__persianCalls.length>${before[1].count}&&window.__persianCalls.at(-1).done`,{timeout:120000})]);
  const after=await read();if(after[0].date!==after[1].date)report.failures.push({error:'date',label,direction,before,after});
  const data=await compare(`${date}-${value}-${direction}`);report.cases.push({date,step:value,direction,before,after,data});console.log(JSON.stringify({date,step:value,direction,reference:after[0].date,local:after[1].date,data}));
 }
 if(!historical){
  const bounds={'-05:00':['1989-12-31','23:04','22:50'],'+05:30':['1990-01-01','09:34','09:20'],'+08:00':['1990-01-01','12:04','11:50']};
  if(!bounds[zone])throw Error('No boundary fixture for zone '+zone);
  const [boundaryDate,boundaryTime,earlierTime]=bounds[zone];
  await seed(boundaryDate,boundaryTime);await chooseStep('四分钟','4m');
  for(const stage of ['to-birth','before-birth']){
   const before=await read();await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('button')].filter(e=>e.classList.contains('ant-btn-icon-only'))[0]).click();true`),local.evaluate(`${lp}.querySelector('[aria-label="波斯向运向前一步"]').click();true`)]);await pause(1200);
   const after=await read(),changed=after.map((x,i)=>x.count>before[i].count);
   if(after[0].date!==after[1].date||changed.some(x=>x!==(stage==='to-birth')))report.failures.push({error:'birth boundary',stage,before,after});
   const data=stage==='to-birth'?await compare(stage):null;
   report.cases.push({stage,before,after,data});console.log(JSON.stringify({stage,before,after,data}));
  }
  // Direct editing is allowed before the boundary, as is stepping forward.
  await seed(boundaryDate,earlierTime);const before=await read();
  await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('button')].filter(e=>e.classList.contains('ant-btn-icon-only'))[1]).click();true`),local.evaluate(`${lp}.querySelector('[aria-label="波斯向运向后一步"]').click();true`)]);
  await Promise.all([ref.waitFor(`window.__persianRefCalls.length>${before[0].count}&&window.__persianRefCalls.at(-1).done`,{timeout:120000}),local.waitFor(`window.__persianCalls.length>${before[1].count}&&window.__persianCalls.at(-1).done`,{timeout:120000})]);
  const after=await read(),data=await compare('forward-from-before-birth');if(after[0].date!==after[1].date||after[0].date===before[0].date)report.failures.push({error:'forward from earlier date',before,after});
  report.cases.push({stage:'forward-from-before-birth',before,after,data});console.log(JSON.stringify({stage:'forward-from-before-birth',before,after,data}));
 }
}catch(error){report.failure=String(error);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
if(report.failures.length)process.exitCode=1;
