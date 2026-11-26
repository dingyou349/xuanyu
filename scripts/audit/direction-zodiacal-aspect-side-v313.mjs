// Compare the installed 3.13 zodiacal aspect-side UI with the native app.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const side=process.argv[2];
if(!['right','left'].includes(side))throw Error('Specify right or left');
const sideValue=side==='right'?1:2,sideLabel=side==='right'?'只出右旋':'只出左旋';
const out=`.artifacts/direction-zodiacal-side-${side}-v313`;await mkdir(out,{recursive:true});
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5215';
const reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1440,height:900});
const local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'pd-side-audit',name:'黄道主限对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={mobile:[]};
const localTab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const rows=source=>`(()=>[...document.querySelectorAll(${JSON.stringify(source?'.horosa-primary-direction-table tbody tr[data-row-key]':'.horosa-pd-pixel-table tbody tr')})].filter(r=>r.cells.length>5).map(r=>[...r.cells].slice(0,6).map(c=>c.innerText.trim())))()`;
const font={A:'☉',B:'☽',C:'☿',D:'♀',E:'♂',F:'♃',G:'♄',H:'♅',I:'♆',J:'♇',K:'☊',p:'⊗','0':'ASC','1':'MC','2':'IC','3':'DSC'};
const semantic=text=>{const s=text.replace(/查看事件法盘/g,'').replace(/\s+/g,'').replace('宿命点','Vx');return ['0','1','2','3'].includes(s)?font[s]:s.replace(/^[ABCDEFGHIJKp](?=的|$)/,x=>font[x]);};
const same=(a,b)=>a.length===b.length&&a.every((r,i)=>r.every((cell,col)=>col===3||col===4?semantic(cell)===semantic(b[i][col]):cell.replace(/\s+/g,'')===b[i][col].replace(/查看事件法盘/g,'').replace(/\s+/g,'')));
try{
 const build=await (await fetch(reference+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');report.referenceBuild=build.commit;
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 02:15:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 02:15:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate(origin+'/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdCalls=[];window.fetch=function(input,init){if(String(input).includes('/api/v1/predict/native')&&init?.body){try{window.__pdCalls.push(JSON.parse(init.body))}catch{}}return f.apply(this,arguments)};return true})()`);
 await local.evaluate(localTab('主限法'));
 await local.waitFor(`!!document.querySelector('[data-event-lane] title')&&[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].some(r=>r.cells.length>5)`,{timeout:120000});
 for(const [browser,toolbar,panel] of [[ref,'.horosa-primary-direction-toolbar','.ant-popover:not(.ant-popover-hidden) .ant-popover-inner'],[local,'.horosa-pd-toolbar','.pd-extension-dialog']]){
  await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
  await browser.waitFor(`!!document.querySelector(${JSON.stringify(panel)})`);
 }
 await ref.evaluate(`document.querySelector('[data-pd-setting="pdAspectSide"] .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(sideLabel)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()===${JSON.stringify(sideLabel)})).click();true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="相位侧"]');if(!e||e.disabled)throw Error('side unavailable');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'${sideValue}');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await pause(400);await ref.screenshot(out+'/reference-options.png');await local.screenshot(out+'/local-options.png');
 report.optionBounds=await local.evaluate(`(()=>{const p=document.querySelector('.pd-extension-dialog').getBoundingClientRect(),s=document.querySelector('[aria-label="相位侧"]').getBoundingClientRect();return {panel:{top:p.top,bottom:p.bottom,left:p.left,right:p.right},select:{top:s.top,bottom:s.bottom,left:s.left,right:s.right},viewport:{width:innerWidth,height:innerHeight}}})()`);
 if(report.optionBounds.panel.bottom>900||report.optionBounds.select.right>1440)throw Error('options outside viewport');
 await local.resize(1440,400);await pause(300);
 report.shortViewport=await local.evaluate(`(()=>{const p=document.querySelector('.pd-extension-dialog').getBoundingClientRect();return {top:p.top,bottom:p.bottom,height:innerHeight}})()`);
 if(report.shortViewport.top<0||report.shortViewport.bottom>400)throw Error('options outside short viewport');
 await local.screenshot(out+'/local-short-options.png');await local.resize(1440,900);await pause(300);
 for(const [browser,toolbar] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']])await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_direction'&&c.params?.pdtype===0&&c.params?.pdProjection==='ptolemy'&&c.params?.pdAspectSide===${sideValue})&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});await pause(700);
 const [a,b,refTotal,localTotal]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false)),ref.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`),local.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`)]);
 report.first={source:a,native:b,refTotal,localTotal};
 if(!a.length||!refTotal||refTotal!==localTotal||!same(a,b))throw Error('First page differs');
 let compared=a.length;
 for(let page=2;page<=Math.ceil(Number(refTotal)/a.length);page++){
  await ref.evaluate(`document.querySelector('.ant-pagination-next button').click();true`);await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar .next-btn').click();true`);
  await ref.waitFor(`document.querySelector('.ant-pagination-item-active')?.textContent.trim()==='${page}'`);await local.waitFor(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]')?.textContent.trim()==='${page}'`);
  const [x,y]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);if(!same(x,y)){report.difference={page,source:x,native:y};throw Error(`Page ${page} differs`);}compared+=x.length;
 }
 report.comparedRows=compared;if(compared!==Number(refTotal))throw Error('pagination count mismatch');
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect')||'{}').content?.includes('相位侧：${sideLabel}')`,{timeout:120000});
 const snap=await local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`);
 if(snap.meta?.rows!==Number(refTotal))throw Error('AI snapshot count mismatch');report.snapshotRows=snap.meta.rows;
 const before=await local.evaluate(`window.__pdCalls.length`);
 await local.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button')?.click();true`);
 await local.waitFor(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1')||'null')?.pdOptions?.pdAspectSide===${sideValue}`,{timeout:120000});
 report.event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 await local.waitFor(`window.__pdCalls.slice(${before}).some(c=>c.method==='primary_directed_chart'&&c.params?.pdAspectSide===${sideValue})`,{timeout:120000});
 await local.evaluate(localTab('主限天球'));await local.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&c.params?.pdAspectSide===${sideValue})`,{timeout:120000});
 await local.resize(320,900);await local.evaluate(localTab('主限法'));
 await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="主限法运算参数配置"]')`);
 await local.evaluate(`([...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="相位侧"]')`);
 const m=await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="相位侧"]');return {value:e.value,disabled:e.disabled,width:innerWidth,documentWidth:document.documentElement.scrollWidth}})()`);
 report.mobile.push(m);if(m.value!==String(sideValue)||m.disabled||m.documentWidth>m.width)throw Error('Mobile settings mismatch');await local.screenshot(out+'/local-mobile-options.png');
 console.log(JSON.stringify({side,comparedRows:compared,snapshotRows:snap.meta.rows,mobile:m}));
}catch(e){report.failure=String(e);report.diagnostics=await Promise.all([ref.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null),local.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null)]);throw e;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
