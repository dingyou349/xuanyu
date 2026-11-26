// Compare every releaser and every method/year/span combination in the two actual 3.13 UIs.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const exhaustive=process.env.HOROSA_DISTRIBUTIONS_ALL_COMBINATIONS==='1';
const layoutVariants=process.env.HOROSA_DISTRIBUTIONS_LAYOUT_VARIANTS==='1';
const first=Number(process.env.HOROSA_DISTRIBUTIONS_RELEASE_START||0),end=Number(process.env.HOROSA_DISTRIBUTIONS_RELEASE_END||19);
if(!Number.isInteger(first)||!Number.isInteger(end)||first<0||end>19||first>=end)throw Error('Invalid releaser range');
const out=layoutVariants?'.artifacts/direction-distributions-v313-variant-layout':exhaustive?`.artifacts/direction-distributions-v313-all-options-${first}-${end}`:'.artifacts/direction-distributions-v313-options';await mkdir(out,{recursive:true});
const web=process.env.HOROSA_DISTRIBUTIONS_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report=[];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-distributions"]')`;
const instance=`(()=>{const e=${panel}?.querySelector('.horosa-balbillus-shell');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.requestKeyOf&&s.settings)return s}return null})()`;
const profile={id:'distributions-options-v313',name:'界推运选项对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const settings=[
 {key:'distReleaser',name:'界推运发放点'}, {key:'distMethod',name:'界推运时间算法'},
 {key:'distYear',name:'界推运年长'}, {key:'distYears',name:'界推运年限'},
];
const trace=`(()=>{const f=window.fetch.bind(window);window.__distRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='term_distributions'?{body:b,done:false}:null;if(e)window.__distRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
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
  ref.waitFor(`(()=>{const s=${instance},o=${match};return s&&!s.state.loading&&s.state.requestKey===s.requestKeyOf()&&Object.entries(o).every(([k,v])=>s.shownResult()?.distSettings?.[k]===v)})()`,{timeout:120000}),
  local.waitFor(`(()=>{const r=window.__distRequests.at(-1),s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.distributions')||'null'),o=${match};return r?.done&&r.status===200&&Object.entries(o).every(([k,v])=>r.result?.Result?.distSettings?.[k]===v)&&s?.content&&!s.invalidated&&document.querySelectorAll('.direction-distributions table').length===2})()`,{timeout:120000})
 ]);await pause(80);
}
// Compare semantic names while allowing the desktop glyph and mobile text presentations.
const names={日:'太阳',月:'月亮',水:'水星',金:'金星',火:'火星',木:'木星',土:'土星',天:'天王星',海:'海王星',冥:'冥王星',北交:'北交点',牡羊:'白羊',室女:'处女',宝瓶:'水瓶'};
const rowExpr=(root,isRef)=>`(()=>{const names=${JSON.stringify(names)};return [...${root}.querySelectorAll('table')].map(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.children].map(c=>{const e=c.cloneNode(true);if(${isRef})e.querySelectorAll('[title]').forEach(x=>x.replaceWith(document.createTextNode(names[x.title]||x.title)));else{e.querySelectorAll('.direction-distributions-mobile-name').forEach(x=>x.remove());e.querySelectorAll('.direction-distributions-glyph').forEach(x=>x.replaceWith(document.createTextNode(x.dataset.fullName||x.title)));}return e.textContent.replace(/[\\s、☉☽☿♀♂♃♄♅♆♇♈♉♊♋♌♍♎♏♐♑♒♓\\uFE0F]/gu,'')})))})()`;
async function capture(expected){
 await settled(expected);
 const [a,b,ra,rb]=await Promise.all([
  ref.evaluate(`${instance}.shownResult()`),local.evaluate(`window.__distRequests.at(-1).result.Result`),
  ref.evaluate(rowExpr(panel,true)),local.evaluate(rowExpr(`document.querySelector('.direction-distributions')`,false)),
 ]);
 const backend=compare(a,b),ui=compare(ra,rb);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__distSnapshot={module:'distributions',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__distSnapshot}));true`)));
 await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__distSnapshot?.snapshotText`,{timeout:120000})));
 const [sa,sb]=await Promise.all([ref.evaluate(`window.__distSnapshot.snapshotText`),local.evaluate(`window.__distSnapshot.snapshotText`)]);
 const item={settings:expected,rows:ra.map(t=>t.length),backend,ui,snapshotEqual:sa===sb,snapshotLengths:[sa.length,sb.length]};report.push(item);console.log(JSON.stringify(item));
 if(backend.count||ui.count||sa!==sb){await writeFile(`${out}/failure.json`,JSON.stringify({item,referenceRows:ra,localRows:rb,referenceSnapshot:sa,localSnapshot:sb},null,2));throw Error(`Mismatch for ${JSON.stringify(expected)}`)}
 if(layoutVariants){
  item.layout={};
  const measure=root=>`(()=>[...${root}.querySelectorAll('table')].map(t=>{const q=t.getBoundingClientRect();return{rows:[...t.querySelectorAll('tbody tr')].map(e=>e.getBoundingClientRect().height),cells:[...t.querySelector('tbody tr').children].map(e=>e.getBoundingClientRect().x-q.x)}}))()`;
  for(const width of [1024,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(60);
   const [x,y]=await Promise.all([ref.evaluate(measure(panel)),local.evaluate(measure(`document.querySelector('.direction-distributions')`))]);
   const bad=x.length!==y.length||x.some((t,i)=>t.rows.length!==y[i].rows.length||t.rows.some((n,j)=>Math.abs(n-y[i].rows[j])>.25)||t.cells.some((n,j)=>Math.abs(n-y[i].cells[j])>25));
   item.layout[width]={reference:x,local:y,pass:!bad};
   if(bad){await writeFile(`${out}/failure.json`,JSON.stringify(item,null,2));throw Error(`Layout mismatch at ${width}: ${JSON.stringify(expected)}`)}
  }
 }
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:`Date.now=()=>1793404800000;${trace}`})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="distributions"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="distributions"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='界推运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.dist?.length`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-distributions tbody tr')`,{timeout:120000})]);
 for(const [i,s] of settings.entries())s.options=await local.evaluate(`[...document.querySelectorAll('.direction-distributions select')[${i}].options].map(o=>({value:${i}===3?Number(o.value):o.value,label:o.textContent}))`);
 if(settings.map(s=>s.options.length).join(',')!=='19,3,3,5')throw Error('Unexpected option inventory');
 let current={distReleaser:'Asc',distMethod:'classical',distYear:'tropical',distYears:100};
 async function set(i,choice){if(current[settings[i].key]===choice.value)return;await select(i,choice.value,choice.label);current={...current,[settings[i].key]:choice.value};await settled(current);}
 await settled(current);
 if(layoutVariants){
  await set(3,settings[3].options.at(-1));
  for(const release of settings[0].options)for(const method of settings[1].options){await set(0,release);await set(1,method);await capture({...current});}
 }else if(exhaustive){
  for(const release of settings[0].options.slice(first,end))for(const method of settings[1].options)for(const year of settings[2].options)for(const span of settings[3].options){await set(0,release);await set(1,method);await set(2,year);await set(3,span);await capture({...current});}
 }else{
  for(const release of settings[0].options){await set(0,release);await capture({...current});}
  await set(0,settings[0].options[0]);
  for(const method of settings[1].options)for(const year of settings[2].options)for(const span of settings[3].options){await set(1,method);await set(2,year);await set(3,span);await capture({...current});}
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
