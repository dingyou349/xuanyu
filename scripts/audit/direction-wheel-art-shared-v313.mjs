// Compare shared square charts across predictive techniques with the installed 3.13 UI.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_ART_WEB||'http://127.0.0.1:5332';
const out=process.env.HOROSA_ART_OUT||'G:/CodexTemp/horosa-progressions-verify/direction-wheel-art-shared-v313';
const choices=(process.env.HOROSA_ART_CHOICES||'hellenistic,medieval,northIndian,southIndian').split(',');
const widths=(process.env.HOROSA_ART_WIDTHS||'1024,1440,1920').split(',').map(Number);
const techniques=[
 {key:'decennials',name:'十年大运',local:'.decennials-chart'},
 {key:'prenatalsyzygy',name:'产前朔望',local:'.prenatal-chart'},
 {key:'solarreturn',name:'太阳返照',local:'.direction-return-wheel',views:['返照盘','原命盘']},
 {key:'lunarreturn',name:'月亮返照',local:'.direction-return-wheel',views:['返照盘','原命盘']},
 {key:'givenyear',name:'流年法',local:'.direction-return-wheel',views:['天象盘','原命盘']},
].filter(tech=>!process.env.HOROSA_ART_TECHNIQUE||tech.key===process.env.HOROSA_ART_TECHNIQUE);
const profile={id:'direction-wheel-art-shared-v313',name:'共享盘面核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
const capture=(root,isRef)=>`(()=>{const root=${root};const board=[...root.querySelectorAll('${isRef?'.horosa-wheelart-board,.horosa-wheelart-south-board':'.wheelart-board'}')].find(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0});if(!board)return null;const origin=root.getBoundingClientRect();const box=e=>{const r=e.getBoundingClientRect();return{x:r.x-origin.x,y:r.y-origin.y,w:r.width,h:r.height}};const items=selector=>[...board.querySelectorAll(selector)].map(e=>({text:e.innerText,title:e.title,box:box(e)}));const ancestors=[];for(let e=board;e&&e!==root;e=e.parentElement){const st=getComputedStyle(e);ancestors.push({tag:e.tagName,className:String(e.className||''),box:box(e),padding:st.padding,display:st.display,width:st.width,height:st.height,maxWidth:st.maxWidth,maxHeight:st.maxHeight,transform:st.transform,background:st.backgroundColor,border:st.borderTopColor,borderStyle:st.borderTopStyle,radius:st.borderRadius})};return {panel:box(root),board:box(board),ancestors,houses:items('${isRef?'.horosa-india-square-roman':'.wheelart-roman-num,.south-house-roman'}'),signs:items('${isRef?'.horosa-india-diagram-sign,.horosa-india-square-sign':'.wheelart-sign-badge,.south-sign-sym'}'),objects:items('${isRef?'.horosa-india-square-object':'.wheelart-obj-item'}'),page:document.documentElement.scrollWidth}})()`;
const setArt=async art=>{await Promise.all([
 ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{wheelArt:${JSON.stringify(art)}}});true`),
 local.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('globalSetup')||'{}');s.wheelArt=${JSON.stringify(art)};localStorage.setItem('globalSetup',JSON.stringify(s));window.dispatchEvent(new Event('horosa:global-settings-changed'));return true})()`),
]);await pause(250);};
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 if(process.env.HOROSA_ART_THEME==='light'){
  await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);
  await ref.waitFor(`document.documentElement.getAttribute('data-horosa-appearance')==='light'`);
 }
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 if(process.env.HOROSA_ART_THEME==='light'){
  await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);
  await local.waitFor(`document.documentElement.getAttribute('data-theme')==='paper'`);await pause(800);
 }
 for(const tech of techniques){
  await setArt('classic');
  const rp=`document.querySelector('[id$="-panel-${tech.key}"]')`,lp=`document.querySelector('${tech.local}')`;
  await ref.waitFor(`!!document.querySelector('[data-node-key="${tech.key}"] [role="tab"]')`);
  await ref.evaluate(`document.querySelector('[data-node-key="${tech.key}"] [role="tab"]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
  await Promise.all([ref.waitFor(`!!${rp}?.querySelector('svg')`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('svg')`,{timeout:120000})]);await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);await pause(500);
  for(const view of tech.views||['单盘']){
   if(view!=='单盘'){
    await ref.waitFor(`!![...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})`);
    await ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
    await local.evaluate(`([...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await pause(350);
   }
   for(const art of choices){
    const before=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length;
    await setArt(art);
    await Promise.all([ref.waitFor(`[...(${rp}?.querySelectorAll('.horosa-wheelart-board,.horosa-wheelart-south-board')||[])].some(e=>e.getBoundingClientRect().width>0)`,{timeout:20000}),local.waitFor(`!!${lp}?.querySelector('[data-art="${art}"] .wheelart-board')`,{timeout:20000})]);
    const requests=local.events.filter(e=>e.method==='Network.requestWillBeSent'&&['Fetch','XHR'].includes(e.params.type)).length-before;
    for(const width of widths){
     await Promise.all([ref.resize(width,1000),local.resize(width,1000)]);await pause(200);
     const [a,b]=await Promise.all([ref.evaluate(capture(rp,true)),local.evaluate(capture(lp,false))]);
     const key=`${tech.key}-${view}-${art}-${width}`;
     report[key]={reference:a,local:b,requests};
     for(const group of ['houses','signs','objects']){
      if(a[group].length!==b[group].length||a[group].some((x,i)=>x.text!==b[group][i]?.text||x.title!==b[group][i]?.title))failures.push({key,error:group,reference:a[group],local:b[group]});
      else if(a[group].some((x,i)=>['x','y','w','h'].some(k=>Math.abs(x.box[k]-b[group][i].box[k])>3)))failures.push({key,error:`${group} position`,reference:a[group],local:b[group]});
     }
     if(requests)failures.push({key,error:'style triggered network request',requests});
     for(const k of ['x','y','w','h'])if(Math.abs(a.board[k]-b.board[k])>2)failures.push({key,error:`board ${k}`,reference:a.board,local:b.board});
     if(['solarreturn','lunarreturn','givenyear'].includes(tech.key)){
      const x=a.ancestors.find(n=>n.className.includes('ant-tabs-content-holder')),y=b.ancestors.find(n=>n.className.includes('pc-astro-wheel-container'));
      for(const k of ['background','border','borderStyle','radius'])if(x?.[k]!==y?.[k])failures.push({key,error:`outer shell ${k}`,reference:x?.[k],local:y?.[k]});
     }
     if(b.page>width+1)failures.push({key,error:'page overflow',page:b.page});
     if(width===1440)await Promise.all([ref.screenshot(`${out}/${key}-reference.png`),local.screenshot(`${out}/${key}-local.png`)]);
     console.log(JSON.stringify({key,referenceBoard:a.board,localBoard:b.board,referenceObjects:a.objects.length,localObjects:b.objects.length,requests,failures:failures.length}));
    }
   }
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
