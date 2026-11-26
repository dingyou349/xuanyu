// Compare the persisted, mounted profection AI text from both live pages.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`(()=>{const e=[...document.querySelectorAll('input[placeholder="年"]')].find(e=>e.getBoundingClientRect().width>0);const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.params&&typeof f.stateNode.requestDirection==='function'&&typeof f.stateNode.changeArcSource==='undefined')return f.stateNode;return null})()`;
const key='horosa.ai.snapshot.module.v1.profection';
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await mkdir('.artifacts/direction-profection-v313',{recursive:true});
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 const profile={id:'profection-snapshot-v313-audit',name:'小限快照对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem(${JSON.stringify(key)});}`});
 await ref.resize(1440,1000);await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`localStorage.removeItem(${JSON.stringify(key)});(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'小限快照对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.fields?.date?.value?.format('YYYY-MM-DD HH:mm:ss')==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="profection"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="profection"] [role="tab"]').click();true`);await ref.waitFor(`!!${panel}?.state?.dirChart`,{timeout:120000});
 await loc.resize(1440,1000);await loc.navigate('http://127.0.0.1:5223/#chart/direction');
 await loc.waitFor(`[...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].some(e=>e.textContent.trim()==='小限法')`,{timeout:120000});
 await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='小限法')).click();true`);
 await loc.waitFor(`!!document.querySelector('[aria-label^="小限双盘"] [data-chart="小限"][data-body="Sun"]')`,{timeout:120000});
 const actualTarget=await loc.evaluate(`document.querySelector('[data-reference-chart-info="return"]').textContent.replace(/^行运时间：/,'')`);
 await ref.evaluate(`(async()=>{const p=${panel};await p.requestDirection({...p.state.params,datetime:${JSON.stringify(actualTarget)}});return true})()`);
 await ref.waitFor(`${panel}?.state?.dirChart?.date===${JSON.stringify(actualTarget)}`,{timeout:120000});
 const states=await Promise.all([ref.evaluate(`(()=>{const p=${panel}.state.params;return {tmType:p.tmType,lon:p.lon,lat:p.lat,dirLon:p.dirLon,dirLat:p.dirLat,datetime:p.datetime?.format?.('YYYY-MM-DD HH:mm:ss')}})()`),loc.evaluate(`({step:document.querySelector('[aria-label="小限步长"]')?.value})`)]);
 console.log('states',JSON.stringify(states));
 await pause(3000);
 const records=await Promise.all([ref.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')`),loc.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')`)]);
 if(!records.every(r=>r?.content))throw Error('Snapshot missing: '+JSON.stringify(records.map(r=>!!r?.content)));
 const [reference,local]=records.map(r=>r.content);
 await writeFile('.artifacts/direction-profection-v313/snapshot-reference.txt',reference);
 await writeFile('.artifacts/direction-profection-v313/snapshot-local.txt',local);
 const a=reference.split('\n'),b=local.split('\n'),diff=[];
 for(let i=0;i<Math.max(a.length,b.length);i++)if(a[i]!==b[i])diff.push({line:i+1,reference:a[i],local:b[i]});
 await writeFile('.artifacts/direction-profection-v313/snapshot-diff.json',JSON.stringify({actualTarget,lines:[a.length,b.length],diff},null,2));
 console.log(JSON.stringify({actualTarget,lines:[a.length,b.length],differences:diff.length,first:diff.slice(0,5)}));
 if(diff.length)process.exitCode=1;
 const optionCases=[];
 for(const [grain,grainName] of [['y','年'],['m','月'],['d','日']])for(const [start,label,startName] of [['asc','上升（默认）','上升'],['sect','区分光（昼日夜月）','区分光'],['fortune','福点','福点'],['moon','月亮','月亮'],['mc','天顶','天顶']]){
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('input[type=radio]')].find(x=>x.value===${JSON.stringify(grain)}&&x.closest('[role=tabpanel]')?.getBoundingClientRect().width>0);if(!e)throw Error('missing grain');e.click();return true})()`);
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select')].filter(x=>x.getBoundingClientRect().width>0).at(-1);e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
  await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
  await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(!e)throw Error('missing start');e.click();return true})()`);
  await loc.evaluate(`(()=>{for(const [name,value] of ${JSON.stringify([['小限推进粒度',grain],['小限起算点',start]])}){const e=document.querySelector('[aria-label="'+name+'"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('change',{bubbles:true}));}return true})()`);
  const marker=`${grainName}小限（自${startName}）`;
  await Promise.all([ref.waitFor(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')?.content?.includes(${JSON.stringify(marker)})`,{timeout:20000}),loc.waitFor(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')?.content?.includes(${JSON.stringify(marker)})`,{timeout:20000})]);
  const values=await Promise.all([ref.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})).content`),loc.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(key)})).content`)]);
  const refState=await ref.evaluate(`({grain:${panel}.state.profGrain,start:${panel}.state.profStart})`);
  if(refState.grain!==grain||refState.start!==start)throw Error('reference selection mismatch '+JSON.stringify(refState));
  optionCases.push({grain,start,reference:values[0],local:values[1],equal:values[0]===values[1]});
  if(values[0]!==values[1])process.exitCode=1;
 }
 await writeFile('.artifacts/direction-profection-v313/snapshot-options.json',JSON.stringify(optionCases,null,2));
 console.log('options',JSON.stringify(optionCases.map(({grain,start,equal})=>({grain,start,equal}))));
}finally{await ref.close();await loc.close()}
