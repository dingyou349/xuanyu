// Compare actual return-axis inputs, full backend output, rows and AI refresh.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const first=Number(process.env.HOROSA_TIMELINE_COUNT_START||1),last=Number(process.env.HOROSA_TIMELINE_COUNT_END||40);
const years=(process.env.HOROSA_TIMELINE_YEARS||'2024').split(',').map(Number);
if(!Number.isInteger(first)||!Number.isInteger(last)||first<1||last>40||first>last)throw Error('Invalid count range');
if(years.some(y=>!Number.isInteger(y)||y===0))throw Error('Invalid start year');
const out=process.env.HOROSA_TIMELINE_OUT||`.artifacts/direction-returntimeline-v313-options-${first}-${last}`;await mkdir(out,{recursive:true});
const web=process.env.HOROSA_TIMELINE_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report=[];
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-returntimeline"]')`,lp=`document.querySelector('.direction-return-timeline')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownResult&&s.ensureLoaded&&s.load)return s}return null})()`;
const profile={id:'returntimeline-options-v313',name:'回归轴对照',gender:'male',date:'1990-05-18',time:'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const trace=`(()=>{const f=window.fetch.bind(window);window.__timelineRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='returns'?{body:b,done:false}:null;if(e)window.__timelineRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
function compare(a,b){let count=0,max=0,examples=[];function walk(x,y,path){if(x===y)return;if(typeof x==='number'&&typeof y==='number'&&Number.isFinite(x)&&Number.isFinite(y)){const d=Math.abs(x-y);max=Math.max(max,d);if(d<=1e-8)return;}if(x&&y&&typeof x==='object'&&typeof y==='object'&&Array.isArray(x)===Array.isArray(y)){for(const k of new Set([...Object.keys(x),...Object.keys(y)]))walk(x[k],y[k],`${path}/${k}`);return;}count++;if(examples.length<8)examples.push({path,expected:x,actual:y});}walk(a,b,'');return {count,max,examples};}
const rows=root=>`[...${root}.querySelectorAll('tbody tr')].map(r=>[...r.children].map(e=>e.textContent.trim().replace(/白羊/g,'牡羊').replace(/处女/g,'室女').replace(/水瓶/g,'宝瓶')))`;
async function setInputs(year,count){
 const set=`(root,year,count)=>{for(const [e,v] of [[root.querySelectorAll('input[type=number]')[0],year],[root.querySelectorAll('input[type=number]')[1],count]]){if(e.value!==String(v)){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,String(v));e.dispatchEvent(new Event('input',{bubbles:true}))}}return true}`;
 await Promise.all([ref.evaluate(`(${set})(${rp},${year},${count})`),local.evaluate(`(${set})(${lp},${year},${count})`)]);
}
async function capture(year,count,start){
 await Promise.all([
  ref.waitFor(`(()=>{const s=${instance},r=s?.shownResult();return Number(s?.state.startYear)===${year}&&Number(s?.state.count)===${count}&&!s.state.loading&&r?.rows?.length===${count}&&r.rows[0].year===${year}})()`,{timeout:180000}),
  local.waitFor(`(()=>{const r=window.__timelineRequests.slice(${start}).findLast(x=>Number(x.body.params.startYear)===${year}&&Number(x.body.params.count)===${count});return r?.done&&r.status===200&&r.result?.Result?.rows?.length===${count}&&${lp}.querySelectorAll('tbody tr').length===${count}})()`,{timeout:180000}),
 ]);
 const [a,b,ra,rb]=await Promise.all([ref.evaluate(`${instance}.shownResult()`),local.evaluate(`window.__timelineRequests.slice(${start}).findLast(x=>Number(x.body.params.startYear)===${year}&&Number(x.body.params.count)===${count}).result.Result`),ref.evaluate(rows(rp)),local.evaluate(rows(lp))]);
 const backend=compare(a,b),ui=compare(ra,rb);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__timelineSnapshot={module:'returntimeline',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__timelineSnapshot}));true`)));
 await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__timelineSnapshot?.snapshotText`,{timeout:180000})));await pause(100);
 const [sa,sb,stored]=await Promise.all([ref.evaluate(`window.__timelineSnapshot.snapshotText`),local.evaluate(`window.__timelineSnapshot.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.returntimeline')||'{}').content||''`)]);
 const item={year,count,backend,ui,snapshotEqual:sa===sb,storedEqual:sa.trim()===stored,snapshotLengths:[sa.length,sb.length,stored.length]};report.push(item);console.log(JSON.stringify(item));
 if(backend.count||ui.count||!item.snapshotEqual||!item.storedEqual){await writeFile(`${out}/failure.json`,JSON.stringify({item,referenceRows:ra,localRows:rb,referenceSnapshot:sa,localSnapshot:sb,stored},null,2));throw Error(`Mismatch ${year}/${count}`)}
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:`(()=>{const RealDate=Date,now=1793404800000;function FixedDate(...args){if(!new.target)return new RealDate(now).toString();return args.length?new RealDate(...args):new RealDate(now)}FixedDate.prototype=RealDate.prototype;Object.setPrototypeOf(FixedDate,RealDate);FixedDate.now=()=>now;window.Date=FixedDate})();${trace}`})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="returntimeline"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="returntimeline"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='回归轴')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownResult()?.rows?.length`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('tbody tr')`,{timeout:180000})]);
 for(const year of years)for(let count=first;count<=last;count++){const start=await local.evaluate(`window.__timelineRequests.length`);await setInputs(year,count);await capture(year,count,start);}
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
