// Compare the actual return/given-year double-wheel layers to the installed reference.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {chooseXQSelect} from './lib/xq-select.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_DOUBLE_WEB||'http://127.0.0.1:5343';
const out=process.env.HOROSA_DOUBLE_OUT||'G:/CodexTemp/horosa-progressions-verify/return-double-wheel-v313';
const selected=process.env.HOROSA_DOUBLE_KIND;
const hsys=Number(process.env.HOROSA_DOUBLE_HSYS??1);
if(!Number.isInteger(hsys)||hsys<0||hsys>24)throw Error('HOROSA_DOUBLE_HSYS must be an integer house-system code');
const flags=[['base',[1,2,16,32,128,8192,256]],['terms',[1,2,16,32,128,8192,256,1024]],['dignities',[1,2,32,128,8192,256,8,512]],['radial',[1,2,16,32,128,8192]],['glyph',[1,2,16,32,128,256,33554432]],['noCusp',[1,2,16,128,8192,256]]];
const techniques=[{key:'solarreturn',name:'太阳返照'},{key:'lunarreturn',name:'月亮返照'},{key:'givenyear',name:'流年法'}].filter(t=>!selected||selected===t.key);
const profile={id:'return-double-wheel-v313',name:'双盘核对',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const ref=await new BrowserSession().open(),local=await new BrowserSession().open(),report={},failures=[];await mkdir(out,{recursive:true});
const refCapture=panel=>`(()=>{const s=[...${panel}.querySelectorAll('svg')].filter(e=>e.getBoundingClientRect().width>200).sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];
 const signs=[...s.querySelectorAll('g')].find(g=>g.children.length===12&&[...g.children].every(c=>c.children[0]?.tagName==='path'&&c.querySelector('text')));
 const houses=[...s.querySelectorAll('g')].find(g=>g.children.length===24&&[...g.children].every((c,i)=>c.tagName===(i%2?'g':'line')));
 const rings=[...s.querySelectorAll('g')].filter(g=>g.children.length>12&&[...g.children].slice(0,12).every(c=>c.tagName==='g'&&c.children[0]?.tagName==='path')&&[...g.children].slice(12).some(c=>c.children[0]?.tagName==='text'));
 const point=e=>{const m=e.getCTM();return{text:e.textContent,x:m.e-s.clientWidth/2,y:m.f-(s.clientHeight/2-10),color:e.getAttribute('fill'),size:Number(e.getAttribute('font-size')),rotation:Math.atan2(m.b,m.a)*180/Math.PI}};
 const aspects=[...s.querySelectorAll('g')].filter(g=>g.children.length===2&&g.children[0].tagName==='path'&&g.children[1].tagName==='text'&&g.children[1].getAttribute('font-size')==='10'&&g.children[1].getAttribute('font-family')==='ywastrochart').map(g=>{const e=g.children[1],st=getComputedStyle(e),m=e.getCTM();return{...point(e),fill:st.fill,stroke:st.stroke,strokeWidth:parseFloat(st.strokeWidth)*Math.hypot(m.a,m.b)}});
 const info=[...s.children].map(g=>[...g.children].filter(e=>e.tagName==='text')).filter(a=>a.length).map(a=>a.map(e=>e.textContent));
 return{width:s.clientWidth,signs:signs?[...signs.children].map(g=>[...g.querySelectorAll('text')].map(point)):[],cusps:houses?[...houses.children].filter((_,i)=>i%2).map(g=>[...g.querySelectorAll('text')].map(point)):[],rings:rings.map(g=>[...g.children].slice(12).filter(c=>c.children[0]?.tagName==='text').map(c=>[...c.children].filter(e=>e.tagName==='text'&&e.textContent).map(point))),info,aspects};})()`;
const localCapture=inside=>`(()=>{const s=document.querySelector('.direction-return-comparison svg'),center=new DOMPoint(240,240).matrixTransform(s.getCTM());
 const point=e=>{const m=e.getCTM(),p=new DOMPoint(Number(e.getAttribute('x')),Number(e.getAttribute('y'))).matrixTransform(m);return{text:e.textContent,x:p.x-center.x,y:p.y-center.y,color:e.getAttribute('fill'),size:Number(e.getAttribute('font-size'))*Math.hypot(m.a,m.b),rotation:Math.atan2(m.b,m.a)*180/Math.PI}};
 const aspects=[...s.querySelectorAll('[data-natal-aspect] text')].map(e=>{const st=getComputedStyle(e),m=e.getCTM();return{...point(e),fill:st.fill,stroke:st.stroke,strokeWidth:parseFloat(st.strokeWidth)*Math.hypot(m.a,m.b)}});
 return{width:s.clientWidth,signs:[...s.querySelectorAll('[data-reference-zodiac]')].map(g=>[...g.querySelectorAll('text')].map(point)),cusps:[...s.querySelectorAll('[data-cusp-label]')].map(g=>[...g.querySelectorAll('text')].map(point)),rings:${JSON.stringify(inside?['本命','返照']:['返照','本命'])}.map(label=>[...s.querySelectorAll('[data-chart="'+label+'"][data-body]')].map(g=>[...g.querySelectorAll('text')].filter(e=>e.textContent).map(point))),info:['natal','return'].map(k=>[...s.querySelectorAll('[data-reference-chart-info="'+k+'"] text')].map(e=>e.textContent)),aspects};})()`;
function compare(r,l){
 const errors=[];let maxDistance=0;
 const angleDistance=(a,b)=>Math.abs((((a-b)+180)%360+360)%360-180);
 const point=(a,b,label)=>{if(!a||!b){errors.push(`${label} missing`);return}const d=Math.hypot(a.x-b.x,a.y-b.y);maxDistance=Math.max(maxDistance,d);if(a.text!==b.text||a.color!==b.color||d>.2||Math.abs(a.size-b.size)>.2||angleDistance(a.rotation,b.rotation)>.2)errors.push(`${label} ${JSON.stringify(a)} / ${JSON.stringify(b)} distance=${d}`);};
 for(const part of ['signs','cusps']){if(r[part].length!==l[part].length)errors.push(`${part} count ${r[part].length}/${l[part].length}`);for(let i=0;i<Math.min(r[part].length,l[part].length);i++){if(r[part][i].length!==l[part][i].length)errors.push(`${part}[${i}] count ${r[part][i].length}/${l[part][i].length}`);for(let j=0;j<Math.min(r[part][i].length,l[part][i].length);j++)point(r[part][i][j],l[part][i][j],`${part}[${i}][${j}]`);}}
 if(r.rings.length!==l.rings.length)errors.push(`rings ${r.rings.length}/${l.rings.length}`);
 for(let i=0;i<Math.min(r.rings.length,l.rings.length);i++){if(r.rings[i].length!==l.rings[i].length)errors.push(`ring ${i} count ${r.rings[i].length}/${l.rings[i].length}`);const byGlyph=new Map(l.rings[i].map(x=>[x[0]?.text,x]));for(const a of r.rings[i]){const b=byGlyph.get(a[0]?.text);if(!b){errors.push(`ring ${i} missing ${a[0]?.text}`);continue;}if(a.length!==b.length)errors.push(`ring ${i} ${a[0]?.text} labels ${a.length}/${b.length}`);for(let j=0;j<Math.min(a.length,b.length);j++)point(a[j],b[j],`ring ${i} ${a[0]?.text}[${j}]`);}}
 if(JSON.stringify(r.info)!==JSON.stringify(l.info))errors.push(`info ${JSON.stringify(r.info)} / ${JSON.stringify(l.info)}`);
 if(r.aspects.length!==l.aspects.length)errors.push(`aspects ${r.aspects.length}/${l.aspects.length}`);
 const remaining=[...l.aspects];for(const a of r.aspects){const match=remaining.map((b,i)=>({b,i,d:Math.hypot(a.x-b.x,a.y-b.y)})).filter(x=>x.b.text===a.text).sort((x,y)=>x.d-y.d)[0];if(!match){errors.push(`aspect missing ${JSON.stringify(a)}`);continue;}remaining.splice(match.i,1);const b=match.b;if(match.d>.2||a.fill!==b.fill||a.stroke!==b.stroke||Math.abs(a.size-b.size)>.2||Math.abs(a.strokeWidth-b.strokeWidth)>.2||angleDistance(a.rotation,b.rotation)>.2)errors.push(`aspect ${JSON.stringify(a)} / ${JSON.stringify(b)} distance=${match.d}`);}
 return{errors,maxDistance};
}
try{
 const build=await(await fetch('http://127.0.0.1:8003/build-info.json')).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});window.__doubleNatal=[];const original=window.fetch.bind(window);window.fetch=async(...args)=>{let body;try{body=JSON.parse(args[1]?.body||'null')}catch{}const response=await original(...args);if(body?.operation==='astro.chart')window.__doubleNatal.push({params:body.params,body:await response.clone().json()});return response}}`});
 await Promise.all([ref.resize(1440,1000),local.resize(1440,1000)]);
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:${hsys},zodiacal:0,name:'双盘核对'}});true`);await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'&&Number((${props}).astro.chartObj.params.hsys)===${hsys}`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await local.navigate(`${web}/#chart/direction`);await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 if(hsys!==1){
  await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
  await local.waitFor(`!![...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准'&&!e.disabled)`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='设定本命基准')).click();true`);
  await local.waitFor(`!!document.querySelector('.pd-modal-dialog.small')`);
  await chooseXQSelect(local,'星运分宫制',String(hsys));
  await local.evaluate(`document.querySelector('.pd-modal-dialog.small .modal-footer button').click();true`);
  await local.waitFor(`!document.querySelector('.pd-modal-dialog.small')&&window.__doubleNatal.some(x=>Number(x.params?.hsys)===${hsys}&&x.body?.response?.Result?.chart?.objects?.length)`,{timeout:120000,label:'natal house system rebuilt'});
 }
 for(const tech of techniques){
  const rp=`document.querySelector('[id$="-panel-${tech.key}"]')`;
  const instance=`(()=>{const e=${rp}?.querySelector('svg');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.state?.dirChart&&s.requestDirection&&s.changeDblChartType)return s}return null})()`;
  await ref.evaluate(`document.querySelector('[data-node-key="${tech.key}"] [role="tab"]').click();true`);
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(tech.name)})).click();true`);
  await Promise.all([ref.waitFor(`!!${instance}&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!!document.querySelector('.direction-return-wheel svg')`,{timeout:120000})]);await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
  if(tech.key==='lunarreturn'){
   await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')].find(e=>e.innerText.trim()==='1月').querySelector('.ant-select-selector')).dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')`);
   await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='7月')).click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="返照日期月份"]');e.value='7';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
   await Promise.all([ref.waitFor(`!!${instance}?.state?.dirChart?.secLuneReturn&&!${instance}.state.updating`,{timeout:120000}),local.waitFor(`!![...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()==='第二返照对比盘')`,{timeout:120000})]);await Promise.all([ref.settleNetwork(30000),local.settleNetwork(30000)]);
  }
  for(const view of tech.key==='lunarreturn'?['对比盘','第二返照对比盘']:['对比盘']){
   await ref.evaluate(`([...${rp}.querySelectorAll('[role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);
   await local.evaluate(`([...document.querySelectorAll('.direction-return-views [role="tab"]')].find(e=>e.textContent.trim()===${JSON.stringify(view)})).click();true`);await pause(500);
   if(tech.key==='givenyear'){
    const actual=await local.evaluate(`([...document.querySelectorAll('[data-reference-chart-info="return"] text')].find(e=>e.textContent.startsWith('行运时间：'))?.textContent||'').replace(/^行运时间：/,'')`);
    if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(actual))throw Error(`Cannot read local target: ${actual}`);
    await ref.evaluate(`(async()=>{const p=${instance};await p.requestDirection({...p.state.params,datetime:${JSON.stringify(actual)}});return true})()`);await ref.waitFor(`${instance}?.state?.dirChart?.date===${JSON.stringify(actual)}`,{timeout:120000});await pause(500);
   }
   for(const inside of [true,false]){
    await ref.evaluate(`${instance}.changeDblChartType(${inside});true`);
    const value=inside?(tech.key==='givenyear'?'transit':'return'):'natal';const selector=tech.key==='givenyear'?'流年双盘内外圈':'双盘内外圈';
    await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="${selector}"]');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);await pause(400);
    for(const [name,display] of flags){
     await ref.evaluate(`${props}.dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(display)}}});true`);
     await local.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(display))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(500);
     const rect=await local.evaluate(`(()=>{const r=document.querySelector('.direction-return-comparison svg').getBoundingClientRect();return{width:r.width,height:r.height}})()`);
     await ref.evaluate(`(()=>{const s=[...${rp}.querySelectorAll('svg')].filter(e=>e.getBoundingClientRect().width>200).sort((a,b)=>b.getBoundingClientRect().width-a.getBoundingClientRect().width)[0];s.style.width=${JSON.stringify(rect.width+'px')};s.style.height=${JSON.stringify(rect.height+'px')};return true})()`);await pause(150);
     const [a,b]=await Promise.all([ref.evaluate(refCapture(rp)),local.evaluate(localCapture(inside))]);const result=compare(a,b),key=`${tech.key}-${view}-${inside?'inside':'outside'}-${name}`;
     report[key]={reference:a,local:b,...result};if(result.errors.length)failures.push({key,errors:result.errors});
     console.log(JSON.stringify({key,rings:`${a.rings.map(x=>x.length)}/${b.rings.map(x=>x.length)}`,aspects:`${a.aspects.length}/${b.aspects.length}`,maxDistance:result.maxDistance,errors:result.errors.slice(0,4),total:result.errors.length}));
    }
   }
  }
 }
}catch(error){failures.push({error:String(error.stack||error)});}finally{await writeFile(`${out}/report.json`,JSON.stringify({report,failures},null,2));await Promise.all([ref.close(),local.close()]);}
if(failures.length)process.exitCode=1;
