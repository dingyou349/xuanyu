// Compare the visible first page of the primary-direction table with 3.13.
import {BrowserSession,pause} from './lib/browser-session.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const web=process.env.HOROSA_PRIMARY_WEB||'http://127.0.0.1:5352';
const reference=process.env.HOROSA_REFERENCE_WEB||'http://127.0.0.1:8003';
const out=process.env.HOROSA_PRIMARY_OUT||'G:/CodexTemp/horosa-progressions-verify/primary-glyph-v313';
await mkdir(out,{recursive:true});
const profile={id:'primary-glyph-v313',name:'主限字形对照',gender:'male',date:'1990-01-01',time:'02:15:00',zone:'+08:00',latitude:30,longitude:120,createdAt:1,updatedAt:1};
const ref=await new BrowserSession().open({width:1440,height:1000}),local=await new BrowserSession().open({width:1440,height:1000});
const props=`(()=>{const e=document.querySelector('#root')?.firstElementChild;const k=Object.keys(e||{}).find(k=>k.startsWith('__reactFiber'));for(let f=e?.[k];f;f=f.return){const p=f.memoizedProps;if(p?.astro?.fields&&p.dispatch)return p}return null})()`;
const report={cases:[],failures:[]};
const snapshot=source=>`(()=>{const root=document.querySelector(${JSON.stringify(source?'.horosa-primary-direction-table':'.horosa-pd-pixel-table')});
 const rows=[...root.querySelectorAll(${JSON.stringify(source?'tbody tr[data-row-key]':'tbody tr')})].filter(r=>r.cells.length>5&&r.getBoundingClientRect().height>0);
 const style=e=>e?{text:e.textContent,font:getComputedStyle(e).fontFamily,size:getComputedStyle(e).fontSize,opacity:getComputedStyle(e).opacity}:null;
 return rows.map(r=>({date:r.cells[5].innerText.trim(),cells:[...r.cells].slice(3,5).map(c=>{
  const visual=c.querySelector('.pd-source-visible')||c;
  const glyphs=[...visual.querySelectorAll(${JSON.stringify(source?'span[style*="ywastro"]':'[data-primary-source-glyph]')})].map(style).filter(x=>x.text.length===1);
  const aspect=style(visual.querySelector(${JSON.stringify(source?'span[style*="opacity: 0.85"]':'.pd-source-aspect')}));
  const degree=style(visual.querySelector(${JSON.stringify(source?'span[style*="Helvetica Light"]':'.pd-source-degree')}));
  return {text:visual.innerText.trim(),glyphs,aspect,degree,readable:c.querySelector('.pd-source-readable')?.textContent||null,hidden:visual.getAttribute('aria-hidden')};
 })}));})()`;
try{
 const build=await(await fetch(reference+'/build-info.json')).json();
 if(build.commit!=='7d09acb4b75bd1312a312fbee168497a3f59d70a')throw Error('Unexpected reference build');
 report.referenceBuild=build.commit;
 await ref.navigate(`${reference}/?srv=http%3A%2F%2F127.0.0.1%3A9999&chartSrv=http%3A%2F%2F127.0.0.1%3A8899`);
 await ref.waitFor(`!!(${props})?.astro?.chartObj`,{timeout:120000});
 await ref.evaluate(`(${props}).dispatch({type:'astro/fetchByChartData',payload:{birth:'1990-01-01 02:15:00',ad:1,zone:'+08:00',lat:'30n00',lon:'120e00',gpsLat:30,gpsLon:120,gender:1,hsys:1,zodiacal:0}});true`);
 await ref.waitFor(`(${props})?.astro?.chartObj?.params?.birth==='1990-01-01 02:15:00'`,{timeout:120000});
 await ref.evaluate(`window.dispatchEvent(new CustomEvent('horosa:navigate',{detail:{key:'direction'}}));true`);
 await ref.waitFor(`!!document.querySelector('[data-node-key="primarydirect"] [role=tab]')`);
 await ref.evaluate(`document.querySelector('[data-node-key="primarydirect"] [role=tab]').click();true`);
 await local.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(location.origin===${JSON.stringify(web)}){localStorage.setItem('horosa.user_profiles',${JSON.stringify(JSON.stringify([profile]))});localStorage.setItem('horosa.active_profile_id',${JSON.stringify(profile.id)})}`});
 await local.navigate(`${web}/#chart/direction`);
 await Promise.all([ref.waitFor(`document.querySelectorAll('.horosa-primary-direction-table tbody tr[data-row-key]').length>0`,{timeout:120000}),local.waitFor(`document.querySelector('.pd-calc-btn')?.innerText.includes('已同步')&&document.querySelector('.horosa-pd-pixel-table tbody tr')?.cells.length>5`,{timeout:120000})]);
 for(const [theme,mode] of [['dark','ink'],['light','paper']]){
  if(await ref.evaluate(`document.documentElement.getAttribute('data-horosa-appearance')`)!==theme)await ref.evaluate(`document.querySelector('[data-appearance-toggle="1"]').click();true`);
  if(await local.evaluate(`document.documentElement.getAttribute('data-theme')`)!==mode)await local.evaluate(`document.querySelector('[aria-label="切换昼夜外观"]').click();true`);
  await pause(600);
  const [expected,actual]=await Promise.all([ref.evaluate(snapshot(true)),local.evaluate(snapshot(false))]);
  const entry={theme,expected,actual};report.cases.push(entry);
  const norm=s=>s.replace(/\s+/g,' ').trim();
  if(expected.length!==50||actual.length!==expected.length)report.failures.push({theme,error:'row count',expected:expected.length,actual:actual.length});
  for(let i=0;i<Math.min(expected.length,actual.length);i++){
   if(expected[i].date!==actual[i].date)report.failures.push({theme,row:i,error:'date',expected:expected[i].date,actual:actual[i].date});
   for(let col=0;col<2;col++){
    const a=expected[i].cells[col],b=actual[i].cells[col];
    if(norm(a.text)!==norm(b.text)||JSON.stringify(a.glyphs)!==JSON.stringify(b.glyphs)||JSON.stringify(a.aspect)!==JSON.stringify(b.aspect)||JSON.stringify(a.degree)!==JSON.stringify(b.degree)||(b.glyphs.length&&(!b.readable||b.hidden!=='true')))
     report.failures.push({theme,row:i,col,error:'visible text, font or readable label',expected:a,actual:b});
   }
  }
 }
}finally{await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));await Promise.all([ref.close(),local.close()]);}
console.log(JSON.stringify({cases:report.cases.map(c=>({theme:c.theme,rows:c.actual.length})),failures:report.failures}));
if(report.failures.length)process.exitCode=1;
