// Compare actual selection changes, full returned data and rendered rows with 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const first=Number(process.env.HOROSA_RETURNS_BODY_START||0),end=Number(process.env.HOROSA_RETURNS_BODY_END||11);
if(!Number.isInteger(first)||!Number.isInteger(end)||first<0||end>11||first>=end)throw Error('Invalid body range');
const output=`.artifacts/direction-extrareturns-v313-options-${first}-${end}`;await mkdir(output,{recursive:true});
const origin=process.env.HOROSA_EXTRA_RETURNS_WEB||'http://127.0.0.1:5224',referenceOrigin=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1280,height:900}),local=await new BrowserSession().open({width:1280,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-extrareturns"]')`,lp=`document.querySelector('.extra-returns-panel')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownData&&s.changeBody&&s.changeCount)return s}return null})()`;
const profile={id:'extrareturns-options-v313',name:'多重回归选项对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const trace=`(()=>{const f=window.fetch.bind(window);window.__returnsRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='planetreturn'?{body:b,done:false}:null;if(e)window.__returnsRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
const tokens=text=>text.match(/第\s+\d+\s+回|（共\s+\d+\s+过\s+·\s+首过）|第\s+\d+\s+过(?:（逆）)?|\d{4}-\d{2}-\d{2}|\d{2}:\d{2}:\d{2}|范围内未找到（星历范围外）|本命黄经\s+[\d.]+°（[^）]+）/g)||[];
function compare(a,b){let count=0,max=0,examples=[];function walk(x,y,path){if(x===y)return;if(typeof x==='number'&&typeof y==='number'&&Number.isFinite(x)&&Number.isFinite(y)){const d=Math.abs(x-y);max=Math.max(max,d);if(d<=1e-8)return;}if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(x[k],y[k],`${path}/${k}`);return;}count++;if(examples.length<10)examples.push({path,expected:x,actual:y});}walk(a,b,'');return {count,max,examples};}
async function refSelect(index,label){
 await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);await pause(80);
 for(let step=0;step<16;step++){
  const found=await ref.evaluate(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
  if(found){await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);return;}
  await ref.evaluate(`(()=>{const h=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .rc-virtual-list-holder');if(h){h.scrollTop=${step}*100;h.dispatchEvent(new Event('scroll',{bubbles:true}))}return true})()`);await pause(90);
 }
 throw Error(`Reference option unavailable: ${label}`);
}
async function localSelect(index,value){await local.evaluate(`(()=>{const e=${lp}.querySelectorAll('select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);}
const report=[];
try{
 const build=await(await fetch(`${referenceOrigin}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});${trace}}`});
 await ref.navigate(`${referenceOrigin}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="extrareturns"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="extrareturns"] [role=tab]').click();true`);
 await local.navigate(`${origin}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownData()?.returns?.length`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('.extra-returns-item')`,{timeout:120000})]);
 const options=await local.evaluate(`[...${lp}.querySelectorAll('select')].map(s=>[...s.options].map(o=>({value:o.value,label:o.textContent})))`);
 if(options.map(o=>o.length).join(',')!=='11,9')throw Error('Unexpected option inventory');
 let body='Saturn',count='5';
 for(const selectedBody of options[0].slice(first,end))for(const selectedCount of options[1]){
  const start=await local.evaluate(`window.__returnsRequests.length`);
  if(body!==selectedBody.value){await refSelect(0,selectedBody.label);await localSelect(0,selectedBody.value);body=selectedBody.value;}
  if(count!==selectedCount.value){await refSelect(1,selectedCount.label);await localSelect(1,selectedCount.value);count=selectedCount.value;}
  const n=Number(count),expected=JSON.stringify(body);
  await Promise.all([
   ref.waitFor(`(()=>{const s=${instance},r=s?.shownData();return s?.state.body===${expected}&&s.state.count===${n}&&!s.state.loading&&r?.body===${expected}&&r.returns?.length===${n}})()`,{timeout:180000}),
   local.waitFor(`(()=>{const r=window.__returnsRequests.slice(${start}).findLast(x=>x.body.params.body===${expected}&&Number(x.body.params.count)===${n});return r?.done&&r.status===200&&r.result?.Result?.body===${expected}&&r.result.Result.returns?.length===${n}&&${lp}.querySelectorAll('.extra-returns-item').length===${n}})()`,{timeout:180000})
  ]);
  const [a,b,rt,lt]=await Promise.all([ref.evaluate(`${instance}.shownData()`),local.evaluate(`window.__returnsRequests.slice(${start}).findLast(x=>x.body.params.body===${expected}&&Number(x.body.params.count)===${n}).result.Result`),ref.evaluate(`${rp}.innerText`),local.evaluate(`${lp}.innerText`)]);
  const backend=compare(a,b),ra=tokens(rt),rb=tokens(lt),ui=compare(ra,rb),item={body,count:n,backend,ui,tokenCounts:[ra.length,rb.length]};report.push(item);console.log(JSON.stringify(item));
  if(backend.count||ui.count||ra.length<n+1||!ra.some(s=>s.startsWith('本命黄经'))){await writeFile(`${output}/failure.json`,JSON.stringify({item,reference:a,local:b,referenceTokens:ra,localTokens:rb},null,2));throw Error(`Mismatch: ${body} ${count}`)}
 }
}finally{await writeFile(`${output}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
