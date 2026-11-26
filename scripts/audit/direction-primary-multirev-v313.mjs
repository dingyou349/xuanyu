// Compare long-range installed event rows, native event charts and real UI selections.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_MULTIREV_WEB||'http://127.0.0.1:5285';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const native=process.env.HOROSA_NATIVE_API||'http://127.0.0.1:18757';
const out=process.env.HOROSA_MULTIREV_OUT||'G:/CodexTemp/horosa-progressions-verify/multirev-v313';
await mkdir(out,{recursive:true});
const report={referenceRows:[],ui:[],failures:[]};
const post=async(url,body)=>{
 const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error(`${url}: HTTP ${r.status}`);
 return r.json();
};
const nativeCall=async(method,params)=>{
 const response=await post(`${native}/api/v1/predict/native`,{endpoint:'astro_predictive_native',method,params});
 if(!response.Result)throw Error(`${method}: ${JSON.stringify(response)}`);
 return response.Result;
};
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1,
 pdMethod:'core_alchabitius',pdProjection:'ptolemy',pdFrame:'alcabitius',pdTimeKey:'Ptolemy',pdYears:800,pdtype:0};
const browser=await new BrowserSession().open({width:1440,height:900});
const set=`(e,v)=>{if(!e)throw Error('control missing');const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,String(v));e.dispatchEvent(new Event(e instanceof HTMLSelectElement?'change':'input',{bubbles:true}))}`;
const group=label=>`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)})`;
try{
 const expected=(await post(`${ref}/predict/pd`,params)).pd;
 const actual=(await nativeCall('primary_direction',params)).pd;
 if(!Array.isArray(expected)||expected.length!==actual?.length)throw Error('long-range table length mismatch');
 let maxArcDifference=0;
 for(let i=0;i<expected.length;i++){
  const a=actual[i],e=expected[i];
  const diff=Math.abs(a[0]-e[0]);maxArcDifference=Math.max(maxArcDifference,diff);
  if(diff>1e-7||e.slice(1).some((x,j)=>x!==a[j+1]))throw Error(`long-range table row ${i+1} differs`);
 }
 report.table={count:expected.length,maxArcDifference};
 const selected=expected.filter(row=>row[1]==='S_Pluto_90'&&row[2]==='N_North Node_0');
 if(selected.length!==5||!selected.some(r=>r[0]>360)||!selected.some(r=>r[0]<-360))throw Error('expected multi-revolution rows missing');
 let first;
 for(const row of selected){
  const data=await nativeCall('primary_directed_chart',{...params,eventArc:row[0],eventPromittorId:row[1],eventSignificatorId:row[2],eventCategory:row[3],eventDate:row[4]});
  if(data.directedArc!==row[0]||data.date!==row[4]||data.converse!==(row[0]<0)||data.eventPoints?.length!==2)throw Error(`event metadata mismatch ${row[0]}`);
  if(!first)first=data;
  for(const field of ['natalRamc','directedRamc'])if(Math.abs(first[field]-data[field])>1e-7)throw Error(`periodic ${field}: ${row[0]}`);
  for(const group of ['houses','objects']){
   const a=data.chart[group],b=first.chart[group];
   if(a.length!==b.length)throw Error(`periodic ${group} count`);
   for(let i=0;i<a.length;i++)for(const k of ['lon','ra','decl'])if(a[i].id!==b[i].id||Math.abs(a[i][k]-b[i][k])>1e-7)throw Error(`periodic ${group} ${k}: ${row[0]}`);
  }
  report.referenceRows.push({row,directedRamc:data.directedRamc,markers:data.eventPoints.length});
 }
 const profile={id:'multirev-v313',name:'长年限事件',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.setItem('horosa.pd.pageSize','200')}`});
 await browser.navigate(`${web}/#chart/direction`);
 await browser.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await browser.evaluate(`(()=>{const f=window.fetch;window.__trace=[];window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'{}')}catch{}const r=await f.apply(this,arguments);if(['primary_direction','primary_directed_chart'].includes(p?.method))r.clone().json().then(response=>window.__trace.push({...p,response}));return r};return true})()`);
 await browser.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await browser.evaluate(`(${set})(${group('年数')}?.querySelector('input'),800);true`);
 const start=await browser.evaluate('window.__trace.length');
 await browser.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
 await browser.waitFor(`window.__trace.slice(${start}).some(x=>x.method==='primary_direction'&&x.response)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const table=await browser.evaluate(`window.__trace.slice(${start}).findLast(x=>x.method==='primary_direction'&&x.response)`);
 const rows=table.response.Result?.pd||table.response.Result?.pdlist;
 if(table.params.pdYears!==800||!rows?.length)throw Error('UI did not request 800-year table');
 const original=(await post(`${ref}/predict/pd`,table.params)).pd;
 for(const sign of [1,-1]){
  const index=rows.findIndex(r=>Math.sign(r[0])===sign&&Math.abs(r[0])>720&&r[4]?.startsWith('27'));
  if(index<0)throw Error(`UI missing ${sign} multi-revolution row`);
  const row=rows[index],matching=original.find(r=>r[1]===row[1]&&r[2]===row[2]&&r[3]===row[3]&&r[4]===row[4]&&Math.abs(r[0]-row[0])<1e-7);
  if(!matching)throw Error(`UI selected row not present in installed table: ${JSON.stringify(row)}`);
  const year=row[4].slice(0,4);
  await browser.evaluate(`document.querySelector('[aria-label="日期筛选"]').click();true`);
  await browser.waitFor(`!!document.querySelector('[role="dialog"][aria-label="日期筛选"] input')`);
  await browser.evaluate(`(${set})(document.querySelector('[role="dialog"][aria-label="日期筛选"] input'),${JSON.stringify(year)});true`);
  await browser.evaluate(`([...document.querySelectorAll('[role="dialog"][aria-label="日期筛选"] button')].find(e=>e.innerText==='搜索')).click();true`);
  const target=`[aria-label="查看第${index+1}条主限事件法盘"]`;
  await browser.waitFor(`!!document.querySelector(${JSON.stringify(target)})`,{timeout:30000,label:'filtered event'});
  const before=await browser.evaluate('window.__trace.length');
  await browser.evaluate(`document.querySelector(${JSON.stringify(target)}).click();true`);
  await browser.waitFor(`window.__trace.slice(${before}).some(x=>x.method==='primary_directed_chart'&&x.response)&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000,label:'event chart'});
  const call=await browser.evaluate(`window.__trace.slice(${before}).findLast(x=>x.method==='primary_directed_chart'&&x.response)`), result=call.response.Result;
  if(!result||call.params.eventArc!==row[0]||call.params.eventDate!==row[4]||result.directedArc!==row[0]||result.date!==row[4])throw Error('UI lost selected event arc/date');
  const view=await browser.evaluate(`(()=>({arc:document.querySelector('[aria-label="主限事件弧参数"]')?.innerText,alert:document.querySelector('[aria-label="原生主限事件推进法盘"] [role="alert"]')?.innerText,canvas:!!document.querySelector('[aria-label="主限三维球面画布"] canvas'),webglError:document.querySelector('[aria-label="主限三维WebGL不可用原因"]')?.innerText}))()`);
  if(view.alert||view.webglError||!view.canvas||!view.arc?.includes(row[0].toFixed(6)))throw Error(`invalid UI event ${JSON.stringify(view)}`);
  report.ui.push({row,view});console.log(JSON.stringify({ui:row,canvas:view.canvas}));
  await browser.screenshot(`${out}/event-${sign>0?'direct':'converse'}.png`);
 }
}catch(e){report.failures.push(String(e));report.diagnostics=await browser.evaluate(`({body:document.body?.innerText?.slice(-3500),trace:window.__trace?.slice(-2).map(x=>({method:x.method,params:x.params,error:x.response?.error}))})`).catch(()=>null);throw e;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
