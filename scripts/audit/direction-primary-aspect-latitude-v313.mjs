// Compare all five latitude settings in the installed 3.13 and native UIs.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-primary-aspect-latitude-v313';
await mkdir(out,{recursive:true});
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5218';
const reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1440,height:900});
const local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'pd-lat-audit',name:'主限黄纬对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={cases:[],mobile:[]};
const tab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const rows=source=>`(()=>[...document.querySelectorAll(${JSON.stringify(source?'.horosa-primary-direction-table tbody tr[data-row-key]':'.horosa-pd-pixel-table tbody tr')})].filter(r=>r.cells.length>5).map(r=>[...r.cells].slice(0,6).map(c=>(c.querySelector('.pd-source-readable')?.textContent||c.innerText).trim())))()`;
const font={A:'☉',B:'☽',C:'☿',D:'♀',E:'♂',F:'♃',G:'♄',H:'♅',I:'♆',J:'♇',K:'☊',p:'⊗','0':'ASC','1':'MC','2':'IC','3':'DSC'};
const semantic=text=>{const s=text.replace(/查看事件法盘/g,'').replace(/\s+/g,'').replace('宿命点','Vx');return ['0','1','2','3'].includes(s)?font[s]:s.replace(/^[ABCDEFGHIJKp](?=的|$)/,x=>font[x]);};
const same=(a,b)=>a.length===b.length&&a.every((r,i)=>r.every((cell,col)=>col===3||col===4?semantic(cell)===semantic(b[i][col]):cell.replace(/\s+/g,'')===b[i][col].replace(/查看事件法盘/g,'').replace(/\s+/g,'')));
const open=(toolbar)=>`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`;
const localIgnore=`[...document.querySelectorAll('.pd-point-options label')].find(e=>e.textContent.trim()==='忽略迫星黄纬')?.querySelector('input')`;
const labels=['在黄道上','合冲带黄纬','余弦递减','线性递减','按宫位'];
try {
 const build=await (await fetch(reference+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 report.referenceBuild=build.commit;
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 02:15:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 02:15:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate(origin+'/#chart/direction', 'document.body');await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdCalls=[];window.__pdResults=[];window.fetch=async function(input,init){let p;try{if(String(input).includes('/api/v1/predict/native')&&init?.body)p=JSON.parse(init.body)}catch{};if(p)window.__pdCalls.push(p);const r=await f.apply(this,arguments);if(p?.method==='primary_direction')r.clone().json().then(result=>window.__pdResults.push({params:p.params,response:result}));return r};return true})()`);
 await local.evaluate(tab('主限法'));
 await local.waitFor(`window.__pdResults.length>0&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 for(const mode of [1,2,3,4,0]) {
  await ref.evaluate(open('.horosa-primary-direction-toolbar'));await local.evaluate(open('.horosa-pd-toolbar'));
  await ref.waitFor(`!!document.querySelector('[data-pd-setting="pdPromAspectLat"]')`);await local.waitFor(`!!document.querySelector('[aria-label="相位点黄纬"]')`);
  await ref.evaluate(`document.querySelector('[data-pd-setting="pdPromAspectLat"] .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
  await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(labels[mode])})`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(labels[mode])})).click();true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="相位点黄纬"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(mode))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await pause(150);
  const disabled=await Promise.all([ref.evaluate(`document.querySelector('[data-pd-setting="pdIgnorePromLat"]').disabled`),local.evaluate(`(${localIgnore}).disabled`)]);
  if(disabled.some(x=>x!==(mode===0)))throw Error('ignore promissor latitude state differs for mode '+mode);
  if(mode===4){await ref.screenshot(out+'/reference-options.png');await local.screenshot(out+'/local-options.png');}
  await ref.evaluate(open('.horosa-primary-direction-toolbar'));await local.evaluate(open('.horosa-pd-toolbar'));
  const previous=await local.evaluate('window.__pdResults.length');
  for(const [b,toolbar] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']])
   await b.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.includes('重新计算'))).click();true`);
  await local.waitFor(`window.__pdResults.length>${previous}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});await pause(600);
  const result=await local.evaluate(`window.__pdResults[${previous}]`),nativeRows=result.response?.Result?.pd||result.response?.Result?.pdlist;
  if(result.params.pdPromAspectLat!==mode||!nativeRows?.length)throw Error('native request/result missing mode '+mode);
  const [a,b,refTotal,localTotal]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false)),ref.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`),local.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`)]);
  if(!a.length||!refTotal||refTotal!==localTotal||!same(a,b)){report.difference={mode,page:1,source:a,native:b,refTotal,localTotal};throw Error('First page differs for mode '+mode);}
  let compared=a.length;
  for(let page=2;page<=Math.ceil(Number(refTotal)/a.length);page++) {
   await ref.evaluate(`document.querySelector('.ant-pagination-next button').click();true`);await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar .next-btn').click();true`);
   await ref.waitFor(`document.querySelector('.ant-pagination-item-active')?.textContent.trim()==='${page}'`);await local.waitFor(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]')?.textContent.trim()==='${page}'`);
   const [x,y]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);
   if(!same(x,y)){report.difference={mode,page,source:x,native:y};throw Error(`Mode ${mode}, page ${page} differs`);}compared+=x.length;
  }
  if(compared!==Number(refTotal))throw Error('pagination count mismatch');
  report.cases.push({name:labels[mode],mode,params:result.params,rows:nativeRows,compared});
 }
 // Leave mode 2 applied for event, sphere, AI and small-screen checks.
 await local.evaluate(open('.horosa-pd-toolbar'));
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="相位点黄纬"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'2');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 const previous=await local.evaluate('window.__pdResults.length');
 await local.evaluate(`([...document.querySelectorAll('.pd-extension-dialog button')].find(e=>e.innerText.includes('应用并重新计算'))).click();true`);
 await local.waitFor(`window.__pdResults.length>${previous}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect')||'{}').content?.includes('相位点黄纬：余弦递减')`,{timeout:120000});
 const snap=await local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`);report.snapshotRows=snap.meta?.rows;
 const before=await local.evaluate('window.__pdCalls.length');await local.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button').click();true`);
 await local.waitFor(`window.__pdCalls.slice(${before}).some(c=>c.method==='primary_directed_chart'&&c.params?.pdPromAspectLat===2)`,{timeout:120000});
 report.event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 if(report.event?.pdOptions?.pdPromAspectLat!==2)throw Error('event options mismatch');
 await local.evaluate(tab('主限天球'));await local.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&c.params?.pdPromAspectLat===2)`,{timeout:120000});
 for(const width of [320,390]) {
  await local.resize(width,900);await local.evaluate(tab('主限法'));
  await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
  await local.evaluate(`([...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))).click();true`);
  await local.waitFor(`!!document.querySelector('[aria-label="相位点黄纬"]')`);
  await local.evaluate(`document.querySelector('[aria-label="相位点黄纬"]').scrollIntoView({block:'center',behavior:'instant'});true`);await pause(150);
  const info=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="相位点黄纬"]'),r=e.getBoundingClientRect();return {width:innerWidth,documentWidth:document.documentElement.scrollWidth,value:e.value,height:r.height}})()`);
  if(info.documentWidth>width||info.value!=='2')throw Error('mobile setting mismatch');
  report.mobile.push(info);await local.screenshot(out+`/mobile-${width}.png`);
  await local.evaluate(`document.querySelector('.pd-extension-dialog .close-btn').click();true`);
 }
 console.log(JSON.stringify({cases:report.cases.map(c=>[c.name,c.compared]),snapshotRows:report.snapshotRows,mobile:report.mobile}));
} catch(e) {
 report.failure=String(e);report.diagnostics=await Promise.all([ref.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null),local.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null)]);
 report.browserErrors=local.events.filter(e=>e.method==='Runtime.exceptionThrown'||e.method==='Log.entryAdded'||e.method==='Network.loadingFailed').slice(-20);
 throw e;
} finally {await writeFile(out+'/capture.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
