// Compare the installed 3.13 page and native In Mundo baseline requests.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const projection='ptolemy',geometry='improved',frame=process.argv[2];
const frameLabels={placidus:'Placidus',regiomontanus:'Regiomontanus',campanus:'Campanus',topocentric:'Topocentric',morinus:'Morinus',koch:'Koch',wholesign:'Whole Sign（整宫）'};
if(!frameLabels[frame])throw Error('Expected a baseline frame');
const parallel=false,projectionValue='ptolemy';
const out=`.artifacts/direction-mundane-baseline-ptolemy-${frame}-v313`;await mkdir(out,{recursive:true});
const origin=process.env.HOROSA_AUDIT_ORIGIN||'http://127.0.0.1:5220';
const reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const ref=await new BrowserSession().open({width:1440,height:900});
const local=await new BrowserSession().open({width:1440,height:900});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const profile={id:'pd-edmund-audit',name:'位置圈主限对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const report={cases:[]};
const tab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const rows=source=>`(()=>[...document.querySelectorAll(${JSON.stringify(source?'.horosa-primary-direction-table tbody tr[data-row-key]':'.horosa-pd-pixel-table tbody tr')})].filter(r=>r.cells.length>5).map(r=>[...r.cells].slice(0,6).map(c=>(c.querySelector('.pd-source-readable')?.textContent||c.innerText).trim())))()`;
const font={A:'☉',B:'☽',C:'☿',D:'♀',E:'♂',F:'♃',G:'♄',H:'♅',I:'♆',J:'♇',K:'☊',p:'⊗','0':'ASC','1':'MC','2':'IC','3':'DSC'};
const semantic=text=>{const s=text.replace(/查看事件法盘/g,'').replace(/\s+/g,'').replace('宿命点','Vx');return ['0','1','2','3'].includes(s)?font[s]:s.replace(/^[ABCDEFGHIJKp](?=的|$)/,x=>font[x]);};
const same=(a,b)=>a.length===b.length&&a.every((r,i)=>r.every((cell,col)=>col===3||col===4?semantic(cell)===semantic(b[i][col]):cell.replace(/\s+/g,'')===b[i][col].replace(/查看事件法盘/g,'').replace(/\s+/g,'')));
const localInput=label=>`[...document.querySelectorAll('.pd-extension-dialog label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})?.querySelector('input')`;
try {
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
 await local.send('Page.navigate',{url:origin+'/#chart/direction'});
 await local.waitFor(`document.readyState!=='loading'&&!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
 await local.evaluate(`(()=>{const f=window.fetch;window.__pdCalls=[];window.__pdResults=[];window.fetch=async function(input,init){let p;try{if(String(input).includes('/api/v1/predict/native')&&init?.body)p=JSON.parse(init.body)}catch{};if(p)window.__pdCalls.push(p);const r=await f.apply(this,arguments);if(p?.method==='primary_direction')r.clone().json().then(result=>window.__pdResults.push({params:p.params,response:result}));return r};return true})()`);
 await local.evaluate(tab('主限法'));await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 // A synced calculation button is disabled. The option changes below mark
 // the form dirty and the subsequent recalculation supplies the captured result.
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].find(e=>e.innerText.trim()==='In Zodiaco');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='In Mundo')).click();true`);
 await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='方向')?.querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'1');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await local.waitFor(`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='方向')?.querySelector('select')?.value==='1'`);
 if(parallel){
  for(const [browser,toolbar,panel] of [[ref,'.horosa-primary-direction-toolbar','.ant-popover:not(.ant-popover-hidden) .ant-popover-inner'],[local,'.horosa-pd-toolbar','.pd-extension-dialog']]){
   await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
   await browser.waitFor(`!!document.querySelector(${JSON.stringify(panel)})`);
   await browser.evaluate(`(()=>{const root=document.querySelector(${JSON.stringify(panel)});const label=[...root.querySelectorAll('label')].find(e=>['世界平行','平行'].includes(e.innerText.trim()));const input=label?.querySelector('input');if(!input||input.disabled)throw Error('没有平行选项');if(!input.checked)input.click();return true})()`);
   await browser.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
  }
 }

 // Select the frame on each actual page; the Ptolemy projection is already selected.
 await ref.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-primary-direction-toolbar .ant-select')].find(e=>e.innerText.trim()==='Alcabitius');if(!e)throw Error('reference frame missing');e.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));return true})()`);
 await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) [title="${frameLabels[frame]}"]')`);
 await ref.evaluate(`document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) [title="${frameLabels[frame]}"]').click();true`);
 await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='盘面宫制')?.querySelector('select');if(!e)throw Error('native frame missing');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'${frame}');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await local.waitFor(`[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='盘面宫制')?.querySelector('select')?.value==='${frame}'`);
 report.selection=await local.evaluate(`([...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].map(e=>({label:e.querySelector('label')?.innerText.trim(),value:e.querySelector('select')?.value})))`);
 for(const [b,toolbar] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']])
  await b.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 await ref.waitFor(`!!document.querySelector('[data-pd-setting="pdTradConverse"]')`);await local.waitFor(`!!document.querySelector('.pd-extension-dialog')`);
 for(const label of ['下降 DSC','天底 IC']){
  const state=await Promise.all([
   ref.evaluate(`([...document.querySelectorAll('.ant-popover:not(.ant-popover-hidden) label')].find(e=>e.innerText.trim()===${JSON.stringify(label)})?.querySelector('input'))?.disabled`),
   local.evaluate(`(${localInput(label)})?.disabled`),
  ]);
  if(state[0]!==state[1])throw Error(label+' disabled state mismatch '+state);
 }
 for(const [key,label] of [['pdIgnoreSigLat','忽略应星黄纬'],['pdIgnorePromLat','忽略迫星黄纬'],['pdLunarParallax','月亮视差'],['pdTruePosition','真位置'],['pdTradConverse','传统逆向']]) {
  const state=await Promise.all([ref.evaluate(`document.querySelector('[data-pd-setting="${key}"]').disabled`),local.evaluate(`(${localInput(label)}).disabled`)]);
  if(state[0]!==state[1])throw Error(label+' disabled state mismatch '+state);
  if(state[0])continue;
  await ref.evaluate(`document.querySelector('[data-pd-setting="${key}"]').click();true`);
  await local.evaluate(`(${localInput(label)}).click();true`);
 }
 await ref.evaluate(`document.querySelector('[data-pd-setting="pdAspectSide"] .ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
 await ref.waitFor(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='只出左旋')`);
 await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.innerText.trim()==='只出左旋')).click();true`);
 await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="相位侧"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'2');e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await pause(300);await ref.screenshot(out+'/reference-options.png');await local.screenshot(out+'/local-options.png');
 report.toolbar=await local.evaluate(`(()=>{const e=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')].find(e=>e.querySelector('label')?.innerText.trim()==='弧算法')?.querySelector('select');const c=document.createElement('canvas').getContext('2d');const s=getComputedStyle(e);c.font=s.font;return {label:e.selectedOptions[0].text,width:e.clientWidth,textWidth:c.measureText(e.selectedOptions[0].text).width,padding:parseFloat(s.paddingLeft)+parseFloat(s.paddingRight)};})()`);
 if(report.toolbar.width-report.toolbar.padding-18<report.toolbar.textWidth)throw Error('projection label clipped');
 for(const [b,toolbar] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']])
  await b.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.trim().startsWith('扩展'))).click();true`);
 const previous=await local.evaluate('window.__pdResults.length');
 for(const [b,toolbar] of [[ref,'.horosa-primary-direction-toolbar'],[local,'.horosa-pd-toolbar']])
  await b.evaluate(`([...document.querySelectorAll(${JSON.stringify(toolbar+' button')})].find(e=>e.innerText.includes('重新计算'))).click();true`);
 await local.waitFor(`window.__pdResults.length>${previous}&&document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await ref.waitFor(`[...document.querySelectorAll('.horosa-primary-direction-toolbar button')].some(e=>e.innerText.includes('已同步'))&&!document.body.innerText.includes('载入中...')`,{timeout:120000});
 const result=await local.evaluate(`window.__pdResults[${previous}]`),nativeRows=result.response?.Result?.pd||result.response?.Result?.pdlist;
 if(result.params.pdFrame!==frame||result.params.pdProjection!==projection||result.params.pdGeometry!==geometry||result.params.pdTradConverse!==0||result.params.pdAspectSide!==2||result.params.pdtype!==1||result.params.pdParallel!==(parallel?1:0)||result.params.pdPromAspectLat!==0||result.params.pdIgnorePromLat!==1||result.params.pdIgnoreSigLat!==1||result.params.pdLunarParallax!==1||result.params.pdTruePosition!==1||!nativeRows?.length)throw Error('request/result missing');
 report.cases.push({name:`${projection}-${frame}-mundane-left`,params:result.params,rows:nativeRows});
 const [a,b,refTotal,localTotal]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false)),ref.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`),local.evaluate(`document.body.innerText.match(/共\\s*(\\d+)\\s*条/)?.[1]`)]);
 if(!a.length||!refTotal||refTotal!==localTotal||!same(a,b)){report.difference={source:a,native:b,refTotal,localTotal};throw Error('First page differs');}
 let compared=a.length;
 for(let page=2;page<=Math.ceil(Number(refTotal)/a.length);page++) {
  await ref.evaluate(`document.querySelector('.ant-pagination-next button').click();true`);await local.evaluate(`document.querySelector('.horosa-pd-pagination-bar .next-btn').click();true`);
  await ref.waitFor(`document.querySelector('.ant-pagination-item-active')?.textContent.trim()==='${page}'`);await local.waitFor(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]')?.textContent.trim()==='${page}'`);
  const [x,y]=await Promise.all([ref.evaluate(rows(true)),local.evaluate(rows(false))]);if(!same(x,y)){report.difference={page,source:x,native:y};throw Error(`Page ${page} differs`);}compared+=x.length;
 }
 report.comparedRows=compared;if(compared!==Number(refTotal))throw Error('pagination count mismatch');
 await local.waitFor(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect')||'{}').content?.includes('传统逆向：关')`,{timeout:120000});
 const snap=await local.evaluate(`JSON.parse(localStorage.getItem('horosa.ai.snapshot.module.v1.primarydirect'))`);report.snapshotRows=snap.meta?.rows;
 const before=await local.evaluate('window.__pdCalls.length');await local.evaluate(`document.querySelector('.horosa-pd-pixel-table tbody tr button').click();true`);
 await local.waitFor(`window.__pdCalls.slice(${before}).some(c=>c.method==='primary_directed_chart'&&c.params?.pdProjection==='${projection}'&&c.params?.pdFrame==='${frame}'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdTradConverse===0&&c.params?.pdAspectSide===2&&c.params?.pdtype===1&&c.params?.pdParallel===${parallel?1:0})`,{timeout:120000});
 report.event=await local.evaluate(`JSON.parse(sessionStorage.getItem('horosa.primary.original.event.v1'))`);
 await local.evaluate(tab('主限天球'));await local.waitFor(`window.__pdCalls.some(c=>c.method==='pd_sky_geometry'&&c.params?.pdProjection==='${projection}'&&c.params?.pdFrame==='${frame}'&&c.params?.pdGeometry==='${geometry}'&&c.params?.pdTradConverse===0&&c.params?.pdAspectSide===2&&c.params?.pdtype===1&&c.params?.pdParallel===${parallel?1:0})`,{timeout:120000});
 await local.resize(320,900);await local.evaluate(tab('主限法'));await local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')`,{timeout:120000});
 await local.evaluate(`document.querySelector('.mobile-filter-open-btn').click();true`);
 await local.evaluate(`([...document.querySelectorAll('[aria-label="主限法运算参数配置"] button')].find(e=>e.innerText.includes('扩展设置'))).click();true`);
 await local.waitFor(`!!document.querySelector('.pd-extension-dialog')`);
 report.mobile=[];
 for(const width of [320,390]){
  await local.resize(width,900);await pause(200);
  const state=await local.evaluate(`({width:innerWidth,documentWidth:document.documentElement.scrollWidth,side:document.querySelector('[aria-label="相位侧"]').value,mode:document.querySelector('[aria-label="相位点黄纬"]').value,trad:(${localInput('传统逆向')}).checked,lunar:(${localInput('月亮视差')}).checked})`);
  if(state.documentWidth>width||state.side!=='2'||state.mode!=='0'||state.trad||!state.lunar)throw Error('mobile settings mismatch');
  report.mobile.push(state);await local.screenshot(out+`/mobile-${width}.png`);
 }console.log(JSON.stringify({comparedRows:compared,snapshotRows:report.snapshotRows,mobile:report.mobile}));
}catch(e){report.failure=String(e);report.diagnostics=await Promise.all([ref.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null),local.evaluate(`({body:document.body?.innerText?.slice(0,2500)})`).catch(()=>null)]);throw e;}
finally{await writeFile(out+'/capture.json',JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
