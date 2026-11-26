// Compare every given-year orb and time step using the actual two web UIs.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-givenyear-v313';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_GIVENYEAR_WEB||'http://127.0.0.1:5224';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report=[];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-givenyear"]')`;
const instance=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.genNatalParams)return s}return null})()`;
const profile={id:'givenyear-options-v313',name:'流年选项对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const trace=`(()=>{const f=window.fetch.bind(window);window.__transitRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='transits'?{body:b,done:false}:null;if(e)window.__transitRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
async function refSelect(index,label){
 await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
}
async function localSelect(name,value){await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${name}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)}
async function compare(stage,action){
 await ref.evaluate(`window.__previousTransit=${instance}.state.dirChart;true`);
 const before=await local.evaluate(`window.__transitRequests.length`);
 await action();
 await Promise.all([
  ref.waitFor(`!${instance}?.state?.updating&&${instance}?.state?.dirChart!==window.__previousTransit`,{timeout:120000}),
  local.waitFor(`window.__transitRequests.length>${before}&&window.__transitRequests.at(-1)?.done`,{timeout:120000})
 ]);
 await local.waitFor(`!document.querySelector('.direction-givenyear [role=status]')?.textContent.includes('正在计算')`,{timeout:120000});await pause(200);
 const [a,b,rendered]=await Promise.all([ref.evaluate(`${instance}.state.dirChart`),local.evaluate(`window.__transitRequests.at(-1).result.Result`),local.evaluate(`[...document.querySelectorAll('.direction-givenyear [data-direct]')].map(e=>({direct:e.dataset.direct,natal:e.dataset.natal,aspect:Number(e.dataset.aspect),delta:Number(e.dataset.delta)}))`)]);
 for(const result of [a,b]){
  if(result?.dirChart){delete result.dirChart.houseMap;delete result.dirChart.objectMap;}
  // The reference wheel adds poslon while laying out either chart in place.
  for(const chart of [result?.chart,result?.dirChart?.chart])for(const p of chart?.objects||[])delete p.poslon;
  if(result?.dirParams?.zodiacal===0)result.dirParams.zodiacal='Tropical';if(result?.dirParams?.zodiacal===1)result.dirParams.zodiacal='Sidereal';
 }
 const diff=exactDifferences(a,b,20),rows=(b.chart?.aspects||[]).flatMap(g=>(g.objects||[]).map(x=>({direct:g.directId,natal:x.natalId,aspect:x.aspect,delta:x.delta}))),visibleDiff=exactDifferences(rows,rendered,10);
 const item={stage,date:a?.date,rows:rows.length,responseDifferences:diff.count,visibleDifferences:visibleDiff.count,examples:diff.examples};report.push(item);console.log(JSON.stringify(item));
 if(diff.count||visibleDiff.count)throw Error(`${stage}: ${JSON.stringify({diff,visibleDiff})}`);
}
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})} ${trace}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="givenyear"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="givenyear"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='流年法')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.state?.dirChart&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-givenyear .direction-return-result svg')&&window.__transitRequests.at(-1)?.done`,{timeout:120000})]);
 for(const [orb,label] of [[-1,'双星容许度相加除以2'],...[0.5,1,1.5,2,2.5,3,4,5].map(x=>[x,`${x}度`])]){
  await refSelect(8,label);await localSelect('流年相位容许度',orb);await ref.waitFor(`${instance}.state.params.asporb===${orb}`);
  await compare(`orb-${orb}`,async()=>{await ref.evaluate(`${panel}.querySelector('button[type=submit]').click();true`);await local.evaluate(`document.querySelector('[aria-label="提交流年设置"]').click();true`)});
 }
 for(const [value,label] of [['1y','年'],['1mo','月'],['1d','天'],['1h','小时'],['4m','四分钟']]){
  await refSelect(7,label);await localSelect('流年步长',value);
  for(const [direction,neighbor,button] of [['back','previousElementSibling','流年向前一步'],['forward','nextElementSibling','流年向后一步']]){
   await compare(`step-${value}-${direction}`,async()=>{await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][7]).closest('.ant-col').${neighbor}.querySelector('button').click();true`);await local.evaluate(`document.querySelector('[aria-label="${button}"]').click();true`)});
  }
 }
}finally{await writeFile(`${out}/options.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
