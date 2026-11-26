// Exercise Persian options across technique changes and a natal-chart change.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5351';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_PERSIAN_OUT||'G:/CodexTemp/horosa-progressions-verify/persian-revisit-v313';
const first={id:'persian-revisit-one',name:'波斯切换一',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const second={...first,id:'persian-revisit-two',name:'波斯切换二',date:'1985-09-13',time:'14:30:00',zone:'-05:00',latitude:40.7,longitude:-74};
const ref=await new BrowserSession().open({width:1440,height:1000});
const local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-persiandirected"]')`,lp=`document.querySelector('.direction-persian')`;
const instance=`(()=>{const t=${rp}?.querySelector('table');const k=Object.keys(t||{}).find(k=>k.startsWith('__reactFiber'));for(let f=t?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownDirChart&&s.changeRate&&s.changeDirection)return s}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__persianCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='persianchart'?{body:b,done:false}:null;if(e)window.__persianCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const rows=`(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim())))`;
const report={cases:[],failures:[]};await mkdir(out,{recursive:true});
let reference;
async function chooseRef(index,label,key,value){
 if(String(await ref.evaluate(`${instance}.state.params[${JSON.stringify(key)}]`))===String(value))return;
 const before=await ref.evaluate('window.__persianRefCalls.length');
 await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-select')].filter(x=>x.getBoundingClientRect().width>0)[${index}];if(!e)throw Error('reference selector missing');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 await ref.waitFor(`String(${instance}.state.params[${JSON.stringify(key)}])===${JSON.stringify(String(value))}`);
 if(index<2)await ref.waitFor(`window.__persianRefCalls.length>${before}&&window.__persianRefCalls.at(-1).done`,{timeout:120000});
}
async function chooseLocal(label,value,request){
 if(await local.evaluate(`${lp}.querySelector('[aria-label="${label}"]').value`)===String(value))return;
 const before=await local.evaluate('window.__persianCalls.length');
 await local.evaluate(`(()=>{const e=${lp}.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 if(request)await local.waitFor(`window.__persianCalls.length>${before}&&window.__persianCalls.at(-1).done&&window.__persianCalls.at(-1).status===200`,{timeout:120000});
}
async function compare(stage,expected={}){
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')`,{timeout:120000})]);
 const [a,b]=await Promise.all([
  ref.evaluate(`(()=>{const p=${instance},q=p.state.params,t=[...${rp}.querySelectorAll('table')];return {rate:q.rateKey,direction:q.direction,years:q.maxYears,date:q.datetime.format('YYYY-MM-DD HH:mm'),step:[...${rp}.querySelectorAll('.ant-select')].map(e=>e.textContent.trim()).find(x=>['年','月','天','小时','四分钟'].includes(x)),request:window.__persianRefCalls.at(-1)?.params,tables:['距今','日期'].map(h=>${rows}(t.find(x=>x.querySelector('thead')?.innerText.includes(h))))}})()`),
  local.evaluate(`(()=>{const v=n=>${lp}.querySelector('[aria-label="波斯向运'+n+'"]').value,c=window.__persianCalls.findLast(x=>x.done&&x.status===200);return {rate:v('年弧口径'),direction:v('方向'),years:Number(v('应期上限')),date:v('目标年份').padStart(4,'0')+'-'+v('目标月').padStart(2,'0')+'-'+v('目标日').padStart(2,'0')+' '+v('目标小时').padStart(2,'0')+':'+v('目标分钟').padStart(2,'0'),step:({'1y':'年','1mo':'月','1d':'天','1h':'小时','4m':'四分钟'})[v('步长')],request:c.body.params,result:c.response?.Result,tables:['波斯向运邻近应期表','波斯向运应期年表'].map(n=>${rows}(document.querySelector('[aria-label="'+n+'"]')))}})()`)
 ]);
 const api=await reference('/predict/persianchart',a.request);if(api.status!==200||!api.data?.Result)throw Error('Reference request failed');
 const backend=exactDifferences(api.data.Result,b.result);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__snap={module:'persiandirected',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__snap}));true`)));
 const [rs,ls]=await Promise.all([ref.evaluate('window.__snap.snapshotText'),local.evaluate('window.__snap.snapshotText')]);
 const fields=['rate','direction','years','date','step'];
 const mismatches=fields.filter(k=>a[k]!==b[k]||(expected[k]!==undefined&&(a[k]!==expected[k]||b[k]!==expected[k])));
 const requestFields=['date','time','zone','datetime','rateKey','direction','asporb','nodeRetrograde','dirZone'];
 // These two interfaces accept equivalent slash/hyphen civil dates. Preserve
 // the raw spelling in the report rather than call an equivalent date a data difference.
 const canonical=(k,v)=>k==='date'&&typeof v==='string'?v.replaceAll('/','-'):v;
 const requests=requestFields.filter(k=>canonical(k,a.request[k])!==canonical(k,b.request[k])).map(k=>({key:k,reference:a.request[k],local:b.request[k]}));
 const tables=a.tables.map((t,i)=>({reference:t.length,local:b.tables[i].length,equal:JSON.stringify(t)===JSON.stringify(b.tables[i])}));
 const entry={stage,expected,reference:Object.fromEntries(fields.map(k=>[k,a[k]])),local:Object.fromEntries(fields.map(k=>[k,b[k]])),birthDateSpelling:{reference:a.request.date,local:b.request.date},requests,backend,tables,snapshotEqual:!!rs&&rs===ls};
 report.cases.push(entry);if(mismatches.length||requests.length||backend.count||tables.some(t=>!t.equal)||!entry.snapshotEqual)report.failures.push(entry);
 console.log(JSON.stringify({stage,mismatches,requests,backend:backend.count,tables:tables.map(t=>t.equal),snapshot:entry.snapshotEqual}));
}
async function chooseStep(label,value){
 const current=await ref.evaluate(`[...${rp}.querySelectorAll('.ant-select')].map(e=>e.textContent.trim()).find(x=>['年','月','天','小时','四分钟'].includes(x))`);
 if(current!==label){
  await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-select')].find(e=>['年','月','天','小时','四分钟'].includes(e.textContent.trim()));e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 }
 await chooseLocal('波斯向运步长',value,false);
}
async function revisit(){
 const beforeRef=await ref.evaluate('window.__persianRefCalls.length'),beforeLocal=await local.evaluate('window.__persianCalls.length');
 await ref.evaluate(`window.__persianBefore=${instance};true`);
 await local.evaluate(`window.__persianBefore=${lp};true`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')&&!${lp}.closest('[hidden]')`,{timeout:120000})]);
 await pause(500);
 const a=await ref.evaluate(`({same:window.__persianBefore===${instance},calls:window.__persianRefCalls.length})`);
 const b=await local.evaluate(`({same:window.__persianBefore===${lp},calls:window.__persianCalls.length})`);
 const item={stage:'revisit-lifecycle',referenceSame:a.same,localSame:b.same,referenceRequests:a.calls-beforeRef,localRequests:b.calls-beforeLocal};
 report.cases.push(item);if(!a.same||!b.same||item.referenceRequests||item.localRequests)report.failures.push(item);
 console.log(JSON.stringify(item));
}
async function advance(){
 const rb=await ref.evaluate('window.__persianRefCalls.length'),lb=await local.evaluate('window.__persianCalls.length');
 await Promise.all([ref.evaluate(`([...${rp}.querySelectorAll('button')].filter(e=>e.classList.contains('ant-btn-icon-only'))[1]).click();true`),local.evaluate(`${lp}.querySelector('[aria-label="波斯向运向后一步"]').click();true`)]);
 await Promise.all([ref.waitFor(`window.__persianRefCalls.length>${rb}&&window.__persianRefCalls.at(-1).done`,{timeout:120000}),local.waitFor(`window.__persianCalls.length>${lb}&&window.__persianCalls.at(-1).done`,{timeout:120000})]);
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace+`;if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([first,second]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(first.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="persiandirected"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="向运"][data-body="Sun"]')&&window.__persianCalls.some(x=>x.done&&x.status===200)`,{timeout:120000})]);
 await ref.evaluate(`(()=>{const p=${instance},f=p.requestDirection.bind(p);window.__persianRefCalls=[];p.requestDirection=q=>{const x={params:q,done:false};window.__persianRefCalls.push(x);return Promise.resolve(f(q)).finally(()=>x.done=true)};p.requestData();return true})()`);
 await ref.waitFor(`window.__persianRefCalls.at(-1)?.done`,{timeout:120000});
 reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 await chooseRef(0,'Naibod 59′08″/年','rateKey','naibod');await chooseLocal('波斯向运年弧口径','naibod',true);
 await chooseRef(1,'Converse（顺时针，黄经 −°/年）','direction','converse');await chooseLocal('波斯向运方向','converse',true);
 await chooseRef(2,'150 年','maxYears',150);await chooseLocal('波斯向运应期上限',150,false);
 // Pick the same non-default step through the actual controls, then advance.
 await chooseStep('年','1y');await advance();
 await compare('configured');
 await revisit();await compare('after-tab-revisit');
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 const beforeRef=await ref.evaluate('window.__persianRefCalls.length'),beforeNatal=await local.evaluate('window.__persianCalls.length');
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1985-09-13 14:30:00',ad:1,zone:'-05:00',lat:'40n42',lon:'74w00',gpsLat:40.7,gpsLon:-74,gender:1,hsys:1,zodiacal:0}});true`);
 await local.evaluate(`localStorage.setItem('horosa.active_profile_id',${JSON.stringify(second.id)});window.dispatchEvent(new CustomEvent('horosa:active_profile_changed',{detail:{profileId:${JSON.stringify(second.id)}}}));true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1985-09-13 14:30:00'`,{timeout:120000});
 await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`window.__persianRefCalls.length>${beforeRef}&&window.__persianRefCalls.at(-1).done&&String(window.__persianRefCalls.at(-1).params.date).includes('1985')`,{timeout:120000}),local.waitFor(`window.__persianCalls.slice(${beforeNatal}).some(x=>x.done&&x.status===200&&String(x.body.params.date).includes('1985'))`,{timeout:120000})]);
 await compare('after-natal-change');
 // After changing natal chart, exercise every rate/direction/year limit with a
 // tab revisit. Cycle all step choices; advance after each of the five steps.
 const steps=[['年','1y'],['月','1mo'],['天','1d'],['小时','1h'],['四分钟','4m']];
 const yearsList=[50,90,120,150,200];
 for(const rate of ['persian','prophected','naibod'])for(const direction of ['direct','converse'])for(const [i,years] of yearsList.entries()){
  const rateLabel={persian:'波斯 1°/年',prophected:'Prophected 30°/年',naibod:'Naibod 59′08″/年'}[rate];
  const directionLabel=direction==='direct'?'Direct（逆时针，黄经 +°/年）':'Converse（顺时针，黄经 −°/年）';
  await chooseRef(0,rateLabel,'rateKey',rate);await chooseLocal('波斯向运年弧口径',rate,true);
  await chooseRef(1,directionLabel,'direction',direction);await chooseLocal('波斯向运方向',direction,true);
  await chooseRef(2,`${years} 年`,'maxYears',years);await chooseLocal('波斯向运应期上限',years,false);
  await chooseStep(...steps[i]);await revisit();
  const expected={rate,direction,years,step:steps[i][0]};
  await compare(`matrix-${rate}-${direction}-${years}`,expected);
  if(rate==='persian'&&direction==='direct'){await advance();await compare(`advance-${steps[i][1]}`,expected);}
 }
}catch(error){report.error=String(error);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
if(report.failures.length)process.exitCode=1;
