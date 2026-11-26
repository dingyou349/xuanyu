// Compare real controls, visible trees and AI output with the installed StarQue 3.13 page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const night=process.env.HOROSA_AUDIT_NIGHT==='1',birth=night?'1990-01-01 23:00:00':'1990-01-01 12:00:00';
const out=night?'.artifacts/direction-decennials-v313-night':'.artifacts/direction-decennials-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-decennials"]')`;
const instance=`(()=>{const e=document.querySelector('.horosa-decennials-tree');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.settings?.startMode&&Array.isArray(f.stateNode.state.list))return f.stateNode;return null})()`;
const snapshot=`(()=>{const detail={module:'decennials'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
const refRows=`[...${panel}.querySelectorAll('.horosa-decennials-tree .ant-tree-treenode:not([aria-hidden]) .ant-tree-title')].map(e=>e.textContent.replace(/\\s/g,''))`;
const locRows=`[...document.querySelectorAll('.decennials-tree li > .decennials-row > .decennials-node')].map(e=>e.textContent.replace(/\\s/g,''))`;
const hash=s=>createHash('sha256').update(s).digest('hex');
const maxSettings=Number(process.env.HOROSA_AUDIT_LIMIT||Infinity),maxAI=Number(process.env.HOROSA_AUDIT_AI_LIMIT||Infinity);
const reportName=Number.isFinite(maxSettings)||Number.isFinite(maxAI)?'options.sample.json':'options.json';
const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
const profile={id:night?'decennials-v313-night':'decennials-v313',name:'十年大运对照',gender:'male',date:'1990-01-01',time:night?'23:00:00':'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
let settings=[],comparisons=[],ai=[],levels=[];
const fail=async(label,detail)=>{await writeFile(`${out}/mismatch.json`,JSON.stringify({label,detail},null,2));throw Error(label);};
async function compare(label,tree=true){
 const [a,b]=await Promise.all([ref.evaluate(`({rows:${tree?refRows:'[]'},snapshot:${snapshot}})`),loc.evaluate(`({rows:${tree?locRows:'[]'},snapshot:${snapshot}})`)]);
 if((tree&&(!a.rows.length||JSON.stringify(a.rows)!==JSON.stringify(b.rows)))||!a.snapshot||a.snapshot!==b.snapshot)await fail(label,{reference:a,local:b});
 return {rows:a.rows.length,snapshotSha256:hash(a.snapshot)};
}
async function select(index,n){
 const localOptions=await loc.evaluate(`[...document.querySelectorAll('.decennials-settings select')[${index}].options].map(o=>({value:o.value,label:o.textContent}))`);
 if(!localOptions[n])throw Error('No local option '+index+':'+n);
 await ref.waitFor(`!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`,{timeout:10000});
 await ref.evaluate(`${panel}.querySelectorAll('.ant-select-selector')[${index}].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 const referenceLabels=await ref.evaluate(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].map(e=>e.textContent.trim())`);
 if(JSON.stringify(referenceLabels)!==JSON.stringify(localOptions.map(o=>o.label)))await fail('Option labels '+index,{referenceLabels,localOptions});
 await ref.evaluate(`document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')[${n}].click();true`);
 const value=localOptions[n].value;
 await loc.evaluate(`(()=>{const e=document.querySelectorAll('.decennials-settings select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 const fields=['startMode','orderType','dayMethod','calendarType'],aiFields=['aiMode','aiL1Idx','aiL2Idx','aiL3Idx'];
 const expected=index<4?`${instance}.state.settings.${fields[index]}===${JSON.stringify(value)}`:`String(${instance}.state.${aiFields[index-4]})===${JSON.stringify(value)}`;
 await Promise.all([ref.waitFor(expected,{timeout:15000}),loc.waitFor(`document.querySelectorAll('.decennials-settings select')[${index}].value===${JSON.stringify(value)}`,{timeout:15000})]);
 await pause(150);return value;
}
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 for(const b of [ref,loc])await b.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1')}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`localStorage.removeItem('horosa.direction.settings.v1');(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth)},ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'十年大运对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth)}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="decennials"] [role="tab"]')`);await ref.evaluate(`document.querySelector('[data-node-key="decennials"] [role="tab"]').click();true`);
 await ref.waitFor(`!!${instance}&&!!${panel}?.querySelector('.horosa-decennials-tree .ant-tree-title')`,{timeout:120000});
 await loc.navigate('http://127.0.0.1:5223/#chart/direction');await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='十年大运')).click();true`);
 await loc.waitFor(`!!document.querySelector('.decennials-tree [data-decennial-level="1"]')`,{timeout:120000});await pause(400);
 const root=await compare('initial');levels.push({level:2,...root});
 if(night){const planet=await ref.evaluate(`${instance}.state.timelineMeta.resolvedStartPlanet`);if(planet!=='Moon')throw Error('Night sect light should resolve to Moon');}
 for(const [level,index] of [[2,1],[3,2]]){
  await ref.evaluate(`${panel}.querySelectorAll('.horosa-decennials-tree .ant-tree-treenode:not([aria-hidden]) .ant-tree-switcher')[${index}].click();true`);
  await loc.evaluate(`document.querySelector('[data-decennial-level="${level}"] > .decennials-row > .decennials-toggle').click();true`);await pause(400);
  levels.push({level:level+1,...await compare('expand level '+level)});
 }
 // Each setting change rebuilds the tree. Compare all currently visible rows and the full event text.
 const options=await loc.evaluate(`[...document.querySelectorAll('.decennials-settings select')].slice(0,4).map(e=>[...e.options].map(o=>o.value))`);
 if(options.map(v=>v.length).join(',')!=='8,2,2,2')throw Error('Unexpected option counts');
 settings=options.map(v=>v[0]);
 outer:for(let i=0;i<(night?1:8);i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++)for(let n=0;n<2;n++){
  for(const [index,choice] of [[0,i],[1,j],[2,k],[3,n]])if(settings[index]!==options[index][choice])settings[index]=await select(index,choice);
  comparisons.push({settings:[...settings],...await compare('settings '+settings.join(','))});
  if(comparisons.length>=maxSettings)break outer;
  if(n===1&&k===1&&j===1)console.log('Compared settings for '+settings[0]);
 }
 if(night){await writeFile(`${out}/${reportName}`,JSON.stringify({birth,levels,comparisons},null,2));console.log(JSON.stringify({levels,combinations:comparisons.length}));}
 else{
  for(let i=0;i<4;i++)if(settings[i]!==options[i][0])settings[i]=await select(i,0);
  for(let mode=0;mode<4;mode++){
   const value=await select(4,mode);ai.push({mode:value,selection:[],...await compare('AI mode '+value,false)});
   if(mode===0)continue;
   const l1Count=await loc.evaluate(`document.querySelectorAll('.decennials-settings select')[5].options.length`);
   for(let l1=0;l1<Math.min(l1Count,maxAI);l1++){
    await select(5,l1);ai.push({mode:value,selection:[l1],...await compare('AI L1 '+mode+':'+l1,false)});
    if(mode<2)continue;
    const l2Count=await loc.evaluate(`document.querySelectorAll('.decennials-settings select')[6].options.length`);
    for(let l2=0;l2<Math.min(l2Count,maxAI);l2++){
     await select(6,l2);ai.push({mode:value,selection:[l1,l2],...await compare('AI L2 '+mode+':'+l1+':'+l2,false)});
     if(mode<3)continue;
     const l3Count=await loc.evaluate(`document.querySelectorAll('.decennials-settings select')[7].options.length`);
     for(let l3=0;l3<Math.min(l3Count,maxAI);l3++){
      await select(7,l3);ai.push({mode:value,selection:[l1,l2,l3],...await compare('AI L3 '+l1+':'+l2+':'+l3,false)});
     }
    }
   }
   console.log('Compared AI mode '+value+' ('+ai.length+' samples)');
  }
  await writeFile(`${out}/${reportName}`,JSON.stringify({birth,levels,comparisons,ai},null,2));console.log(JSON.stringify({levels,combinations:comparisons.length,ai:ai.length}));
 }
}finally{await ref.close();await loc.close();}
