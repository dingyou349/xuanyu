import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const out='.artifacts/direction-keypoints-v313';await mkdir(out,{recursive:true});
const ref=await new BrowserSession().open(),local=await new BrowserSession().open();
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const refPanel=`document.querySelector('[id$="-panel-keypoints"]')`;
const localTab=label=>`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()===${JSON.stringify(label)})).click();true`;
const refRead=`(()=>{const p=${refPanel};const pos=[...p.querySelectorAll('div')].find(e=>e.children.length===2&&e.firstElementChild.textContent==='星位挂钩');const grid=[...p.querySelectorAll('div')].find(e=>e.children.length>5&&e.firstElementChild?.children.length===4&&e.firstElementChild.firstElementChild.textContent==='年龄');return {positions:[...pos.children[1].children].map(e=>e.textContent.replace(/\\s/g,'')),rows:[...grid.children].slice(1).map(e=>[...e.children].map(x=>x.textContent.trim())),current:[...grid.children].slice(1).filter(e=>e.style.background!=='transparent').map(e=>e.firstElementChild.textContent.trim())}})()`;
const localRead=`(()=>{const p=document.querySelector('.keypoints-panel');return {positions:[...p.querySelectorAll('[data-testid="keypoints-position"]')].map(e=>e.textContent.replace(/\\s/g,'')),rows:[...p.querySelectorAll('[data-testid="keypoints-row"]')].map(e=>[...e.children].map(x=>x.textContent.trim())),current:[...p.querySelectorAll('.keypoints-row.is-current')].map(e=>e.firstElementChild.textContent.trim())}})()`;
const equal=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(`${label}: ${JSON.stringify({reference:a,local:b})}`)};
try{
 const build=await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference version');
 const profile={id:'keypoints-v313-audit',name:'数字相位对照',gender:'male',date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin==='http://127.0.0.1:5223'){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});}`});
 await ref.navigate('http://127.0.0.1:8003/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899');
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:90000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 12:00:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.fields?.date?.value?.format('YYYY-MM-DD HH:mm:ss')==='1990-01-01 12:00:00'`,{timeout:90000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="keypoints"] [role="tab"]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="keypoints"] [role="tab"]').click();true`);
 await ref.waitFor(`${refPanel}?.innerText.includes('星位挂钩')&&(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 12:00:00'`,{timeout:90000});
 await local.navigate('http://127.0.0.1:5223/#chart/direction');
 await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:90000});
 await local.evaluate(localTab('数字相位'));await local.waitFor(`!!document.querySelector('.keypoints-row[data-age]')`,{timeout:90000});await pause(300);
 await ref.screenshot(out+'/reference-1440.png');await local.screenshot(out+'/local-1440.png');
 const modes=[];
 for(const [index,mode] of ['soul','body'].entries()){
  if(index){
   await ref.evaluate(`${refPanel}.querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`);
   await ref.waitFor(`!!document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')`);await pause(100);
   await ref.evaluate(`document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')[${index}].click();true`);
   await local.evaluate(`(()=>{const e=document.querySelector('[aria-label="数字相位释放点"]');e.value='${mode}';e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
  }
  await pause(300);const r=await ref.evaluate(refRead),l=await local.evaluate(localRead);equal(r,l,mode);
  const refresh=`(()=>{const detail={module:'keypoints'};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail.snapshotText||''})()`;
  const [referenceSnapshot,localSnapshot]=await Promise.all([ref.evaluate(refresh),local.evaluate(refresh)]);
  if(!referenceSnapshot||referenceSnapshot!==localSnapshot)throw Error(`Snapshot mismatch for ${mode}: ${JSON.stringify({referenceSnapshot,localSnapshot})}`);
  modes.push({mode,...r,snapshot:referenceSnapshot});
 }
 const stored={reference:await ref.evaluate(`JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values.keypointsMode`),local:await local.evaluate(`JSON.parse(localStorage.getItem('horosa.direction.settings.v1')).values.keypointsMode`)};
 if(stored.reference!=='body'||stored.local!=='body')throw Error('起点保存不一致');
 await local.evaluate(localTab('三分主星'));await local.evaluate(localTab('数字相位'));await local.waitFor(`!!document.querySelector('.keypoints-row[data-age]')`);
 const restored=await local.evaluate(`document.querySelector('[aria-label="数字相位释放点"]').value`);
 if(restored!=='body')throw Error('起点重新进入后未保留');
 await ref.evaluate(`(${props}).dispatch({type:'app/save',payload:{showAstroMeaning:1}});true`);await pause(300);
 const refPoint=await ref.evaluate(`(()=>{const p=${refPanel};const pos=[...p.querySelectorAll('div')].find(e=>e.children.length===2&&e.firstElementChild.textContent==='星位挂钩');const e=pos.children[1].firstElementChild.querySelector('[title]');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await ref.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:refPoint.x,y:refPoint.y});await ref.waitFor(`!!document.querySelector('.ant-popover-inner-content')`);
 const refTip=await ref.evaluate(`document.querySelector('.ant-popover-inner-content').innerText`);
 await local.evaluate(`document.querySelector('[aria-label="星运工具（桌面）"]').click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星运工具"][role="dialog"]')`);
 await local.evaluate(`([...document.querySelector('[aria-label="星运工具"][role="dialog"]').querySelectorAll('button')].find(e=>e.textContent.trim()==='显示与样式')).click();true`);
 await local.waitFor(`!!document.querySelector('[aria-label="星盘设置"][role="dialog"]')`);
 await local.evaluate(`(()=>{const e=[...document.querySelector('[aria-label="星盘设置"][role="dialog"]').querySelectorAll('label')].find(x=>x.textContent.trim()==='是否显示星 / 宫 / 座 / 相释义');e.querySelector('input').click();return true})()`);
 await local.evaluate(`document.querySelector('[aria-label="星盘设置"][role="dialog"] [aria-label="关闭抽屉"]').click();true`);
 const localPoint=await local.evaluate(`(()=>{const e=document.querySelector('.keypoints-glyph');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
 await local.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:localPoint.x,y:localPoint.y});await local.waitFor(`!!document.querySelector('.astro-meaning-tooltip')`);
 const localTip=await local.evaluate(`document.querySelector('.astro-meaning-tooltip').innerText.replace(/^×\\n/,'')`);equal(refTip,localTip,'星体释义');
 await local.evaluate(`document.querySelector('[aria-label="关闭释义"]').click();true`);
 const mobile={};
 for(const width of [320,390,768]){
  await local.resize(width,844);await pause(300);
  if(width<768){
   const point=await local.evaluate(`(()=>{const e=document.querySelector('.keypoints-glyph');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
   await local.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await local.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await local.waitFor(`!!document.querySelector('.astro-meaning-tooltip')`);
  }
  mobile[width]=await local.evaluate(`(()=>{const p=document.querySelector('.keypoints-panel'),tip=document.querySelector('.astro-meaning-tooltip')?.getBoundingClientRect();const items=[...p.querySelectorAll('.keypoints-mode select,.keypoints-row,.keypoints-row > span')].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth}});return {width:innerWidth,height:innerHeight,pageWidth:document.documentElement.scrollWidth,positions:p.querySelectorAll('[data-testid="keypoints-position"]').length,rows:p.querySelectorAll('[data-testid="keypoints-row"]').length,items,tip:tip?{left:tip.left,right:tip.right,top:tip.top,bottom:tip.bottom}:null}})()`);
  await local.screenshot(`${out}/local-${width}.png`);
  if(width<768)await local.evaluate(`document.querySelector('[aria-label="关闭释义"]').click();true`);
 }
 const report={modes,stored,restored,refTip,localTip,mobile};await writeFile(out+'/report.json',JSON.stringify(report,null,2));
 if(Object.values(mobile).some(v=>v.pageWidth>v.width+1||v.positions!==7||!v.rows||v.items.some(r=>r.left<0||r.right>v.width+1||r.width===0||r.scrollWidth>r.clientWidth+1)||(v.tip&&(v.tip.left<0||v.tip.right>v.width+1||v.tip.top<0||v.tip.bottom>v.height+1))))throw Error('Mobile layout has clipped controls or content');
 console.log(JSON.stringify({modes:modes.map(m=>({mode:m.mode,positions:m.positions.length,rows:m.rows.length,current:m.current})),stored,restored,tipEqual:refTip===localTip,mobile:Object.fromEntries(Object.entries(mobile).map(([k,v])=>[k,{pageWidth:v.pageWidth,positions:v.positions,rows:v.rows,items:v.items.length}]))},null,2));
}finally{await ref.close();await local.close()}
