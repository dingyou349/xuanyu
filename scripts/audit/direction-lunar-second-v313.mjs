// 2026-07 has two lunar returns for the fixed profile. Exercise both views.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-return-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const web=process.env.HOROSA_RETURN_WEB||'http://127.0.0.1:5224';
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-lunarreturn"]')`;
const instance=`(()=>{const e=${panel}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
const profile={id:'return-second-v313',name:'第二次月返照对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const trace=`(()=>{const f=window.fetch.bind(window);window.__returnRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const entry=b?.method==='solar_lunar_return'?{body:b,done:false}:null;if(entry)window.__returnRequests.push(entry);const r=await f(...a);if(entry){entry.status=r.status;entry.result=await r.clone().json();entry.done=true}return r}})()`;
async function touch(selector){const point=await local.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing tab');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})} ${trace}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="lunarreturn"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="lunarreturn"] [role=tab]').click();true`);
 await ref.waitFor(`!!${instance}?.state?.dirChart&&!${instance}.state.updating`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='月亮返照')).click();true`);
 await local.waitFor(`!!document.querySelector('.direction-return-result svg')`,{timeout:120000});
 // Open the reference month selector and choose July in the rendered menu.
 await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')].find(e=>e.innerText.trim()==='1月').querySelector('.ant-select-selector')).dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')).click();true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照日期月份"]');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await Promise.all([
  ref.waitFor(`!!${instance}?.state?.dirChart?.secLuneReturn&&!${instance}.state.updating`,{timeout:120000}),
  local.waitFor(`!!document.querySelector('.direction-return-views [role=tab]:nth-child(5)')&&window.__returnRequests.at(-1)?.done`,{timeout:120000}),
 ]);
 const [a,b]=await Promise.all([ref.evaluate(`${instance}.state.dirChart`),local.evaluate(`window.__returnRequests.at(-1).result.Result`)]);
 for(const result of [a,b])for(const part of [result,result?.secLuneReturn]){
  if(part?.dirChart){delete part.dirChart.houseMap;delete part.dirChart.objectMap;for(const p of part.dirChart.chart?.objects||[])delete p.poslon;}
  if(part?.dirParams?.zodiacal===0)part.dirParams.zodiacal='Tropical';
  if(part?.dirParams?.zodiacal===1)part.dirParams.zodiacal='Sidereal';
 }
 const diff=exactDifferences(a,b,20);if(diff.count)throw Error(`second lunar response differs: ${JSON.stringify(diff)}`);
 const views=[];
 for(const name of ['第二返照盘','第二返照对比盘']){
  await ref.evaluate(`([...${panel}.querySelectorAll('[role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(name)})).click();true`);
  await local.evaluate(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(name)})).click();true`);await pause(700);
  await Promise.all([ref.screenshot(`${out}/second-${name}-reference-1440.png`),local.screenshot(`${out}/second-${name}-local-1440.png`)]);
  const active=await Promise.all([ref.evaluate(`([...${panel}.querySelectorAll('[role=tab]')].find(e=>e.getAttribute('aria-selected')==='true')?.textContent.trim())`),local.evaluate(`document.querySelector('.direction-return-views [aria-selected=true]')?.textContent.trim()`)]);
  if(active.some(x=>x!==name))throw Error(`failed to select ${name}: ${active}`);views.push({name,active});
 }
 for(const width of [320,390]){
  await local.resize(width,844);await pause(700);
  for(const name of ['第二返照盘','第二返照对比盘']){
   await touch(`([...document.querySelectorAll('.direction-return-views [role=tab]')].find(e=>e.textContent.trim()===${JSON.stringify(name)}))`);await pause(500);
   const state=await local.evaluate(`(()=>{const e=document.querySelector('.direction-return-result svg'),r=e.getBoundingClientRect();return {page:document.documentElement.scrollWidth,left:r.left,right:r.right,active:document.querySelector('.direction-return-views [aria-selected=true]')?.textContent.trim()}})()`);
   if(state.page>width||state.left<0||state.right>width+0.5||state.active!==name)throw Error(`${width}px ${name} ${JSON.stringify(state)}`);
   await local.screenshot(`${out}/second-${name}-local-${width}.png`);views.push({name,width,...state});
  }
 }
 const report={first:a.date,second:a.secLuneReturn.date,diff,views};await writeFile(`${out}/second-lunar.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await Promise.all([ref.close(),local.close()]);}
