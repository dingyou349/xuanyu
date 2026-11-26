// Compare visible aspect markers on the installed and local prenatal wheels.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PRENATAL_WEB||'http://127.0.0.1:5397';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_PRENATAL_ASPECT_OUT||'G:/CodexTemp/horosa-progressions-verify/prenatal-aspects-v313';
const profile={id:'prenatal-aspects-v313',name:'产前朔望相位对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-prenatalsyzygy"]')`,lp=`document.querySelector('.prenatal-panel')`;
const inst=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownSyzygy&&s.shownChart)return s}return null})()`;
const measure=reference=>`(()=>{
 const root=${reference?`${rp}.querySelector('.ant-spin-container>.ant-row')`:lp},svg=root.querySelector('svg'),origin=root.getBoundingClientRect();
 const texts=${reference?`[...svg.querySelectorAll('text')].filter(e=>getComputedStyle(e).fontFamily.includes('ywastrochart')&&parseFloat(getComputedStyle(e).fontSize)===10&&/^[MWPSR]$/.test(e.textContent.trim()))`:`[...svg.querySelectorAll('[data-single-aspect] text')]`};
 function rulesFor(e){const found=[];function scan(rules){for(const rule of rules){if(rule.cssRules){try{scan(rule.cssRules)}catch{}continue}if(!rule.selectorText)continue;try{if(e.matches(rule.selectorText)&&['stroke','font-size','transform'].some(k=>rule.style?.getPropertyValue(k)))found.push({selector:rule.selectorText,css:rule.style.cssText})}catch{}}}for(const sheet of document.styleSheets)try{scan(sheet.cssRules)}catch{}return found}
 return texts.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),m=e.getScreenCTM();return {text:e.textContent.trim(),box:{x:r.x-origin.x,y:r.y-origin.y,w:r.width,h:r.height},fontSize:parseFloat(s.fontSize),screenFont:parseFloat(s.fontSize)*Math.hypot(m.a,m.b),angle:Math.atan2(m.b,m.a)*180/Math.PI,fill:s.fill,stroke:s.stroke,html:e.outerHTML,parent:e.parentElement.outerHTML.slice(0,600),rules:rulesFor(e)}})
})()`;
const measureAll=reference=>`(()=>{
 const root=${reference?`${rp}.querySelector('.ant-spin-container>.ant-row')`:lp},svg=root.querySelector('svg'),origin=root.getBoundingClientRect();
 return [...svg.querySelectorAll('text')].filter(e=>e.textContent.trim()).map(e=>{const s=getComputedStyle(e),m=e.getScreenCTM(),p=new DOMPoint(Number(e.getAttribute('x')||0),Number(e.getAttribute('y')||0)).matrixTransform(m);return{text:e.textContent.trim(),x:p.x-origin.x,y:p.y-origin.y,size:parseFloat(s.fontSize)*Math.hypot(m.a,m.b),angle:Math.atan2(m.b,m.a)*180/Math.PI,fill:s.fill,stroke:s.stroke,weight:s.fontWeight,html:e.outerHTML}})
})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={widths:{},failures:[]};
await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="prenatalsyzygy"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="prenatalsyzygy"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='产前朔望')).click();true`);
 await Promise.all([ref.waitFor(`!!${inst}?.shownChart()?.chart&&!${inst}.state.loading`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('.prenatal-chart [data-single-aspect]')`,{timeout:180000})]);
 for(const [theme,localTheme] of [['dark','ink'],['light','paper']]){
  for(let i=0;i<3&&await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme;i++){await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);await pause(500);}
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme)throw Error(`reference theme ${theme} unavailable`);
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==localTheme){await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);await local.waitFor(`document.documentElement.getAttribute('data-theme')==='${localTheme}'`);}
  await pause(800);
  for(const [state,flags] of [['shown',[1,2,16,32,128,8192,256]],['hidden',[1,16,32,128,8192,256]]]){
   await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
   await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(700);
   for(const width of [1024,1440,1920]){
    await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(500);
    const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);const key=`${theme}-${state}-${width}`;report.widths[key]={reference:a,local:b};
    if((state==='shown'&&!a.length)||(state==='hidden'&&(a.length||b.length))||a.length!==b.length)report.failures.push({key,error:'count',reference:a.length,local:b.length});
    a.forEach((x,i)=>{const y=b[i];if(!y||x.text!==y.text||x.fill!==y.fill||x.stroke!==y.stroke||Math.abs(x.screenFont-y.screenFont)>0.75||Math.abs(x.angle-y.angle)>1||['x','y','w','h'].some(k=>Math.abs(x.box[k]-y.box[k])>1.5))report.failures.push({key,index:i,reference:x,local:y})});
    if(state==='shown'&&width===1440){
     const [allRef,allLocal]=await Promise.all([ref.evaluate(measureAll(true)),local.evaluate(measureAll(false))]);const remaining=[...allLocal],missing=[],different=[];
     for(const item of allRef){const candidates=remaining.map((v,i)=>({v,i,d:Math.hypot(v.x-item.x,v.y-item.y)})).filter(x=>x.v.text===item.text).sort((a,b)=>a.d-b.d);const match=candidates[0];if(!match){missing.push(item);continue}remaining.splice(match.i,1);const other=match.v,angle=Math.abs(((item.angle-other.angle+540)%360)-180);if(match.d>2||Math.abs(item.size-other.size)>1||angle>1||item.fill!==other.fill||item.stroke!==other.stroke||item.weight!==other.weight)different.push({reference:item,local:other,distance:match.d,angle});}
     report.widths[key].all={reference:allRef,local:allLocal,missing,different,extra:remaining};
     if(missing.length||different.length||remaining.length)report.failures.push({key,error:'all-text',missing:missing.length,different:different.length,extra:remaining.length});
    }
   }
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({widths:Object.keys(report.widths),counts:Object.fromEntries(Object.entries(report.widths).map(([w,x])=>[w,[x.reference.length,x.local.length]])),failures:report.failures.length,example:report.failures[0]}));
if(report.failures.length)process.exitCode=1;
