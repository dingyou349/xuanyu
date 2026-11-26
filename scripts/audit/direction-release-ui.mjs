// Compare v3.12 applied framework notes to the actual local page. The source
// no longer exposes a framework selector, so use its own change handler and
// then its real Calculate button; local uses the visible selector.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/release-ui';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
const refNote=`(()=>{const p=document.querySelector('.horosa-primary-direction-page');return [...p.children].map(x=>x.innerText?.trim()).find(x=>x?.startsWith('释放框架：')||x?.startsWith('界行·分配星框架：'))||null})()`;
const localNote=`document.querySelector('[aria-label="主限框架说明"]')?.innerText.trim()||null`;
const reports=[];
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${instance})`);
 await local.navigate('http://127.0.0.1:5199/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(x=>x.textContent.trim()==='主限法')).click();true`);
 await local.waitFor(`!![...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('已同步'))`,{timeout:120000});
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 await local.settleNetwork(30000);
 let previous=null;
 for(const framework of ['release','bounds','aspect']){
  await ref.evaluate(`(${instance}).handlePdFrameworkChange(${JSON.stringify(framework)});true`);
  await ref.waitFor(`(${instance}).getSelectedPdFramework()===${JSON.stringify(framework)}`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="主限计算框架"]');e.value=${JSON.stringify(framework)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await local.waitFor(`document.querySelector('[aria-label="主限计算框架"]')?.value===${JSON.stringify(framework)}&&document.querySelector('.horosa-pd-toolbar .pd-calc-btn')?.textContent.includes('重新计算')`);
  const pendingRef=await ref.evaluate(refNote),pendingLocal=await local.evaluate(localNote);
  if(pendingRef!==previous||pendingLocal!==previous)throw Error(`${framework} 未计算时说明与已应用框架不符`);
  await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(x=>x.innerText.replace(/\\s/g,'').includes('计算'))).click();true`);
  await ref.waitFor(`(${instance}).getAppliedPdState().pdFramework===${JSON.stringify(framework)}`,{timeout:120000});
  const start=local.events.length;
  await local.waitFor(`document.querySelector('[aria-label="主限计算框架"]')?.value===${JSON.stringify(framework)}&&document.querySelector('.horosa-pd-toolbar .pd-calc-btn')?.textContent.includes('重新计算')`);
  await local.evaluate(`document.querySelector('.horosa-pd-toolbar .pd-calc-btn').click();true`);
  const until=Date.now()+120000;while(!local.events.slice(start).some(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes(`"pdFramework":"${framework}"`))&&Date.now()<until)await pause(100);
  await local.waitFor(`!![...document.querySelectorAll('.horosa-pd-toolbar button')].find(x=>x.textContent.includes('已同步'))`,{timeout:120000});
  const req=local.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.postData?.includes('primary_direction')&&e.params.request.postData.includes(`"pdFramework":"${framework}"`)).at(-1);
  if(!req){console.log(JSON.stringify({framework,events:local.events.slice(start).filter(e=>e.method==='Network.requestWillBeSent').map(e=>({url:e.params.request.url,body:e.params.request.postData})),note:await local.evaluate(localNote),alerts:await local.evaluate(`[...document.querySelectorAll('[role="alert"]')].map(x=>x.innerText)`)}));throw Error(`${framework} 本端未发起年表请求`);}
  const params=JSON.parse(req.params.request.postData).params;
  const source=await ref.evaluate(refNote),actual=await local.evaluate(localNote);
  const alerts=await local.evaluate(`[...document.querySelectorAll('[role="alert"]')].map(x=>x.innerText)`);
  const item={framework,source,actual,pendingRef,pendingLocal,params: {pdFramework:params.pdFramework,date:params.date,time:params.time,lat:params.lat,lon:params.lon},alerts};
  reports.push(item);console.log(JSON.stringify(item));
  if(source!==actual||params.pdFramework!==framework||alerts.length)throw Error(`${framework} 应用后不一致`);
  previous=source;
  if(framework==='release'){
    await ref.screenshot(`${out}/reference-release-1440.png`);
    await local.screenshot(`${out}/local-release-1440.png`);
    for(const width of [320,390]){
      await local.resize(width,900);await pause(500);
      await local.evaluate(`document.querySelector('[aria-label="主限框架说明"]').scrollIntoView({block:'center'});true`);
      const measure=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="主限框架说明"]'),r=e.getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,note:{left:r.left,right:r.right,height:r.height},text:e.innerText}})()`);
      console.log(JSON.stringify({mobile:measure}));
      if(measure.scrollWidth>width||measure.note.left<0||measure.note.right>width+1)throw Error(`${width}px 页面或说明横向溢出`);
      await local.screenshot(`${out}/local-release-${width}.png`);
    }
    await local.resize(1440,1000);await local.evaluate(`scrollTo(0,0);true`);
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(reports,null,2));await Promise.all([ref.close(),local.close()])}
