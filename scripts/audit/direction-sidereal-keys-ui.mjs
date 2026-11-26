// Verify the sidereal natal editor and primary timeline/sky against the executed v3.12 source.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect} from './lib/xq-select.mjs';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const b=await new BrowserSession().open();const reports=[];
const tab=label=>`(()=>{const e=[...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('缺少页签');e.click();return true})()`;
const sky=`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.memoizedProps?.sky?.rows)return f.memoizedProps.sky;return null})()`;
const set=`(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const compare=(s,a,tuple)=>s.reduce((n,x,i)=>{const y=a[i],v=tuple?[y?.[0],y?.[1],y?.[2],y?.[3],y?.[4]]:[y?.arc,y?.prom,y?.sig,y?.cat,y?.date];return n+(!y||Math.abs(v[0]-x.arc)>1e-7||v[1]!==x.prom||v[2]!==x.sig||v[3]!==x.cat||v[4]!==x.date?1:0)},Math.abs(s.length-a.length));
try {
 await b.navigate('http://127.0.0.1:5199/#chart/direction');await b.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await b.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await b.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:90000});
 await b.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
 await b.waitFor(`!!document.querySelector('.pd-modal-dialog input[type="date"]')`);
 await b.evaluate(`(()=>{const s=${set};const d=document.querySelector('.pd-modal-dialog');s(d.querySelector('input[type="date"]'),'1990-03-15');s(d.querySelector('input[type="time"]'),'12:30:00');s(d.querySelector('input[placeholder^="经度"]'),'116e28');s(d.querySelector('input[placeholder^="纬度"]'),'39n54');return true})()`);await chooseXQSelect(b,'星运黄道模式','1');
 await b.waitFor(`!!document.querySelector('[aria-label="星运岁差制"]')`);
 await chooseXQSelect(b,'星运岁差制','fagan_bradley');await b.evaluate(`document.querySelector('.pd-modal-dialog .modal-footer button').click();true`);
 await b.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 await b.evaluate(tab('主限法'));await b.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await b.evaluate(`(()=>{const set=${set};for(const [label,value] of [['方向','1'],['弧算法','ptolemy']]){const g=[...document.querySelectorAll('.pd-tool-group')].find(x=>x.querySelector('label')?.textContent.trim()===label);set(g.querySelector('select'),value)}return true})()`);
 for(const key of ['Ptolemy','Brahe','SymbolicSolarArc']){
  await b.evaluate(`(()=>{const s=${set};const g=[...document.querySelectorAll('.pd-tool-group')].find(x=>x.querySelector('label')?.textContent.trim()==='度数Key');s(g.querySelector('select'),${JSON.stringify(key)});return true})()`);
  const start=b.events.length;await b.evaluate(`document.querySelector('.horosa-pd-toolbar .pd-calc-btn').click();true`);
  await b.waitFor(`!![...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('已同步'))`,{timeout:120000});
  const req=b.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('primary_direction')).at(-1);if(!req)throw Error('缺少年表请求');
  const deadline=Date.now()+30000;while(!b.events.some(e=>e.method==='Network.loadingFinished'&&e.params.requestId===req.params.requestId)&&Date.now()<deadline)await pause(100);
  const params=JSON.parse(req.params.request.postData).params;const response=JSON.parse((await b.send('Network.getResponseBody',{requestId:req.params.requestId})).body);const rows=response.Result?.pd||response.Result?.pdlist;if(!Array.isArray(rows))throw Error('年表未返回');
  const run=spawnSync('.data/reference-v312/runtime/windows/python/python.exe',['scripts/audit/direction-pd3d-reference.py'],{input:JSON.stringify(params),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});if(run.status!==0)throw Error(run.stderr);const reference=JSON.parse(run.stdout);
  const tableDiff=compare(reference.rows,rows,true);const startSky=b.events.length;await b.evaluate(tab('主限天球'));await b.waitFor(`(${sky})?.rows?.length>0`,{timeout:120000});
  const actual=await b.evaluate(`(()=>{const s=(${sky});return {rows:s.rows,points:s.points,circles:s.circles,alerts:[...document.querySelectorAll('[role="alert"]')].map(e=>e.innerText)}})()`);
  const skyReq=b.events.slice(startSky).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('pd_sky_geometry')).at(-1);if(!skyReq)throw Error('缺少天球请求');const skyParams=JSON.parse(skyReq.params.request.postData).params;
  const pointDiff=[...new Set([...Object.keys(reference.points),...Object.keys(actual.points)])].filter(k=>{const x=reference.points[k],y=actual.points[k];return !x||!y||x.kind!==y.kind||['lon','lat','ra','decl','raZ','declZ'].some(f=>!Number.isFinite(y[f])||Math.abs(x[f]-y[f])>1e-7)});
  const circleDiff=[...new Set([...Object.keys(reference.circles),...Object.keys(actual.circles)])].filter(k=>!reference.circles[k]||!actual.circles[k]||reference.circles[k].type!==actual.circles[k].type);
  const item={key,params,skyParams,sourceRows:reference.rows.length,tableRows:rows.length,tableDiff,skyRows:actual.rows.length,skyDiff:compare(reference.rows,actual.rows,false),pointDiff,circleDiff,alerts:actual.alerts};reports.push(item);console.log(JSON.stringify(item));
  if(Number(params.zodiacal)!==1||params.siderealAyanamsa!=='fagan_bradley'||params.pdtype!==1||params.pdTimeKey!==key||Number(skyParams.zodiacal)!==1||skyParams.pdTimeKey!==key||tableDiff||item.skyDiff||pointDiff.length||circleDiff.length||actual.alerts.length)throw Error('恒星黄道主限结果与原版不一致');
  if(key!=='SymbolicSolarArc'){await b.evaluate(tab('主限法'));await b.waitFor(`!!document.querySelector('.horosa-pd-toolbar .pd-calc-btn')`,{timeout:90000})}
 }
}finally{await mkdir('.artifacts/direction-sky/sidereal',{recursive:true});await writeFile('.artifacts/direction-sky/sidereal/ui.json',JSON.stringify(reports,null,2));await b.close()}
