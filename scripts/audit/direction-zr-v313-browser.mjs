import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5223';
const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_ZR_OUT||'.artifacts/direction-zr-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
const refState=`(()=>{const e=${panel}?.querySelector('.ant-tree-treenode');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&Array.isArray(s.state.list))return s.state}return null})()`;
const refRows=`[...${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')].map(e=>e.textContent.replace(/\\s/g,''))`;
const localRows=`[...document.querySelectorAll('.zr-tree .zr-node')].map(e=>e.textContent.replace(/\\s/g,''))`;
const same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(`${label}: ${JSON.stringify({reference:a,local:b})}`)};
const compare=async label=>{
 const [a,b]=await Promise.all([ref.evaluate(`({rows:${refRows},snapshot:${snapshot}})`),local.evaluate(`({rows:${localRows},snapshot:${snapshot}})`)]);
 same(a.rows,b.rows,label);if(!a.snapshot||a.snapshot!==b.snapshot)throw Error(`${label} snapshot differs: ${JSON.stringify({reference:a.snapshot,local:b.snapshot})}`);
 return {rows:a.rows.length,first:a.rows[0],snapshotSha256:createHash('sha256').update(a.snapshot).digest('hex')};
};
const waitDeep=async point=>{
 await ref.waitFor(`(()=>{const s=${refState};return s?.basePoint===${JSON.stringify(point)}&&!s.updating&&s.list?.[0]?.sublevel?.length>0&&(s.params.startSign==null||s.list[0].sign===s.params.startSign)})()`,{timeout:120000,label:`reference deep tree ${point}`});
 await local.waitFor(`document.querySelector('.zr-radio input:checked')?.value===${JSON.stringify(point)}&&!!document.querySelector('.zr-tree [data-zr-level="1"] .zr-toggle')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000,label:`local deep tree ${point}`});
};
const pointChange=async point=>{
 await ref.evaluate(`([...${panel}.querySelectorAll('input[type=radio]')].find(e=>e.value===${JSON.stringify(point)})).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.zr-radio input')].find(e=>e.value===${JSON.stringify(point)})).click();true`);
 await waitDeep(point);
};
const refSelect=async(index,n)=>{
 const localLabel=await local.evaluate(`document.querySelectorAll('.zr-settings select')[${index}].options[${n}]?.textContent?.trim()`);
 if(!localLabel)throw Error(`Missing local AI option ${index}:${n}`);
 await ref.waitFor(`!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`,{timeout:10000});
 await ref.evaluate(`${panel}.querySelectorAll('.ant-select-selector')[${index}].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 const match=`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.textContent.trim()===${JSON.stringify(localLabel)})`;
 if(!await ref.evaluate(`!!(${match})`)){
  // Ant's virtual list mounts only nearby options. Scroll the real dropdown.
  await ref.evaluate(`(()=>{const d=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)'),h=d?.querySelector('.rc-virtual-list-holder'),o=d?.querySelector('.ant-select-item-option');if(!h||!o)return false;h.scrollTop=${n}*o.getBoundingClientRect().height;h.dispatchEvent(new Event('scroll',{bubbles:true}));return true})()`);
  try{await ref.waitFor(`!!(${match})`,{timeout:5000});}catch{const labels=await ref.evaluate(`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].map(e=>e.textContent.trim())`);throw Error(`AI option label ${index}:${n} unavailable: ${JSON.stringify({expected:localLabel,visible:labels})}`);}
 }
 await ref.evaluate(`(${match}).click();true`);
 const fields=['aiMode','aiL1Idx','aiL2Idx','aiL3Idx'],values=['l1_all','l2_in_l1','l3_in_l2','l4_in_l3'];
 const expected=index===0?values[n]:String(n);
 await ref.waitFor(`String(${refState}.${fields[index]})===${JSON.stringify(expected)}`,{timeout:10000});await pause(120);
};
const localSelect=async(index,value)=>{
 await local.waitFor(`document.querySelectorAll('.zr-settings select').length>${index}`);
 await local.evaluate(`(()=>{const e=document.querySelectorAll('.zr-settings select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(100);
};
const snapshot=`(()=>{const detail={module:'zodialrelease'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
const report={points:[],tree:[],highlights:[],ai:[],mobile:{}};
const profile={id:'zr-v313-audit',name:'黄道星释对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const frozen=`(()=>{const D=Date;window.Date=class extends D{constructor(...args){if(args.length)super(...args);else super('2026-10-29T08:15:00Z')}static now(){return new D('2026-10-29T08:15:00Z').getTime()}}})()`;
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 for(const b of [ref,local])await b.send('Page.addScriptToEvaluateOnNewDocument',{source:frozen});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1')}`});
 await ref.resize(1440,1000);await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'黄道星释对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await ref.waitFor(`!!${panel}?.querySelector('.ant-tree-treenode')`,{timeout:120000});
 await local.resize(1440,1000);await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await local.waitFor(`!!document.querySelector('.zr-tree')`,{timeout:90000});
 const points=await ref.evaluate(`[...${panel}.querySelectorAll('input[type=radio]')].map(e=>e.value)`);
 same(points,await local.evaluate(`[...document.querySelectorAll('.zr-radio input')].map(e=>e.value)`),'point options');
 for(let i=0;i<(process.env.ZR_SKIP_POINTS?1:points.length);i++){
  if(i)await pointChange(points[i]);else await waitDeep(points[i]);
  report.points.push({point:points[i],...await compare(`point ${points[i]}`)});
  console.log('point',points[i],'matched');
 }
 await pointChange('Pars Fortuna');
 const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
 for(let level=1;level<=4;level++){
  if(level>1){
   await ref.evaluate(`${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-switcher')[${level-2}].click();true`);
   await local.evaluate(`document.querySelector('[data-zr-level="${level-1}"] > .zr-row .zr-toggle').click();true`);await pause(200);
  }
  report.tree.push({level,...await compare(`tree L${level}`)});
  await ref.evaluate(`${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')[${level}].click();true`);
  await local.evaluate(`document.querySelectorAll('[data-zr-level="${level}"] > .zr-row .zr-node')[1].click();true`);await pause(250);
  const a=await ref.evaluate(`(()=>{let g=${panel}.querySelector('svg > g > g');return [...g.children].map((n,i)=>({index:i,hl:[...n.querySelectorAll(':scope > path')].map(p=>p.getAttribute('fill-opacity')).find(v=>v==='0.26'||v==='0.13')})).filter(x=>x.hl)})()`);
  const b=await local.evaluate(`([...document.querySelectorAll('[data-zr-highlight]')].map(e=>({index:${JSON.stringify(signs)}.indexOf(e.getAttribute('data-zr-sign')),hl:e.getAttribute('fill-opacity')})))`);
  same(a,b,`highlight L${level}`);report.highlights.push({level,signs:a});
 }
 await pointChange('Aries');
 same(await ref.evaluate(`(()=>{let g=${panel}.querySelector('svg > g > g');return [...g.querySelectorAll('path')].filter(p=>['0.26','0.13'].includes(p.getAttribute('fill-opacity'))).length})()`),0,'clear reference highlight');
 same(await local.evaluate(`document.querySelectorAll('[data-zr-highlight]').length`),0,'clear local highlight');
 await pointChange('Pars Fortuna');
 for(const [i,mode] of ['l1_all','l2_in_l1','l3_in_l2','l4_in_l3'].entries()){
  if(i){await refSelect(0,i);await localSelect(0,mode);}
  if(i>0){await refSelect(1,1);await localSelect(1,'1');}
  if(i>1){await refSelect(2,2);await localSelect(2,'2');}
  if(i>2){await refSelect(3,3);await localSelect(3,'3');}
  const a=await ref.evaluate(snapshot),b=await local.evaluate(snapshot);same(a,b,`AI ${mode}`);report.ai.push({mode,lines:a.split('\n').length});
 }
 if(process.env.ZR_EXHAUSTIVE_AI){
  const auditPoint=process.env.ZR_AI_POINT||'Pars Fortuna';
  if(!points.includes(auditPoint))throw Error(`Unknown AI audit point: ${auditPoint}`);
  if(auditPoint!=='Pars Fortuna')await pointChange(auditPoint);
  report.aiPoint=auditPoint;
  report.aiSelections=[];
  const setPair=async(index,n)=>{await refSelect(index,n);await localSelect(index,index===0?['l1_all','l2_in_l1','l3_in_l2','l4_in_l3'][n]:String(n));};
  const checkAI=async(mode,selection)=>{
   const [a,b]=await Promise.all([ref.evaluate(snapshot),local.evaluate(snapshot)]);
   if(!a||a!==b){await writeFile(out+'/ai-mismatch.json',JSON.stringify({mode,selection,reference:a,local:b},null,2));throw Error(`AI selection mismatch ${mode} ${selection.join(',')}`);}
   report.aiSelections.push({mode,selection,snapshotSha256:createHash('sha256').update(a).digest('hex')});
  };
  await setPair(0,1);
  const l1Count=await local.evaluate(`document.querySelectorAll('.zr-settings select')[1].options.length`);
  for(let l1=0;l1<l1Count;l1++){await setPair(1,l1);await checkAI('l2_in_l1',[l1]);}
  await setPair(0,2);
  for(let l1=0;l1<l1Count;l1++){
   await setPair(1,l1);
   const l2Count=await local.evaluate(`document.querySelectorAll('.zr-settings select')[2].options.length`);
   for(let l2=0;l2<l2Count;l2++){await setPair(2,l2);await checkAI('l3_in_l2',[l1,l2]);}
   console.log(`Compared L1 ${l1+1}/${l1Count} and all its L2 choices`);
  }
  await setPair(0,3);
  const l1Choices=process.env.ZR_ALL_AI?Array.from({length:l1Count},(_,index)=>index):[...new Set([0,l1Count-1])];
  for(const l1 of l1Choices){
   await setPair(1,l1);
   const l2Count=await local.evaluate(`document.querySelectorAll('.zr-settings select')[2].options.length`);
   for(let l2=0;l2<l2Count;l2++){
    await setPair(2,l2);
    const l3Count=await local.evaluate(`document.querySelectorAll('.zr-settings select')[3].options.length`);
    for(let l3=0;l3<l3Count;l3++){await setPair(3,l3);await checkAI('l4_in_l3',[l1,l2,l3]);}
    console.log(`Compared L1 ${l1+1}, L2 ${l2+1}/${l2Count} and all its L3 choices`);
   }
   await writeFile(out+'/ai-progress.json',JSON.stringify(report.aiSelections,null,2));
  }
 }
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运工具"][role="dialog"]')`);
 await local.evaluate(`([...document.querySelector('[aria-label="星运工具"][role="dialog"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星盘设置"][role="dialog"]')`);
 await local.evaluate(`(()=>{const e=[...document.querySelector('[aria-label="星盘设置"][role="dialog"]').querySelectorAll('label')].find(x=>x.textContent.trim()==='是否显示星 / 宫 / 座 / 相释义');e.querySelector('input').click();return true})()`);
 await local.evaluate(`document.querySelector('[aria-label="星盘设置"][role="dialog"] [aria-label="关闭抽屉"]').click();true`);
 for(const width of [320,390,768]){
  await local.resize(width,844);await pause(250);
  for(let level=1;level<=3;level++){
   const sel=`[data-zr-level="${level}"] > .zr-row .zr-toggle`;
   if(!await local.evaluate(`document.querySelector(${JSON.stringify(sel)})?.parentElement?.parentElement?.getAttribute('aria-expanded')==='true'`)){
    const p=await local.evaluate(`(()=>{let e=document.querySelector(${JSON.stringify(sel)});e.scrollIntoView({block:'center'});let r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    if(width<768){await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else await local.evaluate(`document.querySelector(${JSON.stringify(sel)}).click();true`);
    await local.waitFor(`!!document.querySelector('[data-zr-level="${level+1}"]')`);
   }
  }
  // Clicking the selected node a second time clears the tree selection, as in
  // the reference. Use a different sibling at each successive viewport.
  const mobileNodeIndex=[320,390,768].indexOf(width);
  const node=`[data-zr-level="4"]:nth-child(${mobileNodeIndex+1}) > .zr-row .zr-node`;
  const p=await local.evaluate(`(()=>{let e=document.querySelector(${JSON.stringify(node)});e.scrollIntoView({block:'center',inline:'center'});let r=e.getBoundingClientRect();return {x:Math.max(1,Math.min(innerWidth-1,r.left+r.width/2)),y:r.top+r.height/2}})()`);
  if(width<768){await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else await local.evaluate(`document.querySelector(${JSON.stringify(node)}).click();true`);
  await local.waitFor(`document.querySelector(${JSON.stringify(node)})?.closest('[data-zr-level="4"]')?.getAttribute('aria-selected')==='true'`);
  let tip=null;
  if(width<768){
   const glyph=await local.evaluate(`(()=>{let e=document.querySelector('[data-zodiac-band="Aries"] [data-zodiac-label="Aries"]');e.scrollIntoView({block:'center'});let r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[glyph]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await local.waitFor(`!!document.querySelector('.astro-meaning-tooltip')`);
   tip=await local.evaluate(`(()=>{let e=document.querySelector('.astro-meaning-tooltip'),r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,text:e.innerText}})()`);
   await local.evaluate(`document.querySelector('[aria-label="关闭释义"]').click();true`);
  }
  report.mobile[width]=await local.evaluate(`(()=>{const p=document.querySelector('.zr-panel'),items=[...p.querySelectorAll('.zr-node,.zr-settings select,.zr-radio,.zr-selected-label')].map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return {left:r.left,right:r.right,width:r.width,client:e.clientWidth,scroll:e.scrollWidth,display:s.display,visibility:s.visibility,text:e.textContent}});return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,treeWidth:p.querySelector('.zr-tree').clientWidth,treeScroll:p.querySelector('.zr-tree').scrollWidth,items,levels:[1,2,3,4].map(n=>p.querySelectorAll('[data-zr-level="'+n+'"]').length),highlights:p.querySelectorAll('[data-zr-highlight]').length}})()`);
  report.mobile[width].tip=tip;
  await local.evaluate(`document.querySelector('.zr-settings').scrollIntoView({block:'start'});true`);await pause(100);await local.screenshot(`${out}/settings-${width}.png`);
  await local.evaluate(`document.querySelector('[data-zr-level="3"]').scrollIntoView({block:'start'});true`);await pause(100);await local.screenshot(`${out}/tree-${width}.png`);
 }
 await writeFile(out+(process.env.ZR_EXHAUSTIVE_AI?'/browser-ai.json':process.env.ZR_SKIP_POINTS?'/browser-sample.json':'/browser-report.json'),JSON.stringify(report,null,2));
 if(Object.values(report.mobile).some(v=>v.pageWidth>v.width+1||v.treeScroll>v.treeWidth+1||v.levels.some(n=>!n)||v.highlights!==4||v.items.some(r=>!r.width||r.display==='none'||r.visibility==='hidden'||r.left<0||r.right>v.width+1||r.scroll>r.client+1)||(v.tip&&(v.tip.left<0||v.tip.right>v.width+1||v.tip.top<0||v.tip.bottom>844))))throw Error('Mobile controls or rows clipped');
 console.log(JSON.stringify({points:report.points.length,tree:report.tree,highlights:report.highlights,ai:report.ai,aiSelections:report.aiSelections?.length||0,mobile:Object.fromEntries(Object.entries(report.mobile).map(([k,v])=>[k,{pageWidth:v.pageWidth,treeWidth:v.treeWidth,treeScroll:v.treeScroll,levels:v.levels,highlights:v.highlights,items:v.items.length}]))},null,2));
}catch(e){await writeFile(out+(process.env.ZR_EXHAUSTIVE_AI?'/browser-ai-partial.json':process.env.ZR_SKIP_POINTS?'/browser-sample-partial.json':'/browser-partial.json'),JSON.stringify(report,null,2));throw e}
finally{await ref.close();await local.close()}
