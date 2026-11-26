// Compare each date-chart projection, house frame, time key, and direction against 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PDCHART_OPTIONS_OUT||'G:/CodexTemp/horosa-progressions-verify/pdchart-options';
const web=process.env.HOROSA_PDCHART_WEB||'http://127.0.0.1:5253',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'pdchart-v313',name:'主限法盘对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-primarydirchart"]')`;
const lp=`document.querySelector('[aria-label="主限法盘"]')`;
const instance=`(()=>{const e=${rp}?.querySelector('input');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(typeof f.stateNode?.buildDerived==='function'&&typeof f.stateNode?.saveSnapshot==='function')return f.stateNode}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],failures:[]};await mkdir(out,{recursive:true});
async function chooseReference(index,label){
 await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-select')].at(${index});if(!e)throw Error('reference select missing');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')`);
 for(let n=0;n<25;n++){
  const clicked=await ref.evaluate(`(()=>{const d=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');const e=[...d.querySelectorAll('.ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(e){e.click();return true}const h=d.querySelector('.rc-virtual-list-holder');if(h)h.scrollTop+=100;return false})()`);
  if(clicked)return;
  await pause(120);
 }
 throw Error('reference option unavailable: '+label);
}
async function chooseLocal(label,value){
 await local.evaluate(`(()=>{const e=${lp}.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('local select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function compare(stage,expected){
 await Promise.all([ref.waitFor(`!(${instance})?._syncSigInFlight&&!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000}),local.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}');return !s.invalidated&&s.content?.includes(${JSON.stringify(expected)})})()`,{timeout:120000})]);
 await pause(250);
 for(const page of [ref,local])await page.evaluate(`window.__pdDetail={module:'primarydirchart',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__pdDetail}));true`);
 const [a,b,stored]=await Promise.all([ref.evaluate(`window.__pdDetail.snapshotText`),local.evaluate(`window.__pdDetail.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content`)]);
 const left=a.split('\n'),right=b.split('\n');const diff=left.map((line,i)=>line===right[i]?null:{line:i+1,reference:line,local:right[i]}).filter(Boolean);
 if(a!==b||b!==stored)report.failures.push({stage,diff:diff.slice(0,15),lines:[left.length,right.length],storedMatches:b===stored});
 report.cases.push({stage,reference:a,local:b,storedMatches:b===stored});
 console.log(JSON.stringify({stage,lines:[left.length,right.length],differences:diff.length,storedMatches:b===stored}));
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirchart"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="primarydirchart"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法盘')).click();true`);
 await Promise.all([ref.waitFor(`!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="主限"][data-body]')&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content`,{timeout:120000})]);
 report.initial=await Promise.all([ref.evaluate(`(()=>{const s=(${instance});return {datetime:s.state.datetime.format('YYYY-MM-DD HH:mm:ss'),rows:s.props.value?.predictives?.primaryDirection?.slice(0,5)}})()`),local.evaluate(`({date:${lp}.querySelector('[aria-label="主限盘日期"]').value,time:${lp}.querySelector('[aria-label="主限盘时间"]').value})`)]);
 await Promise.all([ref.screenshot(`${out}/reference-default.png`),local.screenshot(`${out}/local-default.png`)]);
 const referenceTime=await ref.evaluate(`(${instance}).state.datetime.format('YYYY-MM-DD HH:mm:ss')`);
 const [date,time]=referenceTime.split(' ');
 await local.evaluate(`(()=>{const change=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};change(${lp}.querySelector('[aria-label="主限盘日期"]'),${JSON.stringify(date)});change(${lp}.querySelector('[aria-label="主限盘时间"]'),${JSON.stringify(time)});return true})()`);
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes(${JSON.stringify(`时间选择：${referenceTime}`)})`,{timeout:120000});
 report.referenceTime=referenceTime;
 const selections=await local.evaluate(`(()=>{const p=${lp};return ['主限盘弧算法','主限盘宫制','度数换算','向运方向'].map(name=>[name,[...p.querySelector('[aria-label="'+name+'"]').options].filter(o=>!o.disabled).map(o=>({value:o.value,label:o.textContent.trim()}))])})()`);
 report.options=Object.fromEntries(selections);report.localOnly=[];
 for(const [name,index,property,heading] of [['主限盘弧算法',-4,'projection','弧算法（主限法表用）：'],['主限盘宫制',-3,'frame','盘面宫制（外圈宫头）：'],['度数换算',-2,'key','度数换算：'],['向运方向',-1,'direction','向运方向：']]){
  for(const option of report.options[name]){
   // Kept for old local charts; 3.13's selector does not offer this alias.
   if(property==='key'&&option.value==='Placidus_Key'){report.localOnly.push({name,...option});continue;}
   await chooseReference(index,option.label);await chooseLocal(name,option.value);
   const [projection,geometry]=option.value.split('|');
   const selected=property==='projection'?`(${instance})?.state?.pdProjectionValue===${JSON.stringify(projection)}&&(${instance})?.state?.pdGeometryValue===${JSON.stringify(geometry==='classic'?'classic':'improved')}`:
    property==='frame'?`(${instance})?.state?.pdFrameValue===${JSON.stringify(option.value)}`:
    property==='key'?`(${instance})?.state?.pdTimeKeyValue===${JSON.stringify(option.value)}`:`(${instance})?.state?.pdDirectionValue===${JSON.stringify(option.value)}`;
   await ref.waitFor(selected,{timeout:120000});
   const expected=property==='direction'?heading+(option.value==='converse'?'逆向 Converse':'顺向 Direct'):heading+option.label;
   await compare(`${property}-${option.value}`,expected);
  }
 }
 if(report.failures.length)throw Error('snapshot mismatch in '+report.failures.map(x=>x.stage).join(', '));
}catch(error){report.failure=String(error);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
