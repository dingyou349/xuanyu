// Compare actual arc-source, node and orb interactions and their full results.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-planetaryarc-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-planetaryarc"]')`;
const panel=`(()=>{const e=${refPanel}?.querySelector('input[placeholder="年"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.params&&typeof f.stateNode.requestDirection==='function')return f.stateNode;return null})()`;
async function refChoose(selector,text){
 await ref.evaluate(`(()=>{const e=${selector};if(!e)throw Error('missing reference select');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!e)throw Error('missing option '+${JSON.stringify(text)});e.click();return true})()`);
}
async function localChoose(label,value){await loc.evaluate(`(()=>{const e=document.querySelector('[aria-label="${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);}
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 const snapshotHook=`(()=>{const set=Storage.prototype.setItem;window.__planetarySnapshots=[];Storage.prototype.setItem=function(k,v){if(k==='horosa.ai.snapshot.module.v1.planetaryarc'){try{const r=JSON.parse(v);if(r?.content&&!r.invalidated)window.__planetarySnapshots.push(r.content)}catch{}}return set.apply(this,arguments)}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:snapshotHook});await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:snapshotHook});
 const profile={id:'planetary-options-v313',name:'行星弧选项对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch;window.__planetaryCalls=[];window.fetch=async function(input,init){try{if(String(input).includes('/api/v1/predict/native')){const b=JSON.parse(init?.body||'{}');if(b.method==='planetary_arc')window.__planetaryCalls.push(b.params)}}catch{}return f.apply(this,arguments)}}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'行星弧选项对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryarc"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role="tab"]').click();true`);await ref.waitFor(`!!${panel}?.state?.dirChart`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=${panel},original=p.requestDirection.bind(p);window.__planetaryCalls=[];p.requestDirection=params=>{window.__planetaryCalls.push({...params});return original(params)};return true})()`);
 await loc.navigate('http://127.0.0.1:5223/#chart/direction');await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='行星弧')).click();true`);await loc.waitFor(`!!document.querySelector('[aria-label^="行星弧双盘"] [data-chart="行星弧"][data-body="Sun"]')`,{timeout:120000});
 await Promise.all([ref.waitFor('window.__planetarySnapshots.length>0',{timeout:30000}),loc.waitFor('window.__planetarySnapshots.length>0',{timeout:30000})]);
 const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 const cases=[];
 async function capture(label,refCount,locCount,refSnapshotCount,locSnapshotCount){
  await Promise.all([ref.waitFor(`window.__planetaryCalls.length>${refCount}`,{timeout:120000}),loc.waitFor(`window.__planetaryCalls.length>${locCount}`,{timeout:120000})]);
  const [a,b]=await Promise.all([ref.evaluate('window.__planetaryCalls.at(-1)'),loc.evaluate('window.__planetaryCalls.at(-1)')]);
  const expected=await reference('/predict/planetaryarc',a);const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'planetary_arc',params:b}),signal:AbortSignal.timeout(120000)});const actual=await response.json();
  await Promise.all([ref.waitFor(`window.__planetarySnapshots.length>${refSnapshotCount}`,{timeout:30000}),loc.waitFor(`window.__planetarySnapshots.length>${locSnapshotCount}`,{timeout:30000})]);
  const [referenceSnapshot,localSnapshot]=await Promise.all([ref.evaluate('window.__planetarySnapshots.at(-1)'),loc.evaluate('window.__planetarySnapshots.at(-1)')]);
  const diff=exactDifferences(expected.data.Result??expected.data,actual.Result??actual);const item={label,referenceParams:a,localParams:b,backend:{referenceStatus:expected.status,localStatus:response.status,resultCode:actual.ResultCode,...diff},snapshot:{equal:referenceSnapshot===localSnapshot,reference:referenceSnapshot,local:localSnapshot}};cases.push(item);
  if(expected.status!==200||response.status!==200||Number(actual.ResultCode)!==0||diff.count)throw Error(`${label} mismatch ${JSON.stringify(item.backend)}`);
  if(!item.snapshot.equal){await writeFile(`${out}/snapshot-mismatch-${label}.json`,JSON.stringify(item.snapshot,null,2));throw Error(`${label} snapshot differs`);}
 }
 async function counts(){return Promise.all([ref.evaluate('window.__planetaryCalls.length'),loc.evaluate('window.__planetaryCalls.length'),ref.evaluate('window.__planetarySnapshots.length'),loc.evaluate('window.__planetarySnapshots.length')]);}
 const sourceSelect=`${refPanel}.querySelector('.ant-select')`;
 for(const [id,name] of [['Mercury','水'],['Venus','金'],['Mars','火'],['Jupiter','木'],['Saturn','土'],['Sun','日'],['Moon','月']]){
  const [a,b,c,d]=await counts();await refChoose(sourceSelect,name);await localChoose('弧源天体',id);await capture('source-'+id,a,b,c,d);
  if([cases.at(-1).referenceParams.arcSource,cases.at(-1).localParams.arcSource].some(x=>x!==id))throw Error('Wrong arc source '+id);
 }
 const optionSelect=label=>`[...${refPanel}.querySelectorAll('.ant-form-item')].find(e=>e.querySelector('label')?.textContent.includes(${JSON.stringify(label)}))?.querySelector('.ant-select')`;
 for(const orb of [0.5,1,1.5,2,2.5,3,4,5]){
  const [a,b,c,d]=await counts();await refChoose(optionSelect('行运星与本命星交角容许度'),orb+'度');await localChoose('相位容许度',orb);await pause(200);
  const [ac,bc]=await counts();if(ac!==a||bc!==b)throw Error('Orb changed without submission');
  await ref.evaluate(`([...${refPanel}.querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);await loc.evaluate(`([...document.querySelectorAll('.planetary-arc-controls button')].find(e=>e.textContent.trim()==='提交')).click();true`);await capture('orb-'+orb,a,b,c,d);
  if([cases.at(-1).referenceParams.asporb,cases.at(-1).localParams.asporb].some(x=>Number(x)!==orb))throw Error('Wrong orb '+orb);
 }
 for(const [value,name] of [[true,'是'],[false,'否']]){
  const [a,b,c,d]=await counts();await refChoose(optionSelect('南北交逆移'),name);await localChoose('交点逆旋',value);await pause(200);
  const [ac,bc]=await counts();if(ac!==a||bc!==b)throw Error('Node option changed without submission');
  await ref.evaluate(`([...${refPanel}.querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);await loc.evaluate(`([...document.querySelectorAll('.planetary-arc-controls button')].find(e=>e.textContent.trim()==='提交')).click();true`);await capture('node-'+value,a,b,c,d);
  if([cases.at(-1).referenceParams.nodeRetrograde,cases.at(-1).localParams.nodeRetrograde].some(x=>x!==value))throw Error('Wrong node direction '+value);
 }
 await writeFile(out+'/options.json',JSON.stringify(cases,null,2));console.log(JSON.stringify(cases.map(c=>({label:c.label,differences:c.backend.count}))));
}finally{await ref.close();await loc.close()}
