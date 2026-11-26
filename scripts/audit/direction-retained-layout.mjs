// Exercise the actual direction stylesheet in Chromium without HTTP or a backend.
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const out=path.resolve(root,process.env.HOROSA_LAYOUT_OUT||'.artifacts/direction-retained-layout');
const css=await readFile(path.join(root,'web/src/styles/modules/direction/direction.css'),'utf8');
await mkdir(out,{recursive:true});
const fixture=`<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
 <div class="horosa-direction-super-board">
  <div class="mobile-direction-ribbon-bar"><div class="mobile-ribbon-scroll">
   <button class="ribbon-tab-chip">主限法</button><button class="ribbon-tab-chip active">黄道星释</button>
  </div></div>
  <div class="direction-workspace-layout">
   <main class="direction-stage-main" id="active"><section>当前技法</section></main>
   <main class="direction-stage-main" id="retained" hidden><section class="zr-panel">后台星释</section></main>
   <main class="direction-stage-main"><section class="zr-panel" id="invalid" hidden>旧命盘</section></main>
  </div>
 </div></body></html>`;
const html=`<!doctype html><meta charset="utf-8"><pre id="report">pending</pre><script>
const fixture=${JSON.stringify(fixture)},widths=[320,390,768,1440];
Promise.all(widths.map(width=>new Promise(resolve=>{
 const frame=document.createElement('iframe');frame.style.cssText='border:0;width:'+width+'px;height:844px';
 frame.onload=()=>{
  const d=frame.contentDocument,w=frame.contentWindow,active=d.querySelector('#active'),retained=d.querySelector('#retained'),invalid=d.querySelector('#invalid');
  const measure=e=>({display:w.getComputedStyle(e).display,rects:e.getClientRects().length,height:e.getBoundingClientRect().height});
  resolve({width,viewport:w.innerWidth,active:measure(active),retained:measure(retained),invalid:measure(invalid),targets:[...d.querySelectorAll('.ribbon-tab-chip')].map(measure)});
 };
 frame.srcdoc=fixture;document.body.appendChild(frame);
}))).then(rows=>document.querySelector('#report').textContent=JSON.stringify(rows));
</script>`;
const input=path.join(out,'fixture.html');await writeFile(input,html);
const chrome=process.env.HOROSA_CHROME||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const run=spawnSync(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking',
 '--disable-extensions','--disable-sync','--mute-audio',`--user-data-dir=${path.join(out,'chrome-profile')}`,
 '--virtual-time-budget=5000','--dump-dom',pathToFileURL(input).href],{encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8*1024*1024});
if(run.error)throw run.error;
if(run.status!==0)throw Error(`Chromium exited ${run.status}: ${run.stderr.slice(-1200)}`);
const match=run.stdout.match(/<pre id="report">([^<]*)<\/pre>/);
if(!match||match[1]==='pending')throw Error('Chromium did not complete layout measurements');
const rows=JSON.parse(match[1]),failures=[];
for(const row of rows){
 if(row.viewport!==row.width)failures.push(`${row.width}: incorrect viewport`);
 if(row.active.display==='none'||!row.active.rects)failures.push(`${row.width}: active panel hidden`);
 if(row.retained.display!=='none'||row.retained.rects)failures.push(`${row.width}: retained panel visible`);
 if(row.invalid.display!=='none'||row.invalid.rects)failures.push(`${row.width}: old natal visible`);
 if(row.width<=900&&row.targets.some(target=>target.height<44))failures.push(`${row.width}: touch target below 44px`);
}
await writeFile(path.join(out,'report.json'),JSON.stringify({rows,failures},null,2)+'\n');
console.log(JSON.stringify({rows,failures},null,2));if(failures.length)process.exitCode=1;
