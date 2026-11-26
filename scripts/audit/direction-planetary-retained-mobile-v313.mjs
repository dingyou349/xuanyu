// Switch the visited planetary-arc tab with touch at narrow viewport widths.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_REVISIT_WEB||'http://127.0.0.1:5395';
const out=process.env.HOROSA_REVISIT_OUT||'G:/CodexTemp/horosa-progressions-verify/planetary-retained-mobile-v313';
const profile={id:'planetary-retained-mobile',name:'行星弧手机切页',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const bootstrap=`(()=>{localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__arcCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const c=b?.method==='planetary_arc'?{done:false}:null;if(c)window.__arcCalls.push(c);const r=await f(...a);if(c){c.status=r.status;c.done=true}return r}})()`;
const wheel=`[...document.querySelectorAll('.direction-planetary-arc [data-chart="行星弧"][data-body]')].map(e=>({body:e.getAttribute('data-body'),longitude:e.getAttribute('data-longitude')}))`;
const report=[];await mkdir(out,{recursive:true});
for(const width of [320,360,390]){
 const page=await new BrowserSession().open({width,height:800});
 try{
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:bootstrap});
  await page.navigate(`${web}/#chart/direction`);
  const touchTab=async name=>{
   const point=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('.mobile-ribbon-scroll button')].find(x=>x.textContent.trim()===${JSON.stringify(name)});if(!e)throw Error('tab not found');e.scrollIntoView({block:'nearest',inline:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
   await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await page.waitFor(`!!document.querySelector('.mobile-ribbon-scroll button')`,{timeout:120000});
  await touchTab('行星弧');
  await page.waitFor(`window.__arcCalls.some(x=>x.done)&&${wheel}.length>0`,{timeout:120000});
  const before=await page.evaluate(`({calls:window.__arcCalls.length,wheel:${wheel}})`);
  await page.evaluate(`(()=>{const e=document.querySelector('.direction-planetary-arc [aria-label="相位容许度"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'2.5');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await touchTab('主限法');await page.waitFor(`document.querySelector('.direction-planetary-arc')?.closest('main')?.hidden`);
  const away=await page.evaluate(`(()=>{const panels=[...document.querySelectorAll('main.direction-stage-main')];return panels.map(e=>({hidden:e.hidden,display:getComputedStyle(e).display,width:e.getBoundingClientRect().width}))})()`);
  if(away.length<2||away[0].hidden||away.slice(1).some(p=>!p.hidden||p.display!=='none'||p.width!==0))throw Error(`${width}: inactive panels take layout space: ${JSON.stringify(away)}`);
  await touchTab('行星弧');await page.waitFor(`!document.querySelector('.direction-planetary-arc')?.closest('main')?.hidden`);await pause(400);
  const after=await page.evaluate(`(()=>{const e=document.querySelector('.direction-planetary-arc'),r=e.getBoundingClientRect();return {calls:window.__arcCalls.length,wheel:${wheel},orb:e.querySelector('[aria-label="相位容许度"]').value,page:{client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth},panel:{left:r.left,right:r.right}}})()`);
  const same=JSON.stringify(before.wheel)===JSON.stringify(after.wheel);
  const returned=await page.evaluate(`(()=>{const panels=[...document.querySelectorAll('main.direction-stage-main')];return panels.map(e=>({hidden:e.hidden,display:getComputedStyle(e).display,width:e.getBoundingClientRect().width}))})()`);
  if(returned.length<2||returned[1].hidden||returned.filter((_,i)=>i!==1).some(p=>!p.hidden||p.display!=='none'||p.width!==0))throw Error(`${width}: inactive panels take layout space: ${JSON.stringify(returned)}`);
  if(before.calls!==1||after.calls!==1||!same||after.orb!=='2.5'||after.page.scroll>after.page.client||after.panel.left<0||after.panel.right>width)throw Error(`${width}: ${JSON.stringify({before,after,same})}`);
  await page.screenshot(`${out}/${width}.png`);report.push({width,calls:after.calls,wheelCount:after.wheel.length,wheelSame:same,orb:after.orb,page:after.page,panel:after.panel,away,returned});
 }finally{await page.close();}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
