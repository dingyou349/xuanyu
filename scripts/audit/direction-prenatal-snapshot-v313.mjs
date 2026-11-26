// Compare the visible prenatal summary and complete AI refresh, including both requests.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {exactDifferences} from './lib/reference-client.mjs';
const out=process.env.HOROSA_PRENATAL_OUT||'.artifacts/direction-prenatal-v313/snapshot';
const web=process.env.HOROSA_PRENATAL_WEB||'http://127.0.0.1:5224',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'prenatal-snapshot-v313',name:'产前朔望对照',gender:'male',date:process.env.HOROSA_PRENATAL_DATE||'1990-05-18',time:process.env.HOROSA_PRENATAL_TIME||'10:00:00',zone:'+08:00',latitude:30.25,longitude:120.16666666666667,createdAt:1,updatedAt:1};
const birth=`${profile.date} ${profile.time}`,birthAd=profile.date.startsWith('-')?-1:1;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-prenatalsyzygy"]')`,lp=`document.querySelector('.prenatal-panel')`;
const instance=`(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownSyzygy&&s.shownChart)return s}return null})()`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__prenatalRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};let kind='';if(String(a[0]).includes('/astroextra/prenatal_syzygy')||b?.method==='prenatal_syzygy')kind='syzygy';else if(String(a[0]).split('?')[0].endsWith('/chart')||b?.operation==='astro.chart')kind='chart';const e=kind?{kind,body:b,done:false}:null;if(e)window.__prenatalRequests.push(e);const r=await f(...a);if(e){e.status=r.status;try{e.response=await r.clone().json()}catch{};e.done=true}return r}})()`;
const fixed=`(()=>{const RealDate=Date,now=1793404800000;function FixedDate(...args){if(!new.target)return new RealDate(now).toString();return args.length?new RealDate(...args):new RealDate(now)}FixedDate.prototype=RealDate.prototype;Object.setPrototypeOf(FixedDate,RealDate);FixedDate.now=()=>now;window.Date=FixedDate})();`;
let report={};await mkdir(out,{recursive:true});
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:${JSON.stringify(birth)},ad:${birthAd},name:${JSON.stringify(profile.name)},zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.name===${JSON.stringify(profile.name)}&&(${props})?.astro?.chartObj?.params?.ad===${birthAd}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="prenatalsyzygy"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="prenatalsyzygy"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='产前朔望')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownSyzygy()?.type&&!!${instance}?.shownChart()?.chart&&!${instance}.state.loading`,{timeout:180000}),local.waitFor(`!!${lp}?.querySelector('.prenatal-chart')&&!!${lp}?.querySelector('.prenatal-hyleg')`,{timeout:180000})]);
 await Promise.all([ref.screenshot(`${out}/reference.png`),local.screenshot(`${out}/local.png`)]);
 const rows=root=>`[...${root}.querySelector('table').querySelectorAll('tr')].map(r=>[...r.children].map(c=>c.textContent.trim()))`;
 const [a,b,refRows,localRows,refChart,localChart]=await Promise.all([ref.evaluate(`${instance}.shownSyzygy()`),local.evaluate(`window.__prenatalRequests.filter(x=>x.kind==='syzygy').at(-1).response.Result`),ref.evaluate(rows(rp)),local.evaluate(rows(lp)),ref.evaluate(`${instance}.shownChart().chart`),local.evaluate(`window.__prenatalRequests.filter(x=>x.kind==='chart').at(-1).response.response.Result.chart`)]);
 const natalSources=await Promise.all([ref.evaluate(`(()=>{const p=(${props})?.astro?.chartObj?.params;return {birth:p?.birth,ad:p?.ad}})()`),local.evaluate(`(()=>{const e=${lp},k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const c=f.memoizedProps?.chart;if(c?.params||c?.result?.params)return {outerBirth:c.params?.birth,outerAd:c.params?.ad,resultBirth:c.result?.params?.birth,resultAd:c.result?.params?.ad}}return null})()`)]);
 const before=await Promise.all([ref,local].map(p=>p.evaluate(`window.__prenatalRequests.length`)));
 const referenceEventStart=ref.events.length;
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__prenatalSnapshot={module:'prenatalsyzygy',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__prenatalSnapshot}));true`)));
 await Promise.all([ref,local].map(p=>p.waitFor(`!!window.__prenatalSnapshot?.snapshotText`,{timeout:180000})));await pause(200);
 const [referenceSnapshot,localSnapshot,stored,requests]=await Promise.all([ref.evaluate(`window.__prenatalSnapshot.snapshotText`),local.evaluate(`window.__prenatalSnapshot.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.prenatalsyzygy')||'{}').content||''`),Promise.all([ref,local].map((p,i)=>p.evaluate(`window.__prenatalRequests.slice(${before[i]}).map(x=>({kind:x.kind,done:x.done,status:x.status}))`)))]);
 const referenceNetwork=ref.events.slice(referenceEventStart).filter(e=>e.method==='Network.requestWillBeSent')
  .map(e=>({url:e.params.request.url,body:e.params.request.postData})).filter(e=>e.url.includes('prenatal_syzygy')||e.url.split('?')[0].endsWith('/chart'));
 // Reference renderer annotates overlapping planets with poslon after load;
 // this is display state, not part of either backend's chart result.
 for(const chart of [refChart,localChart])for(const object of chart.objects||[])delete object.poslon;
 const diff=exactDifferences(a,b),ui=exactDifferences(refRows,localRows),chartDiff=exactDifferences(refChart,localChart),snapshotEqual=referenceSnapshot===localSnapshot,storedEqual=referenceSnapshot.trim()===stored;
 report={natalSources,diff,ui,chartDiff,snapshotEqual,storedEqual,requests,referenceNetwork,referenceSnapshot,localSnapshot,stored};
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
const requestKinds=x=>x.filter(r=>r.done&&r.status===200).map(r=>r.kind);
console.log(JSON.stringify({diff:report.diff,ui:report.ui,chartDiff:report.chartDiff,snapshotEqual:report.snapshotEqual,storedEqual:report.storedEqual,requests:report.requests,referenceNetwork:report.referenceNetwork}));
// The reference memoizes chart requests; only the local side is expected to
// make two network calls on every refresh. Reference CDP requests are logged.
if(report.diff?.count||report.ui?.count||report.chartDiff?.count||!report.snapshotEqual||!report.storedEqual||JSON.stringify(requestKinds(report.requests[1]))!==JSON.stringify(['syzygy','chart']))process.exitCode=1;
