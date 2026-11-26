// Compare ancient Persian target years and both tables, responses and snapshots.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PERSIAN_OUT||'.artifacts/direction-persian-v313/ancient-targets';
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

 const cases=[
  {year:-290,month:4,day:9,hour:12,minute:0},
  {year:-1,month:12,day:31,hour:23,minute:59},
  {year:1,month:1,day:1,hour:0,minute:0},
  {year:300,month:4,day:9,hour:12,minute:0},
 ];
 const pad=n=>String(n).padStart(2,'0');
 for(const c of cases){
  const suffix=`-${pad(c.month)}-${pad(c.day)} ${pad(c.hour)}:${pad(c.minute)}`;
  const refDate=String(c.year)+suffix,localDate=refDate;
  const before=await local.evaluate('window.__persianCalls.length');
  await ref.evaluate(`(()=>{const p=${instance},d=p.state.params.datetime.clone();d.setAd(${c.year<0?-1:1});d.setDate(${Math.abs(c.year)},${c.month},${c.day});d.setTime(${c.hour},${c.minute},0);p.handleTimeChanged({time:d});return true})()`);
  const select=async(label,value)=>{await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(80);};
  await select('波斯向运纪元',c.year<0?-1:1);
  await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="波斯向运目标年份"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(String(Math.abs(c.year)))});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));e.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));return true})()`);await pause(80);
  for(const [label,value] of [['月',c.month],['日',c.day],['小时',c.hour],['分钟',c.minute]])await select('波斯向运目标'+label,value);
  await Promise.all([
   ref.waitFor(`window.__persianRefCalls.at(-1)?.done&&${instance}.state.params.datetime.format('YYYY-MM-DD HH:mm')===${JSON.stringify(refDate)}`,{timeout:180000}),
   local.waitFor(`window.__persianCalls.slice(${before}).some(x=>x.done&&x.status===200&&x.body.params.datetime===${JSON.stringify(localDate)})`,{timeout:180000})
  ]);
  const [params,call]=await Promise.all([ref.evaluate('window.__persianRefCalls.at(-1).params'),local.evaluate(`window.__persianCalls.findLast(x=>x.done&&x.status===200&&x.body.params.datetime===${JSON.stringify(localDate)})`)]);
  const referenceResult=await reference('/predict/persianchart',params);if(referenceResult.status!==200||!referenceResult.data?.Result)throw Error('reference backend failed');
  const backend=exactDifferences(referenceResult.data.Result,call.response?.Result);
  const refTables=await ref.evaluate(`(()=>{const ts=[...${rp}.querySelectorAll('table')];return ['距今','日期'].map(h=>${rows}(ts.find(t=>t.querySelector('thead')?.innerText.includes(h))))})()`);
  const localTables=await local.evaluate(`['波斯向运邻近应期表','波斯向运应期年表'].map(n=>${rows}(document.querySelector('[aria-label="'+n+'"]')))`);
  await Promise.all([ref,local].map(p=>p.evaluate(`window.__persianSnapshot={module:'persiandirected',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__persianSnapshot}));true`)));
  const [rs,ls]=await Promise.all([ref.evaluate('window.__persianSnapshot.snapshotText'),local.evaluate('window.__persianSnapshot.snapshotText')]);
  const a=rs.split('\n'),b=ls.split('\n'),snapshotDiff=a.map((line,i)=>line===b[i]?null:{line:i+1,reference:line,local:b[i]}).filter(Boolean);
  const entry={target:c,referenceDate:params.datetime,localDate:call.body.params.datetime,requestEqual:params.datetime===call.body.params.datetime,backend,tables:refTables.map((t,i)=>({reference:t.length,local:localTables[i].length,equal:JSON.stringify(t)===JSON.stringify(localTables[i])})),snapshot:{referenceLines:a.length,localLines:b.length,count:snapshotDiff.length,examples:snapshotDiff.slice(0,12)}};
  report.push(entry);if(!entry.requestEqual||backend.count||entry.tables.some(t=>!t.equal)||snapshotDiff.length)failures.push(entry);
  console.log(JSON.stringify(entry));
 }
}catch(error){failures.push({error:String(error)});throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
