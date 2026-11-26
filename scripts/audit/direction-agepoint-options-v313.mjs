// Compare all 32 age-point settings using the actual installed and local pages.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-agepoint-v313-options';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_AGEPOINT_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report=[];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-agepoint"]')`;
const instance=`(()=>{const e=${panel}?.querySelector('.horosa-balbillus-shell');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.requestKeyOf&&s.settings)return s}return null})()`;
const profile={id:'agepoint-options-v313',name:'年龄点选项对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const settings=[
 {key:'apMethod',name:'年龄推进点推进方式',options:[['koch','Koch 宫（每宫 6 年，宫内匀速）'],['equal5','等速（自上升每年 5°）']]},
 {key:'apEvents',name:'年龄推进点事件',options:[['full','全部点 × 五种相位'],['conj','只报合七星']]},
 {key:'apYear',name:'年龄推进点年长',options:[['tropical','回归年（365.2422 日）'],['sidereal','恒星年（365.2564 日）']]},
 {key:'apMaxAge',name:'年龄推进点年限',options:[[72,'72 岁'],[100,'100 岁'],[120,'120 岁'],[144,'144 岁']]},
];
const trace=`(()=>{const f=window.fetch.bind(window);window.__ageRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='agepoint'?{body:b,done:false}:null;if(e)window.__ageRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
async function select(index,value,label){
 await ref.evaluate(`([...${panel}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label=${JSON.stringify(settings[index].name)}]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
function compare(a,b){
 let count=0,max=0,examples=[];
 function walk(x,y,path){
  if(x===y)return;
  if(typeof x==='number'&&typeof y==='number'&&Number.isFinite(x)&&Number.isFinite(y)){const d=Math.abs(x-y);max=Math.max(max,d);if(d<=1e-8)return;}
  if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(x[k],y[k],`${path}/${k}`);return;}
  count++;if(examples.length<8)examples.push({path,expected:x,actual:y});
 }
 walk(a,b,'');return {count,max,examples};
}
async function settled(expected){
 const match=JSON.stringify(expected);
 await Promise.all([
  ref.waitFor(`(()=>{const s=${instance},o=${match};return s&&!s.state.loading&&s.state.requestKey===s.requestKeyOf()&&Object.entries(o).every(([k,v])=>s.shownResult()?.agepoint?.settings?.[k]===v)})()`,{timeout:120000}),
  local.waitFor(`(()=>{const r=window.__ageRequests.at(-1),s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.agepoint')||'null'),o=${match};return r?.done&&r.status===200&&Object.entries(o).every(([k,v])=>r.result?.Result?.settings?.[k]===v)&&s?.content&&!s.invalidated&&document.querySelectorAll('.direction-agepoint tbody tr').length===o.apMaxAge+1})()`,{timeout:120000})
 ]);await pause(100);
}
async function capture(expected){
 const opts=JSON.stringify(expected);await settled(expected);
 const [a,b,ra,rb]=await Promise.all([
  ref.evaluate(`${instance}.shownResult().agepoint`),local.evaluate(`window.__ageRequests.at(-1).result.Result`),
  ref.evaluate(`[...${panel}.querySelectorAll('tbody tr')].map(r=>[...r.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\\s+/g,'')))`),
  local.evaluate(`[...document.querySelectorAll('.direction-agepoint tbody tr')].map(r=>[...r.querySelectorAll('th,td')].map(c=>c.innerText.replace(/\\s+/g,'')))`),
 ]);
 const backend=compare(a,b),firstRow=ra.findIndex((row,i)=>JSON.stringify(row)!==JSON.stringify(rb[i]));
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__ageSnapshot={module:'agepoint',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__ageSnapshot}));true`)));
 await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__ageSnapshot?.snapshotText`,{timeout:120000})));
 const [sa,sb]=await Promise.all([ref.evaluate(`window.__ageSnapshot.snapshotText`),local.evaluate(`window.__ageSnapshot.snapshotText`)]);
 const item={settings:expected,rows:[ra.length,rb.length],firstRowDifference:firstRow,backend,snapshotEqual:sa===sb,snapshotLengths:[sa.length,sb.length]};report.push(item);console.log(JSON.stringify(item));
 if(backend.count||ra.length!==rb.length||firstRow!==-1||sa!==sb){await writeFile(`${out}/failure.json`,JSON.stringify({settings:expected,backend,referenceRow:ra[firstRow],localRow:rb[firstRow],referenceSnapshot:sa,localSnapshot:sb},null,2));throw Error(`Mismatch for ${opts}`)}
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:`Date.now=()=>1793404800000;${trace}`})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`} );
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="agepoint"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="agepoint"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='年龄推进点')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.agepoint?.points?.length`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-agepoint tbody tr')`,{timeout:120000})]);
 let current={apMethod:'koch',apEvents:'full',apYear:'tropical',apMaxAge:72};
 await settled(current);
 for(const [method,methodLabel] of settings[0].options)for(const [events,eventsLabel] of settings[1].options)for(const [year,yearLabel] of settings[2].options)for(const [span,spanLabel] of settings[3].options){
  const next={apMethod:method,apEvents:events,apYear:year,apMaxAge:span},choices=[[method,methodLabel],[events,eventsLabel],[year,yearLabel],[span,spanLabel]];
  for(let i=0;i<settings.length;i++)if(current[settings[i].key]!==next[settings[i].key]){await select(i,...choices[i]);current={...current,[settings[i].key]:next[settings[i].key]};await settled(current);}
  await capture(next);
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
