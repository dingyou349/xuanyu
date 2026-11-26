// Exercise release direction/projection controls in a production browser and
// compare every returned event with the installed 3.13 endpoint.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect} from './lib/xq-select.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_RELEASE_WEB||'http://127.0.0.1:5279';
const api=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_RELEASE_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-release-ui-v313';
await mkdir(out,{recursive:true});
const profile={id:'release-ui-v313',name:'释放主限对照',gender:'male',date:'1990-03-15',time:'12:30:00',zone:'+08:00',latitude:39.9,longitude:116+28/60,createdAt:1,updatedAt:1};
const browser=await new BrowserSession().open();
const report={cases:[],mobile:[],failures:[]};
const select=`(e,v)=>{if(!e)throw Error('select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('change',{bubbles:true}))}`;
const toolbarSelect=label=>`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)})?.querySelector('select')`;
async function set(expr,value){await browser.evaluate(`(${select})(${expr},${JSON.stringify(value)});true`);await pause(200);}
async function touch(expr){
 await browser.evaluate(`(()=>{const e=${expr};if(!e)throw Error('touch target missing');e.scrollIntoView({block:'center',behavior:'instant'});return true})()`);
 await pause(150);
 const rect=await browser.evaluate(`(()=>{const e=${expr},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!hit||!(e===hit||e.contains(hit)))throw Error('touch target obscured');return {x,y,width:r.width,height:r.height}})()`);
 await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x,y:rect.y}]});
 await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return rect;
}
async function compare(name,start,expectedType,expectedProjection){
 await browser.waitFor(`window.__pdResults.length>${start}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const item=await browser.evaluate(`window.__pdResults[${start}]`),params=item.params,rows=item.response?.Result?.pd||item.response?.Result?.pdlist;
 if(params.pdFramework!=='release'||params.pdtype!==expectedType||params.pdProjection!==expectedProjection||!Array.isArray(rows)||!rows.length)throw Error(`${name}: missing requested result`);
 const response=await fetch(`${api}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(params),signal:AbortSignal.timeout(120000)});
 const source=await response.json(),expected=source.pd;
 if(!response.ok||!Array.isArray(expected))throw Error(`${name}: source result missing`);
 const differences=[];
 if(rows.length!==expected.length)differences.push({length:[expected.length,rows.length]});
 for(let i=0;i<Math.min(rows.length,expected.length);i++)
  if(Math.abs(Number(rows[i][0])-Number(expected[i][0]))>1e-7||rows[i].slice(1).some((x,j)=>x!==expected[i][j+1]))differences.push({index:i,reference:expected[i],native:rows[i]});
 const view=await browser.evaluate(`(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,note:document.querySelector('[aria-label="主限框架说明"]')?.innerText,rows:[...document.querySelectorAll('.horosa-pd-pixel-table tbody tr')].filter(e=>e.querySelector('button.pd-event-action')).map(e=>({seq:Number(e.querySelector('button.pd-event-action').getAttribute('aria-label').match(/第(\\d+)条/)[1]),date:e.querySelector('.date-cell')?.innerText.trim()})),cards:[...document.querySelectorAll('.pd-event-stream-card')].map(e=>e.innerText)}))()`);
 if(differences.length||!view.note?.includes('释放框架')||view.width>view.viewport)throw Error(`${name}: comparison, note or width mismatch: ${JSON.stringify(differences.slice(0,2))}`);
 if(view.rows.some(row=>rows[row.seq-1]?.[4]!==row.date))throw Error(`${name}: displayed dates differ`);
 const result={name,params,rows:rows.length,category:rows[0][3],differenceCount:differences.length,tableRows:view.rows.length,cardRows:view.cards.length,width:view.width};
 report.cases.push(result);console.log(JSON.stringify(result));return result;
}
async function desktop(name,type,projection){
 await set(`document.querySelector('[aria-label="主限计算框架"]')`,'release');
 await set(toolbarSelect('方向'),type);
 await set(toolbarSelect('弧算法'),projection);
 const n=await browser.evaluate('window.__pdResults.length');
 await browser.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 return compare(name,n,type,projection);
}
try{
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await browser.navigate(`${web}/#chart/direction`);await browser.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await browser.evaluate(`(()=>{const f=window.fetch;window.__pdResults=[];window.fetch=async function(input,init){let p;try{if(String(input).includes('/api/v1/predict/native')&&init?.body)p=JSON.parse(init.body)}catch{}const r=await f.apply(this,arguments);if(p?.method==='primary_direction')r.clone().json().then(response=>window.__pdResults.push({params:p.params,response}));return r};return true})()`);
 await browser.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await browser.waitFor(`window.__pdResults.length>0&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 for(const type of [0,1,4])await desktop(`tropical-${type}`,type,'ptolemy');
 await browser.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await browser.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`);
 await browser.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
 await browser.waitFor(`!!document.querySelector('[aria-label="星运黄道模式"]')`);
 await chooseXQSelect(browser,'星运黄道模式','1');
 await browser.waitFor(`!!document.querySelector('[aria-label="星运岁差制"]')`);
 await chooseXQSelect(browser,'星运岁差制','fagan_bradley');
 await browser.evaluate(`document.querySelector('.pd-modal-dialog .modal-footer button').click();true`);
 await browser.waitFor(`!document.querySelector('.pd-modal-dialog.small')`,{timeout:120000});
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 for(const type of [0,1,4]){
  const item=await desktop(`sidereal-topocentric-${type}`,type,'topocentric');
  if(item.params.siderealAyanamsa!=='fagan_bradley'||Number(item.params.zodiacal)!==1)throw Error('sidereal natal request missing');
 }
 await browser.screenshot(`${out}/desktop.png`);
 for(const width of [320,390]){
  await browser.resize(width,900);
  await touch(`document.querySelector('.mobile-filter-open-btn')`);
  await browser.waitFor(`!!document.querySelector('[aria-label="主限法运算参数配置"]')`);
  const metrics=await browser.evaluate(`(()=>{const a=document.querySelector('[aria-label="手机主限计算框架"]'),b=document.querySelector('[aria-label="手机主限方向"]');return {framework:a.value,direction:b.value,frameworkHeight:a.getBoundingClientRect().height,directionHeight:b.getBoundingClientRect().height}})()`);
  if(metrics.framework!=='release'||metrics.direction!=='4')throw Error('mobile settings did not persist');
  await set(`document.querySelector('[aria-label="手机主限方向"]')`,'1');
  const n=await browser.evaluate('window.__pdResults.length');
  const rect=await touch(`document.querySelector('.drawer-submit-btn')`);
  const item=await compare(`mobile-${width}`,n,1,'topocentric');
  const cards=await browser.evaluate(`document.querySelectorAll('.pd-event-stream-card').length`);
  if(!cards||rect.height<44)throw Error('mobile results or touch target missing');
  report.mobile.push({width,metrics,submitHeight:rect.height,cards,rows:item.rows});
  await browser.screenshot(`${out}/mobile-${width}.png`);
  if(width===320){
   await touch(`document.querySelector('.mobile-filter-open-btn')`);
   await set(`document.querySelector('[aria-label="手机主限方向"]')`,'4');
   const before=await browser.evaluate('window.__pdResults.length');await touch(`document.querySelector('.drawer-submit-btn')`);
   await compare('mobile-restore',before,4,'topocentric');
  }
 }
}catch(error){report.failures.push(String(error));report.diagnostics=await browser.evaluate(`({body:document.body?.innerText?.slice(0,5000)})`).catch(()=>null);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close();}
