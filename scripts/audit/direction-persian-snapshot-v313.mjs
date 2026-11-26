// Compare the Persian direction tables and complete AI refresh with the installed 3.13 page.
import {BrowserSession, pause} from './lib/browser-session.mjs';
import {mkdir, writeFile} from 'node:fs/promises';

const out = process.env.HOROSA_PERSIAN_OUT || '.artifacts/direction-persian-v313/snapshot';
const web = process.env.HOROSA_PERSIAN_WEB || 'http://127.0.0.1:5245';
const refWeb = process.env.HOROSA_REFERENCE_WEB || 'http://127.0.0.1:8003';
const profile = {id:'persian-v313', name:'波斯向运对照', gender:'male', date:'1990-05-18', time:'10:00:00', zone:'+08:00', latitude:30.25, longitude:120.16666666666667, createdAt:1, updatedAt:1};
const ref = await new BrowserSession().open({width:1440,height:1000});
const local = await new BrowserSession().open({width:1440,height:1000});
const props = `(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const instance = `(()=>{const t=[...document.querySelectorAll('table')].find(t=>t.getBoundingClientRect().width>0&&t.querySelector('thead')?.innerText.includes('日期')&&t.querySelector('thead')?.innerText.includes('年龄'));const k=Object.keys(t||{}).find(k=>k.startsWith('__reactFiber'));for(let f=t?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownDirChart&&s.changeRate&&s.changeDirection)return s}return null})()`;
const panel = `document.querySelector('.direction-persian')`;
const fixed = `(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const rows = `(t=>[...t.querySelectorAll('tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim())))`;
const diff = (a,b) => {const x=a.split('\n'),y=b.split('\n'),changes=[];for(let i=0;i<Math.max(x.length,y.length);i++)if(x[i]!==y[i])changes.push({line:i+1,reference:x[i],local:y[i]});return {referenceLines:x.length,localLines:y.length,count:changes.length,examples:changes.slice(0,12)}};
let report = {};
await mkdir(out,{recursive:true});
try {
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await Promise.all([ref,local].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="persiandirected"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="persiandirected"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='波斯向运')).click();true`);
 await Promise.all([ref.waitFor(`!!${instance}?.shownDirChart()?.chart`,{timeout:180000}),local.waitFor(`!!${panel}?.querySelector('[data-chart="向运"][data-body="Sun"]')`,{timeout:180000})]);
 await pause(300);
 await Promise.all([ref.screenshot(`${out}/reference.png`),local.screenshot(`${out}/local.png`)]);
 const refTables=await ref.evaluate(`(()=>{const ts=[...document.querySelectorAll('table')].filter(t=>t.getBoundingClientRect().width>0);return ['距今','日期'].map(h=>${rows}(ts.find(t=>t.querySelector('thead')?.innerText.includes(h)&&t.querySelector('thead')?.innerText.includes('年龄'))))})()`);
 const localTables=await local.evaluate(`['波斯向运邻近应期表','波斯向运应期年表'].map(n=>${rows}(document.querySelector('[aria-label="'+n+'"]')))`);
 await Promise.all([ref,local].map(p=>p.evaluate(`window.__persianSnapshot={module:'persiandirected',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__persianSnapshot}));true`)));
 await ref.waitFor(`!!window.__persianSnapshot.snapshotText`,{timeout:30000});
 await pause(1000);
 const [referenceSnapshot,localSnapshot,stored]=await Promise.all([ref.evaluate('window.__persianSnapshot.snapshotText'),local.evaluate('window.__persianSnapshot.snapshotText'),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.persiandirected')||'{}').content||''`)]);
 report={referenceSnapshot,localSnapshot,stored,snapshotDiff:diff(referenceSnapshot,localSnapshot),storedDiff:diff(referenceSnapshot.trim(),stored),tables:refTables.map((r,i)=>({referenceCount:r.length,localCount:localTables[i].length,equal:JSON.stringify(r)===JSON.stringify(localTables[i]),reference:r,local:localTables[i]}))};
} finally {await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({snapshot:report.snapshotDiff,stored:report.storedDiff,tables:report.tables?.map(({referenceCount,localCount,equal})=>({referenceCount,localCount,equal}))}));
if(report.snapshotDiff?.count||report.storedDiff?.count||report.tables?.some(t=>!t.equal))process.exitCode=1;
