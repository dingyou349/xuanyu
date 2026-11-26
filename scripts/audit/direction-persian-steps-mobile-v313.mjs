// Exercise Persian step buttons through Chromium touch at phone widths.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PERSIAN_WEB||'http://127.0.0.1:5422';
const out=process.env.HOROSA_PERSIAN_MOBILE_OUT||'G:/CodexTemp/horosa-progressions-verify/persian-step-boundary-mobile-v313';
const profile={id:'persian-step-mobile-v313',name:'波斯步进手机验证',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const bootstrap=`(()=>{localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__stepsCalls=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const c=b?.method==='persianchart'?{datetime:b.params?.datetime,done:false}:null;if(c)window.__stepsCalls.push(c);const r=await f(...a);if(c){c.status=r.status;c.done=true}return r}})()`;
const panel='.direction-persian';
const report=[];await mkdir(out,{recursive:true});
for(const width of [320,360,390]){
 const page=await new BrowserSession().open({width,height:800});
 try{
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:bootstrap});
  await page.navigate(`${web}/#chart/direction`);
  const touch=async expression=>{
   const point=await page.evaluate(`(()=>{const e=${expression};if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,hit:e.contains(document.elementFromPoint(x,y))}})()`);
   if(!point.hit||point.left<0||point.right>width||point.top<0||point.bottom>800)throw Error(`${width}: target outside viewport ${JSON.stringify(point)}`);
   await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});
   await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return point;
  };
  await page.waitFor(`!!document.querySelector('.mobile-ribbon-scroll button')`,{timeout:120000});
  await touch(`[...document.querySelectorAll('.mobile-ribbon-scroll button')].find(e=>e.textContent.trim()==='波斯向运')`);
  await page.waitFor(`!!document.querySelector('${panel} [aria-label="波斯向运目标年份"]')&&window.__stepsCalls.some(x=>x.done&&x.status===200)`,{timeout:120000});
  const setValue=async(label,value,input=false)=>{
   await page.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(panel+' [aria-label="波斯向运目标')}+${JSON.stringify(label)}+'"]');const proto=${input?'HTMLInputElement':'HTMLSelectElement'}.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));${input?"e.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));":''}return true})()`);await pause(100);
  };
  await setValue('年份','1990',true);
  for(const [label,value] of [['月','1'],['日','1'],['小时','12'],['分钟','4']])await setValue(label,value);
  await page.waitFor(`window.__stepsCalls.some(x=>x.done&&x.status===200&&x.datetime==='1990-01-01 12:04')`,{timeout:120000});
  const minus=await touch(`document.querySelector('${panel} [aria-label="波斯向运向前一步"]')`);
  await page.waitFor(`window.__stepsCalls.some(x=>x.done&&x.status===200&&x.datetime==='1990-01-01 12:00')`,{timeout:120000});
  const count=await page.evaluate('window.__stepsCalls.length');
  await touch(`document.querySelector('${panel} [aria-label="波斯向运向前一步"]')`);await pause(400);
  const stopped=await page.evaluate(`({calls:window.__stepsCalls.length,hour:document.querySelector('${panel} [aria-label="波斯向运目标小时"]').value,minute:document.querySelector('${panel} [aria-label="波斯向运目标分钟"]').value})`);
  if(stopped.calls!==count||stopped.hour!=='12'||stopped.minute!=='0')throw Error(`${width}: crossed birth boundary ${JSON.stringify(stopped)}`);
  await setValue('小时','11');await setValue('分钟','50');
  await page.waitFor(`window.__stepsCalls.some(x=>x.done&&x.status===200&&x.datetime==='1990-01-01 11:50')`,{timeout:120000});
  const plus=await touch(`document.querySelector('${panel} [aria-label="波斯向运向后一步"]')`);
  await page.waitFor(`window.__stepsCalls.some(x=>x.done&&x.status===200&&x.datetime==='1990-01-01 11:54')`,{timeout:120000});
  const size=await page.evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);
  if(size.scroll>size.client||minus.width<44||minus.height<44||plus.width<44||plus.height<44)throw Error(`${width}: layout ${JSON.stringify({size,minus,plus})}`);
  await page.screenshot(`${out}/${width}.png`);report.push({width,size,minus,plus,blockedAt:'1990-01-01 12:00',forwardFrom:'1990-01-01 11:50',forwardTo:'1990-01-01 11:54'});
 }finally{await page.close();}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
