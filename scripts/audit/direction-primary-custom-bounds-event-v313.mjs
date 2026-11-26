// Verify a custom day/night bounds table through the production UI, the
// installed event list, and selection of a real term in the native chart.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_EVENT_WEB||'http://127.0.0.1:5283';
const ref=process.env.HOROSA_REFERENCE_API||'http://127.0.0.1:8899';
const out=process.env.HOROSA_CUSTOM_OUT||'G:/CodexTemp/horosa-progressions-verify/custom-bounds-event-v313';
await mkdir(out,{recursive:true});
const profile={id:'custom-bounds-event-v313',name:'昼夜界表',gender:'male',date:'1990-01-01',time:'23:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const custom={day:Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]),night:Array.from({length:12},()=>[['saturn',8],['jupiter',7],['mercury',6],['venus',5],['mars',4]])};
const b=await new BrowserSession().open({width:1440,height:900});
const report={failures:[]};
const set=`(e,v)=>{if(!e)throw Error('control missing');let p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,String(v));e.dispatchEvent(new Event(e instanceof HTMLSelectElement?'change':'input',{bubbles:true}))}`;
const group=label=>`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()===${JSON.stringify(label)})`;
async function change(expr,value){await b.evaluate(`(${set})(${expr},${JSON.stringify(value)});true`);await pause(150)}
try{
 await b.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await b.navigate(`${web}/#chart/direction`);await b.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await b.evaluate(`(()=>{const f=window.fetch;window.__trace=[];window.fetch=async function(input,init){let p;try{p=JSON.parse(init?.body||'{}')}catch{}const r=await f.apply(this,arguments);if(['primary_direction','primary_directed_chart'].includes(p?.method))r.clone().json().then(response=>window.__trace.push({...p,response}));return r};return true})()`);
 await b.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法')).click();true`);
 await b.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await change(`document.querySelector('[aria-label="主限计算框架"]')`,'bounds');
 await change(`${group('年数')}?.querySelector('input')`,10);
 await b.evaluate(`document.querySelector('.pd-extension-trigger').click();true`);
 await b.waitFor(`!!document.querySelector('[aria-label="主限界表版本"]')`);
 await change(`document.querySelector('[aria-label="主限界表版本"]')`,4);
 await b.evaluate(`document.querySelector('.pd-modal-dialog .close-btn').click();true`);
 await b.waitFor(`!!document.querySelector('[aria-label="主限自定义界表JSON"]')`);
 await change(`document.querySelector('[aria-label="主限自定义界表JSON"]')`,JSON.stringify(custom));
 const before=await b.evaluate('window.__trace.length');
 await b.evaluate(`document.querySelector('.pd-calc-btn').click();true`);
 await b.waitFor(`window.__trace.slice(${before}).some(x=>x.method==='primary_direction'&&x.response)&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 const call=await b.evaluate(`window.__trace.slice(${before}).findLast(x=>x.method==='primary_direction'&&x.response)`),p=call.params,rows=call.response.Result?.pd||call.response.Result?.pdlist;
 if(p.pdFramework!=='bounds'||p.termsVariant!==4||JSON.stringify(p.customTermsDay)!==JSON.stringify(custom.day)||JSON.stringify(p.customTermsNight)!==JSON.stringify(custom.night)||!rows?.length)throw Error('custom terms not submitted');
 const source=await(await fetch(`${ref}/predict/pd`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(p),signal:AbortSignal.timeout(120000)})).json();
 const expected=source.pd;
 if(!expected||rows.length!==expected.length||rows.some((row,i)=>Math.abs(row[0]-expected[i][0])>1e-7||row.slice(1).some((v,j)=>v!==expected[i][j+1])))throw Error('custom terms event list differs');
 const start=await b.evaluate('window.__trace.length');await b.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button.pd-event-action').click();true`);
 await b.waitFor(`window.__trace.slice(${start}).some(x=>x.method==='primary_directed_chart'&&x.response)&&!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
 const event=await b.evaluate(`window.__trace.slice(${start}).findLast(x=>x.method==='primary_directed_chart'&&x.response)`),r=event.response.Result,row=rows[0];
 const marker=r?.eventPoints?.find(x=>x.id===row[1]&&x.role==='promittor');
 if(event.params.termsVariant!==4||JSON.stringify(event.params.customTermsNight)!==JSON.stringify(custom.night)||event.params.eventPromittorId!==row[1]||!marker)throw Error('selected custom term missing');
 // The original boundary for the selected term is independently defined by
 // its ruler order and accumulated night widths, not the aspect sky pool.
 const names=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
 const match=/^T_([^_]+)_([^_]+)$/.exec(row[1]);
 if(!match)throw Error('selected row is not a term');
 const idx=custom.night[0].findIndex(([ruler])=>ruler.toLowerCase()===match[1].toLowerCase());
 const sign=names.indexOf(match[2]);if(idx<0||sign<0)throw Error('unknown selected term');
 const lon=sign*30+custom.night[0].slice(0,idx).reduce((n,[,width])=>n+width,0);
 if(Math.abs(marker.natal.lon-lon)>1e-7||Math.abs(marker.natal.lat)>1e-7)throw Error(`night term longitude ${marker.natal.lon} != ${lon}`);
 report.rows=rows.length;report.row=row;report.expectedLongitude=lon;report.point=marker.natal;
 report.visible=await b.evaluate(`({arc:document.querySelector('[aria-label="主限事件弧参数"]')?.innerText,point:document.querySelector('[aria-label="主限选中事件迫星应星真实坐标"]')?.innerText,sphere:!!document.querySelector('[aria-label="真实主限事件三维天球"] canvas'),alert:document.querySelector('[aria-label="原生主限事件推进法盘"] [role="alert"]')?.innerText})`);
 if(!report.visible.sphere||report.visible.alert)throw Error('custom event sphere missing');
 await b.screenshot(`${out}/desktop.png`);console.log(JSON.stringify({rows:report.rows,row,expectedLongitude:lon,point:marker.natal}));
}catch(error){report.failures.push(String(error));report.diagnostics=await b.evaluate(`({body:document.body?.innerText?.slice(-5000)})`).catch(()=>null);throw error}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await b.close()}
