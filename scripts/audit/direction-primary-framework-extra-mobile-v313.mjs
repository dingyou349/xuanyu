// Touch the production mobile controls and verify retained framework settings
// against the installed 3.13 event endpoint.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_EXTRA_WEB||'http://127.0.0.1:5286';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_EXTRA_MOBILE_OUT||'G:/CodexTemp/horosa-progressions-verify/framework-extra-mobile-v313';
await mkdir(out,{recursive:true});
const expected={pdAspectSide:1,pdTradConverse:0,pdPromAspectLat:2,pdIgnoreSigLat:1,pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1};
const profile={id:'framework-extra-mobile',name:'扩展手机对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const set=`(e,v)=>{if(!e)throw Error('select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const report={cases:[],failures:[]};
async function touch(b,expression){
 await b.evaluate(`(()=>{const e=${expression};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',behavior:'instant'});return true})()`);await pause(120);
 const point=await b.evaluate(`(()=>{const e=${expression},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!h||!(e===h||e.contains(h)))throw Error('touch target obscured: '+e.outerHTML.slice(0,180));return {x,y,height:r.height}})()`);
 await b.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});
 await b.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return point;
}
async function openExtension(b){
 await touch(b,`document.querySelector('.mobile-filter-open-btn')`);
 await touch(b,`[...document.querySelectorAll('.mobile-pd-extra-actions button')].find(e=>e.innerText.trim()==='扩展设置')`);
 await b.waitFor(`!!document.querySelector('[aria-label="主限应星与迫星扩展"]')`);
}
async function run(width,framework){
 const b=await new BrowserSession().open({width:1440,height:900});
 try{
  await b.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
  await b.navigate(`${web}/#chart/direction`);await b.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await b.evaluate(`(()=>{const f=window.fetch;window.__trace=[];window.fetch=async function(i,n){let p;try{p=JSON.parse(n?.body||'{}')}catch{}const r=await f.apply(this,arguments);if(['primary_direction','primary_directed_chart'].includes(p?.method))r.clone().json().then(response=>window.__trace.push({...p,response}));return r};return true})()`);
  await b.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
  await b.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});await b.resize(width,900);
  await touch(b,`document.querySelector('.mobile-filter-open-btn')`);
  await b.evaluate(`(${set})(document.querySelector('[aria-label="手机主限计算框架"]'),${JSON.stringify(framework)});true`);
  await touch(b,`[...document.querySelectorAll('.mobile-pd-extra-actions button')].find(e=>e.innerText.trim()==='扩展设置')`);
  await b.waitFor(`!!document.querySelector('[aria-label="主限应星与迫星扩展"]')`);
  for(const [label,value] of [['相位侧',1],['相位点黄纬',2]])await b.evaluate(`(${set})(document.querySelector('[aria-label="${label}"]'),${value});true`);
  const heights={};
  for(const label of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置']){
   const target=`[...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})`;
   if(await b.evaluate(`!(${target})?.querySelector('input')||(${target}).querySelector('input').disabled`))throw Error(label+' disabled');
   heights[label]=(await touch(b,target)).height;
  }
  const geometry=await b.evaluate(`(()=>{const d=document.querySelector('[aria-label="主限应星与迫星扩展"]'),r=d.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth}})()`);
  if(geometry.left<0||geometry.right>width||geometry.top<0||geometry.bottom>900||geometry.scrollWidth>width)throw Error('modal overflow '+JSON.stringify(geometry));
  if(Object.values(heights).some(h=>h<44))throw Error('touch row below 44px '+JSON.stringify(heights));
  const start=await b.evaluate('window.__trace.length');
  const applyHeight=(await touch(b,`[...document.querySelectorAll('[aria-label="主限应星与迫星扩展"] button')].find(e=>e.innerText.includes('应用并重新计算'))`)).height;
  await b.waitFor(`window.__trace.slice(${start}).some(x=>x.method==='primary_direction'&&x.response)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  const call=await b.evaluate(`window.__trace.slice(${start}).findLast(x=>x.method==='primary_direction'&&x.response)`),p=call.params;
  if(p.pdFramework!==framework)throw Error('wrong framework');
  for(const [key,value] of Object.entries(expected))if(p[key]!==value)throw Error(`request lost ${key}: ${p[key]}`);
  const rows=call.response.Result?.pd||call.response.Result?.pdlist;
  const original=await(await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p)})).json();
  if(rows.length!==original.pd.length||rows.some((r,i)=>Math.abs(r[0]-original.pd[i][0])>1e-7||r.slice(1).some((x,j)=>x!==original.pd[i][j+1])))throw Error('installed event table differs');
  await openExtension(b);
  const retained=await b.evaluate(`(()=>{const d=document.querySelector('[aria-label="主限应星与迫星扩展"]'),v={side:d.querySelector('[aria-label="相位侧"]').value,lat:d.querySelector('[aria-label="相位点黄纬"]').value};for(const label of ['传统逆向','忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'])v[label]=[...d.querySelectorAll('label')].find(e=>e.innerText.trim()===label)?.querySelector('input')?.checked;return v})()`);
  if(retained.side!=='1'||retained.lat!=='2'||retained['传统逆向']!==false||['忽略应星黄纬','忽略迫星黄纬','月亮视差','真位置'].some(k=>retained[k]!==true))throw Error('reopened settings differ '+JSON.stringify(retained));
  await touch(b,`document.querySelector('[aria-label="主限应星与迫星扩展"] [aria-label="关闭"]')`);
  const before=await b.evaluate('window.__trace.length');
  await touch(b,`document.querySelector('.mobile-cards-stream.is-active .pd-event-stream-card button')`);
  await b.waitFor(`window.__trace.slice(${before}).some(x=>x.method==='primary_directed_chart'&&x.response)&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
  const event=await b.evaluate(`window.__trace.slice(${before}).findLast(x=>x.method==='primary_directed_chart'&&x.response)`);
  for(const [key,value] of Object.entries(expected))if(event.params[key]!==value)throw Error(`event lost ${key}`);
  if(!event.response.Result)throw Error('missing event result');
  await b.screenshot(`${out}/${width}-${framework}.png`);
  const result={width,framework,count:rows.length,settings:expected,retained,heights,applyHeight,geometry,first:rows[0]};
  report.cases.push(result);console.log(JSON.stringify(result));
 }catch(e){report.failures.push({width,framework,error:String(e)});report.diagnostics=await b.evaluate(`({body:document.body?.innerText?.slice(-2500),trace:window.__trace?.slice(-1).map(x=>({method:x.method,params:x.params,error:x.response?.error}))})`).catch(()=>null);throw e;}
 finally{await b.close();}
}
try{for(const [width,framework] of [[320,'release'],[390,'bounds']])await run(width,framework);}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));}
