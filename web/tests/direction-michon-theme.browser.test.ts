import {execFile} from 'node:child_process';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {describe,expect,it} from 'vitest';

const directory=join(process.env.LOCALAPPDATA??'','ms-playwright');
const shells=existsSync(directory)?readdirSync(directory).filter(name=>name.startsWith('chromium_headless_shell-')).sort().reverse()
 .map(name=>join(directory,name,'chrome-headless-shell-win64','chrome-headless-shell.exe')):[];
const browser=[process.env.CHROME_HEADLESS_SHELL,...shells,'/usr/bin/chromium-headless-shell'].find((path):path is string=>!!path&&existsSync(path));
const exec=promisify(execFile);

async function capture(){
 const tokens=readFileSync('src/styles/v2/tokens.css','utf8');
 const css=readFileSync('src/styles/modules/direction/direction.css','utf8');
 const rows='<tr><td>数据</td></tr>'.repeat(80);
 const html=`<!doctype html><html data-theme="ink"><head><meta charset="utf-8"><style>${tokens}
${css}</style></head><body>
  <section class="michon-panel"><div class="michon-side"><svg><circle class="michon-disc"/><circle class="michon-inner-orbit"/><text class="michon-sign-text">♈︎</text><text class="michon-planet">☉︎</text></svg>
  <div class="michon-tables"><div class="michon-card"><div class="michon-table-wrap" id="first"><table>${rows}</table></div></div>
  <div class="michon-card"><div class="michon-table-wrap" id="second"><table>${rows}</table></div></div></div></div></section>
  <output id="result"></output><script>
  const doc=globalThis['document'];
  const first=doc.getElementById('first'),second=doc.getElementById('second');
  const capture=()=>({disc:getComputedStyle(doc.querySelector('.michon-disc')).fill,
   sign:getComputedStyle(doc.querySelector('.michon-sign-text')).fill,
   planet:getComputedStyle(doc.querySelector('.michon-planet')).fill,
   orbitDash:getComputedStyle(doc.querySelector('.michon-inner-orbit')).strokeDasharray});
  const ink=capture();doc.documentElement.dataset.theme='paper';const paper=capture();
  first.scrollTop=100;doc.getElementById('result').textContent=JSON.stringify({ink,paper,
   first:{top:first.scrollTop,height:first.clientHeight,scrollHeight:first.scrollHeight},second:{top:second.scrollTop,height:second.clientHeight,scrollHeight:second.scrollHeight}});
  </script></body></html>`;
 const {stdout}=await exec(browser!,['--headless','--disable-gpu','--no-first-run','--no-default-browser-check',
  '--window-size=1280,900','--dump-dom',`data:text/html;charset=utf-8,${encodeURIComponent(html)}`],{timeout:30000,maxBuffer:2_000_000});
 const raw=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
 if(!raw)throw new Error('Chromium did not render the Michon fixture: '+stdout.slice(-500));
 return JSON.parse(raw);
}
function luminance(color:string){
 const values=color.match(/[\d.]+/g)?.slice(0,3).map(Number);
 if(!values||values.length!==3)throw new Error(`Unexpected color: ${color}`);
 const c=values.map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
 return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
function contrast(a:string,b:string){const [low,high]=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (high+.05)/(low+.05);}

describe.skipIf(!browser)('双黄道盘面和结果表的浏览器样式',()=>{
 it('亮暗两种主题下文字与盘底均保持可读对比',async()=>{
  const {ink,paper}=await capture();
  expect(ink.disc).not.toBe(paper.disc);
  expect(ink.orbitDash).toBe('2px, 4px');
  for(const theme of [ink,paper]){
   expect(contrast(theme.sign,theme.disc)).toBeGreaterThanOrEqual(4.5);
   expect(contrast(theme.planet,theme.disc)).toBeGreaterThanOrEqual(4.5);
  }
 },40000);
 it('两个结果表各自滚动而不影响另一表',async()=>{
  const {first,second}=await capture();
  expect(first.scrollHeight).toBeGreaterThan(first.height);
  expect(second.scrollHeight).toBeGreaterThan(second.height);
  expect(first.top).toBeGreaterThan(0);
  expect(second.top).toBe(0);
 },40000);
});
