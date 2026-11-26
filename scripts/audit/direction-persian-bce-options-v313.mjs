// Rebuild a BCE natal chart, then exercise all Persian rates, directions and year limits.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PERSIAN_OUT||'.artifacts/direction-persian-v313/bce-options';
const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5245',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'persian-options-v313',name:'波斯向运选项',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000}),local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-persiandirected"]')`,lp=`document.querySelector('.direction-persian')`;
const instance=`(()=>{const t=${rp}?.querySelector('table');const k=Object.keys(t||{}).find(k=>k.startsWith('__reactFiber'));for(let f=t?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownDirChart&&s.changeRate&&s.changeDirection)return s}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__persianCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='persianchart'?{body:b,done:false}:null;if(e)window.__persianCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const rows=`(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim())))`;
const report=[],failures=[];await mkdir(out,{recursive:true});
const chooseRef=async(index,label,key,value)=>{
 const current=await ref.evaluate(`String(${instance}.state.params[${JSON.stringify(key)}])`);
 if(current===String(value))return;
 await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-select')].filter(x=>x.getBoundingClientRect().width>0)[${index}];if(!e)throw Error('missing selector');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 await ref.waitFor(`String(${instance}.state.params[${JSON.stringify(key)}])===${JSON.stringify(String(value))}`,{timeout:30000});
 if(index<2)await ref.waitFor(`window.__persianRefCalls.at(-1)?.done`,{timeout:180000});
};
const chooseLocal=async(label,value,request)=>{
 const before=await local.evaluate(`window.__persianCalls.length`),current=await local.evaluate(`document.querySelector('[aria-label="${label}"]').value`);
 if(current===String(value))return;
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 if(request)await local.waitFor(`window.__persianCalls.slice(${before}).some(x=>x.done&&x.status===200)&&!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')`,{timeout:180000});
};
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'-300-04-09 10:00:00',ad:-1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='-300-04-09 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="persiandirected"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 if(!await local.evaluate(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&e.getClientRects().length&&!e.disabled)`))await local.evaluate(`(document.querySelector('[aria-label="星运工具（桌面）"]')||document.querySelector('[aria-label="星运工具（移动）"]')).click();true`);
 await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&e.getClientRects().length&&!e.disabled)`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&e.getClientRects().length&&!e.disabled)).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运出生日期"]')`);
 await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='输入历史日期')).click();true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="星运出生日期"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'-0300-04-09');e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await local.evaluate(`document.querySelector('.pd-modal-dialog.small .modal-footer button').click();true`);
 await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')&&window.__persianCalls.some(x=>x.done&&x.status===200)`,{timeout:180000})]);
 await ref.evaluate(`(()=>{const p=${instance},f=p.requestDirection.bind(p);window.__persianRefCalls=[];p.requestDirection=(params)=>{const x={params,done:false};window.__persianRefCalls.push(x);return Promise.resolve(f(params)).finally(()=>x.done=true)};return true})()`);
 await ref.evaluate(`(()=>{const p=${instance},q={...p.state.params};q.datetime=q.datetime.format?q.datetime.format('YYYY-MM-DD HH:mm'):q.datetime;p.requestDirection(q);return true})()`);
 await ref.waitFor(`window.__persianRefCalls.at(-1)?.done`,{timeout:180000});
 const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 const responses=new Map();
 for(const rate of ['persian','prophected','naibod'])for(const direction of ['direct','converse'])for(const years of [50,90,120,150,200]){
  const rateLabel={persian:'波斯 1°/年',prophected:'Prophected 30°/年',naibod:'Naibod 59′08″/年'}[rate];
  const directionLabel=direction==='direct'?'Direct（逆时针，黄经 +°/年）':'Converse（顺时针，黄经 −°/年）';
  await chooseRef(0,rateLabel,'rateKey',rate);await chooseLocal('波斯向运年弧口径',rate,true);
  await chooseRef(1,directionLabel,'direction',direction);await chooseLocal('波斯向运方向',direction,true);
  await chooseRef(2,`${years} 年`,'maxYears',years);await chooseLocal('波斯向运应期上限',years,false);await pause(180);
  const [params,localCall]=await Promise.all([ref.evaluate('window.__persianRefCalls.at(-1).params'),local.evaluate(`window.__persianCalls.findLast(x=>x.done&&x.status===200)`)]);
  const key=`${rate}|${direction}`;
  if(!responses.has(key)){const result=await reference('/predict/persianchart',params);if(result.status!==200||!result.data?.Result)throw Error('reference backend failed');responses.set(key,result.data.Result);}
  const backend=exactDifferences(responses.get(key),localCall?.response?.Result);
  const requestMatch=params.rateKey===rate&&params.direction===direction&&localCall?.body?.params?.rateKey===rate&&localCall?.body?.params?.direction===direction&&params.datetime===localCall?.body?.params?.datetime;
  const refTables=await ref.evaluate(`(()=>{const ts=[...${rp}.querySelectorAll('table')];return ['距今','日期'].map(h=>${rows}(ts.find(t=>t.querySelector('thead')?.innerText.includes(h))))})()`);
  const localTables=await local.evaluate(`['波斯向运邻近应期表','波斯向运应期年表'].map(n=>${rows}(document.querySelector('[aria-label="'+n+'"]')))`);
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__persianSnapshot={module:'persiandirected',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__persianSnapshot}));true`)));
  const [rs,ls,stored]=await Promise.all([ref.evaluate('window.__persianSnapshot.snapshotText'),local.evaluate('window.__persianSnapshot.snapshotText'),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.persiandirected')||'{}').content||''`)]);
  const entry={rate,direction,years,requestMatch,backend,tables:refTables.map((t,i)=>({reference:t.length,local:localTables[i].length,equal:JSON.stringify(t)===JSON.stringify(localTables[i])})),snapshotEqual:!!rs&&rs===ls,storedEqual:!!rs&&rs.trim()===stored};
  report.push(entry);if(!requestMatch||backend.count||entry.tables.some(t=>!t.equal)||!entry.snapshotEqual||!entry.storedEqual)failures.push(entry);
  console.log(JSON.stringify({rate,direction,years,requestMatch,backend:backend.count,tables:entry.tables.map(t=>t.equal),snapshot:entry.snapshotEqual,stored:entry.storedEqual}));
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
