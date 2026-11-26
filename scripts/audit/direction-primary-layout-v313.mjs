// Verify the primary-direction result frame and its existing interactions in a real browser.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5351';
const out=process.env.HOROSA_PRIMARY_OUT||'.artifacts/direction-primary-layout-v313';
const profile={id:'primary-layout-v313',name:'主限布局核验',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const browser=await new BrowserSession().open({width:1440,height:1000});
const report={desktop:[],mobile:[],interaction:{},failures:[]};
await mkdir(out,{recursive:true});
const fail=(where,error,detail)=>report.failures.push({where,error,detail});
const point=async selector=>browser.evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw Error('Missing '+${JSON.stringify(selector)});e.scrollIntoView({block:'center',inline:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);
const mouseClick=async selector=>{const p=await point(selector);await browser.send('Input.dispatchMouseEvent',{type:'mouseMoved',...p});await pause(150);await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...p});await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...p});await pause(250)};
const touch=async selector=>{const p=await point(selector);await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pause(250)};
try{
 await browser.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await browser.navigate(`${web}/#chart/direction`);
 await browser.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&document.querySelector('.horosa-pd-pixel-table tbody tr')?.cells.length>5`,{timeout:120000});
 for(const [theme,mode] of [['dark','ink'],['light','paper']]){
  if(await browser.evaluate(`document.documentElement.getAttribute('data-theme')`)!==mode){await mouseClick('[aria-label="切换昼夜外观"]');await pause(400)}
  for(const width of [1024,1200,1440,1920]){
   await browser.resize(width,1000);await browser.evaluate(`(()=>{const p=document.querySelector('.horosa-pd-workspace');for(let e=p.parentElement;e;e=e.parentElement)e.scrollTop=0;window.scrollTo(0,0);p.querySelector('.desktop-table-container').scrollTop=0;return true})()`);await pause(300);
   const state=await browser.evaluate(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}},p=document.querySelector('.horosa-pd-workspace'),t=p.querySelector('.horosa-pd-toolbar'),c=p.querySelector('.desktop-table-container'),f=p.querySelector('.horosa-pd-pagination-bar'),h=c.querySelector('th'),s=t.querySelector('.pd-select'),size=f.querySelector('select'),ss=getComputedStyle(size),glyph=c.querySelector('[data-primary-source-glyph]');return{pageWidth:document.documentElement.scrollWidth,toolbar:box(t),select:box(s),container:box(c),footer:box(f),pageSize:{...box(size),paddingTop:ss.paddingTop,paddingBottom:ss.paddingBottom,lineHeight:ss.lineHeight,text:size.selectedOptions[0].textContent},header:box(h),row:box(c.querySelector('tbody tr')),glyph:{font:getComputedStyle(glyph).fontFamily,readable:glyph.closest('.pd-source-visible')?.nextElementSibling?.textContent},headerStyle:{color:getComputedStyle(h).color,background:getComputedStyle(h).backgroundColor},scrollHeight:c.scrollHeight,clientHeight:c.clientHeight,rows:c.querySelectorAll('tbody tr').length,vertex:[...c.querySelectorAll('tbody tr')].some(e=>e.textContent.includes('宿命点'))}})()`);
   report.desktop.push({theme,width,...state});
   if(state.pageWidth>width+1||state.footer.bottom>985||state.footer.top<0||state.container.height<150||state.scrollHeight<=state.clientHeight||state.rows<10||Math.abs(state.select.height-32)>1||Math.abs(state.header.height-35)>1||Math.abs(state.row.height-41)>.1||!state.glyph.font.includes('ywastro')||!state.glyph.readable||state.toolbar.height>(width===1920?50:100)||state.pageSize.paddingTop!=='0px'||state.pageSize.paddingBottom!=='0px'||!state.vertex)fail(`${theme}-${width}`,'desktop geometry or text',state);
   await browser.screenshot(`${out}/desktop-${theme}-${width}.png`);
  }
 }
 await browser.resize(1440,1000);await browser.evaluate(`document.querySelector('.horosa-pd-workspace').scrollIntoView({block:'start'});document.querySelector('.desktop-table-container').scrollTop=0;true`);await pause(300);
 const before=await browser.evaluate(`(()=>{const c=document.querySelector('.desktop-table-container');return{top:c.querySelector('th').getBoundingClientRect().top,footer:document.querySelector('.horosa-pd-pagination-bar').getBoundingClientRect().top}})()`);
 const p=await browser.evaluate(`(()=>{const r=document.querySelector('.desktop-table-container').getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+Math.min(250,r.height/2)}})()`);
 await browser.send('Input.dispatchMouseEvent',{type:'mouseMoved',...p});await browser.send('Input.dispatchMouseEvent',{type:'mouseWheel',deltaX:0,deltaY:300,...p});await pause(300);
 const after=await browser.evaluate(`(()=>{const c=document.querySelector('.desktop-table-container');return{scroll:c.scrollTop,top:c.querySelector('th').getBoundingClientRect().top,footer:document.querySelector('.horosa-pd-pagination-bar').getBoundingClientRect().top}})()`);
 report.interaction.scroll={before,after};if(after.scroll<100||Math.abs(before.top-after.top)>2||Math.abs(before.footer-after.footer)>2)fail('desktop','scroll and sticky header',report.interaction.scroll);
 await mouseClick('[aria-label="迫星筛选"]');await browser.waitFor(`!!document.querySelector('[role="dialog"][aria-label="迫星筛选"]')`);
 report.interaction.filter=await browser.evaluate(`(()=>{const d=document.querySelector('[role="dialog"][aria-label="迫星筛选"]'),r=d.getBoundingClientRect(),g=d.querySelector('[data-primary-source-glyph]');return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,options:d.querySelectorAll('.pd-column-filter-options input').length,vertex:d.textContent.includes('宿命点'),glyphFont:g&&getComputedStyle(g).fontFamily}})()`);
 if(report.interaction.filter.options<1||!report.interaction.filter.vertex||!report.interaction.filter.glyphFont?.includes('ywastro')||report.interaction.filter.top<0||report.interaction.filter.bottom>1000)fail('desktop','column filter',report.interaction.filter);
 await browser.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await browser.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'});
 await mouseClick('.horosa-pd-pagination-bar .next-btn');await browser.waitFor(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]')?.textContent.trim()==='2'`);
 report.interaction.page=await browser.evaluate(`document.querySelector('.horosa-pd-pagination-bar [aria-current="page"]').textContent.trim()`);
 await browser.evaluate(`document.querySelector('.desktop-table-container').scrollTop=0;true`);await mouseClick('.desktop-table-container tbody tr:first-child .pd-event-action');
 await browser.waitFor(`!!document.querySelector('[aria-label="原生主限事件推进法盘"]')`,{timeout:120000});
 await browser.waitFor(`!!document.querySelector('[aria-label="主限事件弧参数"]')`,{timeout:120000});
 report.interaction.event=await browser.evaluate(`({text:document.querySelector('[aria-label="主限事件弧参数"]').innerText,selected:document.querySelector('.desktop-table-container tr[aria-selected="true"]')?.innerText})`);
 await browser.evaluate(`document.querySelector('[aria-label="原生主限事件推进法盘"]').scrollIntoView({block:'start'});true`);await browser.screenshot(`${out}/desktop-selected.png`);
 await browser.evaluate(`document.querySelector('[aria-label="主限真实事件生命时间轴"]').scrollIntoView({block:'start'});true`);await pause(200);
 report.interaction.timeline=await browser.evaluate(`({visible:!!document.querySelector('[aria-label="主限真实事件生命时间轴"]'),events:document.querySelector('[aria-label="主限时间轴最近真实事件"]')?.innerText})`);
 if(!report.interaction.event.selected||!report.interaction.timeline.events?.includes('最近已计算应期'))fail('desktop','selected event or timeline',report.interaction);
 for(const width of [320,360,390]){
  await browser.resize(width,844);await pause(300);
  const state=await browser.evaluate(`(()=>{const box=e=>{const r=e.getBoundingClientRect();return{left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width}},root=document.querySelector('.horosa-pd-workspace'),timeline=root.querySelector('[aria-label="主限真实事件生命时间轴"]'),cards=root.querySelector('.mobile-cards-stream'),footer=root.querySelector('.horosa-pd-pagination-bar'),panel=root.querySelector('[aria-label="原生主限事件推进法盘"]');return{pageWidth:document.documentElement.scrollWidth,timeline:box(timeline),cards:box(cards),footer:box(footer),panel:panel&&box(panel),cardCount:cards.querySelectorAll('article').length,view:getComputedStyle(cards).display}})()`);
  report.mobile.push({width,...state});
  if(state.pageWidth>width+1||state.timeline.top>=state.cards.top||state.cards.bottom>state.panel?.top||state.panel?.bottom>state.footer.top||state.cards.right>width+1||state.cardCount<1||state.view==='none')fail(`mobile-${width}`,'mobile order or width',state);
  await browser.evaluate(`document.querySelector('[aria-label="主限真实事件生命时间轴"]').scrollIntoView({block:'start'});true`);await pause(200);await browser.screenshot(`${out}/mobile-timeline-${width}.png`);
  await touch('.horosa-pd-pagination-bar .next-btn');const page=await browser.evaluate(`document.querySelector('.mobile-page-indicator').innerText`);if(!page.startsWith('3 /')&&width===320)fail(`mobile-${width}`,'pagination touch',page);
  await browser.evaluate(`document.querySelector('.mobile-pd-compact-ribbon').scrollIntoView({block:'start'});true`);await touch('.mobile-view-toggle-bar .view-toggle-btn:nth-child(2)');
  const table=await browser.evaluate(`({visible:getComputedStyle(document.querySelector('.desktop-table-container')).display,rows:document.querySelectorAll('.desktop-table-container tbody tr').length})`);if(table.visible==='none'||table.rows<1)fail(`mobile-${width}`,'table view touch',table);
  await touch('.mobile-view-toggle-bar .view-toggle-btn:nth-child(1)');
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await browser.close()}
console.log(JSON.stringify({desktop:report.desktop.length,mobile:report.mobile.length,interaction:report.interaction,failures:report.failures}));if(report.failures.length)process.exitCode=1;
