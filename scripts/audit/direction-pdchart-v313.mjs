// Compare the installed 3.13 date-directed chart with the native web app.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out=process.env.HOROSA_PDCHART_OUT||'G:/CodexTemp/horosa-progressions-verify/pdchart-v313';
const web=process.env.HOROSA_PDCHART_WEB||'http://127.0.0.1:5253',refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const profile={id:'pdchart-v313',name:'主限法盘对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp=`document.querySelector('[id$="-panel-primarydirchart"]')`;
const lp=`document.querySelector('[aria-label="主限法盘"]')`;
const instance=`(()=>{const e=${rp}?.querySelector('input');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(typeof f.stateNode?.buildDerived==='function'&&typeof f.stateNode?.saveSnapshot==='function')return f.stateNode}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={cases:[],failures:[]};await mkdir(out,{recursive:true});
async function chooseReference(index,label){
 await ref.evaluate(`(()=>{const e=[...${rp}.querySelectorAll('.ant-select')].at(${index});if(!e)throw Error('reference select missing');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')`);
 for(let n=0;n<25;n++){
  const clicked=await ref.evaluate(`(()=>{const d=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)');const e=[...d.querySelectorAll('.ant-select-item-option')].find(x=>x.textContent.trim()===${JSON.stringify(label)});if(e){e.click();return true}const h=d.querySelector('.rc-virtual-list-holder');if(h)h.scrollTop+=100;return false})()`);
  if(clicked)return;
  await pause(120);
 }
 throw Error('reference option unavailable: '+label);
}
async function chooseLocal(label,value){
 await local.evaluate(`(()=>{const e=${lp}.querySelector(${JSON.stringify(`[aria-label="${label}"]`)});if(!e)throw Error('local select missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
async function compare(stage,expected){
 await Promise.all([ref.waitFor(`!(${instance})?._syncSigInFlight&&!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000}),local.waitFor(`(()=>{const s=JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}');return !s.invalidated&&s.content?.includes(${JSON.stringify(expected)})})()`,{timeout:120000})]);
 await pause(250);
 for(const page of [ref,local])await page.evaluate(`window.__pdDetail={module:'primarydirchart',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail:window.__pdDetail}));true`);
 const [a,b,stored]=await Promise.all([ref.evaluate(`window.__pdDetail.snapshotText`),local.evaluate(`window.__pdDetail.snapshotText`),local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content`)]);
 const left=a.split('\n'),right=b.split('\n');const diff=left.map((line,i)=>line===right[i]?null:{line:i+1,reference:line,local:right[i]}).filter(Boolean);
 if(a!==b||b!==stored)report.failures.push({stage,diff:diff.slice(0,15),lines:[left.length,right.length],storedMatches:b===stored});
 report.cases.push({stage,reference:a,local:b,storedMatches:b===stored});
 console.log(JSON.stringify({stage,lines:[left.length,right.length],differences:diff.length,storedMatches:b===stored}));
}
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirchart"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="primarydirchart"] [role=tab]').click();true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await local.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法盘')).click();true`);
 await Promise.all([ref.waitFor(`!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('[data-chart="主限"][data-body]')&&!!JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content`,{timeout:120000})]);
 report.initial=await Promise.all([ref.evaluate(`(()=>{const s=(${instance});return {datetime:s.state.datetime.format('YYYY-MM-DD HH:mm:ss'),rows:s.props.value?.predictives?.primaryDirection?.slice(0,5)}})()`),local.evaluate(`({date:${lp}.querySelector('[aria-label="主限盘日期"]').value,time:${lp}.querySelector('[aria-label="主限盘时间"]').value})`)]);
 await Promise.all([ref.screenshot(`${out}/reference-default.png`),local.screenshot(`${out}/local-default.png`)]);
 const referenceTime=await ref.evaluate(`(${instance}).state.datetime.format('YYYY-MM-DD HH:mm:ss')`);
 const [date,time]=referenceTime.split(' ');
 await local.evaluate(`(()=>{const change=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};change(${lp}.querySelector('[aria-label="主限盘日期"]'),${JSON.stringify(date)});change(${lp}.querySelector('[aria-label="主限盘时间"]'),${JSON.stringify(time)});return true})()`);
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes(${JSON.stringify(`时间选择：${referenceTime}`)})`,{timeout:120000});
 report.referenceTime=referenceTime;
 await compare('default','弧算法（主限法表用）：Ptolemy（半弧）');
 await chooseReference(-4,'Placidus（半弧严密）（经典）');await chooseLocal('主限盘弧算法','placidus|classic');
 await compare('placidus-classic','弧算法（主限法表用）：Placidus（半弧严密）（经典）');
 await chooseReference(-3,'Koch');await chooseLocal('主限盘宫制','koch');
 await compare('koch-frame','盘面宫制（外圈宫头）：Koch');
 await chooseReference(-2,'Naibod');await chooseLocal('度数换算','Naibod');
 await compare('naibod','度数换算：Naibod');
 await chooseReference(-1,'逆向 Converse（反推）');await chooseLocal('向运方向','converse');
 await compare('converse','向运方向：逆向 Converse');
 report.layout={};
 for(const width of [1024,1200,1440,1600,1920]){
  await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(350);
  const measure=isRef=>`(()=>{const p=${isRef?rp:lp},wheel=p.querySelector('svg[role="img"]')||p.querySelector('svg'),side=${isRef?`p.querySelector('.ant-col-7 > div')`:`p.querySelector('.pdchart-side')`};const box=e=>{if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}};const date=side.querySelector('input'),heading=[...side.querySelectorAll(${isRef?`'.ant-divider-inner-text'`:`'h3'`})].find(e=>e.textContent.trim()==='主限法设置'),button=[...side.querySelectorAll('button')].find(e=>/计算|同步/.test(e.textContent));return{wheel:box(wheel),side:box(side),date:box(date),heading:box(heading),button:box(button),page:document.documentElement.scrollWidth}})()`;
  const [a,b]=await Promise.all([ref.evaluate(measure(true)),local.evaluate(measure(false))]);report.layout[width]={reference:a,local:b};
  if(!a.wheel||!b.wheel||!a.side||!b.side||b.page>width||['x','y','w','h'].some(k=>Math.abs(a.wheel[k]-b.wheel[k])>2||Math.abs(a.side[k]-b.side[k])>4))report.failures.push({stage:`layout-${width}`,reference:a,local:b});
  if(!a.date||!b.date||Math.abs(a.date.y-b.date.y)>2||Math.abs(a.heading?.y-b.heading?.y)>3||Math.abs(a.button?.y-b.button?.y)>5)report.failures.push({stage:`controls-${width}`,reference:a,local:b});
  await Promise.all([ref.screenshot(`${out}/reference-${width}.png`),local.screenshot(`${out}/local-${width}.png`)]);
 }
 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
 const termFlags=[1,2,16,32,128,256,1024,8192];
 await ref.evaluate(`${props}.dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(termFlags)}}});true`);
 await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(termFlags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);
 await Promise.all([ref.waitFor(`!!${rp}.querySelector('.astro-term-highlight')`),local.waitFor(`!!${lp}.querySelector('[data-highlight-marker="Asc"]')`)]);await pause(500);
 const termMeasure=isRef=>`(()=>{const p=${isRef?rp:lp},g=p.querySelector(${isRef?`'.astro-term-highlight'`:`'[data-highlight-marker="Asc"]'`}),line=g?.querySelector('line'),text=g?.querySelector('text');const pos=e=>{if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height}};const endpoints=e=>{if(!e)return null;const m=e.getScreenCTM();return ['1','2'].map(i=>{const v=new DOMPoint(Number(e.getAttribute('x'+i)),Number(e.getAttribute('y'+i))).matrixTransform(m);return{x:v.x,y:v.y}})};return{sign:g?.getAttribute('data-term-sign'),owner:g?.getAttribute('data-term-owner'),marker:g?.getAttribute('data-highlight-marker'),highlightOwner:g?.getAttribute('data-highlight-owner'),line:endpoints(line),text:pos(text),stroke:line?.getAttribute('stroke'),label:text?.textContent}})()`;
 const [termRef,termLocal]=await Promise.all([ref.evaluate(termMeasure(true)),local.evaluate(termMeasure(false))]);report.term={reference:termRef,local:termLocal};
 const termDiff=['sign','owner','marker','highlightOwner','stroke','label'].some(k=>termRef[k]!==termLocal[k])||!termRef.line||!termLocal.line||termRef.line.some((p,i)=>Math.hypot(p.x-termLocal.line[i].x,p.y-termLocal.line[i].y)>2)||!termRef.text||!termLocal.text||['x','y','w','h'].some(k=>Math.abs(termRef.text[k]-termLocal.text[k])>2.5);
 if(termDiff)report.failures.push({stage:'term-highlight',reference:termRef,local:termLocal});
 await Promise.all([ref.screenshot(`${out}/reference-terms.png`),local.screenshot(`${out}/local-terms.png`)]);
 report.termSource={};
 for(const variant of [0,1]){
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,termsVariant:${variant}}});true`);
  await ref.waitFor(`Number((${props})?.astro?.chartObj?.params?.termsVariant||0)===${variant}`,{timeout:120000});
  await ref.waitFor(`!(${instance})?._syncSigInFlight&&!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000});await pause(500);
  report.termSource[variant]=await ref.evaluate(`(()=>{const s=(${instance}),chart=s.buildDerived().dirChart;return {natalVariant:s.props.value?.params?.termsVariant,returnedParams:chart?.params||null,status:[...${rp}.querySelectorAll('div')].map(e=>e.textContent.trim()).find(t=>t.startsWith('当前ASC所在界：')&&t.length<100),ring:[...${rp}.querySelectorAll('[data-term-sign="Aries"]')].map(e=>e.getAttribute('data-term-owner'))}})()`);
 }
 if(report.failures.length)throw Error('snapshot mismatch in '+report.failures.map(x=>x.stage).join(', '));
}catch(error){report.failure=String(error);throw error;}
finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
