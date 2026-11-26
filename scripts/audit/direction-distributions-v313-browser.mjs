// Compare the installed 3.13 reference UI and this project's real Rust-backed UI.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const output='.artifacts/direction-distributions-v313';
const origin=process.env.HOROSA_DISTRIBUTIONS_WEB||'http://127.0.0.1:5210';
const referenceOrigin=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
await mkdir(output,{recursive:true});
const ref=await new BrowserSession().open({width:1280,height:900});
const local=await new BrowserSession().open({width:1280,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-distributions"]')`;
const lp=`document.querySelector('.direction-distributions')`;
const snapshotKey='horosa.ai.snapshot.module.v1.distributions';
const profile={id:'distributions-audit',name:'界推运对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const report={states:[],mobile:[],releasers:[]};
const rows=panel=>`(()=>[...${panel}.querySelectorAll('table')].map(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.querySelectorAll('td')].map(c=>c.innerText.replace(/\\s+/g,'')))))()`;

async function compare(stage,needle){
 await Promise.all([
  ref.waitFor(`(()=>{const p=${rp};return p&&!p.querySelector('.ant-spin-spinning')&&p.querySelectorAll('table').length===2&&p.innerText.includes(${JSON.stringify(needle)})})()`,{timeout:120000,label:`reference ${stage}`}),
  local.waitFor(`(()=>{const p=${lp};return p?.querySelectorAll('table').length===2&&p.querySelector('.direction-distributions-note')?.innerText.includes(${JSON.stringify(needle)})})()`,{timeout:120000,label:`native ${stage}`}),
 ]);
 await pause(300);
 const [a,b]=await Promise.all([ref.evaluate(rows(rp)),local.evaluate(rows(lp))]);
 report.states.push({stage,reference:a,local:b});
 console.log(JSON.stringify({stage,referenceCounts:a.map(x=>x.length),localCounts:b.map(x=>x.length),referenceFirst:a.map(x=>x[0]),localFirst:b.map(x=>x[0])}));
 if(a.length!==b.length||a.some((t,i)=>t.length!==b[i].length))throw Error(`${stage}: table sizes differ`);
 for(let table=0;table<a.length;table++)for(let i=0;i<a[table].length;i++){
  // The mobile UI adds Chinese names to glyphs; numeric periods and dates are identical.
  const columns=table===0?[2,3,4,5]:[1,2,3,4,5];
  for(const column of columns)if(a[table][i][column]!==b[table][i][column])throw Error(`${stage}: table ${table} row ${i} column ${column}: ${a[table][i][column]} != ${b[table][i][column]}`);
 }
 const current=await local.evaluate(`(()=>[...${lp}.querySelectorAll('table')].map(t=>[...t.querySelectorAll('tbody tr')].filter(r=>r.dataset.current==='true').map(r=>r.innerText)))()`);
 if(current.some(rows=>rows.length!==1))throw Error(`${stage}: current period is not highlighted in both tables`);
 const snapshot=await local.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})||'{}')`);
 if(snapshot.invalidated||!snapshot.meta?.sourceSignature||!snapshot.content?.includes(needle))throw Error(`${stage}: missing or stale AI snapshot`);
}
async function refSelect(index,label){
 await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await pause(250);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`,{timeout:10000,label:`reference option ${label}`});
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
}
async function localSelect(label,value){
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label=${JSON.stringify(label)}]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
try{
 const build=await (await fetch(`${referenceOrigin}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error(`Unexpected reference build ${build.commit}`);
 report.referenceBuild=build;
 await ref.navigate(`${referenceOrigin}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="distributions"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="distributions"] [role="tab"]').click();true`);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate(`${origin}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
 await compare('default','年限=100 年');
 await Promise.all([ref.screenshot(output+'/reference.png'),local.screenshot(output+'/desktop.png')]);
 const releasers=await local.evaluate(`[...document.querySelector('[aria-label="界推运发放点"]').options].map(o=>({value:o.value,label:o.textContent}))`);
 for(const option of releasers){
  await localSelect('界推运发放点',option.value);
  await local.waitFor(`(()=>{const p=${lp},r=JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})||'{}');return p?.querySelector('.direction-distributions-note')?.innerText.includes(${JSON.stringify('发放点='+option.label)})&&!r.invalidated&&r.content?.includes(${JSON.stringify('发放点='+option.label)})})()`,{timeout:45000,label:`native releaser ${option.value}`});
  report.releasers.push(option.value);
 }
 console.log(JSON.stringify({testedReleasers:report.releasers}));
 for(const [index,label,control,value] of [[0,'月亮','界推运发放点','Moon'],[1,'斜升差（逐度精确）','界推运时间算法','exact'],[2,'儒略年（365.25 日）','界推运年长','julian'],[3,'60 年','界推运年限','60']]){
  await refSelect(index,label);await localSelect(control,value);
 }
 await compare('changed','年限=60 年');
 for(const width of [320,390]){
  await local.resize(width,844);await pause(300);
  const measure=await local.evaluate(`(()=>{const p=${lp};return {width:innerWidth,document:document.documentElement.scrollWidth,selects:[...p.querySelectorAll('select')].map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),tables:[...p.querySelectorAll('.direction-distributions-table')].map(e=>({width:e.clientWidth,scroll:e.scrollWidth}))}})()`);
  report.mobile.push(measure);console.log(JSON.stringify(measure));
  if(measure.document>width||measure.selects.some(c=>c.width<44||c.height<44))throw Error(`${width}px mobile overflow or small controls`);
  await local.screenshot(`${output}/mobile-${width}.png`);
 }
 await local.resize(1280,900);
 const latestSnapshot=await local.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})).content`);
 await local.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await local.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-界推运'))).click();true`);
 await pause(300);
 report.ai=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-界推运'));return {option:e?.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent}})()`);
 if(!report.ai.option?.includes('已就绪')||!report.ai.preview?.includes(latestSnapshot.trim()))throw Error('AI did not mount the current snapshot');
}catch(error){report.failure=String(error);report.diagnostics=await Promise.all([ref.evaluate(`({url:location.href,body:document.body?.innerText?.slice(0,1800),panel:${rp}?.innerText?.slice(0,2000)})`).catch(()=>null),local.evaluate(`({url:location.href,body:document.body?.innerText?.slice(0,1800),panel:${lp}?.innerText?.slice(0,2000)})`).catch(()=>null)]);console.error(report.failure);throw error;}
finally{await writeFile(output+'/report.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
