// Select every terms table in the real UI and compare both panes to v3.12.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5199';
const browser=await new BrowserSession().open();
const tab=label=>`(()=>{const e=[...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('缺少页签');e.click();return true})()`;
const sky=`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.memoizedProps?.sky?.rows)return f.memoizedProps.sky;return null})()`;
const custom={day:Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]),
 night:Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]])};
const reports=[];
try{
 await browser.navigate(origin+'/#chart/direction');await browser.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await browser.evaluate(tab('主限法'));await browser.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});await browser.settleNetwork(30000);
 await browser.evaluate(`(()=>{const g=[...document.querySelectorAll('.pd-tool-group')].find(x=>x.querySelector('label')?.textContent.trim()==='方向');const e=g.querySelector('select');e.value='1';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 for(let variant=0;variant<=4;variant++){
  await browser.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('扩展'))).click();true`);
  await browser.waitFor(`!!document.querySelector('.pd-modal-dialog label')`);
  await browser.evaluate(`(()=>{const l=[...document.querySelectorAll('.pd-modal-dialog label')].find(x=>x.innerText.trim()==='界');const e=l.querySelector('input');if(!e.checked)e.click();return true})()`);
  await browser.waitFor(`!!document.querySelector('[aria-label="主限界表版本"]')`);
  await browser.evaluate(`(()=>{const e=document.querySelector('[aria-label="主限界表版本"]');e.value=${variant};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await browser.waitFor(`document.querySelector('[aria-label="主限界表版本"]')?.value===${JSON.stringify(String(variant))}`);
  await browser.evaluate(`document.querySelector('.pd-modal-dialog .close-btn').click();true`);
  if(variant===4){
   await browser.waitFor(`!!document.querySelector('#pd-custom-terms-json')`);
   await browser.evaluate(`(()=>{const e=document.querySelector('#pd-custom-terms-json');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(JSON.stringify(custom))});e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  }
  const start=browser.events.length;
  await browser.evaluate(`document.querySelector('.horosa-pd-toolbar .pd-calc-btn').click();true`);
  await browser.waitFor(`!![...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('已同步'))`,{timeout:120000});
  const event=browser.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('primary_direction')).at(-1);
  if(!event)throw Error('缺少年表请求');const id=event.params.requestId;
  let deadline=Date.now()+30000;
  while(!browser.events.some(e=>e.method==='Network.loadingFinished'&&e.params.requestId===id)&&Date.now()<deadline)await pause(100);
  const request=JSON.parse(event.params.request.postData).params;
  const result=JSON.parse((await browser.send('Network.getResponseBody',{requestId:id})).body).Result;
  const table=result?.pdlist||result?.pd;if(!Array.isArray(table))throw Error('年表没有真实结果');
  const run=spawnSync('.data/reference-v312/runtime/windows/python/python.exe',['scripts/audit/direction-pd3d-reference.py'],{input:JSON.stringify(request),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});
  if(run.status!==0)throw Error(run.stderr);const source=JSON.parse(run.stdout);
  const compare=(actual,tuple)=>source.rows.reduce((n,s,i)=>{const a=actual[i],arc=tuple?a?.[0]:a?.arc,prom=tuple?a?.[1]:a?.prom,sig=tuple?a?.[2]:a?.sig,cat=tuple?a?.[3]:a?.cat,date=tuple?a?.[4]:a?.date;return n+(!a||prom!==s.prom||sig!==s.sig||cat!==s.cat||date!==s.date||Math.abs(arc-s.arc)>1e-7?1:0)},Math.abs(actual.length-source.rows.length));
  const tableDiff=compare(table,true),skyStart=browser.events.length;
  await browser.evaluate(tab('主限天球'));await browser.waitFor(`(${sky})?.rows?.length>0`,{timeout:120000});
  const data=await browser.evaluate(`(()=>{const s=(${sky});return {rows:s.rows,points:s.points,circles:s.circles,alerts:[...document.querySelectorAll('[role="alert"]')].map(x=>x.innerText)}})()`);
  const skyEvent=browser.events.slice(skyStart).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('pd_sky_geometry')).at(-1);
  if(!skyEvent)throw Error('缺少天球请求');const skyRequest=JSON.parse(skyEvent.params.request.postData).params;
  const pointKeys=new Set([...Object.keys(source.points),...Object.keys(data.points)]);
  const pointDiff=[...pointKeys].filter(k=>{const a=source.points[k],b=data.points[k];return !a||!b||a.kind!==b.kind||['lon','lat','ra','decl','raZ','declZ'].some(f=>!Number.isFinite(b[f])||Math.abs(a[f]-b[f])>1e-7)});
  const circleKeys=new Set([...Object.keys(source.circles),...Object.keys(data.circles)]);
  const circleDiff=[...circleKeys].filter(k=>!source.circles[k]||!data.circles[k]||source.circles[k].type!==data.circles[k].type);
  const item={variant,request,skyRequest,sourceRows:source.rows.length,tableRows:table.length,tableDiff,skyRows:data.rows.length,skyDiff:compare(data.rows,false),pointDiff,circleDiff,alerts:data.alerts};
  reports.push(item);console.log(JSON.stringify(item));
  if(request.termsVariant!==variant||request.pdtype!==1||request.pdTerms!==1||skyRequest.termsVariant!==variant||tableDiff||item.skyDiff||pointDiff.length||circleDiff.length||data.alerts.length)throw Error('界表年表或天球不匹配');
  if(variant<4){await browser.evaluate(tab('主限法'));await browser.waitFor(`!!document.querySelector('.horosa-pd-toolbar .pd-calc-btn')`,{timeout:90000});}
 }
}finally{
 await mkdir('.artifacts/direction-sky/mundane-core-options',{recursive:true});
 await writeFile('.artifacts/direction-sky/mundane-core-options/terms-ui.json',JSON.stringify(reports,null,2));
 await browser.close();
}
