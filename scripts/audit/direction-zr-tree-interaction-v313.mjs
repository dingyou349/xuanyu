// Compare zodiacal-release tree rendering and selection with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_INTERACTION_OUT||'.artifacts/direction-zr-tree-interaction-v313';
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


 const failures=[];
 const check=(condition,label,details)=>{if(!condition)failures.push({label,details})};
 const rows=reference=>reference?`${refPanel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden])')`:`document.querySelectorAll('.zr-tree .zr-row')`;
 const tree=reference=>reference?`${refPanel}.querySelector('.horosa-zodiacal-release-tree-scroll')`:`document.querySelector('.zr-tree')`;
 const element=(reference,index,part)=>`${rows(reference)}[${index}].querySelector('${part==='node'?(reference?'.ant-tree-node-content-wrapper':'.zr-node'):(reference?'.ant-tree-switcher':'.zr-toggle,.zr-toggle-space')}')`;
 const measure=(reference,index)=>`(()=>{const t=${tree(reference)},node=${element(reference,index,'node')},toggle=${element(reference,index,'toggle')};const css=(e,p)=>{const s=getComputedStyle(e,p);return Object.fromEntries(['backgroundColor','borderRadius','boxShadow','width','height','color','transform'].map(k=>[k,s[k]]))};return {node:css(node),label:css(node.querySelector(${JSON.stringify(reference?'.ant-tree-title > div':'.zr-node-label')})),toggle:css(toggle),icon:toggle.querySelector('svg')?css(toggle.querySelector('svg')):null,scrollbar:css(t,'::-webkit-scrollbar'),track:css(t,'::-webkit-scrollbar-track'),thumb:css(t,'::-webkit-scrollbar-thumb'),selected:${reference?"node.classList.contains('ant-tree-node-selected')":"node.closest('.zr-row').classList.contains('is-selected')"},scroll:{height:t.scrollHeight,client:t.clientHeight,top:t.scrollTop}}})()`;
 const compare=async(label,index,{scrollbar=false,selected}={})=>{
  const [a,b]=await Promise.all([ref.evaluate(measure(true,index)),local.evaluate(measure(false,index))]);
  for(const part of index===0?['node','toggle']:['node'])for(const k of ['backgroundColor','borderRadius','boxShadow','color','transform'])check(a[part][k]===b[part][k],`${label}:${part}:${k}`,[a[part][k],b[part][k]]);
  for(const k of ['color','backgroundColor'])check(a.label[k]===b.label[k],`${label}:label:${k}`,[a.label[k],b.label[k]]);
  if(index===0)check(a.icon?.color===b.icon?.color,`${label}:icon:color`,[a.icon?.color,b.icon?.color]);
  if(scrollbar)for(const [part,keys] of Object.entries({scrollbar:['backgroundColor','width','height'],track:['backgroundColor','borderRadius','boxShadow'],thumb:['backgroundColor','borderRadius','boxShadow']}))for(const k of keys)check(a[part][k]===b[part][k],`${label}:${part}:${k}`,[a[part][k],b[part][k]]);
  if(selected!==undefined)check(a.selected===selected&&b.selected===selected,`${label}:selected`,[a.selected,b.selected]);
  (report.observations ||= {})[label]={reference:a,local:b};
  return {reference:a,local:b};
 };
 const moveAway=async()=>{for(const session of [ref,local])await session.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:2,y:2});await pause(450)};
 const hover=async(index,part)=>{
  for(const [session,isRef] of [[ref,true],[local,false]]){
   const pos=await session.evaluate(`(()=>{const e=${element(isRef,index,part)};e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+Math.min(r.height/2,12)}})()`);
   await session.send('Input.dispatchMouseEvent',{type:'mouseMoved',...pos});
  }
  await pause(450);
 };
 const click=async(index,part)=>{
  await hover(index,part);
  for(const [session,isRef] of [[ref,true],[local,false]]){
   const pos=await session.evaluate(`(()=>{const r=${element(isRef,index,part)}.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+Math.min(r.height/2,12)}})()`);
   await session.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...pos});await session.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...pos});
  }
  await pause(450);
 };
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  await pause(500);await moveAway();
  for(let level=1;level<=3;level++){
   await ref.evaluate(`(()=>{const e=${rows(true)}[${level-1}].querySelector('.ant-tree-switcher');if(e.classList.contains('ant-tree-switcher_close'))e.click();return true})()`);
   await local.evaluate(`(()=>{const li=document.querySelector('[data-zr-level="${level}"]');if(li.getAttribute('aria-expanded')!=='true')li.querySelector(':scope > .zr-row .zr-toggle').click();return true})()`);await pause(250);
  }
  for(const width of [1024,1440]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);await moveAway();
   const prefix=`${theme}-${width}`;
   report.viewports[prefix]={};
   for(const index of [0,3]){
    await moveAway();report.viewports[prefix][`row${index}-base`]=await compare(`${prefix}-row${index}-base`,index,{scrollbar:index===0,selected:false});
    await hover(index,'node');await compare(`${prefix}-row${index}-hover-node`,index,{selected:false});
    if(index===0){await hover(index,'toggle');await compare(`${prefix}-row${index}-hover-toggle`,index,{selected:false});}
    await click(index,'node');await moveAway();await compare(`${prefix}-row${index}-selected`,index,{selected:true});
    await hover(index,'node');await compare(`${prefix}-row${index}-selected-hover`,index,{selected:true});
    await click(index,'node');await moveAway();await compare(`${prefix}-row${index}-deselected`,index,{selected:false});
   }
   for(const [session,isRef] of [[ref,true],[local,false]]){
    const pos=await session.evaluate(`(()=>{const t=${tree(isRef)};t.scrollTop=0;const r=t.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+Math.min(200,r.height/2),height:t.scrollHeight,client:t.clientHeight}})()`);
    check(pos.height>pos.client,`${prefix}:scroll-overflow`,pos);
    await session.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:pos.x,y:pos.y});await session.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:pos.x,y:pos.y,deltaX:0,deltaY:500});
   }
   await pause(500);const [a,b]=await Promise.all([ref.evaluate(`${tree(true)}.scrollTop`),local.evaluate(`${tree(false)}.scrollTop`)]);
   check(a>0&&b>0&&Math.abs(a-b)<=2,`${prefix}:wheel-scroll`,[a,b]);report.viewports[prefix].scroll=[a,b];
  }
 }
 report.failures=failures;await writeFile(`${out}/interaction-report.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({desktopCases:Object.keys(report.viewports).length,failures:failures.length,examples:failures.slice(0,14)}));if(failures.length)process.exitCode=1;
}finally{await Promise.all([ref.close(),local.close()]);}
