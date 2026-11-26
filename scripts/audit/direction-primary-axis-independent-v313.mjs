import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const refUrl=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const localUrl=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:59678';
const out=process.env.HOROSA_PRIMARY_OUT||'G:/CodexTemp/horosa-primary-independent-verify';
const profile={id:'primary-independent-v313',name:'主限年限核验',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const table=`(()=>{const e=document.querySelector('.horosa-primary-direction-toolbar');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.getSelectedPdFramework)return f.stateNode}return null})()`;
const sphere=`(()=>{const e=document.querySelector('.horosa-pdsphere-chrome');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(f.stateNode?.engine?.dirGroup)return f.stateNode}return null})()`;
const localState=`(()=>{const e=document.querySelector('.horosa-pd-workspace');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){let root=f;while(root.return)root=root.return;const current=root.stateNode?.current===root?f:(f.alternate||f);let rows=null,timeline=null;for(let h=current.memoizedState;h;h=h.next){const x=h.memoizedState;if(Array.isArray(x)&&x[0]?.promittorId)rows=x;if(x?.key&&Array.isArray(x.rows))timeline=x.rows}if(rows&&timeline)return {rows,timeline,applied:JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'null')?.applied}}return null})()`;
const simplify=r=>[r.degree,r.promittorId,r.significatorId,r.category,String(r.date).replaceAll('/','-')];
const cmp=(a,b)=>{
 if(a.length!==b.length)return {expected:a.length,actual:b.length};
 for(let i=0;i<a.length;i++)if(Math.abs(Number(a[i][0])-Number(b[i][0]))>1e-7||a[i].slice(1).join('|')!==b[i].slice(1).join('|'))return {index:i,expected:a[i],actual:b[i]};
 return null;
};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={checks:[],errors:[]};
const touch=async(browser,expression)=>{
 const point=await browser.evaluate(`(()=>{const e=${expression};if(!e)throw Error('Missing touch target');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
 await pause(80);await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(150);
};
const typing=async(browser,selector,text)=>{
 await browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing input');e.focus();e.select();return true})()`);
 await browser.send('Input.insertText',{text});await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab'});await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab'});
};
try{
 await mkdir(out,{recursive:true});
 const build=await(await fetch(refUrl+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(refUrl)})localStorage.setItem('horosa.pdsphere.axisYears','200')`});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localUrl)}){localStorage.setItem('horosa.pdsphere.axisYears','200');localStorage.setItem('horosa.pdsphere.tlZoom','40');localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refUrl}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.navigate(`${localUrl}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.pd-calc-btn')&&document.querySelector('.pd-calc-btn').innerText.includes('已同步')`,{timeout:120000});
 await local.waitFor(`!!(${localState})?.timeline?.length`,{timeout:120000});
 for(const [years,width] of [[13,1440],[17,320],[18,390]]){
  if(width<768)await local.resize(width,900);
  await typing(ref,'.horosa-primary-direction-toolbar input.ant-input-number-input',String(years));
  await ref.waitFor(`!![...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))`);
  await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
  await ref.waitFor(`(${table}).getAppliedPdState().pdYears===${years}&&!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});
  if(width<768){
   await touch(local,`[...document.querySelectorAll('.mobile-pd-compact-ribbon button')].find(e=>e.innerText.includes('参数'))`);
   await local.waitFor(`!!document.querySelector('[role="dialog"][aria-label="主限法运算参数配置"]')`);
   await typing(local,'[aria-label="手机主限年数"]',String(years));
   await touch(local,`[...document.querySelectorAll('[role="dialog"][aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('确定并计算'))`);
  }else{
   await typing(local,'.horosa-pd-toolbar .pd-number-input',String(years));
   await local.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
  }
  try {
   await local.waitFor(`(${localState})?.applied?.options?.pdYears===${years}&&!!(${localState})?.timeline?.length`,{timeout:45000,label:'local applied year and timeline'});
  } catch(error) {
   const diagnostic=await local.evaluate(`(()=>{const e=document.querySelector('.horosa-pd-workspace'),k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));let hooks=[];for(let f=e?.[k];f;f=f.return){let hits=[];for(let h=f.memoizedState;h;h=h.next){const x=h.memoizedState;if(Array.isArray(x)&&x[0]?.promittorId)hits.push({rows:x.length});if(x?.key&&Array.isArray(x.rows))hits.push({timeline:x.rows.length,error:x.error})}if(hits.length)hooks.push({name:f.type?.name,hits})}return {button:document.querySelector('.pd-calc-btn')?.innerText,axis:document.querySelector('[aria-label="主限年龄轴真实计算上限"]')?.getAttribute("data-value"),alerts:[...document.querySelectorAll('[role="alert"]')].map(x=>x.innerText),events:document.querySelectorAll('[data-event-lane]').length,applied:JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'null')?.applied?.options?.pdYears,hooks}})()`);
   const nativeRequests=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&e.params.request.url.includes('/predict/native')).length;
   console.error(JSON.stringify({years,diagnostic,nativeRequests}));throw error;
  }
  const expected=await ref.evaluate(`(()=>{const t=(${table});return t.convertToDataSource(t.props.value.predictives.primaryDirection).ds.map(r=>[r.Degree,r.Promittor,r.Significator,r.Cat,String(r.Date).replaceAll('/','-')])})()`);
  const observed=await local.evaluate(`(()=>{const s=(${localState});return {rows:s.rows,timeline:s.timeline,applied:s.applied,axis:document.querySelector('[aria-label="主限年龄轴真实计算上限"]')?.getAttribute("data-value"),width:document.documentElement.scrollWidth,viewport:innerWidth}})()`);
  const difference=cmp(expected,observed.rows.map(simplify));
  report.checks.push({years,width,tableRows:expected.length,timelineRows:observed.timeline.length,tableApplied:observed.applied.options.pdYears,axis:observed.axis,difference,pageWidth:observed.width});
  if(difference||observed.axis!=='200'||observed.width>observed.viewport+1)throw Error('Table, year axis or viewport differs');
  if(width<768)await local.screenshot(`${out}/mobile-${width}.png`);
 }
 // Compare the separate saved 200-year timeline with the reference sphere.
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirsphere"] [role="tab"]').click();true`);
 await ref.waitFor(`!!((${sphere})?.engine?.res?.rows&&(${sphere}).state.loading===false)`,{timeout:180000});
 const expectedSky=await ref.evaluate(`(()=>{const s=(${sphere});return {axis:s.getAxisYears(),rows:s.engine.res.rows.map(r=>[r.arc,r.prom,r.sig,r.category||r.cat||'Z',String(r.date).replaceAll('/','-')])}})()`);
 const actual=await local.evaluate(`(${localState})`);
 const timelineDifference=cmp(expectedSky.rows,actual.timeline.map(simplify));
 report.checks.push({referenceAxis:expectedSky.axis,referenceTimelineRows:expectedSky.rows.length,localTimelineRows:actual.timeline.length,timelineDifference});
 if(expectedSky.axis!==200||timelineDifference)throw Error('Timeline differs');
 // Select an event that is absent from the short table, even if it has a
 // colliding response-local sequence number.
 const tableKeys=new Set(actual.rows.map(r=>simplify(r).join('|')));
 const candidates=actual.timeline.filter(r=>!tableKeys.has(simplify(r).join('|')));
 if(!candidates.length)throw Error('No timeline-only event');
 await local.resize(1440,900);
 await local.evaluate(`([...document.querySelectorAll('[aria-label="主限G4双泳道生命时间轴"] button')].find(e=>e.innerText==='适配')).click();true`);
 await pause(300);
 const picked=await local.evaluate(`(()=>{const ids=${JSON.stringify(candidates.map(r=>r.seq))},host=document.querySelector('[aria-label="主限时间轴横向滚动视口"]');host.scrollIntoView({block:'center'});for(const id of ids){const e=host.querySelector('[data-event-lane][data-seq="'+id+'"]'),shape=e?.querySelector('rect,circle');if(!shape)continue;host.scrollLeft=Number(shape.getAttribute('x')||shape.getAttribute('cx')||0)-host.clientWidth/2;const h=host.getBoundingClientRect(),r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(x>h.left+1&&x<h.right-1&&y>h.top&&y<h.bottom&&document.elementFromPoint(x,y)?.closest('[data-event-lane]')===e)return id}return null})()`);
 const unique=candidates.find(r=>r.seq===picked);
 if(!unique)throw Error('No unobstructed timeline-only event');
 const point=await local.evaluate(`(()=>{const e=document.querySelector('[data-event-lane][data-seq="${unique.seq}"]'),r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
 await local.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
 await local.waitFor(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.promittorId===${JSON.stringify(unique.promittorId)}`);
 const selection=await local.evaluate(`({selectedRows:document.querySelectorAll('.horosa-pd-pixel-table tbody tr[aria-selected="true"]').length,event:JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')})`);
 report.checks.push({timelineOnly:unique.seq,selectedTableRows:selection.selectedRows,selectedEvent:selection.event.promittorId});
 if(selection.selectedRows!==0||selection.event.significatorId!==unique.significatorId||selection.event.date!==unique.date)throw Error('Wrong timeline selection');
 await local.screenshot(`${out}/selected-desktop.png`);
}catch(error){report.errors.push(String(error));throw error}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));await ref.close();await local.close()}
