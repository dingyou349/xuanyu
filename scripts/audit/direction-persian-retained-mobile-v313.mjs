// Touch the Persian tab, its step button and its details on narrow viewports.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5421';
const out=process.env.HOROSA_PERSIAN_MOBILE_OUT||'G:/CodexTemp/horosa-progressions-verify/persian-retained-mobile-v313';
const profile={id:'persian-retained-mobile',name:'波斯向运手机切页',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const bootstrap=`(()=>{localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__persianCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const c=b?.method==='persianchart'?{done:false,body:b}:null;if(c)window.__persianCalls.push(c);const r=await f(...a);if(c){c.status=r.status;c.done=true}return r}})()`;
const panel=`document.querySelector('.direction-persian')`;
const wheel=`[...${panel}.querySelectorAll('[data-chart="向运"][data-body]')].map(e=>({body:e.getAttribute('data-body'),longitude:e.getAttribute('data-longitude')}))`;
const report={cases:[],error:null};await mkdir(out,{recursive:true});
try{
 for(const width of [320,360,390]){
  const page=await new BrowserSession().open({width,height:844});
  try{
   await page.send('Page.addScriptToEvaluateOnNewDocument',{source:bootstrap});
   await page.navigate(`${web}/#chart/direction`);
   const touch=async expression=>{
    const point=await page.evaluate(`(()=>{const e=${expression};if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height}})()`);
    await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});
    await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return point;
   };
   const tab=name=>touch(`[...document.querySelectorAll('.mobile-ribbon-scroll button')].find(x=>x.textContent.trim()===${JSON.stringify(name)})`);
   await page.waitFor(`!!document.querySelector('.mobile-ribbon-scroll button')`,{timeout:120000});await tab('波斯向运');
   await page.waitFor(`window.__persianCalls.some(x=>x.done&&x.status===200)&&!!${panel}&&${wheel}.length>0`,{timeout:120000});
   const initial=await page.evaluate('window.__persianCalls.length');
   await page.evaluate(`(()=>{const change=(label,value)=>{const e=${panel}.querySelector('[aria-label="波斯向运'+label+'"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,value);e.dispatchEvent(new Event('change',{bubbles:true}))};change('年弧口径','naibod');change('步长','1y');return true})()`);
   await page.waitFor(`window.__persianCalls.length>${initial}&&window.__persianCalls.at(-1).done`,{timeout:120000});
   const previous=await page.evaluate('window.__persianCalls.length');
   const stepTouch=await touch(`${panel}.querySelector('[aria-label="波斯向运向后一步"]')`);
   await page.waitFor(`window.__persianCalls.length>${previous}&&window.__persianCalls.at(-1).done&&window.__persianCalls.at(-1).status===200`,{timeout:120000});
   await page.waitFor(`${wheel}.length>0`,{timeout:120000});
   const detailTouch=await touch(`${panel}.querySelector('.persian-extra summary')`);
   const before=await page.evaluate(`(()=>{const p=${panel},table=p.querySelector('.persian-full-table');table.scrollTop=70;window.__persianPanel=p;return{calls:window.__persianCalls.length,wheel:${wheel},rate:p.querySelector('[aria-label="波斯向运年弧口径"]').value,step:p.querySelector('[aria-label="波斯向运步长"]').value,open:p.querySelector('.persian-extra').open,scroll:table.scrollTop}})()`);
   await tab('主限法');await page.waitFor(`${panel}.closest('main').hidden`);
   const away=await page.evaluate(`([...document.querySelectorAll('main.direction-stage-main')].map(e=>({hidden:e.hidden,display:getComputedStyle(e).display,width:e.getBoundingClientRect().width})))`);
   if(away.filter(p=>!p.hidden).length!==1||away.some(p=>p.hidden&&(p.display!=='none'||p.width!==0)))throw Error(`${width}: hidden panel takes layout space`);
   await tab('波斯向运');await page.waitFor(`!${panel}.closest('main').hidden`);await pause(500);
   const after=await page.evaluate(`(()=>{const p=${panel},r=p.getBoundingClientRect();return{same:p===window.__persianPanel,calls:window.__persianCalls.length,wheel:${wheel},rate:p.querySelector('[aria-label="波斯向运年弧口径"]').value,step:p.querySelector('[aria-label="波斯向运步长"]').value,open:p.querySelector('.persian-extra').open,scroll:p.querySelector('.persian-full-table').scrollTop,page:{client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth},panel:{left:r.left,right:r.right}}})()`);
   if(!after.same||after.calls!==before.calls||JSON.stringify(after.wheel)!==JSON.stringify(before.wheel)||after.rate!=='naibod'||after.step!=='1y'||!before.open||!after.open||after.scroll!==before.scroll||after.page.scroll>after.page.client||after.panel.left<0||after.panel.right>width||stepTouch.width<44||stepTouch.height<44||detailTouch.height<44)throw Error(`${width}: ${JSON.stringify({before,after,stepTouch,detailTouch})}`);
   await page.screenshot(`${out}/${width}.png`);report.cases.push({width,before,after,away,stepTouch,detailTouch});
   console.log(JSON.stringify({width,calls:after.calls,wheelCount:after.wheel.length,same:after.same}));
  }finally{await page.close();}
 }
}catch(error){report.error=String(error);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));}
