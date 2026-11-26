// Check the actual reference tab hooks and local requests after an orb draft.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_REVISIT_WEB||'http://127.0.0.1:5245';
const out=process.env.HOROSA_REVISIT_OUT||'G:/CodexTemp/horosa-progressions-verify/timed-revisit-v313';
const profile={id:'timed-revisit-v313',name:'推运切换对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const specs=[
 {key:'planetaryarc',name:'行星弧',label:'相位容许度',method:'planetary_arc',endpoint:'planetaryarc',requestsOnReturn:false,appliedOnReturn:1},
 {key:'profection',name:'小限法',zoneLabel:'小限',label:'小限相位容许度',method:'profection',endpoint:'profection',requestsOnReturn:true,appliedOnReturn:2.5},
 {key:'solararc',name:'太阳弧',label:'太阳弧相位容许度',method:'solar_arc',endpoint:'solararc',requestsOnReturn:true,appliedOnReturn:2.5},
].filter(t=>!process.env.HOROSA_REVISIT_ONLY||t.key===process.env.HOROSA_REVISIT_ONLY);
if(!specs.length)throw Error('Unknown HOROSA_REVISIT_ONLY');
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance=key=>`(()=>{const p=document.querySelector('[id$="-panel-${key}"]');for(const e of p?.querySelectorAll('*')||[]){const k=Object.keys(e).find(x=>x.startsWith('__reactFiber'));for(let f=e[k];f;f=f.return){const s=f.stateNode;if(s?.state?.params?.asporb!==undefined&&typeof s.requestDirection==='function')return s}}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__timedCalls=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};const e=body?.method?{body,done:false}:null;if(e)window.__timedCalls.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{}e.done=true}return r}})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
const report={cases:[],failures:[]};await mkdir(out,{recursive:true});
try{
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace+`;if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="solararc"] [role=tab]')`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const t of specs){
  const previous=await local.evaluate('window.__timedCalls.length');
  await ref.evaluate(`document.querySelector('[data-node-key="${t.key}"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(t.name)})).click();true`);
  await Promise.all([ref.waitFor(`!!${instance(t.key)}?.state?.dirChart&&!${instance(t.key)}.state.updating`,{timeout:120000}),
   local.waitFor(`document.querySelector('[aria-label="${t.label}"]')&&window.__timedCalls.slice(${previous}).some(x=>x.done&&x.body.method===${JSON.stringify(t.method)})`,{timeout:120000})]);
  const wheelExpr=`[...document.querySelectorAll('.direction-planetary-arc [data-chart="行星弧"][data-body]')].map(e=>({body:e.getAttribute('data-body'),longitude:e.getAttribute('data-longitude')}))`;
  if(t.key==='planetaryarc')await local.waitFor(`${wheelExpr}.length>0`,{timeout:120000});
  const initialWheel=t.key==='planetaryarc'?await local.evaluate(wheelExpr):null;
  await ref.evaluate(`(()=>{const p=${instance(t.key)},original=p.requestDirection.bind(p);p.__revisitCalls=[];p.requestDirection=params=>{const c={params,done:false};p.__revisitCalls.push(c);return Promise.resolve(original(params)).finally(()=>c.done=true)};p.requestData();return true})()`);
  await ref.waitFor(`${instance(t.key)}.__revisitCalls.at(-1)?.done`,{timeout:120000});
  const beforeRef=await ref.evaluate(`${instance(t.key)}.__revisitCalls.length`),beforeLocal=await local.evaluate('window.__timedCalls.length');
  const select=`[...document.querySelector('[id$="-panel-${t.key}"]').querySelectorAll('.ant-form-item')].find(e=>e.querySelector('label')?.textContent.includes('行运星与本命星交角容许度'))?.querySelector('.ant-select')`;
  await ref.evaluate(`(()=>{const e=${select};if(!e)throw Error('missing reference orb');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()==='2.5度');if(!e)throw Error('missing 2.5度');e.click();return true})()`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${t.label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'2.5');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await pause(300);
  const draftCounts={reference:await ref.evaluate(`${instance(t.key)}.__revisitCalls.length`),local:await local.evaluate('window.__timedCalls.length')};
  await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='主限法')).click();true`);
  await ref.evaluate(`document.querySelector('[data-node-key="${t.key}"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(t.name)})).click();true`);
  await local.waitFor(`document.querySelector('[aria-label="${t.label}"]:not([hidden])')&&!document.querySelector('[aria-label="${t.label}"]').closest('[hidden]')${t.requestsOnReturn?`&&window.__timedCalls.slice(${beforeLocal}).some(x=>x.done&&x.body.method===${JSON.stringify(t.method)})`:''}`,{timeout:120000});
  if(t.requestsOnReturn)await ref.waitFor(`${instance(t.key)}.__revisitCalls.length>${beforeRef}&&${instance(t.key)}.__revisitCalls.at(-1)?.done`,{timeout:120000});
  else await pause(500);
  const refState=await ref.evaluate(`(()=>{const p=${instance(t.key)};return {orb:p.state.params.asporb,calls:p.__revisitCalls.length,params:p.__revisitCalls.at(-1).params}})()`);
  const localState=await local.evaluate(`(()=>{const calls=window.__timedCalls.slice(${beforeLocal}).filter(x=>x.body.method===${JSON.stringify(t.method)}),c=window.__timedCalls.findLast(x=>x.done&&x.body.method===${JSON.stringify(t.method)});return {calls:calls.length,orb:Number(document.querySelector('[aria-label="${t.label}"]').value),request:c.body.params,status:c.status,result:c.response?.Result,code:c.response?.ResultCode}})()`);
  const expected=await reference(`/predict/${t.endpoint}`,refState.params);
  const diff=exactDifferences(expected.data?.Result??expected.data,localState.result);
  const revisitedWheel=initialWheel?await local.evaluate(wheelExpr):null;
  const item={technique:t.key,draftCounts,beforeRef,beforeLocal,referenceOrb:refState.orb,localOrb:localState.orb,referenceRequests:refState.calls-beforeRef,localRequests:localState.calls,referenceApplied:refState.params.asporb,localApplied:localState.request.asporb,wheel:initialWheel?{count:initialWheel.length,same:JSON.stringify(initialWheel)===JSON.stringify(revisitedWheel)}:null,status:[expected.status,localState.status,localState.code],backend:diff};
  report.cases.push(item);
  if(draftCounts.reference!==beforeRef||draftCounts.local!==beforeLocal||refState.orb!==2.5||localState.orb!==2.5||refState.calls-beforeRef!==Number(t.requestsOnReturn)||localState.calls!==Number(t.requestsOnReturn)||refState.params.asporb!==t.appliedOnReturn||localState.request.asporb!==t.appliedOnReturn||(item.wheel&&!item.wheel.same)||expected.status!==200||localState.status!==200||Number(localState.code)!==0||diff.count)report.failures.push(item);
  console.log(JSON.stringify({technique:t.key,referenceRequests:item.referenceRequests,referenceApplied:item.referenceApplied,localApplied:item.localApplied,differences:diff.count}));

  // A target-zone edit is applied immediately. Check what each tab does
  // with that zone after leaving and returning, independently of the orb.
  const startRef=await ref.evaluate(`${instance(t.key)}.__revisitCalls.length`),startLocal=await local.evaluate('window.__timedCalls.length');
  await ref.evaluate(`(()=>{const p=document.querySelector('[id$="-panel-${t.key}"]');const item=[...p.querySelectorAll('.ant-select-selection-item')].find(e=>e.textContent.trim()==='东8区');const e=item?.closest('.ant-select');if(!e)throw Error('missing target zone');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));e.querySelector('input').focus();return true})()`);
  await ref.send('Input.insertText',{text:'西5区'});
  await ref.waitFor(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].some(e=>e.textContent.trim()==='西5区')`);
  await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.textContent.trim()==='西5区')).click();true`);
  await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${t.zoneLabel||t.name}目标时区"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'-05:00');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await Promise.all([ref.waitFor(`${instance(t.key)}.__revisitCalls.length>${startRef}&&${instance(t.key)}.__revisitCalls.at(-1)?.done`,{timeout:120000}),
   local.waitFor(`window.__timedCalls.slice(${startLocal}).some(x=>x.done&&x.body.method===${JSON.stringify(t.method)}&&x.body.params.dirZone==='-05:00')`,{timeout:120000})]);
  const zoneRef=await ref.evaluate(`${instance(t.key)}.__revisitCalls.length`),zoneLocal=await local.evaluate('window.__timedCalls.length');
  await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='主限法')).click();true`);
  await ref.evaluate(`document.querySelector('[data-node-key="${t.key}"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(t.name)})).click();true`);
  await local.waitFor(`document.querySelector('[aria-label="${t.zoneLabel||t.name}目标时区"]')&&!document.querySelector('[aria-label="${t.zoneLabel||t.name}目标时区"]').closest('[hidden]')${t.requestsOnReturn?`&&window.__timedCalls.slice(${zoneLocal}).some(x=>x.done&&x.body.method===${JSON.stringify(t.method)})`:''}`,{timeout:120000});
  if(t.requestsOnReturn)await ref.waitFor(`${instance(t.key)}.__revisitCalls.length>${zoneRef}&&${instance(t.key)}.__revisitCalls.at(-1)?.done`,{timeout:120000});else await pause(500);
  const rz=await ref.evaluate(`(()=>{const p=${instance(t.key)};return {zone:p.state.params.dirZone,calls:p.__revisitCalls.length,params:p.__revisitCalls.at(-1).params}})()`);
  const lz=await local.evaluate(`(()=>{const calls=window.__timedCalls.slice(${zoneLocal}).filter(x=>x.body.method===${JSON.stringify(t.method)}),c=window.__timedCalls.findLast(x=>x.done&&x.body.method===${JSON.stringify(t.method)});return {calls:calls.length,zone:document.querySelector('[aria-label="${t.zoneLabel||t.name}目标时区"]').value,request:c.body.params,status:c.status,result:c.response?.Result,code:c.response?.ResultCode}})()`);
  const zoneExpected=await reference(`/predict/${t.endpoint}`,rz.params),zoneDiff=exactDifferences(zoneExpected.data?.Result??zoneExpected.data,lz.result);
  const zoneItem={technique:t.key,stage:'zone-revisit',referenceZone:rz.zone,localZone:lz.zone,referenceRequests:rz.calls-zoneRef,localRequests:lz.calls,referenceRequestZone:rz.params.dirZone,localRequestZone:lz.request.dirZone,backend:zoneDiff};
  report.cases.push(zoneItem);
  const expectedZone=t.requestsOnReturn?'+08:00':'-05:00';
  if(rz.zone!==expectedZone||lz.zone!==expectedZone||rz.params.dirZone!==expectedZone||lz.request.dirZone!==expectedZone||rz.calls-zoneRef!==Number(t.requestsOnReturn)||lz.calls!==Number(t.requestsOnReturn)||zoneExpected.status!==200||lz.status!==200||Number(lz.code)!==0||zoneDiff.count)report.failures.push(zoneItem);
  console.log(JSON.stringify({technique:t.key,stage:'zone-revisit',referenceZone:rz.zone,localZone:lz.zone,differences:zoneDiff.count}));
  if(t===specs.at(-1)){
   // Change the natal chart while this visited tab is hidden and its orb is
   // still a draft. On return the old form follows the new natal source.
   await ref.evaluate(`(()=>{const e=${select};e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
   await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.textContent.trim()==='4度')).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${t.label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'4');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
   await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='主限法')).click();true`);
   const second={...profile,id:'timed-revisit-v313-second',name:'推运切换对照二',date:'1985-09-13',time:'14:30:00',zone:'-05:00',latitude:40.7,longitude:-74};
   const natalRef=await ref.evaluate(`${instance(t.key)}.__revisitCalls.length`),natalLocal=await local.evaluate('window.__timedCalls.length');
   await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1985-09-13 14:30:00',ad:1,zone:'-05:00',lat:'40n42',lon:'74w00',gpsLat:40.7,gpsLon:-74,gender:1,hsys:1,zodiacal:0,name:${JSON.stringify(second.name)}}});true`);
   await local.evaluate(`(()=>{localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile,{...profile,id:'timed-revisit-v313-second',name:'推运切换对照二',date:'1985-09-13',time:'14:30:00',zone:'-05:00',latitude:40.7,longitude:-74}]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(second.id)});window.dispatchEvent(new CustomEvent('horosa:active_profile_changed',{detail:{profileId:${JSON.stringify(second.id)}}}));return true})()`);
   await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1985-09-13 14:30:00'`,{timeout:120000});
   await ref.evaluate(`document.querySelector('[data-node-key="${t.key}"] [role=tab]').click();true`);
   await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(t.name)})).click();true`);
   await Promise.all([ref.waitFor(`${instance(t.key)}.__revisitCalls.length>${natalRef}&&${instance(t.key)}.__revisitCalls.at(-1)?.done&&String(${instance(t.key)}.__revisitCalls.at(-1).params.date).includes('1985')`,{timeout:120000}),
    local.waitFor(`window.__timedCalls.slice(${natalLocal}).some(x=>x.done&&x.body.method===${JSON.stringify(t.method)}&&String(x.body.params.birth||x.body.params.date).includes('1985'))`,{timeout:120000})]);
   const nr=await ref.evaluate(`(()=>{const p=${instance(t.key)};return {orb:p.state.params.asporb,params:p.__revisitCalls.at(-1).params}})()`);
   const nl=await local.evaluate(`(()=>{const c=window.__timedCalls.slice(${natalLocal}).findLast(x=>x.done&&x.body.method===${JSON.stringify(t.method)}&&String(x.body.params.birth||x.body.params.date).includes('1985'));return {orb:Number(document.querySelector('[aria-label="${t.label}"]').value),params:c.body.params,status:c.status,result:c.response?.Result,code:c.response?.ResultCode}})()`);
   const natalExpected=await reference(`/predict/${t.endpoint}`,nr.params),natalDiff=exactDifferences(natalExpected.data?.Result??natalExpected.data,nl.result);
   const natalItem={technique:t.key,stage:'natal-change',referenceOrb:nr.orb,localOrb:nl.orb,referenceRequest:{date:nr.params.date,datetime:nr.params.datetime,zone:nr.params.dirZone,orb:nr.params.asporb},localRequest:{date:nl.params.date,datetime:nl.params.datetime,zone:nl.params.dirZone,orb:nl.params.asporb},backend:natalDiff};
   report.cases.push(natalItem);
   if(nr.orb!==4||nl.orb!==4||nr.params.asporb!==4||nl.params.asporb!==4||nr.params.dirZone!=='-05:00'||nl.params.dirZone!=='-05:00'||natalExpected.status!==200||nl.status!==200||Number(nl.code)!==0||natalDiff.count)report.failures.push(natalItem);
   console.log(JSON.stringify({technique:t.key,stage:'natal-change',referenceZone:nr.params.dirZone,localZone:nl.params.dirZone,referenceOrb:nr.params.asporb,localOrb:nl.params.asporb,differences:natalDiff.count}));
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
if(report.failures.length)throw Error(`${report.failures.length} revisit checks failed`);
