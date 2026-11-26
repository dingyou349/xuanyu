// Compare zodiacal-release tree rendering and selection with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_TREE_OUT||'.artifacts/direction-zr-tree-visual-v313';
const profile={id:'zr-geometry-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={viewports:{},mobile:{},failures:[]};
try {
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await ref.waitFor(`${refPanel}?.querySelectorAll('.horosa-zr-base-radio').length===23`,{timeout:120000,label:'reference point radios'});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await local.waitFor(`document.querySelectorAll('.zr-radio').length===23`,{timeout:120000,label:'local point radios'});
 try {
  await local.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"]')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000,label:'local complete release data'});
 } catch(error) {
  const state=await local.evaluate(`({status:document.querySelector('.zr-periods [role="status"]')?.textContent,alert:document.querySelector('.zr-periods [role="alert"]')?.textContent,rows:document.querySelectorAll('.zr-tree [data-zr-level="1"]').length})`);
  throw Error(`${error.message}: ${JSON.stringify(state)}`);
 }
 await Promise.all([ref.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('reference font unavailable');return true})`),local.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('local font unavailable');return true})`)]);

 const measure=reference=>`(()=>{const p=${reference?refPanel:"document.querySelector('.zr-panel')"},t=${reference?"p.querySelector('.horosa-zodiacal-release-tree-scroll')":"p.querySelector('.zr-tree')"},rows=[...t.querySelectorAll(${JSON.stringify(reference?'.ant-tree-treenode:not([aria-hidden])':'.zr-row')})];const box=e=>{if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e),tbox=t.getBoundingClientRect();return {rect:{x:r.x-tbox.x,y:r.y-tbox.y,w:r.width,h:r.height},css:Object.fromEntries(['fontSize','fontFamily','lineHeight','color','backgroundColor','border','borderRadius','padding'].map(k=>[k,s[k]]))}};return {tree:box(t),rows:rows.map(row=>{const wrap=row.querySelector(${JSON.stringify(reference?'.ant-tree-node-content-wrapper':'.zr-node')}),label=${reference?"row.querySelector('.ant-tree-title > div')":"row.querySelector('.zr-node-label')||wrap"},toggle=row.querySelector(${JSON.stringify(reference?'.ant-tree-switcher':'.zr-toggle,.zr-toggle-space')});return {text:label.textContent.replace(/\\s/g,''),label:box(label),wrap:box(wrap),toggle:box(toggle),icon:box(toggle?.querySelector('svg')),truncated:(()=>{let e=${reference?"[...label.querySelectorAll('span')].find(e=>e.textContent==='（截）')":"label.querySelector('.zr-truncated')"};return e?getComputedStyle(e).opacity:null})(),selected:${reference?"wrap.classList.contains('ant-tree-node-selected')":"row.classList.contains('is-selected')"}}})}})()`;
 const errors=[]; const check=(condition,label,detail)=>{if(!condition)errors.push({label,detail})};
 const near=(a,b,tol=1)=>Math.abs(a-b)<=tol;
 const compare=(label,a,b)=>{
  check(a.rows.length===b.rows.length,`${label}:count`,[a.rows.length,b.rows.length]);
  for(const k of ['fontSize','fontFamily','color','backgroundColor','border','borderRadius','padding'])check(a.tree.css[k]===b.tree.css[k],`${label}:tree:${k}`,[a.tree.css[k],b.tree.css[k]]);
  for(let i=0;i<Math.min(a.rows.length,b.rows.length);i++){
   const x=a.rows[i],y=b.rows[i];check(x.text===y.text,`${label}:row${i}:text`,[x.text,y.text]);
   for(const k of ['fontSize','fontFamily','lineHeight','color','backgroundColor','padding'])check(x.label.css[k]===y.label.css[k],`${label}:row${i}:label:${k}`,[x.label.css[k],y.label.css[k]]);
   for(const k of ['x','y','w','h'])for(const part of ['toggle','wrap','label'])check(near(x[part].rect[k],y[part].rect[k],k==='w'?2:1.1),`${label}:row${i}:${part}:${k}`,[x[part].rect[k],y[part].rect[k]]);
   check(Boolean(x.icon)===Boolean(y.icon),`${label}:row${i}:icon-present`,[Boolean(x.icon),Boolean(y.icon)]);
   if(x.icon&&y.icon)for(const k of ['x','y','w','h'])check(near(x.icon.rect[k],y.icon.rect[k],1.1),`${label}:row${i}:icon:${k}`,[x.icon.rect[k],y.icon.rect[k]]);
   if(x.text.includes('（截）')){check(Boolean(x.truncated)===Boolean(y.truncated),`${label}:row${i}:truncated-present`,[x.truncated,y.truncated]);if(x.truncated&&y.truncated)check(x.truncated===y.truncated,`${label}:row${i}:truncated-opacity`,[x.truncated,y.truncated]);}
   check(x.selected===y.selected,`${label}:row${i}:selected`,[x.selected,y.selected]);
   if(x.selected&&y.selected)check(x.wrap.css.backgroundColor===y.wrap.css.backgroundColor,`${label}:row${i}:selected-bg`,[x.wrap.css.backgroundColor,y.wrap.css.backgroundColor]);
  }
 };
 const read=async label=>{const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);compare(label,a,b);return {a,b}};
 const select=async idx=>{await ref.evaluate(`${refPanel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')[${idx}].click();true`);await local.evaluate(`document.querySelectorAll('.zr-tree .zr-node')[${idx}].click();true`);await pause(450);};
 const highlights=async()=>{const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];return Promise.all([ref.evaluate(`(()=>{let g=${refPanel}.querySelector('svg > g > g');return [...g.children].map((n,i)=>({index:i,hl:[...n.querySelectorAll(':scope > path')].map(p=>p.getAttribute('fill-opacity')).find(v=>v==='0.26'||v==='0.13')})).filter(x=>x.hl)})()`),local.evaluate(`([...document.querySelectorAll('[data-zr-highlight]')].map(e=>({index:${JSON.stringify(signs)}.indexOf(e.getAttribute('data-zr-sign')),hl:e.getAttribute('fill-opacity')})))`)]);};
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(let level=1;level<=3;level++){
   await ref.evaluate(`(()=>{let e=${refPanel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-switcher')[${level-1}];if(e.classList.contains('ant-tree-switcher_close'))e.click();return true})()`);
   await local.evaluate(`(()=>{let li=document.querySelector('[data-zr-level="${level}"]');if(li.getAttribute('aria-expanded')!=='true')li.querySelector(':scope > .zr-row .zr-toggle').click();return true})()`);await pause(300);
  }
  for(const width of [1024,1100,1200,1440,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(400);
   let base=await read(`${theme}-${width}-expanded`);report.viewports[`${theme}-${width}`]={rows:base.a.rows.length,truncated:base.a.rows.filter(row=>row.truncated!==null).length};
   for(const [step,index] of [['select',3],['deselect',3],['lb-select',15],['lb-deselect',15]]){
    await select(index);await read(`${theme}-${width}-${step}`);
    const [a,b]=await highlights();check(JSON.stringify(a)===JSON.stringify(b),`${theme}-${width}-${step}:wheel`,[a,b]);
   }
  }
 }
 for(const [mobileIndex,width] of [320,390,768].entries()){
  await local.resize(width,844);await pause(400);
  for(let level=1;level<=3;level++){
   const expr=`(()=>{const li=document.querySelector('[data-zr-level="${level}"]'),e=li.querySelector(':scope > .zr-row .zr-toggle');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height,open:li.getAttribute('aria-expanded')==='true'}})()`;
   const p=await local.evaluate(expr);check(p.w>=44&&p.h>=44,`mobile-${width}-toggle-${level}:size`,p);
   if(!p.open){await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await local.waitFor(`document.querySelector('[data-zr-level="${level}"]').getAttribute('aria-expanded')==='true'`);}
  }
  const p=await local.evaluate(`(()=>{const li=document.querySelectorAll('[data-zr-level="4"]')[${mobileIndex}],e=li.querySelector(':scope > .zr-row .zr-node');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}})()`);
  check(p.w>=44&&p.h>=44,`mobile-${width}-node:size`,p);await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:p.x,y:p.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await local.waitFor(`document.querySelectorAll('[data-zr-level="4"]')[${mobileIndex}].getAttribute('aria-selected')==='true'`);
  const state=await local.evaluate(`(()=>{const e=document.querySelector('.zr-tree');return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,treeWidth:e.clientWidth,treeScroll:e.scrollWidth,highlights:document.querySelectorAll('[data-zr-highlight]').length}})()`);
  check(state.pageWidth<=width+1&&state.treeScroll<=state.treeWidth+1&&state.highlights===4,`mobile-${width}:layout`,state);report.mobile[width]={toggleAndNode:p,...state};
 }
 report.failures=errors;await writeFile(`${out}/tree-visual-report.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({desktopCases:Object.keys(report.viewports).length,mobileCases:Object.keys(report.mobile).length,failures:errors.length,examples:errors.slice(0,12)}));if(errors.length)process.exitCode=1;
}finally{await Promise.all([ref.close(),local.close()]);}
