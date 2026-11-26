// Compare square-chart display settings in the installed reference and predictive pages.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_ART_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_ART_OUT||'G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-options-v313';
const arts=(process.env.HOROSA_ART_CHOICES||'hellenistic,medieval,northIndian,southIndian').split(',');
const techniques=[
 {key:'decennials',name:'十年大运',local:'.decennials-chart'},
 {key:'prenatalsyzygy',name:'产前朔望',local:'.prenatal-chart'},
 {key:'solarreturn',name:'太阳返照',local:'.direction-return-wheel',views:['返照盘','原命盘']},
 {key:'lunarreturn',name:'月亮返照',local:'.direction-return-wheel',views:['返照盘','原命盘','第二返照盘']},
 {key:'givenyear',name:'流年法',local:'.direction-return-wheel',views:['天象盘','原命盘']},
].filter(tech=>!process.env.HOROSA_ART_TECHNIQUE||tech.key===process.env.HOROSA_ART_TECHNIQUE);
const defaultStars=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','North Node','South Node','Pars Fortuna','Asc','MC'];
const base=[1,2,16,32,128,8192,256];
const states=[['default',base,defaultStars,[]],['no-planets',base.filter(x=>x!==1),defaultStars,[]],['no-degrees',base.filter(x=>x!==8192),defaultStars,[]],['selected',base,['Sun','Moon'],['Pars Spirit']],['empty',base,[],[]]];
const profile={id:'direction-wheel-art-shared-options-v313',name:'共享盘面设置对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const capture=(root,isRef)=>`(()=>{const root=${root};const board=[...root.querySelectorAll('${isRef?'.horosa-wheelart-board,.horosa-wheelart-south-board':'.wheelart-board'}')].find(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0});if(!board)return null;const origin=root.getBoundingClientRect();const box=e=>{const r=e.getBoundingClientRect();return{x:r.x-origin.x,y:r.y-origin.y,w:r.width,h:r.height}};const items=selector=>[...board.querySelectorAll(selector)].map(e=>({text:e.innerText,title:e.title,box:box(e)}));const style=e=>{if(!e)return null;const s=getComputedStyle(e);return Object.fromEntries(['color','backgroundColor','backgroundImage','borderTopColor','borderRadius','fontSize','fontWeight'].map(k=>[k,s[k]]))};return {board:box(board),houses:items('${isRef?'.horosa-india-square-roman':'.wheelart-roman-num,.south-house-roman'}'),signs:items('${isRef?'.horosa-india-diagram-sign,.horosa-india-square-sign':'.wheelart-sign-badge,.south-sign-sym'}'),objects:items('${isRef?'.horosa-india-square-object':'.wheelart-obj-item'}'),styles:{board:style(board),angle:style(board.querySelector('${isRef?'.horosa-wheelart-angle .horosa-india-square-object-name':'.wheelart-obj-item.is-angle .wheelart-obj-glyph'}')),retro:style(board.querySelector('${isRef?'.horosa-india-square-retro':'.wheelart-obj-retro'}')),center:style(board.querySelector('${isRef?'.horosa-india-square-center':'.south-center-box'}'))}}})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
const setArt=async art=>{await Promise.all([
 ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{wheelArt:${JSON.stringify(art)}}});true`),
 local.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('globalSetup')||'{}');s.wheelArt=${JSON.stringify(art)};localStorage.setItem('globalSetup',JSON.stringify(s));window.dispatchEvent(new Event('horosa:global-settings-changed'));return true})()`),
]);await pause(150);};
const setState=async([,flags,stars,lots])=>{await Promise.all([
 ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)},planetDisplay:${JSON.stringify(stars)},lotsDisplay:${JSON.stringify(lots)}}});true`),
 local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});localStorage.setItem('horosa.astro.visibleStars',${JSON.stringify(JSON.stringify(stars))});localStorage.setItem('horosa.astro.visibleLots',${JSON.stringify(JSON.stringify(lots))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));window.dispatchEvent(new Event('horosa:astro-visible-stars-changed'));true`),
]);await pause(200);};
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 for(const tech of techniques){
  await setState(states[0]);await setArt('classic');
  const rp=`document.querySelector('[id$="-panel-${tech.key}"]')`,lp=`document.querySelector('${tech.local}')`;
  await ref.waitFor(`!!document.querySelector('[data-node-key="${tech.key}"] [role="tab"]')`);
  await ref.evaluate(`document.querySelector('[data-node-key="${tech.key}"] [role="tab"]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
  await Promise.all([ref.waitFor(`!!${rp}?.querySelector('svg')`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('svg')`,{timeout:120000})]);await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
  if(tech.key==='lunarreturn'){
   // This profile has two real lunar returns in July 2026.
   const instance=`(()=>{const e=${rp}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection)return s}return null})()`;
   await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')].find(e=>e.innerText.trim()==='1月').querySelector('.ant-select-selector')).dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照日期月份"]');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await Promise.all([ref.waitFor(`!!${instance}?.state?.dirChart?.secLuneReturn&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!![...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()==='第二返照盘')`,{timeout:120000})]);
   await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
  }
  for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
   for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(200);}
   if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
   // Theme color transitions run after the attribute changes.
   await pause(800);
   for(const view of tech.views||['单盘']){
    if(view!=='单盘'){
     await ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
     await local.evaluate(`([...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await pause(200);
    }
    for(const art of arts){
     await setArt(art);
     await Promise.all([ref.waitFor(`[...(${rp}?.querySelectorAll('.horosa-wheelart-board,.horosa-wheelart-south-board')||[])].some(e=>e.getBoundingClientRect().width>0)`),local.waitFor(`!!${lp}?.querySelector('[data-art="${art}"] .wheelart-board')`)]);
     for(const state of states){
      const before=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length;
      await setState(state);
      const requests=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length-before;
      const [a,b]=await Promise.all([ref.evaluate(capture(rp,true)),local.evaluate(capture(lp,false))]);
      const key=`${tech.key}-${view}-${theme}-${art}-${state[0]}`;report[key]={reference:a,local:b,requests};
      for(const group of ['houses','signs','objects']){
       if(a[group].length!==b[group].length||a[group].some((x,i)=>x.text!==b[group][i]?.text||x.title!==b[group][i]?.title))failures.push({key,error:group,reference:a[group],local:b[group]});
       else if(a[group].some((x,i)=>['x','y','w','h'].some(k=>Math.abs(x.box[k]-b[group][i].box[k])>3)))failures.push({key,error:`${group} position`,reference:a[group],local:b[group]});
      }
      for(const [group,keys] of Object.entries({board:['backgroundColor','backgroundImage','borderTopColor','borderRadius'],angle:['color','fontSize','fontWeight'],retro:['color','fontSize'],center:['backgroundColor','backgroundImage','borderTopColor']})){
       const x=a.styles[group],y=b.styles[group];if((!x)!==(!y))failures.push({key,error:`${group} style missing`});else if(x)for(const k of keys)if(x[k]!==y[k])failures.push({key,error:`${group} ${k}`,reference:x[k],local:y[k]});
      }
      if(requests)failures.push({key,error:'settings triggered network request',requests});
      console.log(JSON.stringify({key,referenceObjects:a.objects.length,localObjects:b.objects.length,requests,failures:failures.length}));
     }
    }
   }
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
