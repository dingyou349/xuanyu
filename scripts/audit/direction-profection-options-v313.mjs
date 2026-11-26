// Compare actual node and orb interactions and their full results.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const localWeb=process.env.HOROSA_PROFECTION_WEB||'http://127.0.0.1:5223';
const nativeApi=process.env.HOROSA_PROFECTION_API||'http://127.0.0.1:18747';
const out=process.env.HOROSA_PROFECTION_OUT||'.artifacts/direction-profection-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-profection"]')`;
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
 const snapshotHook=`(()=>{const set=Storage.prototype.setItem;window.__profectionSnapshots=[];Storage.prototype.setItem=function(k,v){if(k==='horosa.ai.snapshot.module.v1.profection'){try{const r=JSON.parse(v);if(r?.content&&!r.invalidated)window.__profectionSnapshots.push(r.content)}catch{}}return set.apply(this,arguments)}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:snapshotHook});await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:snapshotHook});
 const profile={id:'profection-options-v313',name:'小限选项对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(localWeb)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch;window.__profectionCalls=[];window.fetch=async function(input,init){try{if(String(input).includes('/api/v1/predict/native')){const b=JSON.parse(init?.body||'{}');if(b.method==='profection')window.__profectionCalls.push(b.params)}}catch{}return f.apply(this,arguments)}}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'小限选项对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="profection"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role="tab"]').click();true`);await ref.waitFor(`!!${panel}?.state?.dirChart`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=${panel},original=p.requestDirection.bind(p);window.__profectionCalls=[];p.requestDirection=params=>{window.__profectionCalls.push({...params});return original(params)};return true})()`);
 await loc.navigate(`${localWeb}/#chart/direction`);await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='小限法')).click();true`);await loc.waitFor(`!!document.querySelector('[aria-label^="小限双盘"] [data-chart="小限"][data-body="Sun"]')`,{timeout:120000});
 await Promise.all([ref.waitFor('window.__profectionSnapshots.length>0',{timeout:30000}),loc.waitFor('window.__profectionSnapshots.length>0',{timeout:30000})]);
 const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 const cases=[];
 async function capture(label,refCount,locCount,refSnapshotCount,locSnapshotCount){
  await Promise.all([ref.waitFor(`window.__profectionCalls.length>${refCount}`,{timeout:120000}),loc.waitFor(`window.__profectionCalls.length>${locCount}`,{timeout:120000})]);
  const [a,b]=await Promise.all([ref.evaluate('window.__profectionCalls.at(-1)'),loc.evaluate('window.__profectionCalls.at(-1)')]);
  const expected=await reference('/predict/profection',a);const response=await fetch(`${nativeApi}/api/v1/predict/native`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'profection',params:b}),signal:AbortSignal.timeout(120000)});const actual=await response.json();
  await Promise.all([ref.waitFor(`window.__profectionSnapshots.length>${refSnapshotCount}`,{timeout:30000}),loc.waitFor(`window.__profectionSnapshots.length>${locSnapshotCount}`,{timeout:30000})]);
  const [referenceSnapshot,localSnapshot]=await Promise.all([ref.evaluate('window.__profectionSnapshots.at(-1)'),loc.evaluate('window.__profectionSnapshots.at(-1)')]);
  const diff=exactDifferences(expected.data.Result??expected.data,actual.Result??actual);const item={label,referenceParams:a,localParams:b,backend:{referenceStatus:expected.status,localStatus:response.status,resultCode:actual.ResultCode,...diff},snapshot:{equal:referenceSnapshot===localSnapshot,reference:referenceSnapshot,local:localSnapshot}};cases.push(item);
  if(expected.status!==200||response.status!==200||Number(actual.ResultCode)!==0||diff.count){await writeFile(`${out}/backend-mismatch-${label}.json`,JSON.stringify(item,null,2));throw Error(`${label} mismatch ${JSON.stringify(item.backend)}`);}
  if(!item.snapshot.equal){await writeFile(`${out}/snapshot-mismatch-${label}.json`,JSON.stringify(item.snapshot,null,2));throw Error(`${label} snapshot differs`);}
 }
 async function counts(){return Promise.all([ref.evaluate('window.__profectionCalls.length'),loc.evaluate('window.__profectionCalls.length'),ref.evaluate('window.__profectionSnapshots.length'),loc.evaluate('window.__profectionSnapshots.length')]);}
 const optionSelect=label=>`[...${refPanel}.querySelectorAll('.ant-form-item')].find(e=>e.querySelector('label')?.textContent.includes(${JSON.stringify(label)}))?.querySelector('.ant-select')`;
 for(const orb of [-1,0.5,1,1.5,2,2.5,3,4,5]){
  const [a,b,c,d]=await counts();await refChoose(optionSelect('行运星与本命星交角容许度'),orb===-1?'双星容许度相加除以2':orb+'度');await localChoose('小限相位容许度',orb);await pause(200);
  const [ac,bc]=await counts();if(ac!==a||bc!==b)throw Error('Orb changed without submission');
  await ref.evaluate(`([...${refPanel}.querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);await loc.evaluate(`([...document.querySelectorAll('.direction-profection button')].find(e=>e.textContent.trim()==='提交')).click();true`);await capture('orb-'+orb,a,b,c,d);
  if([cases.at(-1).referenceParams.asporb,cases.at(-1).localParams.asporb].some(x=>Number(x)!==orb))throw Error('Wrong orb '+orb);
 }
 for(const [value,name] of [[true,'是'],[false,'否']]){
  const [a,b,c,d]=await counts();await refChoose(optionSelect('南北交逆移'),name);await localChoose('小限交点逆移',value);await pause(200);
  const [ac,bc]=await counts();if(ac!==a||bc!==b)throw Error('Node option changed without submission');
  await ref.evaluate(`([...${refPanel}.querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);await loc.evaluate(`([...document.querySelectorAll('.direction-profection button')].find(e=>e.textContent.trim()==='提交')).click();true`);await capture('node-'+value,a,b,c,d);
  if([cases.at(-1).referenceParams.nodeRetrograde,cases.at(-1).localParams.nodeRetrograde].some(x=>x!==value))throw Error('Wrong node direction '+value);
 }
 // A changed orb is a draft until Submit. The reference tab hook also
 // recalculates from that draft when returning to the visited technique.
 {
  const [a,b,referenceSnapshots,localSnapshots]=await counts();
  await refChoose(optionSelect('行运星与本命星交角容许度'),'2.5度');await localChoose('小限相位容许度',2.5);
  await pause(300);const [draftRef,draftLocal]=await counts();
  if(draftRef!==a||draftLocal!==b)throw Error('Draft unexpectedly submitted');
  await ref.evaluate(`document.querySelector('[data-node-key="solararc"] [role=tab]').click();true`);
  await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='太阳弧')).click();true`);
  const leaving={reference:await ref.evaluate('window.__profectionCalls.length'),local:await loc.evaluate('window.__profectionCalls.length')};
  await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role=tab]').click();true`);
  await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='小限法')).click();true`);
  await loc.waitFor(`document.querySelector('[aria-label="小限相位容许度"]')&&window.__profectionCalls.length>${b}`,{timeout:120000});
  const state={reference:await ref.evaluate(`${panel}.state.params.asporb`),local:await loc.evaluate(`Number(document.querySelector('[aria-label="小限相位容许度"]').value)`),
   before:{reference:a,local:b},leaving,referenceCalls:await ref.evaluate('window.__profectionCalls.length'),referenceNew:await ref.evaluate(`window.__profectionCalls.slice(${a}).map(x=>x.asporb)`),localLast:await loc.evaluate('window.__profectionCalls.at(-1).asporb')};
  if(state.reference!==2.5||state.local!==2.5||state.referenceCalls!==a+1||state.referenceNew[0]!==2.5||state.localLast!==2.5)throw Error(`Draft switch mismatch ${JSON.stringify(state)}`);
  await capture('draft-switch-return',a,b,referenceSnapshots,localSnapshots);
  cases.at(-1).switchState=state;
  const [c,d,e,f]=await counts();
  await ref.evaluate(`([...${refPanel}.querySelectorAll('button')].find(e=>e.textContent.trim()==='提交')).click();true`);
  await loc.evaluate(`([...document.querySelectorAll('.direction-profection button')].find(e=>e.textContent.trim()==='提交')).click();true`);
  await capture('draft-switch-submit',c,d,e,f);
  if([cases.at(-1).referenceParams.asporb,cases.at(-1).localParams.asporb].some(x=>Number(x)!==2.5))throw Error('Draft was not applied on submit');
  cases.at(-1).switchState=state;
 }
 // Change the natal profile while the form contains another unsubmitted orb.
 // Both UIs must preserve the target moment and draft, use the new natal zone,
 // and pair the resulting calculation with the new natal chart.
 {
  await refChoose(optionSelect('行运星与本命星交角容许度'),'4度');await localChoose('小限相位容许度',4);
  const [a,b,c,d]=await counts();
  const second={...profile,id:'profection-options-v313-second',name:'小限选项对照二',date:'1985-09-13',time:'14:30:00',zone:'-05:00',latitude:40.7,longitude:-74};
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1985-09-13 14:30:00',ad:1,zone:'-05:00',lat:'40n42',lon:'74w00',gpsLat:40.7,gpsLon:-74,gender:1,hsys:1,zodiacal:0,name:${JSON.stringify(second.name)}}});true`);
  await loc.evaluate(`(()=>{localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile, {...profile,id:'profection-options-v313-second',name:'小限选项对照二',date:'1985-09-13',time:'14:30:00',zone:'-05:00',latitude:40.7,longitude:-74}]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(second.id)});window.dispatchEvent(new CustomEvent('horosa:active_profile_changed',{detail:{profileId:${JSON.stringify(second.id)}}}));return true})()`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1985-09-13 14:30:00'`,{timeout:120000});
  await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
  await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role=tab]').click();true`);
  await loc.waitFor(`window.__profectionCalls.slice(${b}).some(x=>String(x.birth||x.date).includes('1985')&&x.dirZone==='-05:00')`,{timeout:120000});
  await capture('natal-change',a,b,c,d);
  const item=cases.at(-1);
  if([item.referenceParams.asporb,item.localParams.asporb].some(x=>Number(x)!==4)||[item.referenceParams.dirZone,item.localParams.dirZone].some(x=>x!=='-05:00'))throw Error(`Natal change lost draft or zone ${JSON.stringify({ref:item.referenceParams,local:item.localParams})}`);
 }
 await writeFile(out+'/options.json',JSON.stringify(cases,null,2));console.log(JSON.stringify(cases.map(c=>({label:c.label,differences:c.backend.count}))));
}finally{await ref.close();await loc.close()}
