// Real table and 3D-sky interactions, checked against live v3.12 Python.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5199';
const b=await new BrowserSession().open();
const tab=label=>`(()=>{const e=[...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('缺少页签');e.click();return true})()`;
const sky=`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.memoizedProps?.sky?.rows)return f.memoizedProps.sky;return null})()`;
try{
 await b.navigate(origin+'/#chart/direction');await b.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await b.evaluate(tab('主限法'));await b.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});await b.settleNetwork(30000);
 await b.evaluate(`(()=>{const g=[...document.querySelectorAll('.pd-tool-group')].find(x=>x.querySelector('label')?.textContent.trim()==='方向');const e=g?.querySelector('select');if(!e)throw Error('缺少方向');e.value='1';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await b.waitFor(`([...document.querySelectorAll('.pd-tool-group')].find(x=>x.querySelector('label')?.textContent.trim()==='方向')?.querySelector('select'))?.value==='1'`);
 await b.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('扩展'))).click();true`);
 await b.waitFor(`!!document.querySelector('.pd-modal-dialog label')`);
 for(const title of ['下降 DSC','天底 IC','宫始点','映点','界','世界平行','急动']){
  await b.evaluate(`(()=>{const l=[...document.querySelectorAll('.pd-modal-dialog label')].find(x=>x.innerText.trim()===${JSON.stringify(title)});const e=l?.querySelector('input');if(!e||e.disabled)throw Error('缺少 '+${JSON.stringify(title)});if(!e.checked)e.click();return true})()`);await pause(100);
 }
 const start=b.events.length;
 await b.evaluate(`document.querySelector('.pd-extension-trigger').click();true`);
 await b.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.trim()==='重新计算')).click();true`);
 await b.waitFor(`!![...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('已同步'))`,{timeout:120000});
 const event=b.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('primary_direction')).at(-1);
 if(!event)throw Error('缺少年表请求');const id=event.params.requestId;const until=Date.now()+30000;
 while(!b.events.some(e=>e.method==='Network.loadingFinished'&&e.params.requestId===id)&&Date.now()<until)await pause(100);
 const request=JSON.parse(event.params.request.postData).params;
 const body=JSON.parse((await b.send('Network.getResponseBody',{requestId:id})).body);const rows=body.Result?.pdlist||body.Result?.pd;
 if(!Array.isArray(rows))throw Error('年表请求失败 '+JSON.stringify(body));
 const run=spawnSync('.data/reference-v312/runtime/windows/python/python.exe',['.data/backend-parity-audit/pd3d-source-stdin.py'],{input:JSON.stringify(request),encoding:'utf8',maxBuffer:64*1024*1024,env:{...process.env,PYTHONUTF8:'1'}});
 if(run.status!==0)throw Error(run.stderr);const source=JSON.parse(run.stdout);
 const compare=(actual,tuple)=>source.rows.reduce((n,s,i)=>{const a=actual[i],arc=tuple?a?.[0]:a?.arc,prom=tuple?a?.[1]:a?.prom,sig=tuple?a?.[2]:a?.sig,cat=tuple?a?.[3]:a?.cat,date=tuple?a?.[4]:a?.date;return n+(!a||prom!==s.prom||sig!==s.sig||cat!==s.cat||date!==s.date||Math.abs(arc-s.arc)>1e-7?1:0)},Math.abs(actual.length-source.rows.length));
 const tableDiff=compare(rows,true);
 await b.evaluate(tab('主限天球'));await b.waitFor(`(${sky})?.rows?.length>0`,{timeout:120000});
 const result=await b.evaluate(`(()=>{const s=(${sky});return {rows:s.rows,points:s.points,circles:s.circles,frame:s.frame,settings:JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options,alerts:[...document.querySelectorAll('[role="alert"]')].map(x=>x.innerText)}})()`);
 const skyDiff=compare(result.rows,false);
 const points=new Set([...Object.keys(source.points),...Object.keys(result.points)]);
 const pointDiff=[...points].filter(k=>{const a=source.points[k],b=result.points[k];return !a||!b||['lon','lat','ra','decl','raZ','declZ'].some(f=>!Number.isFinite(b[f])||Math.abs(a[f]-b[f])>1e-7)||a.kind!==b.kind});
 const circles=new Set([...Object.keys(source.circles),...Object.keys(result.circles)]);
 const circleDiff=[...circles].filter(k=>!source.circles[k]||!result.circles[k]||source.circles[k].type!==result.circles[k].type);
 const summary={request,sourceRows:source.rows.length,tableRows:rows.length,tableDiff,skyRows:result.rows.length,skyDiff,pointDiff,circleDiff,frame:result.frame,settings:result.settings,alerts:result.alerts};
 await mkdir('.artifacts/direction-sky/mundane-core-options',{recursive:true});await writeFile('.artifacts/direction-sky/mundane-core-options/ui.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
 if(request.pdtype!==1||request.pdAntiscia!==1||request.pdTerms!==1||request.pdParallel!==1||request.pdRaptParallel!==1||request.pdSignificators?.length!==2||request.pdPromissorTypes?.length!==1||tableDiff||skyDiff||pointDiff.length||circleDiff.length||result.alerts.length)throw Error('世俗扩展的请求、年表或天球不同');
}finally{await b.close()}
