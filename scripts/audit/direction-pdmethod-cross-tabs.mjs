// Exercise a method applied in the chart pane through the table and sky panes.
// Requires reference UI :8000, APIs :19994/:18899 and local Vite :5198.
import {BrowserSession} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-sky/method-sync';await mkdir(out,{recursive:true});
const method=process.argv[2]||'placidus';
const localOrigin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5198';
// Legacy methods map to a projection and a frame; the three methods with no
// intrinsic frame retain the natal/default Alcabitius frame in this scenario.
const pairs={core_alchabitius:['ptolemy','alcabitius'],placidus:['placidus','placidus'],
 topocentric:['topocentric','topocentric'],regiomontanus:['regiomontanus','regiomontanus'],
 campanus:['campanus','campanus'],meridian:['ptolemy','meridian'],porphyry:['ptolemy','porphyry'],
 equal_ecliptic:['ptolemy','equal'],equal_hour_circle:['ptolemy','equal_hour_circle'],
 morinus:['ptolemy','morinus'],in_zodiaco_lon:['in_zodiaco_lon','alcabitius'],
 in_zodiaco_abs:['in_zodiaco_abs','alcabitius'],horosa_legacy:['horosa_legacy','alcabitius']};
if(!pairs[method])throw Error('不支持的测试方法');
const [projection,frame]=pairs[method];
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const sphere=`(()=>{const e=document.querySelector('.horosa-pdsphere-chrome');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.engine?.dirGroup)return f.stateNode}return null})()`;
const sky=`(()=>{const e=document.querySelector('[aria-label="真实主限事件三维天球"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.memoizedProps?.sky?.rows)return f.memoizedProps.sky}return null})()`;
const selectTab=label=>`(()=>{const e=[...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('缺少页签 '+${JSON.stringify(label)});e.click();return true})()`;
try{
 await ref.navigate('http://127.0.0.1:8000/?srv=http%3A%2F%2F127.0.0.1%3A19994&chartSrv=http%3A%2F%2F127.0.0.1%3A18899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]').click();true`);
 await ref.waitFor(`!!(${sphere})?.engine?.res?.rows`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=(${sphere}).props;p.onPdConfigApply(${JSON.stringify(method)},'Ptolemy',p.pdYears,{pdtype:0,direct:true,converse:true,antiscia:false,terms:false,projection:${JSON.stringify(projection)},frame:${JSON.stringify(frame)},framework:'aspect',parallel:false,raptParallel:false,significators:[],promissorTypes:[]});return true})()`);
 await ref.waitFor(`(${sphere})?.engine?.res?.frame?.pdMethod===${JSON.stringify(method)}&&(${sphere})?.props?.pdProjection===${JSON.stringify(projection)}&&(${sphere})?.props?.pdFrame===${JSON.stringify(frame)}`,{timeout:120000});

 await local.navigate(localOrigin+'/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdCalls=[];window.fetch=function(input,init){if(String(input).includes('/api/v1/predict/native')&&init?.body){try{window.__pdCalls.push(JSON.parse(init.body))}catch{}}return f.apply(this,arguments)};return true})()`);
 await local.evaluate(selectTab('主限法盘'));
 await local.waitFor(`!!document.querySelector('[aria-label="推运方法"]')`,{timeout:90000});
 await local.waitFor(`!!document.querySelector('[data-chart="主限"][data-body]')`,{timeout:120000});
 await local.settleNetwork(30000);
 // A fresh profile already displays core_alchabitius. Change away first so
 // selecting it still exercises a real transition and emits a new request.
 if(await local.evaluate(`document.querySelector('[aria-label="推运方法"]').value`)===method){
  const other=method==='placidus'?'topocentric':'placidus';
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="推运方法"]');e.value=${JSON.stringify(other)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_directed_chart'&&c.params?.pdMethod===${JSON.stringify(other)})`,{timeout:120000});
 }
 await local.evaluate(`window.__pdCalls=[];true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="推运方法"]');e.value=${JSON.stringify(method)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_directed_chart'&&c.params?.pdMethod===${JSON.stringify(method)})&&document.querySelector('[aria-label="推运方法"]')?.value===${JSON.stringify(method)}`,{timeout:120000});
 await local.waitFor(`(()=>{const p=document.querySelector('[aria-label="主限法盘"]');return [...p.querySelectorAll('button')].some(x=>['计算','重新计算'].includes(x.textContent.trim())&&!x.disabled)})()`);
 await local.evaluate(`(()=>{const p=document.querySelector('[aria-label="主限法盘"]');[...p.querySelectorAll('button')].find(x=>['计算','重新计算'].includes(x.textContent.trim())&&!x.disabled).click();return true})()`);
 await local.waitFor(`JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options?.pdMethod===${JSON.stringify(method)}`,{timeout:120000});
 await local.evaluate(`window.__pdCalls=[];true`);
 await local.evaluate(selectTab('主限法'));
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_direction'&&c.params?.pdMethod===${JSON.stringify(method)})`,{timeout:120000});
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')`,{timeout:120000});
 const table=await local.evaluate(`window.__pdCalls.filter(c=>c.method==='primary_direction').at(-1).params`);
 await local.evaluate(`window.__pdCalls=[];true`);
 await local.evaluate(selectTab('主限天球'));
 await local.waitFor(`!!(${sky})?.rows&&(${sky}).frame.pdMethod===${JSON.stringify(method)}`,{timeout:120000});
 const dataRef=await ref.evaluate(`(()=>{const s=(${sphere}).engine.res;return {frame:s.frame,point:s.points['N_Saturn_0'],circle:s.circles['N_Saturn_0'],rows:s.rows}})()`);
 const dataLocal=await local.evaluate(`(()=>{const s=(${sky});return {frame:s.frame,point:s.points['N_Saturn_0'],circle:s.circles['N_Saturn_0'],rows:s.rows,request:window.__pdCalls.filter(c=>c.method==='pd_sky_geometry').at(-1)?.params}})()`);
 const titles=await local.evaluate(`[...document.querySelectorAll('[data-event-lane] title')].map(t=>t.textContent)`);
 const selected=dataRef.rows.find(r=>r.sig==='N_Saturn_0'&&r.date&&titles.filter(t=>t.includes(r.date)&&t.includes(r.arc<0?'逆向':'顺向')).length===1&&dataLocal.rows.some(x=>x.date===r.date&&Math.abs(x.arc-r.arc)<1e-7&&x.prom===r.prom&&x.sig===r.sig));
 if(!selected)throw Error('找不到同一 Saturn 事件');
 await local.evaluate(`(()=>{const e=[...document.querySelectorAll('[data-event-lane] title')].find(x=>x.textContent.includes(${JSON.stringify(selected.date)})&&x.textContent.includes(${JSON.stringify(selected.arc<0?'逆向':'顺向')}));if(!e)throw Error('缺少事件');e.parentElement.dispatchEvent(new MouseEvent('click',{bubbles:true}));return true})()`);
 const event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')`);
 const difference=(a,b)=>Math.abs(Number(a)-Number(b));
 const a=dataRef.circle?.points?.flat()||[],b=dataLocal.circle?.points?.flat()||[];
 const sampled=dataRef.circle?.type==='sampled';
 const maxPoint=sampled?(a.length===b.length&&a.length?Math.max(...a.flatMap((p,i)=>['ra','decl'].map(k=>difference(p[k],b[i][k])))):Infinity):null;
 const pointError=Math.max(...['lon','lat','ra','decl','raZ','declZ'].map(k=>difference(dataRef.point?.[k],dataLocal.point?.[k])));
 const rowDifferences=dataRef.rows.map((r,i)=>{const x=dataLocal.rows[i];return !x||r.prom!==x.prom||r.sig!==x.sig||r.cat!==x.cat||r.date!==x.date||Math.abs(r.arc-x.arc)>1e-7?{index:i,reference:r,local:x}:null}).filter(Boolean);
 const summary={method,table:{pdMethod:table.pdMethod,pdProjection:table.pdProjection,pdFrame:table.pdFrame},skyRequest:{pdMethod:dataLocal.request?.pdMethod,pdProjection:dataLocal.request?.pdProjection,pdFrame:dataLocal.request?.pdFrame},referenceFrame:dataRef.frame,localFrame:dataLocal.frame,referencePoint:dataRef.point,localPoint:dataLocal.point,pointError,circleType:[dataRef.circle?.type,dataLocal.circle?.type],circlePoints:[a.length,b.length],maxPoint,selected,event,rows:[dataRef.rows.length,dataLocal.rows.length],rowDifferenceCount:rowDifferences.length,rowDifferenceExamples:rowDifferences.slice(0,3)};
 await writeFile(`${out}/report-${method}.json`,JSON.stringify(summary,null,2));console.log(JSON.stringify(summary,null,2));
 if(table.pdMethod!==method||table.pdProjection!==projection||table.pdFrame!==frame||dataLocal.request?.pdMethod!==method||dataLocal.request?.pdProjection!==projection||dataLocal.request?.pdFrame!==frame||event?.pdOptions?.pdMethod!==method||event?.projection!==projection||event?.frame!==frame||!Number.isFinite(pointError)||pointError>1e-7||dataRef.circle?.type!==dataLocal.circle?.type||(sampled&&(!Number.isFinite(maxPoint)||maxPoint>1e-5))||dataRef.rows.length!==dataLocal.rows.length||rowDifferences.length||event?.date!==selected.date||event?.promittorId!==selected.prom||event?.significatorId!==selected.sig||Math.abs(event?.degree-selected.arc)>1e-7)throw Error('方法、事件行或天球坐标不同');
}finally{await Promise.all([ref.close(),local.close()])}
