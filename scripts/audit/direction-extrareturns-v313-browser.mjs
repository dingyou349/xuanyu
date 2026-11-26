// Compare the installed 3.13 page with the current native service and web UI.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const output='.artifacts/direction-extrareturns-v313';
const origin=process.env.HOROSA_EXTRA_RETURNS_WEB||'http://127.0.0.1:5209';
const referenceOrigin=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
await mkdir(output,{recursive:true});
const ref=await new BrowserSession().open({width:1280,height:900});
const local=await new BrowserSession().open({width:1280,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-extrareturns"]')`;
const lp=`document.querySelector('.extra-returns-panel')`;
const profile={id:'extrareturns-audit',name:'多重回归对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const report={states:[],mobile:[]};
const snapshotKey='horosa.ai.snapshot.module.v1.extrareturns';
const tokens=text=>text.match(/第\s+\d+\s+回|第\s+\d+\s+过(?:（逆）)?|\d{4}-\d{2}-\d{2}|\d{2}:\d{2}:\d{2}|范围内未找到（星历范围外）/g)||[];
async function compare(stage,count){
 await Promise.all([
  ref.waitFor(`(()=>{const p=${rp};return p&&!p.querySelector('.ant-spin-spinning')&&(p.innerText.match(/第\\s+\\d+\\s+回/g)||[]).length===${count}&&p.innerText.includes('swisseph 精算到秒')})()`,{timeout:120000,label:`reference ${stage}`}),
  local.waitFor(`(()=>{const p=${lp};return p?.querySelectorAll('.extra-returns-item').length===${count}&&!!p.querySelector('.extra-returns-foot')})()`,{timeout:120000,label:`native ${stage}`}),
 ]);
 const [a,b]=await Promise.all([ref.evaluate(`${rp}.innerText`),local.evaluate(`${lp}.innerText`)]);
 const referenceTokens=tokens(a),localTokens=tokens(b);
 report.states.push({stage,reference:a,local:b});
 console.log(JSON.stringify({stage,referenceTokens,localTokens}));
 if(!referenceTokens.length||JSON.stringify(referenceTokens)!==JSON.stringify(localTokens))throw Error(`${stage}: reference/native dates or times differ`);
}
async function refSelect(index,label){
 await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await pause(250);
 if(label==='前 12 回')await ref.evaluate(`(()=>{const h=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .rc-virtual-list-holder');if(h){h.scrollTop=h.scrollHeight;h.dispatchEvent(new Event('scroll',{bubbles:true}))}return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 await pause(250);
}
async function localSelect(label,value){
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label=${JSON.stringify(label)}]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await pause(250);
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
 await ref.waitFor(`!!document.querySelector('[data-node-key="extrareturns"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="extrareturns"] [role="tab"]').click();true`);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate(`${origin}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')).click();true`);
 await Promise.all([
  ref.waitFor(`${rp}?.innerText.includes('本命黄经')&&${rp}?.innerText.includes('swisseph 精算到秒')`,{timeout:120000,label:'reference returns'}),
  local.waitFor(`!!${lp}?.querySelector('.extra-returns-foot')`,{timeout:120000,label:'native returns'}),
 ]);
 await pause(500);
 await compare('Saturn-5',5);
 await Promise.all([ref.screenshot(output+'/reference.png'),local.screenshot(output+'/desktop.png')]);
 await Promise.all([
  ref.waitFor(`JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})||'{}').content?.includes('月交返照')`,{timeout:120000}),
  local.waitFor(`(()=>{const r=JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})||'{}');return r.content?.includes('月交返照')&&!r.invalidated&&!!r.meta?.sourceSignature})()`,{timeout:120000}),
 ]);
 const snapshots=await Promise.all([ref.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})).content`),local.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})).content`)]);
 const lines=s=>s.split('\n').filter(line=>/^(土星返照|木星返照|月交返照)/.test(line));
 report.snapshot={reference:lines(snapshots[0]),local:lines(snapshots[1])};
 if(report.snapshot.reference.length!==3||JSON.stringify(report.snapshot.reference)!==JSON.stringify(report.snapshot.local))throw Error('three-body snapshots differ');
 await refSelect(0,'月交返照（≈18.6 年）');await localSelect('多重回归星体','Node');await compare('Node-5',5);
 await refSelect(1,'前 1 回');await localSelect('多重回归返回次数','1');await compare('Node-1',1);
 await refSelect(0,'太阳返照（≈1 年）');await localSelect('多重回归星体','Sun');await compare('Sun-1',1);
 await refSelect(1,'前 12 回');await localSelect('多重回归返回次数','12');await compare('Sun-12',12);
 await refSelect(0,'水星返照（≈1 年）');await localSelect('多重回归星体','Mercury');await compare('Mercury-12',12);
 for(const width of [320,390]){
  await local.resize(width,844);await pause(300);
  const measure=await local.evaluate(`(()=>{const p=${lp};return {width:innerWidth,document:document.documentElement.scrollWidth,selects:[...p.querySelectorAll('select')].map(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})),rows:[...p.querySelectorAll('.extra-returns-item')].map(e=>({width:e.clientWidth,scroll:e.scrollWidth})),indexes:[...p.querySelectorAll('.extra-returns-index')].map(e=>({width:e.clientWidth,scroll:e.scrollWidth})),passes:[...p.querySelectorAll('.extra-returns-pass>span:first-child')].map(e=>({width:e.clientWidth,scroll:e.scrollWidth}))}})()`);
  report.mobile.push(measure);console.log(JSON.stringify(measure));
  if(measure.document>width||measure.selects.some(c=>c.width<44||c.height<44)||measure.rows.some(r=>r.scroll>r.width)||measure.indexes.some(r=>r.scroll>r.width)||measure.passes.some(r=>r.scroll>r.width))throw Error(`${width}px mobile overflow or small controls`);
  await local.screenshot(`${output}/mobile-${width}.png`);
  await local.evaluate(`(()=>{const e=[...${lp}.querySelectorAll('.extra-returns-pass')].find(e=>e.innerText.includes('（逆）'));e?.scrollIntoView({block:'center'});return true})()`);
  await pause(200);await local.screenshot(`${output}/mobile-${width}-passes.png`);
 }
 await local.resize(1280,900);
 await local.waitFor(`(()=>{const r=JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})||'{}');return r.content?.includes('月交返照')&&!r.invalidated&&!!r.meta?.sourceSignature})()`,{timeout:120000});
 const latestSnapshot=await local.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(snapshotKey)})).content`);
 await local.evaluate(`document.querySelector('[aria-label="AI 解读"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="选择挂载技法下拉列表"]')`,{timeout:90000});
 await local.evaluate(`document.querySelector('[aria-label="选择挂载技法下拉列表"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-多重回归'))).click();true`);
 await pause(300);
 report.ai=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('[role=option]')].find(e=>e.textContent.includes('星运-多重回归'));return {option:e?.innerText,preview:document.querySelector('pre.ai-context-preview-pre')?.textContent}})()`);
 if(!report.ai.option?.includes('已就绪')||!report.ai.preview?.includes(latestSnapshot.trim()))throw Error('AI did not mount the current snapshot');
}catch(error){report.failure=String(error);report.diagnostics=await Promise.all([ref.evaluate(`({url:location.href,body:document.body?.innerText?.slice(0,1000)})`).catch(()=>null),local.evaluate(`({url:location.href,body:document.body?.innerText?.slice(0,1000)})`).catch(()=>null)]);console.error(report.failure);throw error;}
finally{await writeFile(output+'/report.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
