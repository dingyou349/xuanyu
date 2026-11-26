// Compare point-radio visual states and text geometry with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_RADIO_OUT||'.artifacts/direction-zr-radio-visual-v313';
const profile={id:'zr-geometry-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={viewports:{},failures:[]};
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
 await Promise.all([ref.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('reference font unavailable');return true})`),local.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('local font unavailable');return true})`)]);


 const measure=reference=>`(()=>{
  const panel=${reference?refPanel:"document.querySelector('.zr-panel')"};
  return [...panel.querySelectorAll(${JSON.stringify(reference?'.horosa-zr-base-radio':'.zr-radio')})].map(label=>{
   const input=label.querySelector('input'),glyph=label.querySelector(${JSON.stringify(reference?':scope > span:last-child > span:first-child':'.zr-glyph')}),word=${reference?"label.querySelector(':scope > span:last-child > span:last-child')":"glyph.nextElementSibling"};
   const radio=${reference?"label.querySelector('.ant-radio-inner')":"input"};
   const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
   const range=document.createRange();range.selectNodeContents(word);const text=[...range.getClientRects()].map(r=>({x:r.x,y:r.y,w:r.width,h:r.height}));
   const s=getComputedStyle(radio),p=getComputedStyle(radio,'::after');
   return {value:input.value,checked:input.checked,radio:box(radio),text,background:s.backgroundColor,border:s.borderColor,borderWidth:s.borderWidth,image:s.backgroundImage,dot:p.backgroundColor,dotOpacity:p.opacity};
  });
 })()`;
 const compare=(key,a,b)=>{
  if(a.length!==23||b.length!==23)report.failures.push({key,reason:'missing radio controls',reference:a.length,local:b.length});
  for(let i=0;i<Math.min(a.length,b.length);i++){
   const x=a[i],y=b[i],bad={};
   if(x.value!==y.value||x.checked!==y.checked)bad.state=[x.value,x.checked,y.value,y.checked];
   for(const axis of ['x','y','w','h'])if(Math.abs(x.radio[axis]-y.radio[axis])>(axis==='y'?3:2))bad['radio'+axis]=[x.radio[axis],y.radio[axis]];
   if(x.text.length!==y.text.length)bad.textLines=[x.text.length,y.text.length];
   else for(let j=0;j<x.text.length;j++)for(const axis of ['x','y'])if(Math.abs(x.text[j][axis]-y.text[j][axis])>3)bad['text'+j+axis]=[x.text[j][axis],y.text[j][axis]];
   if(x.background!==y.background)bad.background=[x.background,y.background];
   if(x.border!==y.border||x.borderWidth!==y.borderWidth)bad.border=[x.border,x.borderWidth,y.border,y.borderWidth];
   if(x.checked&&(!y.image.includes('rgb(24, 144, 255)')||x.dot!=='rgb(24, 144, 255)'||x.dotOpacity!=='1'))bad.dot=[x.dot,x.dotOpacity,y.image];
   if(!x.checked&&y.image!=='none')bad.uncheckedImage=y.image;
   if(Object.keys(bad).length)report.failures.push({key,point:x.value,bad});
  }
 };
 const capture=async(key)=>{
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report.viewports[key]={reference:a,local:b};compare(key,a,b);
 };
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(const width of [1024,1100,1200,1440,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(600);await capture(`${theme}-${width}-fortune`);
   if(width===1440){await Promise.all([ref.screenshot(`${out}/${theme}-reference.png`),local.screenshot(`${out}/${theme}-local.png`)]);}
  }
  for(const [browser,reference] of [[ref,true],[local,false]]){
   const selector=reference?`${refPanel}.querySelector('input[value="Aries"]')`:`document.querySelector('.zr-radio input[value="Aries"]')`;
   await browser.evaluate(`${selector}.click();true`);await browser.waitFor(`${selector}.checked`,{timeout:10000});
  }
  await pause(500);await capture(`${theme}-1920-aries`);
  for(const [browser,reference] of [[ref,true],[local,false]]){
   const selector=reference?`${refPanel}.querySelector('input[value="Pars Fortuna"]')`:`document.querySelector('.zr-radio input[value="Pars Fortuna"]')`;
   await browser.evaluate(`${selector}.click();true`);await browser.waitFor(`${selector}.checked`,{timeout:10000});
  }
 }
 await local.evaluate(`document.querySelector('.zr-radio input[value="Leo"]').focus();true`);
 await local.send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
 await local.send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
 await local.waitFor(`document.querySelector('.zr-radio input[value="Leo"]').checked`,{timeout:10000,label:'keyboard radio selection'});report.keyboard='Leo selected with Space';
 await writeFile(`${out}/radio-visual-report.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({cases:Object.keys(report.viewports),keyboard:report.keyboard,failures:report.failures.length,examples:report.failures.slice(0,4)}));
 if(report.failures.length)process.exitCode=1;
} finally {await Promise.all([ref.close(),local.close()]);}
