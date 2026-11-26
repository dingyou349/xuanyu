// Real browser controls, main/sub-period rows and AI snapshots against StarQue 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const night=process.env.HOROSA_AUDIT_NIGHT==='1',birth=night?'1990-01-01 23:00:00':'1990-01-01 12:00:00';
const out=night?'.artifacts/direction-year129-v313-night':'.artifacts/direction-year129-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`(()=>{const e=document.querySelector('.horosa-balbillus-node');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return)if(f.stateNode?.state?.ys129StartPlanet&&typeof f.stateNode.engineOpts==='function')return f.stateNode;return null})()`;
const refRows=level=>`[...document.querySelectorAll('.horosa-balbillus-node--l${level}')].map(e=>({planet:e.querySelector('.bb-name').textContent.trim(),date:e.querySelector('.bb-date').textContent.trim(),duration:e.querySelector('.bb-dur').textContent.trim()}))`;
const locRows=level=>`[...document.querySelectorAll('[data-year129-level="${level}"] > .balbillus-row')].map(e=>({planet:e.querySelector('.balbillus-planet > span:last-child').textContent.trim(),date:e.querySelector('.balbillus-date').textContent.trim(),duration:e.querySelector('.balbillus-duration').textContent.trim()}))`;
const snapshot=`(()=>{const detail={module:'yearsystem129'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
const hash=s=>createHash('sha256').update(s).digest('hex');
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const frozen=`(()=>{const RealDate=Date;window.Date=class extends RealDate{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new RealDate('2026-10-29T08:15:00Z').getTime()}}})()`;
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 const profile={id:night?'year129-v313-night':'year129-v313-audit',name:'129年系统对照',gender:'male',date:'1990-01-01',time:night?'23:00:00':'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1')}`});
 await ref.resize(1440,1000);await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`localStorage.removeItem('horosa.direction.settings.v1');(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth)},ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'129年系统对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth===${JSON.stringify(birth)}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="yearsystem129"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="yearsystem129"] [role="tab"]').click();true`);await ref.waitFor(`!!${panel}`,{timeout:120000});
 await loc.resize(1440,1000);await loc.navigate('http://127.0.0.1:5223/#chart/direction');await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await loc.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar button')].find(e=>e.textContent.trim()==='129年系统')).click();true`);await loc.waitFor(`!!document.querySelector('.year129-panel [data-year129-level="1"]')`,{timeout:120000});
 const options=await loc.evaluate(`Array.from(document.querySelectorAll('.year129-panel .balbillus-controls select')).map(e=>Array.from(e.options).map(o=>({value:o.value,label:o.textContent})))`);
 if(options.length!==4||options.map(a=>a.length).join(',')!=='8,2,6,3')throw Error('Unexpected option list '+JSON.stringify(options));
 const fields=['ys129StartPlanet','ys129Order','ys129YearType','ys129SubRule'];
 const selected=await loc.evaluate(`Array.from(document.querySelectorAll('.year129-panel .balbillus-controls select')).map(e=>e.value)`);
 const referenceSelected=await ref.evaluate(`(${panel})&&${JSON.stringify(fields)}.map(k=>${panel}.state[k])`);
 if(JSON.stringify(selected)!==JSON.stringify(referenceSelected))throw Error('initial settings differ '+JSON.stringify({selected,referenceSelected}));
 async function select(index,n){
  const value=options[index][n].value;if(selected[index]===value)return;
  console.log('select',fields[index],value,'from',JSON.stringify(selected));
  await ref.waitFor(`!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`,{timeout:5000});
  await ref.evaluate(`document.querySelectorAll('.horosa-balbillus-controls .ant-select-selector')[${index}].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
  await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
  await ref.evaluate(`(()=>{const e=document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')[${n}];if(!e)throw Error('missing option');e.click();return true})()`);
  await loc.evaluate(`(()=>{const e=document.querySelectorAll('.year129-panel .balbillus-controls select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  try{
   await Promise.all([ref.waitFor(`${panel}.state.${fields[index]}===${JSON.stringify(value)}`),loc.waitFor(`document.querySelectorAll('.year129-panel .balbillus-controls select')[${index}].value===${JSON.stringify(value)}`)]);
  }catch(error){
   const states=await Promise.all([ref.evaluate(`({opts:${panel}.engineOpts(),dropdown:[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].map(e=>e.textContent.trim())})`),loc.evaluate(`Array.from(document.querySelectorAll('.year129-panel .balbillus-controls select')).map(e=>e.value)`)]);
   await writeFile(`${out}/selection-failure.json`,JSON.stringify({field:fields[index],value,selected,states},null,2));throw error;
  }
  selected[index]=value;
 }
 const cases=[],limit=Number(process.env.HOROSA_AUDIT_LIMIT||Infinity);
 outer:for(let i=0;i<8;i++)for(let j=0;j<2;j++)for(let k=0;k<6;k++)for(let n=0;n<3;n++){
  for(const [field,value] of [[0,i],[1,j],[2,k],[3,n]])await select(field,value);
  await pause(70);
  const root=await Promise.all([ref.evaluate(refRows(1)),loc.evaluate(locRows(1))]);
  if(!root[0].length||JSON.stringify(root[0])!==JSON.stringify(root[1])){await writeFile(`${out}/mismatch.json`,JSON.stringify({selected,root},null,2));throw Error('root rows differ '+JSON.stringify(selected));}
  if(night&&i===0&&root[0][0].planet!=='月')throw Error('sect start did not resolve to Moon for night birth');
  await ref.evaluate(`document.querySelector('.horosa-balbillus-node--l1').closest('.ant-tree-treenode').querySelector('.ant-tree-switcher').click();true`);
  await loc.evaluate(`document.querySelector('[data-year129-level="1"] > .balbillus-row > .balbillus-toggle').click();true`);
  await Promise.all([ref.waitFor(`!!document.querySelector('.horosa-balbillus-node--l2') && document.querySelector('.horosa-balbillus-node--l1').closest('.ant-tree-treenode').querySelector('.ant-tree-switcher').classList.contains('ant-tree-switcher_open')`),loc.waitFor(`!!document.querySelector('[data-year129-level="2"]')`)]);
  const child=await Promise.all([ref.evaluate(refRows(2)),loc.evaluate(locRows(2))]);
  const texts=await Promise.all([ref.evaluate(snapshot),loc.evaluate(snapshot)]);
  if(JSON.stringify(child[0])!==JSON.stringify(child[1])||!texts[0]||texts[0]!==texts[1]){await writeFile(`${out}/mismatch.json`,JSON.stringify({selected,root,child,reference:texts[0],local:texts[1]},null,2));throw Error('children or snapshot differ '+JSON.stringify(selected));}
  cases.push({start:selected[0],order:selected[1],year:selected[2],subRule:selected[3],roots:root[0].length,children:child[0].length,snapshotSha256:hash(texts[0])});
  // rc-tree ignores a reversal while its expand animation is still running.
  await pause(400);
  await ref.evaluate(`document.querySelector('.horosa-balbillus-node--l1').closest('.ant-tree-treenode').querySelector('.ant-tree-switcher').click();true`);
  await loc.evaluate(`document.querySelector('[data-year129-level="1"] > .balbillus-row > .balbillus-toggle').click();true`);
  // Ant Tree may keep collapsed descendants mounted for its motion state;
  // the switcher, not DOM absence, is the authoritative collapsed state.
  try{
   await Promise.all([ref.waitFor(`document.querySelector('.horosa-balbillus-node--l1').closest('.ant-tree-treenode').querySelector('.ant-tree-switcher').classList.contains('ant-tree-switcher_close')`,{timeout:5000}),loc.waitFor(`document.querySelector('[data-year129-level="1"] > .balbillus-row > .balbillus-toggle').getAttribute('aria-expanded')==='false'`,{timeout:5000})]);
  }catch(error){
   const states=await Promise.all([ref.evaluate(`(()=>{const e=document.querySelector('.horosa-balbillus-node--l1').closest('.ant-tree-treenode');return {switcher:e.querySelector('.ant-tree-switcher').outerHTML,first:e.outerHTML.slice(0,2000),children:document.querySelectorAll('.horosa-balbillus-node--l2').length}})()`),loc.evaluate(`({expanded:document.querySelector('[data-year129-level="1"] > .balbillus-row > .balbillus-toggle').getAttribute('aria-expanded'),children:document.querySelectorAll('[data-year129-level="2"]').length})`)]);
   await writeFile(`${out}/collapse-failure.json`,JSON.stringify({selected,states},null,2));throw error;
  }
  if(cases.length===1&&process.env.HOROSA_AUDIT_CAPTURE){
   await ref.screenshot(`${out}/reference-1440.png`);await loc.screenshot(`${out}/local-1440.png`);
   const mobile={};
   for(const width of [320,360,381,390,768,851,1000,1100,1200,1279]){
    await loc.resize(width,844);await pause(300);
    await loc.waitFor(`!!document.querySelector('.year129-panel .balbillus-controls select')`);
    await loc.evaluate(`document.querySelector('.year129-panel .balbillus-controls').scrollIntoView({block:'start'});true`);await pause(100);
    await loc.screenshot(`${out}/controls-${width}.png`);
    mobile[width]=await loc.evaluate(`(()=>{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');return {documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,controls:[...document.querySelectorAll('.year129-panel .balbillus-controls select')].map(e=>{const s=getComputedStyle(e);ctx.font=[s.fontStyle,s.fontWeight,s.fontSize,s.fontFamily].join(' ');return {width:e.clientWidth,font:ctx.font,available:e.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-24,selected:e.value,options:[...e.options].map(o=>({value:o.value,label:o.textContent,textWidth:ctx.measureText(o.textContent).width}))}})}})()`);
    if(mobile[width].documentWidth>mobile[width].viewport)throw Error('mobile document overflows '+width);
    if(width<1280){
     for(let index=0;index<mobile[width].controls.length;index++){
      const control=mobile[width].controls[index];
      for(const option of control.options.filter(o=>o.textWidth>control.available)){
       await loc.evaluate(`(()=>{const e=document.querySelectorAll('.year129-panel .balbillus-controls select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(option.value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
       await loc.waitFor(`document.querySelectorAll('.year129-panel .balbillus-controls select')[${index}].value===${JSON.stringify(option.value)}`);await pause(60);
       const description=await loc.evaluate(`(()=>{const e=document.querySelectorAll('.year129-panel .balbillus-controls select')[${index}].parentElement.querySelector('.balbillus-choice-description');if(!e)return null;const r=e.getBoundingClientRect();return {text:e.textContent,display:getComputedStyle(e).display,width:e.clientWidth,scrollWidth:e.scrollWidth,left:r.left,right:r.right}})()`);
       if(!description||description.display==='none'||description.text!==option.label||description.scrollWidth>description.width||description.left<0||description.right>width)throw Error('truncated mobile option '+JSON.stringify({width,index,option,description}));
      }
      await loc.evaluate(`(()=>{const e=document.querySelectorAll('.year129-panel .balbillus-controls select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(control.selected)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
     }
    }
   }
   await writeFile(`${out}/mobile-control-measurements.json`,JSON.stringify(mobile,null,2));await loc.resize(1440,1000);
  }
  if(cases.length%25===0){await writeFile(`${out}/options.partial.json`,JSON.stringify({profile,options,cases},null,2));console.log('verified',cases.length);}
  if(cases.length>=limit)break outer;
 }
 await writeFile(`${out}/options${Number.isFinite(limit)?'.sample':''}.json`,JSON.stringify({profile,options,cases},null,2));console.log('cases',cases.length);
}finally{await ref.close();await loc.close()}
