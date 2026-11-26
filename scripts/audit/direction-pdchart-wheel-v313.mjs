// Compare date-directed double-wheel layers with the installed 3.13 page.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PDCHART_WEB||'http://127.0.0.1:5253';
const refWeb=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_PDCHART_WHEEL_OUT||'G:/CodexTemp/horosa-progressions-verify/pdchart-wheel';
await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),loc=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const fixed=`(()=>{const R=Date,now=1793404800000;function D(...a){if(!new.target)return new R(now).toString();return a.length?new R(...a):new R(now)}D.prototype=R.prototype;Object.setPrototypeOf(D,R);D.now=()=>now;window.Date=D})();`;
const label='主限',title='主限法';
const settings=[['base',[1,2,16,32,128,8192,256]],['terms',[1,2,16,32,128,8192,256,1024]],['dignities',[1,2,32,128,8192,256,8,512]],['radial',[1,2,16,32,128,8192]],['glyph',[1,2,16,32,128,256,33554432]],['noCusp',[1,2,16,128,8192,256]]];
try{
 const build=await(await fetch(`${refWeb}/build-info.json`)).json();if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'pdchart-wheel-v313',name:'主限盘轮盘对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 const rp=`document.querySelector('[id$="-panel-primarydirchart"]')`;
 const lp=`document.querySelector('[aria-label="主限法盘"]')`;
 const instance=`(()=>{const e=${rp}?.querySelector('input');const k=Object.keys(e||{}).find(x=>x.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){if(typeof f.stateNode?.buildDerived==='function'&&typeof f.stateNode?.saveSnapshot==='function')return f.stateNode}return null})()`;
 await Promise.all([ref,loc].map(p=>p.send('Page.addScriptToEvaluateOnNewDocument',{source:fixed})));
 await loc.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await ref.navigate(`${refWeb}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0,name:'主限盘轮盘对照'}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirchart"] [role=tab]')`);await ref.evaluate(`document.querySelector('[data-node-key="primarydirchart"] [role=tab]').click();true`);
 await loc.navigate(`${web}/#chart/direction`);await loc.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});await loc.evaluate(`([...document.querySelectorAll('.sidebar-tab-item')].find(e=>e.textContent.trim()==='主限法盘')).click();true`);
 await Promise.all([ref.waitFor(`!!(${instance})?.buildDerived()?.dirChart`,{timeout:120000}),loc.waitFor(`!!${lp}?.querySelector('[data-chart="主限"][data-body]')`,{timeout:120000})]);
 const referenceTime=await ref.evaluate(`(${instance}).state.datetime.format('YYYY-MM-DD HH:mm:ss')`);const [date,time]=referenceTime.split(' ');
 await loc.evaluate(`(()=>{const change=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};change(${lp}.querySelector('[aria-label="主限盘日期"]'),${JSON.stringify(date)});change(${lp}.querySelector('[aria-label="主限盘时间"]'),${JSON.stringify(time)});return true})()`);
 await loc.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirchart')||'{}').content?.includes(${JSON.stringify(`时间选择：${referenceTime}`)})`,{timeout:120000});await pause(1000);
 const response={};
 for(const [name,flags] of settings){
  // Resize only the reference SVG to the actual local canvas dimensions;
  // no fixed-size override is applied to the local page.
  const rect=await loc.evaluate(`(()=>{const r=document.querySelector('[aria-label^="主限法双盘"]').getBoundingClientRect();return {width:r.width,height:r.height}})()`);
  await ref.evaluate(`(()=>{let s=document.querySelector('[id$="-panel-primarydirchart"] .ant-col-17 svg');s.style.width=${JSON.stringify(rect.width+'px')};s.style.height=${JSON.stringify(rect.height+'px')};return true})()`);
  await ref.evaluate(`${props}.dispatch({type:'app/save',payload:{chartDisplay:${JSON.stringify(flags)}}});true`);
  await loc.evaluate(`localStorage.setItem('horosa.astro.chartDisplay',${JSON.stringify(JSON.stringify(flags))});window.dispatchEvent(new Event('horosa:astro-chart-display-changed'));true`);await pause(1000);
  const r=await ref.evaluate(`(()=>{let s=document.querySelector('[id$="-panel-primarydirchart"] .ant-col-17 svg');
   let signs=[...s.querySelectorAll('g')].find(g=>g.children.length===12&&[...g.children].every(c=>c.children[0]?.tagName==='path'&&c.querySelector('text')));
   let houses=[...s.querySelectorAll('g')].find(g=>g.children.length===24&&[...g.children].every((c,i)=>c.tagName===(i%2?'g':'line')));
   let rings=[...s.querySelectorAll('g')].filter(g=>g.children.length>12&&[...g.children].slice(0,12).every(c=>c.tagName==='g'&&c.children[0]?.tagName==='path')&&[...g.children].slice(12).some(c=>c.children[0]?.tagName==='text'));
   const point=e=>{let m=e.getCTM();return {text:e.textContent,x:m.e-s.clientWidth/2,y:m.f-(s.clientHeight/2-10),color:e.getAttribute('fill'),size:Number(e.getAttribute('font-size')),rotation:Math.atan2(m.b,m.a)*180/Math.PI}};
   const info=[...s.children].map(g=>[...g.children].filter(e=>e.tagName==='text')).filter(a=>a.length).map(a=>a.map(e=>e.textContent));
   const aspects=[...s.querySelectorAll('g')].filter(g=>g.children.length===2&&g.children[0].tagName==='path'&&g.children[1].tagName==='text'&&g.children[1].getAttribute('font-size')==='10'&&g.children[1].getAttribute('font-family')==='ywastrochart').map(g=>{const e=g.children[1],st=getComputedStyle(e),m=e.getCTM();return{...point(e),fill:st.fill,stroke:st.stroke,strokeWidth:parseFloat(st.strokeWidth)*Math.hypot(m.a,m.b)}});
   return {width:s.clientWidth,signs:signs?[...signs.children].map(g=>[...g.querySelectorAll('text')].map(point)):[],cusps:houses?[...houses.children].filter((_,i)=>i%2).map(g=>[...g.querySelectorAll('text')].map(point)):[],rings:rings.map(g=>[...g.children].slice(12).filter(c=>c.children[0]?.tagName==='text').map(c=>[...c.children].filter(e=>e.tagName==='text'&&e.textContent).map(point))),info,aspects};})()`);
  const l=await loc.evaluate(`(()=>{let s=document.querySelector('[aria-label^="${title}双盘"]'),root=s.getCTM(),center=new DOMPoint(240,240).matrixTransform(root);
   const point=e=>{let m=e.getCTM(),p=new DOMPoint(Number(e.getAttribute('x')),Number(e.getAttribute('y'))).matrixTransform(m);return {text:e.textContent,x:p.x-center.x,y:p.y-center.y,color:e.getAttribute('fill'),size:Number(e.getAttribute('font-size'))*Math.hypot(m.a,m.b),rotation:Math.atan2(m.b,m.a)*180/Math.PI}};
   const aspects=[...s.querySelectorAll('[data-natal-aspect] text')].map(e=>{const st=getComputedStyle(e),m=e.getCTM();return{...point(e),fill:st.fill,stroke:st.stroke,strokeWidth:parseFloat(st.strokeWidth)*Math.hypot(m.a,m.b)}});
   return {width:s.clientWidth,signs:[...s.querySelectorAll('[data-reference-zodiac]')].map(g=>[...g.querySelectorAll('text')].map(point)),cusps:[...s.querySelectorAll('[data-cusp-label]')].map(g=>[...g.querySelectorAll('text')].map(point)),rings:['${label}','本命'].map(label=>[...s.querySelectorAll('[data-chart="'+label+'"][data-body]')].map(g=>[...g.querySelectorAll('text')].filter(e=>e.textContent).map(point))),info:['natal','return'].map(k=>[...s.querySelectorAll('[data-reference-chart-info="'+k+'"] text')].map(e=>e.textContent)).filter(a=>a.length),aspects};})()`);
  response[name]={reference:r,local:l};
 }
 await writeFile(`${out}/wheel-comparison.json`,JSON.stringify(response,null,2));
 for(const [name,{reference:r,local:l}] of Object.entries(response)){
  const errors=[];let maxDistance=0;
  const compare=(a,b,label)=>{if(!a||!b){errors.push(label+' missing');return;}const dist=Math.hypot(a.x-b.x,a.y-b.y);maxDistance=Math.max(maxDistance,dist);if(a.text!==b.text||a.color!==b.color||dist>.2||Math.abs(a.size-b.size)>.2||Math.abs(a.rotation-b.rotation)>.2)errors.push(label+' '+JSON.stringify(a)+' / '+JSON.stringify(b)+' distance='+dist);};
  for(const part of ['signs','cusps']){if(r[part].length!==l[part].length)errors.push(`${part} count ${r[part].length}/${l[part].length}`);for(let i=0;i<Math.min(r[part].length,l[part].length);i++){if(r[part][i].length!==l[part][i].length)errors.push(`${part}[${i}] labels ${r[part][i].length}/${l[part][i].length}`);for(let j=0;j<Math.min(r[part][i].length,l[part][i].length);j++)compare(r[part][i][j],l[part][i][j],`${part}[${i}][${j}]`);}}
  if(r.rings.length!==l.rings.length)errors.push(`rings count ${r.rings.length}/${l.rings.length}`);
  for(let i=0;i<Math.min(r.rings.length,l.rings.length);i++){if(r.rings[i].length!==l.rings[i].length)errors.push(`ring ${i} points ${r.rings[i].length}/${l.rings[i].length}`);const other=new Map(l.rings[i].map(x=>[x[0]?.text,x]));for(const a of r.rings[i]){const b=other.get(a[0]?.text);if(!b){errors.push(`ring ${i} missing ${a[0]?.text}`);continue;}if(a.length!==b.length)errors.push(`ring ${i} ${a[0]?.text} labels ${a.length}/${b.length}`);for(let j=0;j<Math.min(a.length,b.length);j++)compare(a[j],b[j],`ring ${i} ${a[0]?.text}[${j}]`);}}
  if(JSON.stringify(r.info)!==JSON.stringify(l.info))errors.push(`info ${JSON.stringify(r.info)} / ${JSON.stringify(l.info)}`);
  if(r.aspects.length!==l.aspects.length)errors.push(`aspect count ${r.aspects.length}/${l.aspects.length}`);
  const remaining=[...l.aspects];
  for(const a of r.aspects){const candidates=remaining.map((b,i)=>({b,i,d:Math.hypot(a.x-b.x,a.y-b.y)})).filter(x=>x.b.text===a.text).sort((x,y)=>x.d-y.d);const match=candidates[0];if(!match){errors.push(`aspect missing ${JSON.stringify(a)}`);continue;}remaining.splice(match.i,1);const b=match.b;if(match.d>.2||a.fill!==b.fill||a.stroke!==b.stroke||Math.abs(a.size-b.size)>.2||Math.abs(a.strokeWidth-b.strokeWidth)>.2||Math.abs(a.rotation-b.rotation)>.2)errors.push(`aspect ${JSON.stringify(a)} / ${JSON.stringify(b)} distance=${match.d}`);}
  console.log(name,`sizes ${r.width}/${l.width}; rings ${r.rings.map(x=>x.length)}/${l.rings.map(x=>x.length)}; differences ${errors.length}; max distance ${maxDistance}`,errors.slice(0,6).join('\n'));if(errors.length)process.exitCode=1;
 }
}finally{await ref.close();await loc.close()}
