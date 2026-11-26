// Compare the zodiacal-release AI selectors with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_HEADER_OUT||'.artifacts/direction-zr-select-visual-v313';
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




 const measure=reference=>`(()=>{const p=${reference?refPanel:"document.querySelector('.zr-panel')"};const arr=${reference?"[...p.querySelectorAll('.ant-divider-inner-text')]":"[...p.querySelectorAll('.zr-periods h3,.zr-settings h3')]"};return arr.map(e=>{const parent=${reference?"e.parentElement":"e"},b=parent.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(e);const t=r.getBoundingClientRect(),s=getComputedStyle(parent),ts=getComputedStyle(e),pseudo=which=>{const x=getComputedStyle(parent,which);return {content:x.content,width:x.width,borderTop:x.borderTop,display:x.display,margin:x.margin}};return {text:e.textContent.trim(),html:parent.outerHTML,box:{x:b.x,y:b.y,w:b.width,h:b.height},textBox:{x:t.x,y:t.y,w:t.width,h:t.height},style:{font:s.font,fontSize:s.fontSize,fontWeight:s.fontWeight,fontFamily:s.fontFamily,lineHeight:s.lineHeight,color:s.color,margin:s.margin,display:s.display,border:s.border},textStyle:{font:ts.font,color:ts.color,padding:ts.padding},before:pseudo('::before'),after:pseudo('::after')}})})()`;
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(400)}
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`)}
  for(const width of [1024,1100,1200,1440,1920]){
   await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
   const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);const bad=[];
   if(a.length!==3||b.length!==3)bad.push('header count');
   for(let n=0;n<Math.min(a.length,b.length);n++){
    const x=a[n],y=b[n];
    if(x.text!==y.text)bad.push(`${n}:text`);
    for(const k of ['x','y','w','h'])if(Math.abs(x.box[k]-y.box[k])>(k==='y'?3:2))bad.push(`${n}:box-${k}`);
    for(const k of ['x','y','w','h'])if(Math.abs(x.textBox[k]-y.textBox[k])>(k==='y'?3:2))bad.push(`${n}:text-${k}`);
    for(const k of ['fontSize','fontWeight','fontFamily','lineHeight'])if(x.style[k]!==y.style[k])bad.push(`${n}:${k}`);
    if(x.textStyle.color!==y.style.color)bad.push(`${n}:color`);
    for(const k of ['before','after']){
     if(x[k].content!==y[k].content||x[k].borderTop!==y[k].borderTop)bad.push(`${n}:${k}-line`);
     if(Math.abs(parseFloat(x[k].width)-parseFloat(y[k].width))>2)bad.push(`${n}:${k}-width`);
    }
   }
   const key=`${theme}-${width}`;report.viewports[key]={reference:a,local:b,bad};if(bad.length)report.failures.push({key,bad});
  }
 }
 await writeFile(`${out}/headers-report.json`,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({cases:Object.keys(report.viewports).length,failures:report.failures.length,examples:report.failures.slice(0,3)}));if(report.failures.length)process.exitCode=1;
}finally{await Promise.all([ref.close(),local.close()]);}
