// Inspect the installed 3.13 extension menu and exercise the same retained
// options through the production local UI and the installed event endpoint.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const source=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const web=process.env.HOROSA_EXTRA_WEB||'http://127.0.0.1:5286';
const out=process.env.HOROSA_EXTRA_OUT||'G:/CodexTemp/horosa-progressions-verify/framework-extra-ui-v313';
await mkdir(out,{recursive:true});
const profile={id:'framework-extra-ui',name:'扩展设置对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const expected={pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
const set=`(e,v)=>{if(!e)throw Error('select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],failures:[]};
try{
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${source}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__trace=[];window.fetch=async function(i,n){let p;try{p=JSON.parse(n?.body||'{}')}catch{}const r=await f.apply(this,arguments);if(['primary_direction','primary_directed_chart'].includes(p?.method))r.clone().json().then(response=>window.__trace.push({...p,response}));return r};return true})()`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 // Installed component exposes framework through chart state, without a
 // framework selector in this build; set it through its own handler as setup.
 await ref.evaluate(`(${instance}).handlePdFrameworkChange('release');true`);
 await local.evaluate(`(${set})(document.querySelector('[aria-label="主限计算框架"]'),'release');true`);await pause(200);
 for(const [b,selector] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']]){
  await b.evaluate(`([...document.querySelectorAll(${JSON.stringify(selector+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 }
 await ref.waitFor(`!!document.querySelector('.ant-popover:not(.ant-popover-hidden) [data-pd-setting="pdAspectSide"]')`);
 await local.waitFor(`!!document.querySelector('[aria-label="主限应星与迫星扩展"]')`);
 for(const [key,label] of [['pdAspectSide','只出右旋'],['pdPromAspectLat','余弦递减']]){
  const wrapper=`document.querySelector('.ant-popover:not(.ant-popover-hidden) [data-pd-setting="${key}"]')`;
  await ref.evaluate(`(()=>{const e=${wrapper}.querySelector('.ant-select');if(e.classList.contains('ant-select-disabled'))throw Error('${key} disabled');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].some(e=>e.innerText.trim()===${JSON.stringify(label)})`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(label)})).click();true`);
  const nativeLabel=key==='pdAspectSide'?'相位侧':'相位点黄纬',value=key==='pdAspectSide'?1:2;
  await local.evaluate(`(${set})(document.querySelector('[aria-label="${nativeLabel}"]'),${value});true`);
 }
 for(const [key,label] of [['pdTradConverse','传统逆向'],['pdIgnoreSigLat','忽略应星黄纬'],['pdIgnorePromLat','忽略迫星黄纬'],['pdLunarParallax','月亮视差'],['pdTruePosition','真位置']]){
  await ref.evaluate(`(()=>{const e=document.querySelector('.ant-popover:not(.ant-popover-hidden) input[data-pd-setting="${key}"]');if(!e||e.disabled)throw Error('${key} disabled');e.click();return true})()`);
  await local.evaluate(`(()=>{const e=[...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})?.querySelector('input');if(!e||e.disabled)throw Error('${key} disabled');e.click();return true})()`);
 }
 await pause(250);
 const sourceSettings=await ref.evaluate(`(${instance}).state.pdExtraValue`);
 for(const [key,value] of Object.entries(expected))if(sourceSettings[key]!==value)throw Error(`installed UI ${key} did not retain value`);
 // Apply each framework locally; verify request, original table and event.
 for(const framework of ['release','bounds']){
  if(framework==='bounds')await local.evaluate(`(${set})(document.querySelector('[aria-label="主限计算框架"]'),'bounds');true`);
  const start=await local.evaluate('window.__trace.length');
  if(framework==='release')await local.evaluate(`([...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] button')].find(e=>e.innerText.includes('应用并重新计算'))).click();true`);
  else await local.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
  await local.waitFor(`window.__trace.slice(${start}).some(x=>x.method==='primary_direction'&&x.response)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  const call=await local.evaluate(`window.__trace.slice(${start}).findLast(x=>x.method==='primary_direction'&&x.response)`),p=call.params;
  if(p.pdFramework!==framework)throw Error('framework not sent');
  for(const [key,value] of Object.entries(expected))if(p[key]!==value)throw Error(`request lost ${key}: ${p[key]}`);
  const rows=call.response.Result?.pd||call.response.Result?.pdlist;
  const original=await(await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p)})).json();
  if(rows.length!==original.pd.length||rows.some((r,i)=>Math.abs(r[0]-original.pd[i][0])>1e-7||r.slice(1).some((x,j)=>x!==original.pd[i][j+1])))throw Error('installed event table differs');
  const before=await local.evaluate('window.__trace.length');
  await local.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button.pd-event-action').click();true`);
  await local.waitFor(`window.__trace.slice(${before}).some(x=>x.method==='primary_directed_chart'&&x.response)&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
  const event=await local.evaluate(`window.__trace.slice(${before}).findLast(x=>x.method==='primary_directed_chart'&&x.response)`);
  for(const [key,value] of Object.entries(expected))if(event.params[key]!==value)throw Error(`selected event lost ${key}`);
  report.cases.push({framework,count:rows.length,settings:expected,first:rows[0]});
  await local.screenshot(`${out}/${framework}.png`);
 }
 report.sourceSettings=sourceSettings;console.log(JSON.stringify(report.cases));
}catch(e){report.failures.push(String(e));report.diagnostics=await local.evaluate(`({body:document.body?.innerText?.slice(-3000),trace:window.__trace?.slice(-1).map(x=>({method:x.method,params:x.params,error:x.response?.error}))})`).catch(()=>null);throw e;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
