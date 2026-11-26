// Touch-switch the visited panels at narrow widths, including an edited form.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_REVISIT_WEB||'http://127.0.0.1:5250';
const out=process.env.HOROSA_REVISIT_OUT||'G:/CodexTemp/horosa-progressions-verify/timed-revisit-mobile-v313';
const profile={id:'timed-revisit-mobile',name:'推运手机切页',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const bootstrap=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D;localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});const f=window.fetch.bind(window);window.__timedCalls=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};const c=body?.method?{body,done:false}:null;if(c)window.__timedCalls.push(c);const r=await f(...a);if(c){c.status=r.status;try{c.response=await r.clone().json()}catch{}c.done=true}return r}})()`;
const specs=[{name:'小限法',label:'小限',method:'profection',chart:'小限'},{name:'太阳弧',label:'太阳弧',method:'solar_arc',chart:'太阳弧'}];
const report=[];await mkdir(out,{recursive:true});
for(const width of [320,360,390]){
 const page=await new BrowserSession().open({width,height:800});
 try{
  await page.send('Page.addScriptToEvaluateOnNewDocument',{source:bootstrap});await page.navigate(`${web}/#chart/direction`);
  const touchTab=async name=>{const point=await page.evaluate(`(()=>{const e=[...document.querySelectorAll('.mobile-ribbon-scroll button')].find(x=>x.textContent.trim()===${JSON.stringify(name)});if(!e)throw Error('tab not found');e.scrollIntoView({block:'nearest',inline:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
  const select=async(label,value)=>page.evaluate(`(()=>{const e=document.querySelector('[aria-label="${label}"]');if(!e)throw Error('missing '+${JSON.stringify(label)});Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  await page.waitFor(`!!document.querySelector('.mobile-ribbon-scroll button')`,{timeout:120000});
  for(const t of specs){
   await touchTab(t.name);await page.waitFor(`window.__timedCalls.some(x=>x.done&&x.body.method===${JSON.stringify(t.method)})&&document.querySelectorAll('[data-chart="${t.chart}"][data-body]').length>0`,{timeout:120000});
   await select(`${t.label}目标秒`,'37');await page.waitFor(`window.__timedCalls.some(x=>x.done&&x.body.method===${JSON.stringify(t.method)}&&x.body.params.datetime.endsWith(':37'))`,{timeout:120000});
   await select(`${t.label}步长`,'1d');await select(`${t.label}相位容许度`,'2.5');
   const before=await page.evaluate(`window.__timedCalls.filter(x=>x.body.method===${JSON.stringify(t.method)}).length`);
   await touchTab('主限法');await touchTab(t.name);
   await page.waitFor(`window.__timedCalls.filter(x=>x.body.method===${JSON.stringify(t.method)}&&x.done).length>${before}&&document.querySelectorAll('[data-chart="${t.chart}"][data-body]').length>0`,{timeout:120000});await pause(250);
   const state=await page.evaluate(`(()=>{const e=document.querySelector('.direction-profection'),r=e.getBoundingClientRect(),c=window.__timedCalls.filter(x=>x.body.method===${JSON.stringify(t.method)});return {calls:c.length-${before},orb:document.querySelector('[aria-label="${t.label}相位容许度"]').value,step:document.querySelector('[aria-label="${t.label}步长"]').value,second:document.querySelector('[aria-label="${t.label}目标秒"]').value,request:c.at(-1).body.params,status:c.at(-1).status,code:c.at(-1).response?.ResultCode,wheelCount:document.querySelectorAll('[data-chart="${t.chart}"][data-body]').length,page:{client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth},panel:{left:r.left,right:r.right}}})()`);
   if(state.calls!==1||state.orb!=='2.5'||state.step!=='1d'||state.second!=='0'||state.request.asporb!==2.5||!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(state.request.datetime)||state.status!==200||Number(state.code)!==0||!state.wheelCount||state.page.scroll>state.page.client||state.panel.left<0||state.panel.right>width)throw Error(`${width} ${t.name}: ${JSON.stringify(state)}`);
   await page.screenshot(`${out}/${width}-${t.method}.png`);report.push({width,technique:t.method,...state});
  }
 }finally{await page.close();}
}
await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report));
