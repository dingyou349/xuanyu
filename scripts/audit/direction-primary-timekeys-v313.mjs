// Compare real 3.13 reference and local UI with the same natal data.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-primary-timekeys-v313';await mkdir(out,{recursive:true});
const localOrigin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5212';
const referenceOrigin=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1440,height:900});
const local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'pd-timekeys-audit',name:'主限对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={states:[],mobile:[]};
const localTab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const rows=source=>`(()=>[...document.querySelectorAll(${JSON.stringify(source?'.horosa-primary-direction-table tbody tr[data-row-key]':'.horosa-pd-pixel-table tbody tr')})].filter(r=>r.cells.length>5).map(r=>r.cells[5].innerText.trim()))()`;
const refToolbar=`document.querySelector('.horosa-primary-direction-toolbar')`;
const refExt=`[...${refToolbar}.querySelectorAll('button')].find(e=>e.innerText.trim().startsWith('扩展'))`;
const localExt=`[...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim().startsWith('扩展'))`;
const refRecalc=`[...${refToolbar}.querySelectorAll('button')].find(e=>e.innerText.includes('重新计算'))`;
const localRecalc=`[...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))`;
try{
 const build=await (await fetch(referenceOrigin+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version '+build.commit);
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
 report.referenceSelects=await ref.evaluate(`[...${refToolbar}.querySelectorAll('.ant-select')].map(x=>x.innerText)`);
 await ref.evaluate(`(()=>{const e=[...${refToolbar}.querySelectorAll('.ant-select')].find(e=>e.innerText.trim()==='Ptolemy');if(!e)throw Error('参考端未找到度数Key');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='真太阳弧')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='真太阳弧')).click();true`);
 await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar select')].find(e=>[...e.options].some(o=>o.value==='TrueSolarArc'));if(!e)throw Error('本端未找到度数Key');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'TrueSolarArc');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await ref.evaluate(`${refRecalc}.click();true`);
 await local.evaluate(`${localRecalc}.click();true`);
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_direction'&&c.params?.pdTimeKey==='TrueSolarArc')&&JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options?.pdTimeKey==='TrueSolarArc'`,{timeout:120000});
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});
 const compare=async(stage)=>{
  await pause(500);const [a,b]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);
  report.states.push({stage,reference:a,local:b});console.log(JSON.stringify({stage,reference:a.length,local:b.length}));
  if(!a.length||JSON.stringify(a)!==JSON.stringify(b))throw Error(stage+' dates differ');
 };
 await compare('forward-sun');
 await ref.evaluate(`${refExt}.click();true`);
 await ref.waitFor(`!!document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-popover-inner')`);
 report.referenceSwitch=await ref.evaluate(`(()=>{const p=document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-popover-inner');const x=[...p.querySelectorAll('*')].find(e=>e.children.length===0&&e.textContent.trim()==='逆向弧用出生前太阳');return x?.parentElement?.outerHTML})()`);
 await ref.evaluate(`(()=>{const p=document.querySelector('.ant-popover:not(.ant-popover-hidden) .ant-popover-inner');const x=[...p.querySelectorAll('*')].find(e=>e.children.length===0&&e.textContent.trim()==='逆向弧用出生前太阳');if(!x)throw Error('参考端缺少开关');let a=x.parentElement;while(a&&!a.querySelector('button[role="switch"],input[type="checkbox"]'))a=a.parentElement;const sw=a?.querySelector('button[role="switch"],input[type="checkbox"]');if(!sw||sw.disabled)throw Error('参考端开关不可用');sw.click();return true})()`);
 await ref.evaluate(`${refExt}.click();true`);
 await ref.evaluate(`${refRecalc}.click();true`);
 await local.evaluate(`${localExt}.click();true`);
 await local.waitFor(`!!document.querySelector('.pd-extension-dialog input[type="checkbox"]')`);
 await local.evaluate(`(()=>{const label=[...document.querySelectorAll('.pd-extension-dialog label')].find(e=>e.textContent.includes('逆向弧用出生前太阳'));const e=label?.querySelector('input');if(!e||e.disabled)throw Error('本端开关不可用');e.click();return true})()`);
 await local.evaluate(`document.querySelector('.pd-extension-dialog .pd-calc-btn').click();true`);
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_direction'&&c.params?.pdSolarArcRegressive===1)&&JSON.parse(sessionStorage.getItem('horosa.primary.settings.session.v1')||'{}').options?.pdSolarArcRegressive===1`,{timeout:120000});
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});
 await compare('backward-sun');
 if(JSON.stringify(report.states[0].local)===JSON.stringify(report.states[1].local))throw Error('switch did not change displayed dates');
 await local.screenshot(out+'/desktop-table.png');
 await local.evaluate(localTab('主限法盘'));
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='primary_directed_chart'&&c.params?.pdSolarArcRegressive===1)&&document.querySelector('[aria-label="主限法盘"]')?.innerText.includes('逆向弧用出生前太阳（随主限法表「扩展」）：开')`,{timeout:120000});
 // 3.13's date-chart snapshot omits this table-only option; the request and
 // visible status above verify the setting, while the snapshot retains the key.
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes('度数换算：真太阳弧')`,{timeout:120000});
 await local.evaluate(localTab('主限天球'));
 await local.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&c.params?.pdSolarArcRegressive===1)`,{timeout:120000});
 for(const width of [320,390]){
  await local.resize(width,900);await pause(200);await local.evaluate(localTab('主限法'));
  await local.waitFor(`!!document.querySelector('.mobile-filter-open-btn')`);
  await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.mobile-drawer-sheet button')].find(e=>e.innerText.trim()==='扩展设置')).click();true`);
  await local.waitFor(`!![...document.querySelectorAll('.pd-extension-dialog label')].find(e=>e.innerText.includes('逆向弧用出生前太阳'))`);
  const measure=await local.evaluate(`(()=>{const p=document.querySelector('.pd-extension-dialog'),e=[...p.querySelectorAll('label')].find(e=>e.innerText.includes('逆向弧用出生前太阳'));e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,checked:e.querySelector('input').checked,disabled:e.querySelector('input').disabled,left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height}})()`);
  report.mobile.push(measure);console.log(JSON.stringify({mobile:measure}));
  if(measure.documentWidth>width||!measure.checked||measure.disabled||measure.left<0||measure.right>width||measure.top<0||measure.bottom>900||measure.height<40)throw Error('mobile switch invalid');
  await local.screenshot(`${out}/mobile-${width}.png`);
  await local.evaluate(`document.querySelector('.pd-extension-dialog .close-btn').click();true`);
 }
}catch(error){report.failure=String(error);report.diagnostics=await Promise.all([ref.evaluate(`({body:document.body?.innerText?.slice(0,3500)})`).catch(()=>null),local.evaluate(`({body:document.body?.innerText?.slice(0,3500)})`).catch(()=>null)]);throw error;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
