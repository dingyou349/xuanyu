// Compare the date-chart time step controls with the installed 3.13 reference.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const out=process.env.HOROSA_PDCHART_STEPS_OUT||'G:/CodexTemp/horosa-progressions-verify/pdchart-steps';
const web=process.env.HOROSA_PDCHART_WEB||'http://127.0.0.1:5253',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const historical=process.env.HOROSA_PDCHART_STEPS_HISTORICAL==='1',birthDate=historical?'1500-01-01':'1990-01-01';
const profile={id:'pdchart-steps-v313',name:'主限法盘步进对照',gender:'male',date:birthDate,time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-primarydirchart"]')`,lp=`document.querySelector('[aria-label="主限法盘"]')`;
const instance=`(()=>{const e=${rp}?.querySelector('input');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(typeof f.stateNode?.buildDerived==='function'&&typeof f.stateNode?.saveSnapshot==='function')return f.stateNode}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],failures:[]};await mkdir(out,{recursive:true});
async function chooseStep(label,value){
 await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-select')].at(7);e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')`);
 await ref.evaluate(`(()=>{const d=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');const e=[...d.querySelectorAll('.ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('reference step missing');e.click();return true})()`);
 await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="主限盘步长"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function seed(date,time,zone='+00:00'){
 const [year,month,day]=date.split('-').map(Number),[hour,minute,second]=time.split(':').map(Number);
 await ref.evaluate(`(()=>{const s=(${instance}),d=s.state.datetime.clone();d.setDate(${year},${month},${day});d.setTime(${hour},${minute},${second});d.setZone(${JSON.stringify(zone)});s.handleTimeChanged({time:d});return true})()`);
 await local.evaluate(`(()=>{const s=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};s(${lp}.querySelector('[aria-label="主限盘日期"]'),${JSON.stringify(date)});s(${lp}.querySelector('[aria-label="主限盘时间"]'),${JSON.stringify(time)});s(${lp}.querySelector('[aria-label="主限盘时区"]'),${JSON.stringify(zone)});return true})()`);
 await Promise.all([
  ref.waitFor(`!(${instance})?._syncSigInFlight&&(${instance})?.state.datetime.format('YYYY-MM-DD HH:mm:ss')===${JSON.stringify(date+' '+time)}`,{timeout:120000}),
  local.waitFor(`${lp}.querySelector('[aria-label="主限盘时区"]').value===${JSON.stringify(zone)}&&JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes(${JSON.stringify('时间选择：'+date+' '+time)})`,{timeout:120000})
 ]);await pause(150);
}
async function read(){return Promise.all([
 ref.evaluate(`({date:(${instance}).state.datetime.format('YYYY-MM-DD HH:mm:ss'),zone:(${instance}).state.datetime.zone,seq:(${instance}).requestSeq,arc:(${instance}).buildDerived().currentArc})`),
 local.evaluate(`({date:${lp}.querySelector('[aria-label="主限盘日期"]').value+' '+${lp}.querySelector('[aria-label="主限盘时间"]').value,zone:${lp}.querySelector('[aria-label="主限盘时区"]').value,arc:[...${lp}.querySelectorAll('.pdchart-status div')].find(e=>e.textContent.startsWith('当前主限法年龄：'))?.textContent})`)
 ]);}
async function snapshot(stage){
 for(const page of [ref,local])await page.evaluate(`window.__pdDetail={module:'primarydirchart',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__pdDetail}));true`);
 const [a,b]=await Promise.all([ref.evaluate(`window.__pdDetail.snapshotText`),local.evaluate(`window.__pdDetail.snapshotText`)]);
 if(a!==b){const x=a.split('\n'),y=b.split('\n');report.failures.push({stage,error:'snapshot',diff:x.map((line,i)=>line===y[i]?null:{line:i+1,reference:line,local:y[i]}).filter(Boolean).slice(0,12)});}
 return a===b;
}
async function clickStep(direction){
 await Promise.all([
  ref.evaluate(`([...${rp}.querySelectorAll('button')].filter(e=>e.classList.contains('ant-btn-icon-only'))[${direction<0?0:1}]).click();true`),
  local.evaluate(`${lp}.querySelector('[aria-label="主限盘${direction<0?'向前':'向后'}一步"]').click();true`)
 ]);
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birthDate+' 12:00:00')},ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birthDate+' 12:00:00')}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirchart"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="primarydirchart"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法盘')).click();true`);
 await Promise.all([ref.waitFor(`!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="主限"][data-body]')`,{timeout:120000})]);
 const steps=historical?[{label:'年',value:'1y',date:'1583-10-10'}]:[...['年','月','天','小时','四分钟'].map((label,i)=>({label,value:['1y','1mo','1d','1h','4m'][i],date:'2024-01-31'})),{label:'年',value:'1y',date:'2024-02-29'}];
 for(const {label,value,date} of steps)for(const direction of [-1,1]){
  await seed(date,'23:59:37');await chooseStep(label,value);
  const before=await read();await clickStep(direction);
  await ref.waitFor(`(${instance}).requestSeq>${before[0].seq}&&!(${instance})._syncSigInFlight`,{timeout:120000});
  const actual=await ref.evaluate(`(${instance}).state.datetime.format('YYYY-MM-DD HH:mm:ss')`);
  await local.waitFor(`(()=>{const d=${lp}.querySelector('[aria-label="主限盘日期"]').value+' '+${lp}.querySelector('[aria-label="主限盘时间"]').value;return d!==${JSON.stringify(before[1].date)}&&JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes('时间选择：'+d)})()`,{timeout:120000});
  const after=await read(),equal=await snapshot(`${date}-${value}-${direction}`);
  if(after[0].date!==after[1].date||after[0].zone!==after[1].zone)report.failures.push({step:value,direction,error:'time',after});
  report.cases.push({step:value,direction,before,after,snapshot:equal});console.log(JSON.stringify({seed:date,step:value,direction,date:actual,snapshot:equal}));
 }
 // Four minutes after birth in each target zone can step exactly to birth,
 // but one further negative step must leave both pages unchanged.
 for(const [date,time,zone,birth] of historical?[]:[['1990-01-01','04:04:00','+00:00','1990-01-01 04:00:00'],['1990-01-01','09:34:00','+05:30','1990-01-01 09:30:00'],['1989-12-31','23:04:00','-05:00','1989-12-31 23:00:00']]){
  await seed(date,time,zone);await chooseStep('四分钟','4m');
  const before=await read();await clickStep(-1);
  await Promise.all([ref.waitFor(`(${instance}).requestSeq>${before[0].seq}&&!(${instance})._syncSigInFlight`,{timeout:120000}),local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes(${JSON.stringify('时间选择：'+birth)})`,{timeout:120000})]);
  const atBirth=await read(),equal=await snapshot('birth-'+zone);await clickStep(-1);await pause(1000);const after=await read();
  const blocked=atBirth[0].date===birth&&atBirth[1].date===birth&&after[0].date===birth&&after[1].date===birth&&after[0].seq===atBirth[0].seq;
  report.cases.push({step:'birth-boundary',zone,before,atBirth,after,blocked,snapshot:equal});if(!blocked)report.failures.push({error:'before-birth step',zone,before,atBirth,after});
  console.log(JSON.stringify({step:'birth-boundary',zone,blocked,snapshot:equal}));
 }
 if(report.failures.length)throw Error('step mismatch');
}catch(error){report.failure=String(error);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
