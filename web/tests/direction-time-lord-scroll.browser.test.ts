import {execFile} from 'node:child_process';
import {existsSync,mkdtempSync,readdirSync,realpathSync,rmSync} from 'node:fs';
import type {ServerResponse} from 'node:http';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {promisify} from 'node:util';
import {createServer,type ViteDevServer} from 'vite';
import {afterAll,beforeAll,describe,expect,it} from 'vitest';

const playwrightDir=join(process.env.LOCALAPPDATA??'','ms-playwright');
const shells=existsSync(playwrightDir)?readdirSync(playwrightDir)
 .filter(name=>name.startsWith('chromium_headless_shell-')).sort().reverse()
 .map(name=>join(playwrightDir,name,'chrome-headless-shell-win64','chrome-headless-shell.exe')):[];
const browser=[process.env.CHROME_HEADLESS_SHELL,...shells,'/usr/bin/chromium-headless-shell']
 .find((item):item is string=>!!item&&existsSync(item));
const execFileAsync=promisify(execFile);
let server:ViteDevServer;
let cacheDirectory='';
let origin='';
let desktop:Record<string,ScrollSample>,mobile:Record<string,ScrollSample>;

type ScrollSample={overflow:string;height:number;content:number;scrollTop:number;lastWithin:boolean};

const fixture=`<!doctype html><html><head><meta charset="utf-8">
<style>@media (min-width:1024px){.test-frame{height:calc(100vh - 96px);overflow:hidden}}</style></head><body>
<div class="xy-shell-direction">
 <div class="test-frame"><section class="technique-sub-panel triplicity-panel"><header>三分主星</header><div style="height:1800px">最后一宫</div></section></div>
 <div class="test-frame"><section class="technique-sub-panel keypoints-panel"><header>数字相位</header><div style="height:1800px">第 120 年</div></section></div>
 <div class="test-frame"><section class="technique-sub-panel firdaria-panel"><header>法达星限</header><div style="height:1800px">最后一段</div></section></div>
</div><output id="result"></output>
<script>
const out=globalThis.document.getElementById('result');
globalThis.addEventListener('error',event=>{out.textContent=JSON.stringify({error:event.message||'Fixture script failed'});});
globalThis.addEventListener('unhandledrejection',event=>{out.textContent=JSON.stringify({error:String(event.reason)});});
let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch('/__time_lord_scroll_done');}})
 .observe(out,{childList:true,subtree:true,characterData:true});
</script>
<script>
import('/src/styles/entry.ts').then(()=>{
const doc=globalThis['document'];
const result=Object.fromEntries(['triplicity','keypoints','firdaria'].map(name=>{
 const panel=doc.querySelector('.'+name+'-panel');
 panel.scrollTop=panel.scrollHeight;
 const box=panel.getBoundingClientRect(), last=panel.lastElementChild.getBoundingClientRect();
 return [name,{overflow:getComputedStyle(panel).overflowY,height:panel.clientHeight,
   content:panel.scrollHeight,scrollTop:panel.scrollTop,lastWithin:last.bottom<=box.bottom+1}];
}));
doc.getElementById('result').textContent=JSON.stringify(result);
}).catch(error=>{out.textContent=JSON.stringify({error:String(error)});});
</script></body></html>`;

async function capture(size:string){
 const {stdout}=await execFileAsync(browser!,['--headless','--disable-gpu','--no-first-run',
  '--no-default-browser-check',`--window-size=${size}`,'--dump-dom',`${origin}/__time_lord_scroll`],
  {timeout:120000,maxBuffer:5_000_000});
 const value=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
 if(!value)throw new Error('Chromium did not finish the scroll fixture: '+stdout.slice(-1000));
 const result=JSON.parse(value);
 if(result.error)throw new Error('Scroll fixture failed: '+result.error);
 return result as Record<string,ScrollSample>;
}

describe.skipIf(!browser)('时限页面长内容的滚动',()=>{
 beforeAll(async()=>{
  const root=process.platform==='win32'?realpathSync(resolve('node_modules')):realpathSync(tmpdir());
  cacheDirectory=mkdtempSync(join(root,'xuanyu-time-lord-vite-'));
  server=await createServer({cacheDir:cacheDirectory,configFile:false,logLevel:'error',
   optimizeDeps:{noDiscovery:true,entries:[]},server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
   plugins:[{name:'time-lord-scroll-fixture',configureServer(vite){
    let pending:ServerResponse|undefined;
    vite.middlewares.use('/__time_lord_scroll_done',(_req,res)=>{pending?.end();pending=undefined;res.end('ok');});
    vite.middlewares.use('/__time_lord_scroll',(_req,res)=>{pending=res;res.setHeader('Content-Type','text/html; charset=utf-8');res.write(fixture);});
   }}]});
  await server.listen();
  const address=server.httpServer!.address();
  if(!address||typeof address==='string')throw new Error('Vite did not open a TCP port');
  origin=`http://127.0.0.1:${address.port}`;
  // The result itself closes the streamed page only after all imported styles
  // have loaded and the scroll measurements have been taken.
  desktop=await capture('1280,800');
  mobile=await capture('390,844');
 },300000);
 afterAll(async()=>{
  await server?.close();
  if(cacheDirectory&&existsSync(cacheDirectory)){
   const root=process.platform==='win32'?realpathSync(resolve('node_modules')):realpathSync(tmpdir());
   const actual=realpathSync(cacheDirectory);
   if(dirname(actual)!==root||!basename(actual).startsWith('xuanyu-time-lord-vite-'))throw new Error('Unexpected cache path: '+actual);
   rmSync(actual,{recursive:true,force:true});
  }
 },30000);
 it('桌面被裁切的工作台中，每一页都能滚动到最后一项',()=>{
  expect(Object.keys(desktop).sort()).toEqual(['firdaria','keypoints','triplicity']);
  for(const page of Object.values(desktop)){
   expect(page.overflow).toBe('auto');
   expect(page.content).toBeGreaterThan(page.height);
   expect(page.scrollTop).toBeGreaterThan(0);
   expect(page.lastWithin).toBe(true);
  }
 });
 it('窄屏保留自然高度，交给页面滚动',()=>{
  expect(Object.keys(mobile).sort()).toEqual(['firdaria','keypoints','triplicity']);
  for(const page of Object.values(mobile)){
   expect(page.overflow).toBe('visible');
   expect(page.height).toBeGreaterThan(1800);
   expect(page.scrollTop).toBe(0);
  }
 });
});
