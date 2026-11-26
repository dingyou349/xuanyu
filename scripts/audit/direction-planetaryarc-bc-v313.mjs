// Compare a BC natal chart's initial and edited era behavior in both pages.
import {BrowserSession} from './lib/browser-session.mjs';
import {createReferenceClient,exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-planetaryarc-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-planetaryarc"]')`;
const panel=`(()=>{const e=${refPanel}?.querySelector('input[placeholder="年"]');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.params&&typeof f.stateNode.requestDirection==='function')return f.stateNode;return null})()`;
async function refSelect(index,text){
 await ref.evaluate(`(()=>{const e=${refPanel}.querySelectorAll('.horosa-direction-form .ant-select')[${index}];e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(text)});if(!e)throw Error('missing ${text}');e.click();return true})()`);
}
const selectLocal=async(label,value)=>loc.evaluate(`(()=>{const e=document.querySelector('[aria-label="行星弧${label}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 const profile={id:'planetaryarc-bc-v313',name:'公元前对照',gender:'male',date:'-0044-03-15',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch;window.__planetaryarcCalls=[];window.fetch=async function(input,init){try{if(String(input).includes('/api/v1/predict/native')){const b=JSON.parse(init?.body||'{}');if(b.method==='planetary_arc')window.__planetaryarcCalls.push(b.params)}}catch{}return f.apply(this,arguments)}}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'-0044-03-15 12:00:00',ad:-1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'公元前对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.name==='公元前对照'&&(${props})?.astro?.chartObj?.params?.ad===-1`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="planetaryarc"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="planetaryarc"] [role="tab"]').click();true`);await ref.waitFor(`!!${panel}?.state?.dirChart`,{timeout:120000});
 await ref.evaluate(`(()=>{const p=${panel},original=p.requestDirection.bind(p);window.__planetaryarcCalls=[];p.requestDirection=params=>{window.__planetaryarcCalls.push({...params});return original(params)};p.requestData();return true})()`);
 await loc.navigate('http://127.0.0.1:5223/#chart/direction');await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='行星弧')).click();true`);await loc.waitFor(`!!document.querySelector('[aria-label^="行星弧双盘"] [data-chart="行星弧"][data-body="Sun"]')`,{timeout:120000});
 const cases=[];
 async function capture(label,ad,zone,datetime){const call=`(window.__planetaryarcCalls||[]).filter(x=>x.ad===${ad}&&x.dirZone===${JSON.stringify(zone)}&&x.datetime===${JSON.stringify(datetime)}).at(-1)`;await Promise.all([ref.waitFor(`!!(${call})`,{label:'reference '+label}),loc.waitFor(`!!(${call})`,{label:'local '+label})]);const [a,b]=await Promise.all([ref.evaluate(call),loc.evaluate(call)]);cases.push({label,referenceParams:a,localParams:b});}
 await capture('initial',-1,'+08:00','2026-10-30 16:15');
 await refSelect(3,'西5区');await selectLocal('目标时区','-05:00');await capture('zone',1,'-05:00','2026-10-30 16:15:00');
 await refSelect(6,'10秒');await selectLocal('目标秒',10);await capture('seconds',1,'-05:00','2026-10-30 16:15:10');
 await writeFile(out+'/bc-inputs.json',JSON.stringify(cases,null,2));
 const reference=await createReferenceClient('C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','http://127.0.0.1:9999','http://127.0.0.1:8899');
 for(const item of cases){const a=await reference('/predict/planetaryarc',item.referenceParams);const response=await fetch('http://127.0.0.1:18747/api/v1/predict/native',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({endpoint:'astro_predictive_native',method:'planetary_arc',params:item.localParams}),signal:AbortSignal.timeout(120000)});const b=await response.json();const refResult=a.data.Result??a.data,localResult=b.Result??b;await writeFile(out+`/bc-${item.label}-reference.json`,JSON.stringify(refResult,null,2));await writeFile(out+`/bc-${item.label}-local.json`,JSON.stringify(localResult,null,2));const diff=exactDifferences(refResult,localResult);item.backend={referenceStatus:a.status,localStatus:response.status,resultCode:b.ResultCode,...diff};if(a.status!==200||response.status!==200||Number(b.ResultCode)!==0||diff.count)throw Error(`${item.label} mismatch ${JSON.stringify(item.backend)}`);}
 await writeFile(out+'/bc-natal.json',JSON.stringify(cases,null,2));console.log(JSON.stringify(cases.map(c=>({label:c.label,ad:c.localParams.ad,differences:c.backend.count}))));
}finally{await ref.close();await loc.close()}
