// Exercise the current production build and compare its selected legacy
// options, full table and event points with the installed 3.13 service.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_LEGACY_WEB||'http://127.0.0.1:5288';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_LEGACY_OUT||'G:/CodexTemp/horosa-progressions-verify/legacy-options-ui-v313';
await mkdir(out,{recursive:true});
const profile={id:'legacy-options-ui',name:'原方法对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const expected={pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1};
const set=`(e,v)=>{if(!e)throw Error('select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const b=await new BrowserSession().open({width:1440,height:900}),report={failures:[]};
try{
 await b.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await b.navigate(`${web}/#chart/direction`);await b.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await b.evaluate(`(()=>{const f=window.fetch;window.__trace=[];window.fetch=async function(i,n){let p;try{p=JSON.parse(n?.body||'{}')}catch{}const r=await f.apply(this,arguments);if(['primary_direction','primary_directed_chart','pd_sky_geometry'].includes(p?.method))r.clone().json().then(response=>window.__trace.push({...p,response}));return r};return true})()`);
 await b.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await b.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await b.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 await b.waitFor(`!!document.querySelector('[aria-label="主限应星与迫星扩展"]')`);
 for(const [label,value] of [['相位侧',1],['相位点黄纬',2]])await b.evaluate(`(${set})(document.querySelector('[aria-label="${label}"]'),${value});true`);
 for(const label of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])await b.evaluate(`(()=>{const e=[...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})?.querySelector('input');if(!e||e.disabled)throw Error(${JSON.stringify(label)}+' unavailable');e.click();return true})()`);
 await b.evaluate(`([...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] button')].find(e=>e.innerText.includes('应用并重新计算'))).click();true`);
 await b.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await b.evaluate(`(${set})([...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.value==='horosa_legacy')),'horosa_legacy');true`);
 await b.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 const settings=await b.evaluate(`(()=>{const d=document.querySelector('[aria-label="主限应星与迫星扩展"]');const value={side:d.querySelector('[aria-label="相位侧"]').value,sideDisabled:d.querySelector('[aria-label="相位侧"]').disabled,latitude:d.querySelector('[aria-label="相位点黄纬"]').value};for(const label of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])value[label]=[...d.querySelectorAll('label')].find(e=>e.innerText.trim()===label)?.querySelector('input')?.checked;return value})()`);
 if(settings.side!=='1'||settings.sideDisabled||settings.latitude!=='2'||settings['传统逆向']!==false||['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'].some(k=>settings[k]!==true))throw Error('retained options differ '+JSON.stringify(settings));
 const inert=await b.evaluate(`(()=>{const d=document.querySelector('[aria-label="主限应星与迫星扩展"]');const o={};for(const k of ['映点','界','平行'])o[k]=[...d.querySelectorAll('label')].find(e=>e.innerText.trim()===k)?.querySelector('input')?.disabled;return o})()`);
 if(Object.values(inert).some(v=>v!==true))throw Error('legacy inert options not disabled '+JSON.stringify(inert));
 await b.screenshot(`${out}/settings.png`);
 const start=await b.evaluate('window.__trace.length');
 await b.evaluate(`([...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] button')].find(e=>e.innerText.includes('应用并重新计算'))).click();true`);
 await b.waitFor(`window.__trace.slice(${start}).some(x=>x.method==='primary_direction'&&x.response)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const call=await b.evaluate(`window.__trace.slice(${start}).findLast(x=>x.method==='primary_direction'&&x.response)`),p=call.params;
 for(const [key,value] of Object.entries(expected))if(p[key]!==value)throw Error(`table lost ${key}`);
 if(p.pdProjection!=='horosa_legacy')throw Error('legacy projection not selected');
 const rows=call.response.Result?.pd||call.response.Result?.pdlist;
 const post=async(path)=>{const r=await fetch(`${api}${path}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p)});if(!r.ok)throw Error(path+' '+r.status);return r.json();};
 const [original,sky]=await Promise.all([post('/predict/pd'),post('/predict/pd3d')]);
 if(rows.length!==original.pd.length||rows.some((r,i)=>Math.abs(r[0]-original.pd[i][0])>1e-7||r.slice(1).some((x,j)=>x!==original.pd[i][j+1])))throw Error('legacy table differs');
 const before=await b.evaluate('window.__trace.length');
 await b.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button.pd-event-action').click();true`);
 await b.waitFor(`window.__trace.slice(${before}).some(x=>x.method==='primary_directed_chart'&&x.response)&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
 const event=await b.evaluate(`window.__trace.slice(${before}).findLast(x=>x.method==='primary_directed_chart'&&x.response)`);
 for(const [key,value] of Object.entries(expected))if(event.params[key]!==value)throw Error(`selected event lost ${key}`);
 for(const point of event.response.Result?.eventPoints||[]){const ref=sky.points[point.id];if(!ref)throw Error('event point missing '+point.id);for(const key of ['lon','lat','ra','decl','raZ','declZ'])if(Math.abs(point.natal[key]-ref[key])>1e-7)throw Error(`event ${point.id} ${key} differs`);}
 if((event.response.Result?.eventPoints||[]).length!==2)throw Error('selected event points missing');
 const touch=async(expression)=>{await b.evaluate(`(()=>{const e=${expression};if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center',behavior:'instant'});return true})()`);await pause(100);const pt=await b.evaluate(`(()=>{const e=${expression},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!h||!(h===e||e.contains(h)))throw Error('touch target covered');return{x,y,height:r.height}})()`);await b.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pt.x,y:pt.y}]});await b.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return pt;};
 const mobile=[];
 for(const width of [320,390]){
  await b.resize(width,900);
  await b.evaluate(`(()=>{window.__touchTrace=[];for(const type of ['touchstart','touchend','click'])document.addEventListener(type,e=>window.__touchTrace.push({type,target:e.target?.outerHTML?.slice(0,200),x:e.changedTouches?.[0]?.clientX,y:e.changedTouches?.[0]?.clientY}),true);return true})()`);
  await touch(`document.querySelector('.mobile-filter-open-btn')`);
  await b.waitFor(`!!document.querySelector('[aria-label="主限法运算参数配置"]')`);
  await b.evaluate(`Promise.all(document.querySelector('.mobile-drawer-sheet').getAnimations().map(a=>a.finished.catch(()=>{}))).then(()=>true)`);
  await touch(`[...document.querySelectorAll('.mobile-pd-extra-actions button')].find(e=>e.innerText.trim()==='扩展设置')`);
  await b.waitFor(`!!document.querySelector('[aria-label="主限应星与迫星扩展"]')`,{label:`extension dialog at ${width}px`});
  const geometry=await b.evaluate(`(()=>{const d=document.querySelector('[aria-label="主限应星与迫星扩展"]'),r=d.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,scroll:document.documentElement.scrollWidth,side:d.querySelector('[aria-label="相位侧"]').value}})()`);
  if(geometry.left<0||geometry.right>width||geometry.top<0||geometry.bottom>900||geometry.scroll>width||geometry.side!=='1')throw Error('mobile modal '+JSON.stringify(geometry));
  const label=width===320?'真位置':'月亮视差';
  const target=`[...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})`;
  const before=await b.evaluate(`(()=>{const e=(${target}).querySelector('input');return{checked:e.checked,disabled:e.disabled}})()`);
  if(!before.checked||before.disabled)throw Error('retained option cannot be cleared '+label);
  const height=(await touch(target)).height;
  if(height<44)throw Error('mobile control too small');
  const after=await b.evaluate(`(()=>{const e=(${target}).querySelector('input');return{checked:e.checked,disabled:e.disabled}})()`);
  if(after.checked||!after.disabled)throw Error('cleared option not inert '+label+JSON.stringify(after));
  await b.screenshot(`${out}/mobile-${width}.png`);
  await touch(`document.querySelector('[aria-label="主限应星与迫星扩展"] [aria-label="关闭"]')`);
  await b.waitFor(`!document.querySelector('[aria-label="主限应星与迫星扩展"]')`);
  mobile.push({width,height,geometry,label,before,after});
 }
 report.case={count:rows.length,settings,inert,first:rows[0],eventPoints:event.response.Result.eventPoints.map(v=>v.id),mobile};await b.screenshot(`${out}/event.png`);
 console.log(JSON.stringify(report.case));
}catch(e){report.failures.push(String(e));report.diagnostics=await b.evaluate(`({body:document.body?.innerText?.slice(-3000),touch:window.__touchTrace,trace:window.__trace?.slice(-1).map(x=>({method:x.method,params:x.params,error:x.response?.error}))})`).catch(()=>null);await b.screenshot(`${out}/failure.png`).catch(()=>{});throw e;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await b.close();}
