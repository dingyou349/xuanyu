// Real 3.13 and native UI comparison for the traditional-converse control.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-primary-trad-converse-v313';await mkdir(out,{recursive:true});
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5216';
const reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1440,height:900});
const local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'pd-trad-audit',name:'主限逆向对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={cases:[],desktop:[],mobile:[]};
const tab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const openOptions=`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`;
const input=`document.querySelector('.pd-trad-converse input')`;
const refInput=`(()=>{const e=document.querySelector('[data-pd-setting="pdTradConverse"]');return e?.matches('input')?e:e?.querySelector('input')})()`;
const rows=source=>`(()=>[...document.querySelectorAll(${JSON.stringify(source?'.horosa-primary-direction-table tbody tr[data-row-key]':'.horosa-pd-pixel-table tbody tr')})].filter(r=>r.cells.length>5).map(r=>[...r.cells].slice(0,6).map(c=>(c.querySelector('.pd-source-readable')?.textContent||c.innerText).trim())))()`;
const font={A:'☉',B:'☽',C:'☿',D:'♀',E:'♂',F:'♃',G:'♄',H:'♅',I:'♆',J:'♇',K:'☊',p:'⊗','0':'ASC','1':'MC','2':'IC','3':'DSC'};
const semantic=text=>{const s=text.replace(/查看事件法盘/g,'').replace(/\s+/g,'').replace('宿命点','Vx');return ['0','1','2','3'].includes(s)?font[s]:s.replace(/^[ABCDEFGHIJKp](?=的|$)/,x=>font[x]);};
const same=(a,b)=>a.length===b.length&&a.every((r,i)=>r.every((cell,col)=>col===3||col===4?semantic(cell)===semantic(b[i][col]):cell.replace(/\s+/g,'')===b[i][col].replace(/查看事件法盘/g,'').replace(/\s+/g,'')));
async function touch(expression){
 await local.evaluate(`(()=>{const e=${expression};if(!e)throw Error('missing touch target');e.scrollIntoView({block:'center',behavior:'instant'});return true})()`);await pause(300);
 const rect=await local.evaluate(`(()=>{const e=${expression},r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);if(!hit||!(hit===e||e.contains(hit)))throw Error('touch target obscured');return {x,y,width:r.width,height:r.height}})()`);
 await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x,y:rect.y}]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return rect;
}
try{
 const build=await (await fetch(reference+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');report.referenceBuild=build.commit;
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 02:15:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 02:15:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role="tab"]')`,{timeout:90000});
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role="tab"]').click();true`);
 await ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000});
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await local.navigate(origin+'/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdCalls=[];window.__pdResults=[];window.fetch=async function(input,init){let payload;try{if(String(input).includes('/api/v1/predict/native')&&init?.body)payload=JSON.parse(init.body)}catch{};if(payload)window.__pdCalls.push(payload);const response=await f.apply(this,arguments);if(payload?.method==='primary_direction')response.clone().json().then(result=>window.__pdResults.push({params:payload.params,response:result}));return response};return true})()`);
 await local.evaluate(tab('主限法'));await local.waitFor(`window.__pdResults.length>0&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 await ref.waitFor(`!!${refInput}`);
 await local.evaluate(openOptions);await local.waitFor(`!!${input}`);
 const defaults=await Promise.all([ref.evaluate(`${refInput}.checked`),local.evaluate(`${input}.checked`)]);
 if(defaults.some(v=>!v))throw Error('traditional mode is not the default');report.defaults=defaults;
 await ref.evaluate(`${refInput}.click();true`);
 await local.evaluate(`${input}.click();true`);await pause(400);
 await ref.screenshot(out+'/reference-options.png');await local.screenshot(out+'/local-options.png');
 const badge=await local.evaluate(`document.querySelector('.pd-extension-trigger').innerText.trim()`);
 if(badge!=='扩展·1')throw Error('changed setting missing from badge: '+badge);report.badge=badge;
 for(const [browser,toolbar] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']])await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 const previous=await local.evaluate('window.__pdResults.length');
 await ref.evaluate(`([...document.querySelectorAll('.horosa-primary-direction-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar button')].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.waitFor(`window.__pdResults.length>${previous}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await ref.waitFor(`!document.querySelector('.horosa-primary-direction-table .ant-spin-spinning')`,{timeout:120000});await pause(700);
 const result=await local.evaluate(`window.__pdResults[${previous}]`),nativeRows=result.response?.Result?.pd||result.response?.Result?.pdlist;
 if(result.params.pdTradConverse!==0||!Array.isArray(nativeRows)||!nativeRows.length)throw Error('nontraditional request/result missing');
 report.cases.push({name:'zodiacal-neo',params:result.params,rows:nativeRows});
 const [a,b,refTotal,localTotal]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false)),ref.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`),local.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`)]);
 if(!a.length||!refTotal||refTotal!==localTotal||!same(a,b)){report.difference={source:a,native:b,refTotal,localTotal};throw Error('First page differs');}
 let compared=a.length;
 for(let page=2;page<=Math.ceil(Number(refTotal)/a.length);page++){
  await ref.evaluate(`document.querySelector('.ant-pagination-next button').click();true`);await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar .next-btn').click();true`);
  await ref.waitFor(`document.querySelector('.ant-pagination-item-active')?.textContent.trim()==='${page}'`);await local.waitFor(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]')?.textContent.trim()==='${page}'`);
  const [x,y]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);if(!same(x,y)){report.difference={page,source:x,native:y};throw Error(`Page ${page} differs`);}compared+=x.length;
 }
 report.comparedRows=compared;if(compared!==Number(refTotal))throw Error('pagination count mismatch');
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect')||'{}').content?.includes('传统逆向：关')`,{timeout:120000});
 report.snapshotRows=(await local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`)).meta?.rows;
 const before=await local.evaluate('window.__pdCalls.length');await local.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button').click();true`);
 await local.waitFor(`window.__pdCalls.slice(${before}).some(c=>c.method==='primary_directed_chart'&&c.params?.pdTradConverse===0)`,{timeout:120000});
 report.event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 await local.evaluate(tab('主限天球'));await local.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&c.params?.pdTradConverse===0)`,{timeout:120000});
 for(const [width,height] of [[1440,900],[1000,600],[768,600],[1440,400]]){
  await local.resize(width,height);await local.evaluate(tab('主限法'));await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  await local.evaluate(openOptions);await local.waitFor(`!!${input}`);await pause(300);
  const bounds=await local.evaluate(`(()=>{const p=document.querySelector('.pd-extension-dialog').getBoundingClientRect(),body=document.querySelector('.modal-body-grid'),l=document.querySelector('.pd-trad-converse').getBoundingClientRect();return {left:p.left,right:p.right,top:p.top,bottom:p.bottom,bodyWidth:body.clientWidth,bodyScrollWidth:body.scrollWidth,labelHeight:l.height}})()`);
  report.desktop.push({width,height,...bounds});if(bounds.left<0||bounds.right>width||bounds.top<0||bounds.bottom>height||bounds.bodyScrollWidth>bounds.bodyWidth||bounds.labelHeight>24)throw Error('desktop option overflow');
  if(width===1440)await local.screenshot(out+`/desktop-${height}-options.png`);await local.evaluate(openOptions);
 }
 for(const width of [320,390]){
  await local.resize(width,900);await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  await touch(`document.querySelector('.mobile-filter-open-btn')`);await touch(`[...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))`);
  const target=await touch(`document.querySelector('.pd-trad-converse')`);if(target.height<44||!await local.evaluate(`${input}.checked`))throw Error('mobile toggle failed');
  await local.screenshot(out+`/mobile-${width}-options.png`);const pageWidth=await local.evaluate('document.documentElement.scrollWidth');if(pageWidth>width)throw Error('mobile overflow');
  const count=await local.evaluate('window.__pdResults.length');await touch(`[...document.querySelectorAll('.pd-extension-dialog button')].find(e=>e.innerText.includes('应用并重新计算'))`);
  await local.waitFor(`window.__pdResults&&window.__pdResults.length>${count}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
  const updated=await local.evaluate(`window.__pdResults[${count}]`);if(updated.params.pdTradConverse!==1)throw Error('mobile traditional request missing');report.mobile.push({width,pageWidth,target});
  await touch(`document.querySelector('.mobile-filter-open-btn')`);await touch(`[...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))`);await touch(`document.querySelector('.pd-trad-converse')`);
  const restore=await local.evaluate('window.__pdResults.length');await touch(`[...document.querySelectorAll('.pd-extension-dialog button')].find(e=>e.innerText.includes('应用并重新计算'))`);
  await local.waitFor(`window.__pdResults&&window.__pdResults.length>${restore}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 }
 console.log(JSON.stringify({comparedRows:compared,snapshotRows:report.snapshotRows,mobile:report.mobile}));
}catch(error){report.failure=String(error);report.diagnostics=await Promise.all([ref.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null),local.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null)]);throw error;}
finally{await writeFile(out+'/capture.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
