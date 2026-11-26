// Compare zodiacal-release tree rendering and selection with Horosa 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';

const refWeb=process.env.HOROSA_ZR_REF_WEB||'http://127.0.0.1:8003';
const web=process.env.HOROSA_ZR_WEB||'http://127.0.0.1:5320';
const out=process.env.HOROSA_ZR_KEYBOARD_OUT||'.artifacts/direction-zr-tree-keyboard-v313';
const profile={id:'zr-geometry-v313',name:'黄道星释布局对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-zodialrelease"]')`;
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const report={viewports:{},mobile:{},failures:[]};
try {
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="zodialrelease"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="zodialrelease"] [role="tab"]').click();true`);
 await ref.waitFor(`${refPanel}?.querySelectorAll('.horosa-zr-base-radio').length===23`,{timeout:120000,label:'reference point radios'});
 await local.navigate(`${web}/#chart/direction`);
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='黄道星释')).click();true`);
 await local.waitFor(`document.querySelectorAll('.zr-radio').length===23`,{timeout:120000,label:'local point radios'});
 try {
  await local.waitFor(`!!document.querySelector('.zr-tree [data-zr-level="1"]')&&!document.querySelector('.zr-periods [role="status"]')`,{timeout:120000,label:'local complete release data'});
 } catch(error) {
  const state=await local.evaluate(`({status:document.querySelector('.zr-periods [role="status"]')?.textContent,alert:document.querySelector('.zr-periods [role="alert"]')?.textContent,rows:document.querySelectorAll('.zr-tree [data-zr-level="1"]').length})`);
  throw Error(`${error.message}: ${JSON.stringify(state)}`);
 }
 await Promise.all([ref.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('reference font unavailable');return true})`),local.evaluate(`document.fonts.load('14px ywastro').then(v=>{if(!v.length)throw Error('local font unavailable');return true})`)]);


 const failures=[],steps=[];
 const check=(condition,label,details)=>{if(!condition)failures.push({label,details})};
 const tree=reference=>reference?`${refPanel}.querySelector('.horosa-zodiacal-release-tree-scroll')`:`document.querySelector('.zr-tree')`;
 const read=reference=>`(()=>{const t=${tree(reference)},rows=[...t.querySelectorAll(${JSON.stringify(reference?'.ant-tree-treenode:not([aria-hidden])':'.zr-row')})];const a=rows.findIndex(row=>${reference?"row.classList.contains('ant-tree-treenode-active')":"row.contains(document.activeElement)"});const s=rows.findIndex(row=>${reference?"!!row.querySelector('.ant-tree-node-selected')":"row.classList.contains('is-selected')"});const node=rows[a],nr=node?.getBoundingClientRect(),tr=t.getBoundingClientRect();return {active:a,activeText:node?.textContent.replace(/\\s/g,'')||null,selected:s,selectedText:rows[s]?.textContent.replace(/\\s/g,'')||null,count:rows.length,expanded:rows.map(row=>${reference?"row.querySelector('.ant-tree-switcher')?.classList.contains('ant-tree-switcher_open')?'open':row.querySelector('.ant-tree-switcher')?.classList.contains('ant-tree-switcher_close')?'closed':'leaf'":"row.parentElement.getAttribute('aria-expanded')==='true'?'open':row.parentElement.getAttribute('aria-expanded')==='false'?'closed':'leaf'"}),scrollTop:t.scrollTop,activeVisible:!!nr&&nr.bottom>tr.top&&nr.top<tr.bottom}})()`;
 const signs=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
 const highlights=()=>Promise.all([ref.evaluate(`(()=>{const g=${refPanel}.querySelector('svg > g > g');return [...g.children].map((n,i)=>({index:i,hl:[...n.querySelectorAll(':scope > path')].map(p=>p.getAttribute('fill-opacity')).find(v=>v==='0.26'||v==='0.13')})).filter(x=>x.hl)})()`),local.evaluate(`([...document.querySelectorAll('[data-zr-highlight]')].map(e=>({index:${JSON.stringify(signs)}.indexOf(e.getAttribute('data-zr-sign')),hl:e.getAttribute('fill-opacity')})))`)]);
 const compare=async label=>{
  const [a,b]=await Promise.all([ref.evaluate(read(true)),local.evaluate(read(false))]);
  for(const k of ['active','activeText','selected','selectedText','count'])check(a[k]===b[k],`${label}:${k}`,[a[k],b[k]]);
  check(JSON.stringify(a.expanded)===JSON.stringify(b.expanded),`${label}:expanded`,[a.expanded,b.expanded]);
  check(b.activeVisible,`${label}:local-active-visible`,[a,b]);
  const [x,y]=await highlights();check(JSON.stringify(x)===JSON.stringify(y),`${label}:wheel`,[x,y]);
  steps.push({label,reference:a,local:b});
 };
 const keypress=async(session,key)=>{
  const spec={ArrowUp:['ArrowUp',38,''],ArrowDown:['ArrowDown',40,''],ArrowLeft:['ArrowLeft',37,''],ArrowRight:['ArrowRight',39,''],Enter:['Enter',13,'\r'],Space:['Space',32,' ']}[key];
  const [code,n,text]=spec,actual=key==='Space'?' ':key,base={key:actual,code,windowsVirtualKeyCode:n,nativeVirtualKeyCode:n};
  await session.send('Input.dispatchKeyEvent',{...base,type:'keyDown',text,unmodifiedText:text});await session.send('Input.dispatchKeyEvent',{...base,type:'keyUp'});
 };
 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
 await ref.evaluate(`${tree(true)}.querySelector('input[aria-label="for screen reader"]').focus();true`);
 await local.evaluate(`${tree(false)}.querySelector('.zr-node').focus();true`);
 await keypress(ref,'ArrowDown');await pause(300);await compare('initial');
 const sequence=['ArrowRight','ArrowRight','ArrowDown','ArrowUp','ArrowLeft','ArrowLeft','ArrowUp','ArrowDown','Enter','Enter','Space',
  'ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowRight','ArrowRight','Enter','ArrowDown','ArrowLeft','ArrowLeft','ArrowRight','ArrowRight'];
 for(const [index,key] of sequence.entries()){
  await keypress(ref,key);await keypress(local,key);await pause(180);
  await ref.waitFor(`!${tree(true)}.querySelector('.ant-tree-treenode-motion')`,{timeout:8000,label:'reference tree animation'});
  await compare(`${index+1}-${key}`);
 }
 for(let i=0;i<45;i++){await keypress(ref,'ArrowDown');await keypress(local,'ArrowDown');await pause(45);await compare(`scroll-${i+1}`)}
 const maxLocalScroll=Math.max(...steps.map(step=>step.local.scrollTop));check(maxLocalScroll>0,'keyboard-scroll',maxLocalScroll);
 const referenceOffscreen=steps.filter(step=>!step.reference.activeVisible).length;
 report.failures=failures;report.steps=steps;await writeFile(`${out}/keyboard-report.json`,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({steps:steps.length,referenceOffscreen,maxLocalScroll,failures:failures.length,examples:failures.slice(0,12)}));if(failures.length)process.exitCode=1;
}finally{await Promise.all([ref.close(),local.close()]);}
