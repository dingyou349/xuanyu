// Compare the complete refreshed and persisted AI snapshot under actual selection changes.
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
const out=process.env.HOROSA_RETURNS_SNAPSHOT_OUT||'.artifacts/direction-extrareturns-v313-snapshot';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_EXTRA_RETURNS_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report=[];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-extrareturns"]')`,lp=`document.querySelector('.extra-returns-panel')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownData&&s.changeBody&&s.changeCount)return s}return null})()`;
const profile={id:'extrareturns-snapshot-v313',name:'多重回归快照对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const trace=`(()=>{const f=window.fetch.bind(window);window.__returnsRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='planetreturn'?{body:b,done:false}:null;if(e)window.__returnsRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
const key='horosa.ai.snapshot.module.v1.extrareturns';
async function select(index,value,label){
 await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);await pause(80);
 let clicked=false;
 for(let step=0;step<16;step++){
  if(await ref.evaluate(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`)){await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);clicked=true;break;}
  await ref.evaluate(`(()=>{const h=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .rc-virtual-list-holder');if(h){h.scrollTop=${step}*100;h.dispatchEvent(new Event('scroll',{bubbles:true}))}return true})()`);await pause(90);
 }
 if(!clicked)throw Error(`Reference option unavailable: ${label}`);
 await local.evaluate(`(()=>{const e=${lp}.querySelectorAll('select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function capture(body,count,start){
 const expected=JSON.stringify(body);
 await Promise.all([
  ref.waitFor(`(()=>{const s=${instance},r=s?.shownData();return s?.state.body===${expected}&&s.state.count===${count}&&!s.state.loading&&r?.body===${expected}&&r.returns?.length===${count}})()`,{timeout:180000}),
  local.waitFor(`(()=>{const r=window.__returnsRequests.slice(${start}).findLast(x=>x.body.params.body===${expected}&&Number(x.body.params.count)===${count});return r?.done&&r.status===200&&${lp}.querySelectorAll('.extra-returns-item').length===${count}})()`,{timeout:180000}),
 ]);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__extraSnapshot={module:'extrareturns',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__extraSnapshot}));true`)));
 await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__extraSnapshot?.snapshotText`,{timeout:180000})));
 const [a,b]=await Promise.all([ref,local].map(p=>p.evaluate(`({raw:window.__extraSnapshot.snapshotText,stored:JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'{}').content})`)));
 const item={body,count,rawEqual:a.raw===b.raw,storedEqual:a.stored===b.stored,rawLengths:[a.raw.length,b.raw.length],storedLengths:[a.stored?.length,b.stored?.length]};report.push(item);console.log(JSON.stringify(item));
 if(!item.rawEqual||!item.storedEqual){await writeFile(`${out}/failure.json`,JSON.stringify({item,reference:a,local:b},null,2));throw Error(`Snapshot mismatch ${body} ${count}`)}
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const RealDate=Date,now=1793404800000;function FixedDate(...args){if(!new.target)return new RealDate(now).toString();return args.length?new RealDate(...args):new RealDate(now)}FixedDate.prototype=RealDate.prototype;Object.setPrototypeOf(FixedDate,RealDate);FixedDate.now=()=>now;window.Date=FixedDate})();${trace}`})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="extrareturns"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="extrareturns"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')).click();true`);
 await capture('Saturn',5,0);
 let start=await local.evaluate(`window.__returnsRequests.length`);await select(0,'Mercury','水星返照（≈1 年）');await select(1,'12','前 12 回');await capture('Mercury',12,start);
 start=await local.evaluate(`window.__returnsRequests.length`);await select(0,'Node','月交返照（≈18.6 年）');await select(1,'1','前 1 回');await capture('Node',1,start);
 start=await local.evaluate(`window.__returnsRequests.length`);await select(0,'Pluto','冥王星返照（≈248 年）');await select(1,'12','前 12 回');await capture('Pluto',12,start);
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
