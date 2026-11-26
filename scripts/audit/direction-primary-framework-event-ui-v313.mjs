// Production UI: select genuine release/bounds rows, then inspect the native
// event-chart request, its resolved points, and the rendered sphere.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_EVENT_WEB||'http://127.0.0.1:5281';
const reference=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_EVENT_OUT||'G:/CodexTemp/horosa-progressions-verify/framework-event-ui-v313';
await mkdir(out,{recursive:true});
const profile={id:'framework-event-ui-v313',name:'事件盘对照',gender:'male',date:'1990-01-04',time:'23:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const browser=await new BrowserSession().open({width:1440,height:900});
const report={cases:[],failures:[]};
const set=`(e,v)=>{if(!e)throw Error('control missing');const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,String(v));e.dispatchEvent(new Event(e instanceof HTMLSelectElement?'change':'input',{bubbles:true}))}`;
const group=label=>`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)})`;
async function change(expr,value){await browser.evaluate(`(${set})(${expr},${JSON.stringify(value)});true`);await pause(150);}
async function touch(expr){
 await browser.evaluate(`(()=>{const e=${expr};if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center',behavior:'instant'});return true})()`);await pause(150);
 const r=await browser.evaluate(`(()=>{const e=${expr},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);if(!h||!(h===e||e.contains(h)))throw Error('touch target obscured');return {x,y,height:r.height}})()`);
 await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x,y:r.y}]});
 await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return r;
}
async function verify(name,framework,type,projection,mobile=false){
 const before=await browser.evaluate('window.__trace.length');
 if(mobile){
  await touch(`document.querySelector('.mobile-filter-open-btn')`);
  await change(`document.querySelector('[aria-label="手机主限计算框架"]')`,framework);
  await change(`document.querySelector('[aria-label="手机主限方向"]')`,type);
  await touch(`document.querySelector('.drawer-submit-btn')`);
 }else{
  await change(`document.querySelector('[aria-label="主限计算框架"]')`,framework);
  await change(`${group('方向')}?.querySelector('select')`,type);
  await change(`${group('弧算法')}?.querySelector('select')`,projection);
  await browser.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
 }
 await browser.waitFor(`window.__trace.slice(${before}).some(x=>x.method==='primary_direction'&&x.response)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000,label:name+' table'});
 const call=await browser.evaluate(`window.__trace.slice(${before}).findLast(x=>x.method==='primary_direction'&&x.response)`);
 const params=call.params,rows=call.response?.Result?.pd||call.response?.Result?.pdlist;
 if(params.pdFramework!==framework||params.pdtype!==type||params.pdProjection!==projection||!rows?.length)throw Error(name+': requested table missing');
 const ref=await (await fetch(`${reference}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)})).json();
 const row=rows[0],expected=ref.pd?.[0];
 if(!expected||Math.abs(row[0]-expected[0])>1e-7||row.slice(1).some((x,i)=>x!==expected[i+1]))throw Error(name+': first row differs from installed service');
 const start=await browser.evaluate('window.__trace.length');
 let target,card;
 if(mobile){
  card=await browser.evaluate(`(()=>{const c=document.querySelector('.mobile-cards-stream.is-active .pd-event-stream-card');const lines=e=>{const r=document.createRange();r.selectNodeContents(e);return r.getClientRects().length};const a=c.querySelector('.pd-card-event-action'),d=c.querySelector('.card-utc-date');return {buttonLines:lines(a),dateLines:lines(d),buttonScroll:a.scrollWidth,buttonWidth:a.clientWidth}})()`);
  if(card.buttonLines!==1||card.dateLines!==1||card.buttonScroll>card.buttonWidth)throw Error(name+': card text wraps or clips '+JSON.stringify(card));
  target=await touch(`document.querySelector('.mobile-cards-stream.is-active .pd-event-stream-card button')`);
 }
 else await browser.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button.pd-event-action').click();true`);
 await browser.waitFor(`window.__trace.slice(${start}).some(x=>x.method==='primary_directed_chart'&&x.response)&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000,label:name+' event chart'});
 const event=await browser.evaluate(`window.__trace.slice(${start}).findLast(x=>x.method==='primary_directed_chart'&&x.response)`),p=event.params,r=event.response.Result;
 if(!r||p.pdFramework!==framework||p.pdtype!==type||p.pdProjection!==projection||Math.abs(p.eventArc-row[0])>1e-8||p.eventPromittorId!==row[1]||p.eventSignificatorId!==row[2]||p.eventCategory!==row[3]||p.eventDate!==row[4])throw Error(name+': selected request differs from table row');
 const view=await browser.evaluate(`(()=>({arc:document.querySelector('[aria-label="主限事件弧参数"]')?.innerText,points:[...document.querySelectorAll('[aria-label="主限选中事件迫星应星真实坐标"] tbody tr')].map(e=>({id:e.dataset.eventSource,role:e.dataset.eventRole,cells:[...e.cells].map(c=>c.innerText)})),sphere:!!document.querySelector('[aria-label="真实主限事件三维天球"]'),canvas:!!document.querySelector('[aria-label="主限三维球面画布"] canvas'),webglError:document.querySelector('[aria-label="主限三维WebGL不可用原因"]')?.innerText,alert:document.querySelector('[aria-label="原生主限事件推进法盘"] [role="alert"]')?.innerText,width:document.documentElement.scrollWidth,viewport:innerWidth}))()`);
 if(view.alert||!view.sphere||!view.canvas||view.webglError||view.width>view.viewport)throw Error(name+': event sphere or layout invalid '+JSON.stringify(view));
 for(const [id,role] of [[row[1],'promittor'],[row[2],'significator']]){
  const m=r.eventPoints?.find(x=>x.id===id&&x.role===role),rendered=view.points.find(x=>x.id===id&&x.role===role);
  if(!m||!rendered||rendered.cells[3]!==m.natal.lon.toFixed(6)+'°'||rendered.cells[4]!==m.natal.lat.toFixed(6)+'°'||rendered.cells[5]!==m.natal.ra.toFixed(6)+'°')throw Error(name+': missing or inconsistent visible point '+id);
 }
 if(mobile&&target.height<44)throw Error(name+': mobile event target under 44px');
 const record={name,framework,type,projection,row,pointCount:view.points.length,canvas:view.canvas,width:view.width,targetHeight:target?.height,card};
 report.cases.push(record);console.log(JSON.stringify(record));
 await browser.screenshot(`${out}/${name}.png`);
 if(!mobile&&type===0&&projection==='topocentric'){
  await browser.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限天球')).click();true`);
  await browser.waitFor(`!!document.querySelector('[aria-label="主限天球事件来源说明"]')`,{timeout:120000,label:name+' sphere note'});
  const sphere=await browser.evaluate(`({note:document.querySelector('[aria-label="主限天球事件来源说明"]').innerText,selected:document.querySelector('[aria-label="天球所选事件"]')?.innerText})`);
  if(!sphere.note.includes('相位主限事件')||!sphere.note.includes('主限法'))throw Error(name+': incorrect sphere event source note');
  record.sphere=sphere;
  await browser.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
  await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 }
}
try{
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await browser.navigate(`${web}/#chart/direction`);await browser.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await browser.evaluate(`(()=>{const f=window.fetch;window.__trace=[];window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'{}')}catch{}const r=await f.apply(this,arguments);if(['primary_direction','primary_directed_chart'].includes(p?.method))r.clone().json().then(response=>window.__trace.push({...p,response}));return r};return true})()`);
 await browser.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await change(`${group('年数')}?.querySelector('input')`,10);
 for(const type of [0,1,4])await verify(`release-${type}`, 'release',type,type===0?'zodiacal':'topocentric');
 for(const type of [0,1,4])await verify(`bounds-${type}`, 'bounds',type,'topocentric');
 for(const [width,framework,type] of [[320,'release',0],[390,'bounds',4]]){
  await browser.resize(width,900);await verify(`mobile-${width}-${framework}`,framework,type,'topocentric',true);
 }
}catch(error){report.failures.push(String(error));report.diagnostics=await browser.evaluate(`({body:document.body?.innerText?.slice(-5500),trace:window.__trace?.slice(-3)})`).catch(()=>null);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
