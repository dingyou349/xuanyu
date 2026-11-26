// Compare the 3.13 multi-return panel geometry at common desktop widths.
import { BrowserSession, pause } from './lib/browser-session.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const output = process.env.HOROSA_RETURNS_LAYOUT_OUT || '.artifacts/direction-extrareturns-v313-layout';
const origin = process.env.HOROSA_EXTRA_RETURNS_WEB || 'http://127.0.0.1:5224';
const referenceOrigin = process.env.HOROSA_REFERENCE_WEB || 'http://127.0.0.1:8003';
await mkdir(output, { recursive: true });
const ref = await new BrowserSession().open({ width: 1280, height: 900 });
const local = await new BrowserSession().open({ width: 1280, height: 900 });
const props = `(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const rp = `document.querySelector('[id$="-panel-extrareturns"]')`;
const lp = `document.querySelector('.extra-returns-panel')`;
const instance = `(()=>{const e=${rp}?.querySelector('.ant-spin-nested-loading');const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const s=f.stateNode;if(s?.shownData&&s.changeBody&&s.changeCount)return s}return null})()`;
const profile = { id:'extrareturns-layout-v313', name:'多重回归布局对照', gender:'male', date:'1990-05-18', time:'10:00:00', zone:'+08:00', latitude:30.25, longitude:120.16666666666667, createdAt:1, updatedAt:1 };
const trace = `(()=>{const f=window.fetch.bind(window);window.__returnsRequests=[];window.fetch=async(...a)=>{let b;try{b=JSON.parse(a[1]?.body||'null')}catch{};const e=b?.method==='planetreturn'?{body:b,done:false}:null;if(e)window.__returnsRequests.push(e);const r=await f(...a);if(e){e.status=r.status;e.result=await r.clone().json();e.done=true}return r}})()`;
const report = {}, failures = [];
const expression = (isRef) => `(()=>{
  const root=${isRef ? `${rp}.querySelector('.ant-spin-nested-loading').parentElement` : lp};
  const list=${isRef ? `root.querySelector('.ant-spin-container').firstElementChild` : `root.querySelector('.extra-returns-list')`};
  const heading=${isRef ? `root.children[0]` : `root.querySelector('h3')`};
  const description=${isRef ? `root.children[1]` : `root.querySelector('.extra-returns-header p')`};
  const controls=${isRef ? `root.children[2]` : `root.querySelector('.extra-returns-selector')`};
  const inputs=${isRef ? `[...controls.querySelectorAll('.ant-select-selector')]` : `[...controls.querySelectorAll('select')]`};
  const items=${isRef ? `[...list.children].slice(0,-1)` : `[...list.querySelectorAll('.extra-returns-item')]`};
  const main=e=>${isRef ? `e.firstElementChild?.tagName==='DIV'?e.firstElementChild:e` : `e.querySelector('.extra-returns-main')`};
  const box=e=>{const r=e.getBoundingClientRect(),b=root.getBoundingClientRect();return {x:r.x-b.x,y:r.y-b.y,w:r.width,h:r.height}};
  const style=e=>{const s=getComputedStyle(e);return {font:s.fontSize,weight:s.fontWeight,line:s.lineHeight,family:s.fontFamily,padding:s.padding,margin:s.margin,gap:s.gap,color:s.color}};
  const rr=root.getBoundingClientRect();return {root:box(root),heading:box(heading),description:box(description),controls:box(controls),inputs:inputs.map(box),list:box(list),items:items.map(e=>({box:box(e),main:box(main(e)),children:[...main(e).children].map(box),passes:${isRef ? `e.firstElementChild?.tagName==='DIV'?[...e.children].slice(1).map(box):[]` : `[...e.querySelectorAll('.extra-returns-pass')].map(box)`}})),styles:{root:style(root),heading:style(heading),description:style(description),controls:style(controls),input:style(inputs[0]),list:style(list),main:style(main(items[0]))},wheel:{x:rr.left+Math.min(400,rr.width/2),y:rr.top+Math.min(400,rr.height/2)},page:document.documentElement.scrollWidth};
})()`;
async function refSelect(index,label) {
  await ref.evaluate(`([...${rp}.querySelectorAll('.ant-select')][${index}]).querySelector('.ant-select-selector').dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));true`); await pause(80);
  for(let step=0;step<16;step++) {
    const found=await ref.evaluate(`!![...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})`);
    if(found){await ref.evaluate(`([...document.querySelectorAll('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')].find(e=>e.offsetWidth&&e.innerText.trim()===${JSON.stringify(label)})).click();true`);return;}
    await ref.evaluate(`(()=>{const h=document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .rc-virtual-list-holder');if(h){h.scrollTop=${step}*100;h.dispatchEvent(new Event('scroll',{bubbles:true}))}return true})()`);await pause(90);
  }
  throw Error(`Reference option unavailable: ${label}`);
}
async function select(index,value,label) {
  await refSelect(index,label);
  await local.evaluate(`(()=>{const e=${lp}.querySelectorAll('select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(String(value))});e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
}
const tokens=text=>text.match(/第\s+\d+\s+回|（共\s+\d+\s+过\s+·\s+首过）|第\s+\d+\s+过(?:（逆）)?|\d{4}-\d{2}-\d{2}|\d{2}:\d{2}:\d{2}|范围内未找到（星历范围外）|本命黄经\s+[\d.]+°（[^）]+）/g)||[];
try {
  const build = await (await fetch(`${referenceOrigin}/build-info.json`)).json();
  if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference version');
  await local.send('Page.addScriptToEvaluateOnNewDocument', {source:`if(location.origin===${JSON.stringify(origin)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)});${trace}}`});
  await ref.navigate(`${referenceOrigin}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
  await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
  await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-05-18 10:00:00',ad:1,zone:'+08:00',lat:'30n15',lon:'120e10',gpsLat:30.25,gpsLon:120.16666666666667,gender:1,hsys:1,zodiacal:0}});true`);
  await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-05-18 10:00:00'`,{timeout:120000});
  await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
  await ref.waitFor(`!!document.querySelector('[data-node-key="extrareturns"] [role=tab]')`);
  await ref.evaluate(`document.querySelector('[data-node-key="extrareturns"] [role=tab]').click();true`);
  await local.navigate(`${origin}/#chart/direction`);
  await local.waitFor(`!!document.querySelector('.desktop-direction-tabs-sidebar')`,{timeout:120000});
  await local.evaluate(`([...document.querySelectorAll('.desktop-direction-tabs-sidebar .sidebar-tab-item')].find(e=>e.textContent.trim()==='多重回归')).click();true`);
  await Promise.all([ref.waitFor(`${rp}?.innerText.includes('swisseph 精算到秒')`,{timeout:120000}),local.waitFor(`!!${lp}?.querySelector('.extra-returns-foot')`,{timeout:120000})]);
  async function measure(caseName, widths, screenshot) { for (const width of widths) {
    await Promise.all([ref.resize(width,1000),local.resize(width,1000)]); await pause(200);
    const [reference, actual] = await Promise.all([ref.evaluate(expression(true)),local.evaluate(expression(false))]);
    report[`${caseName}-${width}`] = {reference, local:actual};
    if(screenshot) await Promise.all([ref.screenshot(`${output}/reference-${width}.png`),local.screenshot(`${output}/local-${width}.png`)]);
    if(actual.page > width) failures.push({caseName,width,error:'page overflow'});
    for(const key of ['heading','description','controls','list']) {
      const a=reference[key],b=actual[key];
      if(Math.abs(a.x-b.x)>3||Math.abs(a.y-b.y)>3||Math.abs(a.h-b.h)>3||((key==='list'||key==='description')&&Math.abs(a.w-b.w)>3)) failures.push({caseName,width,key,reference:a,local:b});
    }
    if(reference.items.length!==actual.items.length) failures.push({caseName,width,error:'row count'});
    for(let i=0;i<Math.min(reference.items.length,actual.items.length);i++) {
      const a=reference.items[i],b=actual.items[i];
      if(Math.abs(a.box.y-b.box.y)>4||Math.abs(a.box.h-b.box.h)>2) failures.push({caseName,width,row:i+1,reference:a.box,local:b.box});
      if(a.children.length!==b.children.length||a.children.some((v,j)=>Math.abs(v.x-b.children[j].x)>3)) failures.push({caseName,width,row:i+1,error:'row columns',reference:a.children,local:b.children});
      if(a.passes.length!==b.passes.length||a.passes.some((v,j)=>Math.abs(v.h-b.passes[j].h)>1)) failures.push({caseName,width,row:i+1,error:'passes',reference:a.passes,local:b.passes});
    }
  }}
  await measure('Saturn-5',(process.env.HOROSA_AUDIT_DESKTOP_WIDTHS || '1024,1200,1440,1600,1920').split(',').map(Number),true);
  if(process.env.HOROSA_RETURNS_LAYOUT_VARIANTS==='1') {
    const options=await local.evaluate(`[...${lp}.querySelectorAll('select')].map(s=>[...s.options].map(o=>({value:o.value,label:o.textContent})))`);
    await select(1,'12','前 12 回');
    let body='Saturn';
    for(const option of options[0]) {
      const start=await local.evaluate(`window.__returnsRequests.length`);
      if(option.value!==body){await select(0,option.value,option.label);body=option.value;}
      const expected=JSON.stringify(body);
      await Promise.all([
        ref.waitFor(`(()=>{const s=${instance},r=s?.shownData();return s?.state.body===${expected}&&s.state.count===12&&!s.state.loading&&r?.body===${expected}&&r.returns?.length===12})()`,{timeout:180000}),
        local.waitFor(`(()=>{const r=window.__returnsRequests.slice(${option.value==='Saturn'?'0':start}).findLast(x=>x.body.params.body===${expected}&&Number(x.body.params.count)===12);return r?.done&&r.status===200&&${lp}.querySelectorAll('.extra-returns-item').length===12})()`,{timeout:180000}),
      ]);
      const [a,b]=await Promise.all([ref.evaluate(`${rp}.innerText`),local.evaluate(`${lp}.innerText`)]);
      if(JSON.stringify(tokens(a))!==JSON.stringify(tokens(b)))failures.push({caseName:`${body}-12`,error:'rendered content mismatch'});
      await measure(`${body}-12`,[1024,1920],false);
      console.log(JSON.stringify({caseName:`${body}-12`,failures:failures.length}));
    }
    await Promise.all([ref.send('Input.dispatchMouseEvent',{type:'mouseWheel',...report['Pluto-12-1024'].reference.wheel,deltaX:0,deltaY:500}),local.send('Input.dispatchMouseEvent',{type:'mouseWheel',...report['Pluto-12-1024'].local.wheel,deltaX:0,deltaY:500})]);await pause(200);
    const [rs,ls]=await Promise.all([ref.evaluate(`${rp}.querySelector('.ant-spin-nested-loading').parentElement.scrollTop`),local.evaluate(`${lp}.scrollTop`)]);
    report.scroll={reference:rs,local:ls};if(rs<=0||ls<=0)failures.push({error:'wheel scroll',reference:rs,local:ls});
  }
} finally {
  await writeFile(`${output}/report.json`,JSON.stringify({report,failures},null,2));
  await Promise.all([ref.close(),local.close()]);
}
console.log(JSON.stringify({widths:Object.keys(report),failures}));
if(failures.length)process.exitCode=1;
