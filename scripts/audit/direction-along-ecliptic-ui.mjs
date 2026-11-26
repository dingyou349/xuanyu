// Exercise the advanced switches in the real chart -> table -> sky flow.
// Requires a Vite server backed by the current native service.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5199';
const source=JSON.parse(await readFile('rust/horosa-western/test-data/along-ecliptic-v312-1990-2024.json','utf8'))[0].rows;
const b=await new BrowserSession().open();
const tab=label=>`(()=>{const e=[...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('缺少页签');e.click();return true})()`;
const sky=`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.memoizedProps?.sky?.rows)return f.memoizedProps.sky;return null})()`;
const compare=(actual,tuple)=>source.reduce((n,s,i)=>{const a=actual[i],arc=tuple?a?.[0]:a?.arc,prom=tuple?a?.[1]:a?.prom,sig=tuple?a?.[2]:a?.sig,cat=tuple?a?.[3]:a?.cat,date=tuple?a?.[4]:a?.date;return n+(!a||prom!==s.prom||sig!==s.sig||cat!==s.cat||date!==s.date||Math.abs(arc-s.arc)>1e-7?1:0)},Math.abs(actual.length-source.length));
try{
 await b.navigate(origin+'/#chart/direction');await b.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await b.evaluate(tab('主限法盘'));await b.waitFor(`!!document.querySelector('[data-chart="主限"][data-body]')`,{timeout:120000});await b.settleNetwork(30000);
 await b.evaluate(`(()=>{const e=document.querySelector('[aria-label="推运方法"]');e.value='in_zodiaco_lon';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await b.waitFor(`document.querySelector('[aria-label="推运方法"]')?.value==='in_zodiaco_lon'`);
 await b.waitFor(`(()=>{const p=document.querySelector('[aria-label="主限法盘"]');return [...p.querySelectorAll('button')].some(x=>['计算','重新计算'].includes(x.textContent.trim())&&!x.disabled)})()`);
 await b.evaluate(`(()=>{const p=document.querySelector('[aria-label="主限法盘"]');[...p.querySelectorAll('button')].find(x=>['计算','重新计算'].includes(x.textContent.trim())&&!x.disabled).click();return true})()`);
 await b.waitFor(`JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options?.pdMethod==='in_zodiaco_lon'`,{timeout:120000});
 await b.evaluate(tab('主限法'));await b.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await b.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('扩展'))).click();true`);
 await b.waitFor(`!!document.querySelector('.pd-modal-dialog label')`);
 for(const title of ['应星扩展','迫星扩展']){
  await b.evaluate(`(()=>{const c=[...document.querySelectorAll('.pd-modal-dialog .modal-col')].find(x=>x.querySelector('.col-title')?.textContent.includes(${JSON.stringify(title)}));const a=[...c.querySelectorAll('a')].find(x=>x.textContent.trim()==='全选');a.click();return true})()`);await pause(100);
 }
 for(const title of ['映点','界','平行']){
  await b.evaluate(`(()=>{const l=[...document.querySelectorAll('.pd-modal-dialog label')].find(x=>x.innerText.trim()===${JSON.stringify(title)});const e=l?.querySelector('input');if(!e)throw Error('缺少 '+${JSON.stringify(title)});if(!e.checked)e.click();return true})()`);await pause(100);
 }
 const start=b.events.length;
 await b.evaluate(`([...document.querySelectorAll('.pd-modal-dialog button')].find(x=>x.textContent.includes('应用并重新计算'))).click();true`);
 await b.waitFor(`!![...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('已同步'))`,{timeout:120000});
 const event=b.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('primary_direction')).at(-1);
 if(!event)throw Error('缺少年表请求');const id=event.params.requestId;
 const until=Date.now()+30000;while(!b.events.some(e=>e.method==='Network.loadingFinished'&&e.params.requestId===id)&&Date.now()<until)await pause(100);
 const request=JSON.parse(event.params.request.postData).params;
 const body=JSON.parse((await b.send('Network.getResponseBody',{requestId:id})).body);const rows=body.Result?.pdlist||body.Result?.pd;
 if(!Array.isArray(rows))throw Error('年表请求失败 '+JSON.stringify(body));
 const tableDiff=compare(rows,true);
 await b.evaluate(tab('主限天球'));await b.waitFor(`(${sky})?.rows?.length>0`,{timeout:120000});
 const result=await b.evaluate(`(()=>{const s=(${sky});return {rows:s.rows,frame:s.frame,settings:JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options,alerts:[...document.querySelectorAll('[role="alert"]')].map(x=>x.innerText)}})()`);
 const skyDiff=compare(result.rows,false);
 const summary={request,tableRows:rows.length,tableDiff,skyRows:result.rows.length,skyDiff,frame:result.frame,settings:result.settings,alerts:result.alerts};
 await mkdir('.artifacts/direction-sky/along-ecliptic-extensions',{recursive:true});await writeFile('.artifacts/direction-sky/along-ecliptic-extensions/ui.json',JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
 if(request.pdMethod!=='in_zodiaco_lon'||request.pdAntiscia!==1||request.pdTerms!==1||request.pdParallel!==1||request.pdSignificators?.length!==7||request.pdPromissorTypes?.length!==3||result.frame.pdMethod!=='in_zodiaco_lon'||tableDiff||skyDiff||result.alerts.length)throw Error('扩展选项的请求、年表或天球不同');
}finally{await b.close()}
