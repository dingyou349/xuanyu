// Exercise manual coordinates through each real location dialog and compare the
// resulting installed-reference and native-service charts. No mock chart data.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {exactDifferences} from './lib/reference-client.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const web=process.env.HOROSA_LOCATION_WEB||'http://127.0.0.1:5368';
const out=process.env.HOROSA_LOCATION_OUT||'G:/CodexTemp/horosa-progressions-verify/location-manual-v313';
await mkdir(out,{recursive:true});
const profile={id:'location-manual-v313',name:'手输地点对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=key=>`document.querySelector('[id$="-panel-${key}"]')`;
const instance=key=>`(()=>{const e=${panel(key)}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
const cases=[
 {name:'south-west',lon:'-74.02',lat:'-12.34',expected:{lat:'12s20',lon:'74w01'}},
 {name:'equator-prime-meridian',lon:'0',lat:'0',expected:{lat:'0n00',lon:'0e00'}},
 {name:'subdegree-near-carry',lon:'-0.01',lat:'49.9999',expected:{lat:'50n00',lon:'0w00'}},
 {name:'negative-subminute',lon:'-0.001',lat:'-0.001',expected:{lat:'0s00',lon:'0w00'}},
 {name:'signed-zero',lon:'-0',lat:'-0',expected:{lat:'0n00',lon:'0e00'}},
];
const modes=[
 {key:'solarreturn',label:'太阳返照',method:'solar_lunar_return',picker:'返照地点选择',submit:'提交返照设置',lat:'returnLat',lon:'returnLon'},
 {key:'lunarreturn',label:'月亮返照',method:'solar_lunar_return',picker:'返照地点选择',submit:'提交返照设置',lat:'returnLat',lon:'returnLon'},
 {key:'givenyear',label:'流年法',method:'transits',picker:'流年地点选择',submit:'提交流年设置',lat:'dirLat',lon:'dirLon'},
];
const report={version:null,results:[],cancel:[]};
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const dialog=reference=>JSON.stringify(reference?'.ant-modal-wrap:not([style*="display: none"]) .ant-modal-content':'.return-location-sheet');
const button=(reference,label)=>`(()=>{const root=document.querySelector(${dialog(reference)});const e=[...root.querySelectorAll('button')].find(x=>x.innerText.replace(/\\s/g,'')===${JSON.stringify(label)});if(!e)throw Error('Missing dialog button '+${JSON.stringify(label)});e.click();return true})()`;
const snapshot=reference=>`(()=>{const root=document.querySelector(${dialog(reference)});return {summary:root.querySelector(${JSON.stringify(reference?'[class*="coord___"]':'.return-location-summary > span')})?.innerText,lon:root.querySelector('input[placeholder="经度"]')?.value,lat:root.querySelector('input[placeholder="纬度"]')?.value}})()`;
const manual=(reference,lon,lat)=>`(()=>{const root=document.querySelector(${dialog(reference)});for(const [placeholder,value] of [['经度',${JSON.stringify(lon)}],['纬度',${JSON.stringify(lat)}]]){const e=root.querySelector('input[placeholder="'+placeholder+'"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}))}return true})()`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__directionRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const entry=['solar_lunar_return','transits'].includes(b?.method)?{body:b,done:false}:null;if(entry)window.__directionRequests.push(entry);const response=await f(...a);if(entry){entry.status=response.status;entry.result=await response.clone().json();entry.done=true}return response}})()`;

async function openPicker(mode){
 await ref.evaluate(`([...${panel(mode.key)}.querySelectorAll('button')].find(x=>x.innerText.includes('经纬度选择'))).click();true`);
 await local.evaluate(`document.querySelector('[aria-label="${mode.picker}"]').click();true`);
 await Promise.all([ref.waitFor(`!!document.querySelector('.ant-modal-wrap:not([style*="display: none"]) .ant-modal-content input[placeholder="经度"]')`),local.waitFor(`!!document.querySelector('.return-location-sheet input[placeholder="经度"]')`)]);
}
async function snapshots(){return {reference:await ref.evaluate(snapshot(true)),local:await local.evaluate(snapshot(false))}}
function same(a,b,label){const d=exactDifferences(a,b,10);if(d.count)throw Error(`${label}: ${JSON.stringify(d)}`)}
function normalize(result){
 for(const part of [result,result?.secLuneReturn]){
  if(part?.dirChart){delete part.dirChart.houseMap;delete part.dirChart.objectMap;}
  for(const chart of [part?.chart,part?.dirChart?.chart])for(const object of chart?.objects||[])delete object.poslon;
  if(part?.dirParams?.zodiacal===0)part.dirParams.zodiacal='Tropical';
  if(part?.dirParams?.zodiacal===1)part.dirParams.zodiacal='Sidereal';
 }
 return result;
}
try{
 const version=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();report.version=version.commit;
 if(version.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await Promise.all([ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen}),local.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen})]);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})} ${trace}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000,label:'reference initial natal chart'});
 await ref.evaluate(`(()=>{const original=JSON.stringify;window.__locationRequests=[];JSON.stringify=function(value,...rest){const result=original.call(this,value,...rest);if(value&&typeof value==='object'&&typeof value.datetime==='string'&&value.dirLat!==undefined&&value.dirLon!==undefined){try{window.__locationRequests.push(JSON.parse(result))}catch{}}return result};return true})()`);
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="solarreturn"] [role=tab]')`);
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const mode of modes){
  await ref.evaluate(`document.querySelector('[data-node-key="${mode.key}"] [role=tab]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(mode.label)})).click();true`);
  await Promise.all([ref.waitFor(`!!${instance(mode.key)}?.state?.dirChart&&!${instance(mode.key)}.state.updating`,{timeout:120000,label:`${mode.key} reference chart`}),local.waitFor(`!!document.querySelector('[aria-label="${mode.picker}"]')&&window.__directionRequests.some(x=>x.body.method===${JSON.stringify(mode.method)}&&x.done&&x.status===200)`,{timeout:120000,label:`${mode.key} local chart`})]);
  for(const sample of (process.env.HOROSA_LOCATION_FAST_ZERO==='1'?cases.slice(0,1):cases)){
   await openPicker(mode);
   await Promise.all([ref.evaluate(manual(true,sample.lon,sample.lat)),local.evaluate(manual(false,sample.lon,sample.lat))]);
   await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(350);
   const applied=await snapshots();same(applied.reference,applied.local,`${mode.key}/${sample.name} dialog`);
   await Promise.all([ref.evaluate(button(true,'确定')),local.evaluate(button(false,'确定'))]);await pause(250);
   // Applying a second draft then cancelling must not modify the submitted form.
   if(sample.name==='south-west'){
    await openPicker(mode);const reopened=await snapshots();same(reopened.reference,reopened.local,`${mode.key} reopen`);
    await Promise.all([ref.evaluate(manual(true,'15.5','25.5')),local.evaluate(manual(false,'15.5','25.5'))]);
    await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(200);
    const changed=await snapshots();same(changed.reference,changed.local,`${mode.key} cancelled draft`);
    await Promise.all([ref.evaluate(button(true,'取消')),local.evaluate(button(false,'取消'))]);await pause(250);
    report.cancel.push({mode:mode.key,reopened,changed});
   }
   await ref.evaluate(`window.__previousDirection=${instance(mode.key)}.state.dirChart;window.__locationRequests=[];true`);
   const before=await local.evaluate('window.__directionRequests.length');
   await ref.evaluate(`${panel(mode.key)}.querySelector('button[type=submit]').click();true`);
   await local.evaluate(`document.querySelector('[aria-label="${mode.submit}"]').click();true`);
   await Promise.all([ref.waitFor(`!${instance(mode.key)}?.state?.updating&&${instance(mode.key)}?.state?.dirChart!==window.__previousDirection`,{timeout:120000,label:`${mode.key} reference response`}),local.waitFor(`window.__directionRequests.length>${before}&&window.__directionRequests.at(-1)?.done`,{timeout:120000,label:`${mode.key} local response`})]);
   const [referenceRequests,entry,rawReference]=await Promise.all([ref.evaluate('window.__locationRequests'),local.evaluate('window.__directionRequests.at(-1)'),ref.evaluate(`${instance(mode.key)}.state.dirChart`)]);
   const rr=referenceRequests.at(-1),p=entry.body.params;
   const refCoord={lat:rr?.dirLat,lon:rr?.dirLon},localCoord={lat:p[mode.lat],lon:p[mode.lon]};
   const item={mode:mode.key,sample:sample.name,applied,refCoord,localCoord,status:entry.status,resultCode:entry.result?.ResultCode};report.results.push(item);
   same(refCoord,localCoord,`${mode.key}/${sample.name} submitted coordinates`);
   if(sample.expected)same(sample.expected,refCoord,`${mode.key}/${sample.name} expected coordinates`);
   if(entry.status!==200||Number(entry.result?.ResultCode)!==0)throw Error(`${mode.key}/${sample.name} service failure`);
   const diff=exactDifferences(normalize(rawReference),normalize(entry.result.Result),20);
   item.responseDifferences=diff.count;item.examples=diff.examples;
   console.log(JSON.stringify(item));
   if(diff.count)throw Error(`${mode.key}/${sample.name} response differs: ${JSON.stringify(diff)}`);
   if(sample.name==='south-west'){
    await openPicker(mode);const afterSubmit=await snapshots();report.cancel.at(-1).afterSubmit=afterSubmit;same(afterSubmit.reference,afterSubmit.local,`${mode.key} reopen after submit`);
    console.log(JSON.stringify({mode:mode.key,reopened:report.cancel.at(-1).reopened,afterSubmit}));
    await Promise.all([ref.evaluate(button(true,'取消')),local.evaluate(button(false,'取消'))]);await pause(200);
    // A later real form edit may commit hidden GPS fields even though the
    // picker's own setFieldsValue does not emit Ant Form onFieldsChange.
    await openPicker(mode);
    await Promise.all([ref.evaluate(manual(true,sample.lon,sample.lat)),local.evaluate(manual(false,sample.lon,sample.lat))]);
    await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(150);
    await Promise.all([ref.evaluate(button(true,'确定')),local.evaluate(button(false,'确定'))]);await pause(150);
    const beforeEdit=await ref.evaluate(`({gpsLat:${panel(mode.key)}.querySelector('#gpsLat')?.value,gpsLon:${panel(mode.key)}.querySelector('#gpsLon')?.value,stateLat:${instance(mode.key)}.state.params.gpsLat,stateLon:${instance(mode.key)}.state.params.gpsLon})`);
    await ref.evaluate(`${panel(mode.key)}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
    await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='2度')`);
    await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='2度')).click();true`);
    await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${mode.key==='givenyear'?'流年相位容许度':'返照相位容许度'}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'2');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(300);
    const afterEdit=await ref.evaluate(`({gpsLat:${panel(mode.key)}.querySelector('#gpsLat')?.value,gpsLon:${panel(mode.key)}.querySelector('#gpsLon')?.value,stateLat:${instance(mode.key)}.state.params.gpsLat,stateLon:${instance(mode.key)}.state.params.gpsLon})`);
    await openPicker(mode);const afterFieldChange=await snapshots();report.cancel.at(-1).fieldChange={beforeEdit,afterEdit,dialog:afterFieldChange};same(afterFieldChange.reference,afterFieldChange.local,`${mode.key} reopen after field change`);
    console.log(JSON.stringify({mode:mode.key,beforeEdit,afterEdit,afterFieldChange}));
    await Promise.all([ref.evaluate(button(true,'取消')),local.evaluate(button(false,'取消'))]);await pause(150);
   }
  }
  {
   await openPicker(mode);
   await Promise.all([ref.evaluate(manual(true,'0','0')),local.evaluate(manual(false,'0','0'))]);
   await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(150);
   await Promise.all([ref.evaluate(button(true,'确定')),local.evaluate(button(false,'确定'))]);await pause(150);
   await ref.evaluate(`${panel(mode.key)}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='3度')).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${mode.key==='givenyear'?'流年相位容许度':'返照相位容许度'}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'3');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(300);
   await openPicker(mode);const reopenedZero=await snapshots();report.cancel.at(-1).reopenedZero=reopenedZero;same(reopenedZero.reference,reopenedZero.local,`${mode.key} reopen with zero GPS latitude`);
   same(reopenedZero.reference,{summary:'尚未选择地点',lon:'',lat:''},`${mode.key} expected empty zero-latitude picker`);
   console.log(JSON.stringify({mode:mode.key,reopenedZero}));
   await Promise.all([ref.evaluate(manual(true,'15.5','25.5')),local.evaluate(manual(false,'15.5','25.5'))]);
   await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(150);
   await Promise.all([ref.evaluate(button(true,'取消')),local.evaluate(button(false,'取消'))]);await pause(150);
   await openPicker(mode);const reopenAfterCancel=await snapshots();report.cancel.at(-1).zeroCancelReopen=reopenAfterCancel;same(reopenAfterCancel.reference,reopenAfterCancel.local,`${mode.key} zero GPS latitude after cancel`);
   console.log(JSON.stringify({mode:mode.key,reopenAfterCancel}));
   await Promise.all([ref.evaluate(button(true,'取消')),local.evaluate(button(false,'取消'))]);await pause(150);
   {
    const beforeSwitch=await ref.evaluate(`(()=>{window.__switchInstance=${instance(mode.key)};const p=window.__switchInstance.state.params;return {gpsLat:p.gpsLat,gpsLon:p.gpsLon,dirLat:p.dirLat,dirLon:p.dirLon}})()`);
    await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role=tab]').click();true`);
    await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='小限法')).click();true`);await pause(300);
    await ref.evaluate(`document.querySelector('[data-node-key="${mode.key}"] [role=tab]').click();true`);
    await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(mode.label)})).click();true`);
    await Promise.all([ref.waitFor(`!!${instance(mode.key)}?.state?.dirChart&&!${instance(mode.key)}.state.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('[aria-label="${mode.picker}"]')`,{timeout:120000})]);
    const afterState=await ref.evaluate(`(()=>{const x=${instance(mode.key)},p=x.state.params;return {sameInstance:x===window.__switchInstance,gpsLat:p.gpsLat,gpsLon:p.gpsLon,dirLat:p.dirLat,dirLon:p.dirLon}})()`);
    await openPicker(mode);const afterSwitch=await snapshots();report.cancel.at(-1).zeroCancelAfterSwitch={beforeSwitch,afterState,dialog:afterSwitch};same(afterSwitch.reference,afterSwitch.local,`${mode.key} reopen after technique switch`);same(afterState.dirLat,beforeSwitch.dirLat,`${mode.key} retained latitude after technique switch`);same(afterState.dirLon,beforeSwitch.dirLon,`${mode.key} retained longitude after technique switch`);console.log(JSON.stringify({mode:mode.key,beforeSwitch,afterState,afterSwitch}));
    await Promise.all([ref.evaluate(button(true,'取消')),local.evaluate(button(false,'取消'))]);await pause(150);
   }
   // Clear the retained record, reopen without a point, and confirm: the
   // reference maps this empty record to 0N/0E before the form is submitted.
   await openPicker(mode);
   await Promise.all([ref.evaluate(manual(true,'0','0')),local.evaluate(manual(false,'0','0'))]);
   await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(150);
   await Promise.all([ref.evaluate(button(true,'确定')),local.evaluate(button(false,'确定'))]);await pause(150);
   await ref.evaluate(`${panel(mode.key)}.querySelector('#asporb').closest('.ant-select').querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='1度')`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()==='1度')).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${mode.key==='givenyear'?'流年相位容许度':'返照相位容许度'}"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(250);
   await openPicker(mode);const empty=await snapshots();same(empty.reference,empty.local,`${mode.key} empty GPS picker`);
   const hints={reference:await ref.evaluate(`({text:document.querySelector(${dialog(true)}).innerText.includes('选择地点后自动推算时区'),hasSelect:!!document.querySelector(${dialog(true)}).querySelector('[class*="tzSelect___"]')})`),local:await local.evaluate(`({text:document.querySelector(${dialog(false)}).innerText.includes('选择地点后自动推算时区'),hasSelect:!!document.querySelector('[aria-label="地点时区"]')})`)};
   same(hints.reference,hints.local,`${mode.key} empty GPS timezone`);
   await Promise.all([ref.evaluate(button(true,'确定')),local.evaluate(button(false,'确定'))]);await pause(150);
   await ref.evaluate(`window.__previousDirection=${instance(mode.key)}.state.dirChart;window.__locationRequests=[];true`);
   const before=await local.evaluate('window.__directionRequests.length');
   await ref.evaluate(`${panel(mode.key)}.querySelector('button[type=submit]').click();true`);
   await local.evaluate(`document.querySelector('[aria-label="${mode.submit}"]').click();true`);
   await Promise.all([ref.waitFor(`!${instance(mode.key)}?.state?.updating&&${instance(mode.key)}?.state?.dirChart!==window.__previousDirection`,{timeout:120000,label:`${mode.key} empty reference response`}),local.waitFor(`window.__directionRequests.length>${before}&&window.__directionRequests.at(-1)?.done`,{timeout:120000,label:`${mode.key} empty local response`})]);
   const [refRequests,entry,rawRef]=await Promise.all([ref.evaluate('window.__locationRequests'),local.evaluate('window.__directionRequests.at(-1)'),ref.evaluate(`${instance(mode.key)}.state.dirChart`)]);
   const rr=refRequests.at(-1),p=entry.body.params,refCoord={lat:rr?.dirLat,lon:rr?.dirLon},localCoord={lat:p[mode.lat],lon:p[mode.lon]};
   same(refCoord,localCoord,`${mode.key} empty picker submission`);same(refCoord,{lat:'0n00',lon:'0e00'},`${mode.key} empty picker expected coordinates`);
   if(entry.status!==200||Number(entry.result?.ResultCode)!==0)throw Error(`${mode.key} empty picker service failure`);
   const diff=exactDifferences(normalize(rawRef),normalize(entry.result.Result),20);if(diff.count)throw Error(`${mode.key} empty picker response: ${JSON.stringify(diff)}`);
   report.cancel.at(-1).emptyConfirmation={empty,hints,refCoord,localCoord,responseDifferences:diff.count};
   {
    await openPicker(mode);await Promise.all([ref.evaluate(manual(true,'-74.02','-12.34')),local.evaluate(manual(false,'-74.02','-12.34'))]);
    await Promise.all([ref.evaluate(button(true,'应用')),local.evaluate(button(false,'应用'))]);await pause(150);
    await Promise.all([ref.evaluate(button(true,'确定')),local.evaluate(button(false,'确定'))]);await pause(150);
    const before=await ref.evaluate(`(()=>{const p=${instance(mode.key)}.state.params;return {gpsLat:${panel(mode.key)}.querySelector('#gpsLat')?.value,gpsLon:${panel(mode.key)}.querySelector('#gpsLon')?.value,dirLat:p.dirLat,dirLon:p.dirLon}})()`);
    await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role=tab]').click();true`);
    await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='小限法')).click();true`);await pause(300);
    await ref.evaluate(`document.querySelector('[data-node-key="${mode.key}"] [role=tab]').click();true`);
    await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()===${JSON.stringify(mode.label)})).click();true`);
    await Promise.all([ref.waitFor(`!!${instance(mode.key)}?.state?.dirChart&&!${instance(mode.key)}.state.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('[aria-label="${mode.picker}"]')`,{timeout:120000})]);
    const prefix=mode.key==='givenyear'?'流年':'返照';
    const after=await ref.evaluate(`(()=>{const p=${instance(mode.key)}.state.params;return {gpsLat:p.gpsLat,gpsLon:p.gpsLon,dirLat:p.dirLat,dirLon:p.dirLon}})()`);
    const localForm=await local.evaluate(`(()=>{const read=x=>document.querySelector('[aria-label="${prefix}'+x+'"]')?.value;return {latDirection:read('纬度方向'),latDegree:read('纬度度数'),latMinute:read('纬度分数'),lonDirection:read('经度方向'),lonDegree:read('经度度数'),lonMinute:read('经度分数')}})()`);
    report.cancel.at(-1).pendingSwitch={before,after,localForm};console.log(JSON.stringify({mode:mode.key,before,after,localForm}));
    same({lat:after.dirLat,lon:after.dirLon},{lat:'0n00',lon:'0e00'},`${mode.key} reference pending switch form`);
    same(localForm,{latDirection:'n',latDegree:'0',latMinute:'00',lonDirection:'e',lonDegree:'0',lonMinute:'00'},`${mode.key} local pending switch form`);
    await ref.evaluate(`window.__previousDirection=${instance(mode.key)}.state.dirChart;window.__locationRequests=[];true`);
    const previous=await local.evaluate('window.__directionRequests.length');
    await ref.evaluate(`${panel(mode.key)}.querySelector('button[type=submit]').click();true`);await local.evaluate(`document.querySelector('[aria-label="${mode.submit}"]').click();true`);
    await Promise.all([ref.waitFor(`!${instance(mode.key)}?.state?.updating&&${instance(mode.key)}?.state?.dirChart!==window.__previousDirection`,{timeout:120000}),local.waitFor(`window.__directionRequests.length>${previous}&&window.__directionRequests.at(-1)?.done`,{timeout:120000})]);
    const [refs,entry,raw]=await Promise.all([ref.evaluate('window.__locationRequests'),local.evaluate('window.__directionRequests.at(-1)'),ref.evaluate(`${instance(mode.key)}.state.dirChart`)]);
    const rr=refs.at(-1),localParams=entry.body.params,referenceLocation={lat:rr?.dirLat,lon:rr?.dirLon},localLocation={lat:localParams[mode.lat],lon:localParams[mode.lon]};
    same(referenceLocation,localLocation,`${mode.key} pending switch submission`);same(referenceLocation,{lat:'0n00',lon:'0e00'},`${mode.key} pending switch expected coordinates`);
    if(entry.status!==200||Number(entry.result?.ResultCode)!==0)throw Error(`${mode.key} pending switch service failure`);
    const difference=exactDifferences(normalize(raw),normalize(entry.result.Result),20);if(difference.count)throw Error(`${mode.key} pending switch response: ${JSON.stringify(difference)}`);
    report.cancel.at(-1).pendingSwitch.request={referenceLocation,localLocation,responseDifferences:difference.count};
   }
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
