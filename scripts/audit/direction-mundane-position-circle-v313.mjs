// Installed 3.13 vs native In Mundo position-circle and hour-circle methods.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const mode=process.argv[2];
const choices={
 alcabitius:{projection:'ptolemy',frame:'alcabitius',projectionLabel:'Ptolemy（半弧）',frameLabel:'Alcabitius'},
 placidus:{projection:'placidus',frame:'placidus',projectionLabel:'Placidus（半弧严密）',frameLabel:'Placidus'},
 regiomontanus:{projection:'regiomontanus',frame:'regiomontanus',projectionLabel:'Regiomontanus',frameLabel:'Regiomontanus'},
 campanus:{projection:'campanus',frame:'campanus',projectionLabel:'Campanus',frameLabel:'Campanus'},
 meridian:{projection:'ptolemy',frame:'meridian',projectionLabel:'Ptolemy（半弧）',frameLabel:'Meridian'},
 equal_hour_circle:{projection:'ptolemy',frame:'equal_hour_circle',projectionLabel:'Ptolemy（半弧）',frameLabel:'Equal（时圈）'},
 porphyry:{projection:'ptolemy',frame:'porphyry',projectionLabel:'Ptolemy（半弧）',frameLabel:'Porphyry'},
 equal:{projection:'ptolemy',frame:'equal',projectionLabel:'Ptolemy（半弧）',frameLabel:'Equal（等宫）'},
};
if(!Object.hasOwn(choices,mode))throw Error(`Specify one of: ${Object.keys(choices).join(', ')}`);
const {projection,frame,projectionLabel,frameLabel}=choices[mode];
const geometry=process.argv[3]||'improved';
const parallel=process.argv[4]==='parallel';
if(process.argv[4]&&!parallel)throw Error('Fourth argument must be parallel');
if(!['classic','improved'].includes(geometry))throw Error('Geometry must be classic or improved');
const geometryChoice=['alcabitius','placidus','porphyry','regiomontanus','campanus'].includes(mode)||
 (parallel&&['meridian','equal','equal_hour_circle'].includes(mode));
if(geometry==='classic'&&!geometryChoice)throw Error('This mode exposes no geometry choice without parallel directions');
const snapshotProjectionLabel=geometryChoice?`${projectionLabel}（${geometry==='classic'?'经典':'改进'}）`:projectionLabel;
const projectionValue=geometry==='classic'?`${projection}|classic`:projection;
const out=`.artifacts/direction-mundane-${mode}-${geometry}${parallel?'-parallel':''}-v313`; await mkdir(out,{recursive:true});
const localOrigin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5213';
const referenceOrigin=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1440,height:900});
const local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'pd-mundane-audit',name:'世俗主限对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={states:[],mobile:[]};
const localTab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const rows=source=>`(()=>[...document.querySelectorAll(${JSON.stringify(source?'.horosa-primary-direction-table tbody tr[data-row-key]':'.horosa-pd-pixel-table tbody tr')})].filter(r=>r.cells.length>5).map(r=>[...r.cells].slice(0,6).map(c=>c.innerText.trim())))()`;
// Source uses an astrological font whose ASCII slots render as these glyphs.
const fontGlyphs={A:'☉',B:'☽',C:'☿',D:'♀',E:'♂',F:'♃',G:'♄',H:'♅',I:'♆',J:'♇',K:'☊',p:'⊗','0':'ASC','1':'MC','2':'IC','3':'DSC'};
const semantic=text=>{
 const clean=text.replace(/查看事件法盘/g,'').replace(/\s+/g,'').replace('宿命点','Vx');
 if(['0','1','2','3'].includes(clean))return fontGlyphs[clean];
 return clean.replace(/^[ABCDEFGHIJKp](?=的|$)/,glyph=>fontGlyphs[glyph]);
};
const sameRows=(reference,actual)=>reference.length===actual.length&&reference.every((r,i)=>
 r.every((cell,col)=>col===3||col===4 ? semantic(cell)===semantic(actual[i][col]) :
  cell.replace(/\s+/g,'')===actual[i][col].replace(/查看事件法盘/g,'').replace(/\s+/g,'')));
try {
 const build=await (await fetch(referenceOrigin+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference version '+build.commit);
 report.referenceBuild=build.commit;
 await ref.navigate(`${referenceOrigin}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 02:15:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 02:15:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localOrigin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate(localOrigin+'/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdCalls=[];window.fetch=function(input,init){if(String(input).includes('/api/v1/predict/native')&&init?.body){try{window.__pdCalls.push(JSON.parse(init.body))}catch{}}return f.apply(this,arguments)};return true})()`);
 await local.evaluate(localTab('主限法'));
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')&&[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(r=>r.cells.length>5)`,{timeout:120000});
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].find(e=>e.innerText.trim()==='In Zodiaco');if(!e)throw Error('参考端找不到方向');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')).click();true`);
 await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.textContent.trim()==='In Mundo'));if(!e)throw Error('本端找不到方向');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 if(parallel){
  for(const [browser,toolbar,panel] of [[ref,'.horosa-primary-direction-toolbar','.ant-popover:not(.ant-popover-hidden) .ant-popover-inner'],[local,'.horosa-pd-toolbar','.pd-extension-dialog']]){
   await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
   await browser.waitFor(`!!document.querySelector(${JSON.stringify(panel)})`);
   await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(panel)});const label=[...root.querySelectorAll('label')].find(e=>['世界平行','平行'].includes(e.innerText.trim()));const input=label?.querySelector('input');if(!input||input.disabled)throw Error('没有平行选项');if(!input.checked)input.click();return true})()`);
   await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
  }
 }
 // Set both independent projection and chart frame explicitly.
 for(const [from,desired] of [
  ...frame==='alcabitius'?[]:[['Alcabitius',frameLabel]],
  ['Ptolemy（半弧）',snapshotProjectionLabel],
 ]){
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].find(e=>e.innerText.trim().startsWith(${JSON.stringify(from)}));if(!e)throw Error('参考端找不到 '+${JSON.stringify(from)});e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(desired)})`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(desired)})).click();true`);
  // Ant Design keeps the previous popup visible during its closing animation.
  await pause(500);
 }
 for(const [label,value] of [['盘面宫制',frame],['弧算法',projectionValue]]){
  await local.evaluate(`(()=>{const group=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)});const e=group?.querySelector('select');if(!e)throw Error('本端找不到 '+${JSON.stringify(label)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 }
 report.settings=await Promise.all([ref.evaluate(`[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].map(e=>e.innerText.trim())`),local.evaluate(`[...document.querySelectorAll('.horosa-pd-toolbar select')].map(e=>e.value)`)]);
 if(!report.settings[0].includes(snapshotProjectionLabel)||!report.settings[0].includes(frameLabel)||!report.settings[1].includes(projectionValue)||!report.settings[1].includes(frame))throw Error('projection options not applied');
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_direction'&&c.params?.pdtype===1&&c.params?.pdProjection==='${projection}'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdFrame==='${frame}'&&c.params?.pdParallel===${parallel?1:0})&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});
 await pause(700);
 const [a,b]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);
 const [refTotal,localTotal]=await Promise.all([ref.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`),local.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`)]);
 report.states.push({stage:'mundane',reference:a,local:b,refTotal,localTotal});
 console.log(JSON.stringify({stage:'mundane',referenceCount:a.length,localCount:b.length,refTotal,localTotal,referenceFirst:a[0],localFirst:b[0]}));
 if(!a.length||!refTotal||refTotal!==localTotal||!sameRows(a,b))throw Error('In Mundo table differs');
 // Compare every page, not just the first one. Page size is 50 in both apps.
 let compared=a.length;
 for(let page=2;page<=Math.ceil(Number(refTotal)/a.length);page++){
  await ref.evaluate(`document.querySelector('.ant-pagination-next button').click();true`);
  await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar .next-btn').click();true`);
  await ref.waitFor(`document.querySelector('.ant-pagination-item-active')?.textContent.trim()==='${page}'`);
  await local.waitFor(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]')?.textContent.trim()==='${page}'`);
  const [sourcePage,nativePage]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);
  if(!sameRows(sourcePage,nativePage)){
   report.difference={page,sourcePage,nativePage};
   throw Error(`In Mundo page ${page} differs`);
  }
  compared+=sourcePage.length;
 }
 report.comparedRows=compared;
 if(compared!==Number(refTotal))throw Error('In Mundo pagination count differs');
 console.log(JSON.stringify({comparedRows:compared}));
 await ref.screenshot(out+'/reference-desktop.png'); await local.screenshot(out+'/local-desktop.png');
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect')||'{}').content?.includes('盘面宫制（分宫）：${frameLabel}')`,{timeout:120000});
 const snapshot=await local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`);
 const lines=snapshot.content.split('\n').filter(s=>s.startsWith('| ')&&!s.startsWith('| ---')&&!s.includes('迫星 | 应星'));
 report.snapshot={meta:snapshot.meta,lineCount:lines.length,firstLine:lines[0]};
 if(snapshot.meta?.rows!==Number(refTotal)||lines.length!==Number(refTotal)||!lines[0]?.includes(a[0][5])||!snapshot.content.includes('方向类型：世俗（In Mundo）')||!snapshot.content.split('\n').includes(`弧算法（投影）：${snapshotProjectionLabel}`))throw Error('AI snapshot does not reflect the table');
 // An event selected on a later page must request the same 3.13 projection
 // and frame, rather than merely changing a label or reusing the old wheel.
 const callsBeforeEvent=await local.evaluate(`window.__pdCalls.length`);
 await local.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button')?.click();true`);
 await local.waitFor(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.projection==='${projection}'`,{timeout:120000});
 const event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 if(event.pdOptions?.pdGeometry!==geometry||event.pdOptions?.pdParallel!==(parallel?1:0))throw Error('Selected event lost geometry or parallel');
 await local.waitFor(`window.__pdCalls.slice(${callsBeforeEvent}).some(c=>c.method==='primary_directed_chart'&&c.params?.pdProjection==='${projection}'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdFrame==='${frame}'&&c.params?.eventDate===${JSON.stringify(event.date)})`,{timeout:120000});
 await local.waitFor(`!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
 report.selectedEvent=event;
 await local.evaluate(localTab('主限天球'));
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&c.params?.pdtype===1&&c.params?.pdProjection==='${projection}'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdFrame==='${frame}')`,{timeout:120000});
 await local.resize(320,900);await pause(200);await local.evaluate(localTab('主限法'));
 await local.waitFor(`!!document.querySelector('.mobile-filter-open-btn')`);
 // The tab is remounted when returning from the sky, so its initial request
 // must finish and In Mundo must be applied again before inspecting results.
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(r=>r.cells.length>5)`,{timeout:120000});
 const mobileType=await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.textContent.trim()==='In Mundo'))).value`);
 const mobileProjection=await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='弧算法')).querySelector('select').value`);
 const mobileFrame=await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='盘面宫制')).querySelector('select').value`);
 if(mobileType!=='1'||mobileProjection!==projectionValue||mobileFrame!==frame){
  await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.textContent.trim()==='In Mundo'));Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  for(const [label,value] of [['盘面宫制',frame],['弧算法',projectionValue]]) await local.evaluate(`(()=>{const e=([...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)})).querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await pause(100);
  const callsBefore=await local.evaluate(`window.__pdCalls.length`);
  await local.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
  await local.waitFor(`window.__pdCalls.slice(${callsBefore}).some(c=>c.method==='primary_direction'&&c.params?.pdtype===1&&c.params?.pdProjection==='${projection}'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdFrame==='${frame}')&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(r=>r.cells.length>5)`,{timeout:120000});
 }
 if(geometryChoice){
  // Exercise the visible mobile drawer, including a real change away and back.
  await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
  await local.waitFor(`!!document.querySelector('[aria-label="主限法运算参数配置"]')`);
  const alternate=geometry==='classic'?projection:`${projection}|classic`;
  for(const value of [alternate,projectionValue]) await local.evaluate(`(()=>{const e=([...document.querySelectorAll('.drawer-item')].find(e=>e.querySelector('label')?.innerText.trim()==='弧算法')).querySelector('select');if(![...e.options].some(o=>o.value===${JSON.stringify(value)}))throw Error('手机口径选项缺失');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  const callsBefore=await local.evaluate(`window.__pdCalls.length`);
  await local.evaluate(`([...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('确定并计算'))).click();true`);
  await local.waitFor(`window.__pdCalls.slice(${callsBefore}).some(c=>c.method==='primary_direction'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdProjection==='${projection}')&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 }
 for(const width of [320,390]) {
  await local.resize(width,900);await pause(200);
  const mobileRows=await local.evaluate(rows(false));
  const state=await local.evaluate(`({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,rows:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(r=>r.cells.length>5).length})`);
  report.mobile.push(state); console.log(JSON.stringify({mobile:state}));
  if(state.documentWidth>width||!sameRows(a,mobileRows))throw Error('mobile table invalid');
  await local.screenshot(`${out}/local-mobile-${width}-cards.png`);
  await local.evaluate(`([...document.querySelectorAll('.view-toggle-btn')].find(e=>e.innerText.includes('数据表'))).click();true`);
  const table=await local.evaluate(`(()=>{const e=document.querySelector('.desktop-table-container');return {visible:getComputedStyle(e).display!=='none',width:e.clientWidth,scrollWidth:e.scrollWidth,documentWidth:document.documentElement.scrollWidth}})()`);
  if(!table.visible||table.documentWidth>width||table.scrollWidth<=table.width)throw Error('mobile table scrolling invalid');
  await local.screenshot(`${out}/local-mobile-${width}-table.png`);
  await local.evaluate(`([...document.querySelectorAll('.view-toggle-btn')].find(e=>e.innerText.includes('卡片流'))).click();true`);
 }
 await local.resize(1280,900);
 await local.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await local.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-主限法'))).click();true`);
 await pause(300);
 const currentSnapshot=await local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`);
 report.ai=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-主限法'));return {option:e?.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent}})()`);
 if(currentSnapshot.meta?.rows!==Number(refTotal)||!currentSnapshot.content.split('\n').includes(`弧算法（投影）：${snapshotProjectionLabel}`)||!currentSnapshot.content.includes(`盘面宫制（分宫）：${frameLabel}`)
    ||!report.ai.option?.includes('已就绪')||!report.ai.preview?.includes(currentSnapshot.content.trim()))throw Error('AI did not mount the current snapshot');
 console.log(JSON.stringify({snapshotRows:lines.length,aiReady:true,eventDate:event.date}));
}catch(error){report.failure=String(error);report.diagnostics=await Promise.all([ref.evaluate(`({body:document.body?.innerText?.slice(0,3500)})`).catch(()=>null),local.evaluate(`({body:document.body?.innerText?.slice(0,3500)})`).catch(()=>null)]);throw error;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
