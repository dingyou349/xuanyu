// Compare zodiacal-release state after switching away and back to the panel.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8004';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5343';
const out=process.env.HOROSA_ZR_REVISIT_OUT||'.artifacts/direction-zr-revisit-v313';
const profile={id:'zr-revisit-v313',name:'黄道星释切页对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const second={...profile,id:'zr-revisit-v313-second',name:'黄道星释切页对照二',date:'1985-09-13',time:'14:30:00',zone:'-05:00',latitude:40.7,longitude:-74};
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const trace=`(()=>{const f=window.fetch.bind(window);window.__zrCalls=[];window.fetch=async(...a)=>{let body;try{body=JSON.parse(a[1]?.body||'null')}catch{};const e=body?.method==='zr-level'?{body,done:false}:null;if(e)window.__zrCalls.push(e);const r=await f(...a);if(e){e.status=r.status;e.done=true}return r}})()`;
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const panel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
const refState=`(()=>{const e=${panel}?.querySelector('.ant-tree-treenode');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.basePoint&&Array.isArray(s.state.list))return s.state}return null})()`;
const snapshot=`(()=>{const detail={module:'zodialrelease'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={};
const refSelect=async(index,n)=>{
 const localLabel=await local.evaluate(`document.querySelectorAll('.zr-settings select')[${index}].options[${n}]?.textContent?.trim()`);
 await ref.waitFor(`!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`,{timeout:10000});
 await ref.evaluate(`${panel}.querySelectorAll('.ant-select-selector')[${index}].dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);
 const match=`[...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.textContent.trim()===${JSON.stringify(localLabel)})`;
 await ref.waitFor(`!!(${match})`,{timeout:5000});
 await ref.evaluate(`(${match}).click();true`);
 const fields=['aiMode','aiL1Idx','aiL2Idx','aiL3Idx'],values=['l1_all','l2_in_l1','l3_in_l2','l4_in_l3'];
 const expected=index===0?values[n]:String(n);
 await ref.waitFor(`String(${refState}.${fields[index]})===${JSON.stringify(expected)}`,{timeout:10000});
};
const localSelect=async(index,value)=>{
 await local.waitFor(`document.querySelectorAll('.zr-settings select').length>${index}`);
 await local.evaluate(`(()=>{const e=document.querySelectorAll('.zr-settings select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
};
const waitDeep=async()=>{
 await ref.waitFor(`(()=>{const s=${refState};return s?.list?.[0]?.sublevel?.length>0&&!s.updating})()`,{timeout:120000,label:'reference deep tree'});
 await local.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"] .zr-toggle')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000,label:'local deep tree'});
};
const capture=async()=>{
 const a=await ref.evaluate(`(()=>{const s=${refState},g=${panel}.querySelector('svg > g > g');return {base:s.basePoint,mode:s.aiMode,l1:s.aiL1Idx,l2:s.aiL2Idx,l3:s.aiL3Idx,rows:[...${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')].map(e=>e.textContent.replace(/\\s/g,'')),selected:${panel}.querySelector('.ant-tree-node-selected')?.textContent?.replace(/\\s/g,'')||null,highlights:[...g.children].map((n,i)=>({index:i,opacity:[...n.querySelectorAll(':scope > path')].map(p=>p.getAttribute('fill-opacity')).find(v=>v==='0.26'||v==='0.13')})).filter(x=>x.opacity),snapshot:${snapshot}}})()`);
 const b=await local.evaluate(`(()=>({base:document.querySelector('.zr-radio input:checked')?.value,mode:document.querySelectorAll('.zr-settings select')[0]?.value,l1:Number(document.querySelectorAll('.zr-settings select')[1]?.value||0),l2:Number(document.querySelectorAll('.zr-settings select')[2]?.value||0),l3:Number(document.querySelectorAll('.zr-settings select')[3]?.value||0),rows:[...document.querySelectorAll('.zr-tree .zr-node')].map(e=>e.textContent.replace(/\\s/g,'')),selected:document.querySelector('.zr-row.is-selected .zr-node')?.textContent?.replace(/\\s/g,'')||null,highlights:[...document.querySelectorAll('[data-zr-highlight]')].map(e=>({index:${JSON.stringify(signs)}.indexOf(e.getAttribute('data-zr-sign')),opacity:e.getAttribute('fill-opacity')})),snapshot:${snapshot}}))()`);
 return {reference:a,local:b};
};
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 await ref.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed+trace+`;if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});localStorage.removeItem('horosa.direction.settings.v1')}`});
 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'黄道星释切页对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await waitDeep();
 await ref.evaluate(`([...${panel}.querySelectorAll('input[type=radio]')].find(e=>e.value==='Aries')).click();true`);
 await local.evaluate(`document.querySelector('.zr-radio input[value="Aries"]').click();true`);
 await ref.waitFor(`${refState}?.basePoint==='Aries'`,{timeout:10000});await waitDeep();
 for(const [index,n,value] of [[0,3,'l4_in_l3'],[1,1,'1'],[2,2,'2'],[3,3,'3']]){await refSelect(index,n);await localSelect(index,value);}
 for(let level=1;level<=2;level++){
  await ref.evaluate(`${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-switcher')[${level-1}].click();true`);
  await local.evaluate(`document.querySelector('[data-zr-level="${level}"] > .zr-row .zr-toggle').click();true`);await pause(250);
 }
 await ref.evaluate(`${panel}.querySelectorAll('.ant-tree-treenode:not([aria-hidden]) .ant-tree-title')[2].click();true`);
 await local.evaluate(`document.querySelector('[data-zr-level="3"] > .zr-row .zr-node').click();true`);await pause(250);
 report.before=await capture();
 const callsBefore=await local.evaluate('window.__zrCalls.length');
 await ref.evaluate(`document.querySelector('[data-node-key="planetaryages"] [role="tab"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='行星年龄')).click();true`);
 await pause(500);
 report.away={referencePanelExists:await ref.evaluate(`!!${panel}?.querySelector('.ant-tree-treenode')`),localPanelExists:await local.evaluate(`!!document.querySelector('.zr-panel')`),localHidden:await local.evaluate(`(()=>{const main=document.querySelector('.zr-panel')?.closest('main');return !!main&&main.hidden&&getComputedStyle(main).display==='none'&&main.getClientRects().length===0})()`)};
 if(process.env.ZR_REVISIT_NATAL){
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1985-09-13 14:30:00',ad:1,zone:'-05:00',lat:'40n42',lon:'74w00',gpsLat:40.7,gpsLon:-74,gender:1,hsys:1,zodiacal:0,name:${JSON.stringify(second.name)}}});true`);
  await local.evaluate(`(()=>{localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile,second]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(second.id)});window.dispatchEvent(new CustomEvent('horosa:active_profile_changed',{detail:{profileId:${JSON.stringify(second.id)}}}));return true})()`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1985-09-13 14:30:00'`,{timeout:120000});
 }
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 if(process.env.ZR_REVISIT_NATAL){
  await ref.waitFor(`${refState}?.list?.[0]?.date?.startsWith('1985-09-13')&&!${refState}?.updating`,{timeout:120000,label:'reference second natal'});
  await local.waitFor(`${snapshot}.includes('1985-09-13')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000,label:'local second natal'});
 }
 await waitDeep();await pause(500);report.after=await capture();report.newLocalRequests=await local.evaluate(`window.__zrCalls.slice(${callsBefore})`);
 report.mobile={};
 for(const width of [320,390]){
  await local.resize(width,844);await pause(250);
  const count=await local.evaluate('window.__zrCalls.length');
  const tap=async name=>{
   const selector=`[...document.querySelectorAll('.mobile-ribbon-scroll .ribbon-tab-chip')].find(e=>e.textContent.trim()===${JSON.stringify(name)})`;
   const point=await local.evaluate(`(()=>{const e=${selector};e.scrollIntoView({block:'nearest',inline:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]});
   await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return point;
  };
  const leaveButton=await tap('主限法');await local.waitFor(`(()=>{const main=document.querySelector('.zr-panel')?.closest('main');return !!main&&main.hidden&&getComputedStyle(main).display==='none'&&main.getClientRects().length===0})()`);
  const openButton=await tap('黄道星释');await local.waitFor(`(()=>{const main=document.querySelector('.zr-panel')?.closest('main');return !!main&&!main.hidden&&getComputedStyle(main).display!=='none'&&main.getClientRects().length>0})()`);
  await pause(250);const pair=await capture();
  report.mobile[width]={leaveButton,openButton,pageWidth:await local.evaluate('document.documentElement.scrollWidth'),requests:await local.evaluate(`window.__zrCalls.length-${count}`),local:pair.local};
 }
 await writeFile(`${out}/revisit-report.json`,JSON.stringify(report,null,2)+'\n');
 const summarize=x=>Object.fromEntries(['base','mode','l1','l2','l3','selected'].map(k=>[k,x[k]]));
 const failures=[];
 for(const stage of ['before','after'])for(const key of ['base','mode','l1','l2','l3','rows','selected','highlights','snapshot']){
  if(JSON.stringify(report[stage].reference[key])!==JSON.stringify(report[stage].local[key]))failures.push(`${stage}:${key}`);
 }
 if(!report.away.referencePanelExists||!report.away.localPanelExists||!report.away.localHidden)failures.push('away:retention');
 if(process.env.ZR_REVISIT_NATAL?!report.newLocalRequests.length:report.newLocalRequests.length)failures.push('return:requests');
 if(report.newLocalRequests.some(r=>!r.done||r.status!==200))failures.push('return:request-status');
 for(const [width,mobile] of Object.entries(report.mobile)){
  for(const key of ['base','mode','l1','l2','l3','rows','selected','highlights','snapshot'])if(JSON.stringify(mobile.local[key])!==JSON.stringify(report.after.local[key]))failures.push(`mobile-${width}:${key}`);
  if(mobile.requests||mobile.pageWidth>Number(width)+1||mobile.leaveButton.height<44||mobile.openButton.height<44)failures.push(`mobile-${width}:layout-or-requests`);
 }
 console.log(JSON.stringify({before:{reference:summarize(report.before.reference),local:summarize(report.before.local)},away:report.away,after:{reference:summarize(report.after.reference),local:summarize(report.after.local)},newLocalRequests:report.newLocalRequests.length,snapshotsMatchBefore:report.before.reference.snapshot===report.before.local.snapshot,snapshotsMatchAfter:report.after.reference.snapshot===report.after.local.snapshot,rowsMatchAfter:JSON.stringify(report.after.reference.rows)===JSON.stringify(report.after.local.rows),mobile:Object.fromEntries(Object.entries(report.mobile).map(([width,m])=>[width,{requests:m.requests,pageWidth:m.pageWidth,buttonHeights:[m.leaveButton.height,m.openButton.height]}])),failures},null,2));
 if(failures.length)process.exitCode=1;
}finally{await Promise.all([ref.close(),local.close()]);}
