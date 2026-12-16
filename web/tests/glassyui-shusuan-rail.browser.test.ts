import { execFile, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache=join(process.env.LOCALAPPDATA??"","ms-playwright");
const shells=existsSync(cache)?readdirSync(cache).filter(n=>n.startsWith("chromium_headless_shell-"))
  .sort().reverse().map(n=>join(cache,n,"chrome-headless-shell-win64","chrome-headless-shell.exe")):[];
const browser=[process.env.CHROME_HEADLESS_SHELL,...shells,"/usr/bin/chromium-headless-shell"].find((p):p is string=>!!p&&existsSync(p));
const run=promisify(execFile),common=["--headless","--disable-gpu","--disable-background-networking","--no-first-run"];
const requestedPort=Number(process.env.XUANYU_SHUSUAN_RAIL_TEST_PORT || 0);
let server:ViteDevServer,origin="",cacheDirectory="";
let desktop:Record<string,any>,mobile:Record<string,any>,forced:Record<string,any>;
async function capture(flags:string[]){
  const {stdout}=await run(browser!,[...common,"--dump-dom",...flags,`${origin}/__shusuan_rail`],{timeout:90000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if(!data)throw new Error("ShuSuan rail fixture did not finish: "+stdout.slice(-1200));
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));
  if(parsed.error)throw new Error(parsed.error);return parsed;
}
async function hoverAndResize(){
  const child=spawn(browser!,[...common,"--window-size=1280,800","--remote-debugging-port=0",`${origin}/__shusuan_rail?visual=paper`],{stdio:["ignore","ignore","pipe"]});
  let socket:WebSocket|undefined;
  try{
    const address=await new Promise<string>((resolve,reject)=>{
      let output="";const timer=setTimeout(()=>reject(new Error("Chrome endpoint timed out")),30000);
      child.stderr!.on("data",data=>{output+=String(data);const m=output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+)/);if(m){clearTimeout(timer);resolve(m[1].replace("ws://","http://"));}});
      child.once("exit",code=>{clearTimeout(timer);reject(new Error("Chrome exited: "+code));});
    });
    let targets:any[]=[];
    for(let i=0;i<100;i++){targets=await (await fetch(address+"/json/list")).json() as any[];if(targets.some(t=>t.type==="page"))break;await new Promise(r=>setTimeout(r,100));}
    const page=targets.find(t=>t.type==="page");if(!page)throw new Error("Missing Chrome page");
    socket=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise<void>((resolve,reject)=>{socket!.addEventListener("open",()=>resolve(),{once:true});socket!.addEventListener("error",()=>reject(new Error("DevTools socket failed")),{once:true});});
    let next=1;const pending=new Map<number,{resolve:(v:any)=>void,reject:(v:any)=>void}>();
    socket.addEventListener("message",event=>{const msg=JSON.parse(String(event.data));if(msg.id&&pending.has(msg.id)){const w=pending.get(msg.id)!;pending.delete(msg.id);msg.error?w.reject(msg.error):w.resolve(msg.result);}});
    const send=(method:string,params:Record<string,unknown>={})=>new Promise<any>((resolve,reject)=>{const id=next++;pending.set(id,{resolve,reject});socket!.send(JSON.stringify({id,method,params}));});
    const read=async(expression:string)=>(await send("Runtime.evaluate",{expression,returnByValue:true})).result.value;
    const until=async(expression:string)=>{for(let i=0;i<150;i++){const v=await read(expression);if(v)return v;await new Promise(r=>setTimeout(r,100));}throw new Error("Timed out waiting for "+expression);};
    await send("Runtime.enable");
    const selector='[data-testid="technique-subtabs"] [role="tab"]';
    const first=`globalThis["document"].querySelector(${JSON.stringify(selector)})`;
    const button=`globalThis["document"].querySelectorAll(${JSON.stringify(selector)})[1]`;
    await until(`globalThis["document"].querySelector("#result").textContent.includes("ready") && !!${button}`);
    const before=await read(`getComputedStyle(${button}).backgroundColor`);
    const point=await read(`(()=>{const r=${button}.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",...point});
    await until(`${button}.matches(":hover")`);
    const hover=await read(`({background:getComputedStyle(${button}).backgroundColor, hovered:${button}.matches(":hover")})`);
    await send("Emulation.setDeviceMetricsOverride",{width:1280,height:420,deviceScaleFactor:1,mobile:false});
    await until("innerHeight === 420");
    const shortDesktop = await read(`(() => {
      const rail = globalThis["document"].querySelector('[data-testid="technique-subtabs"]');
      const list = rail.querySelector('[role="tablist"]');
      const { top, bottom } = rail.getBoundingClientRect();
      return { inView: top >= 0 && bottom <= innerHeight, scrollable: list.scrollHeight > list.clientHeight };
    })()`);
    await send("Emulation.setDeviceMetricsOverride",{width:720,height:844,deviceScaleFactor:1,mobile:false});
    await until(`${first}?.closest('[role="tablist"]').dataset.orientation === "horizontal"`);
    await read(`${first}.focus()`);
    await send("Input.dispatchKeyEvent",{type:"keyDown",key:"ArrowRight",code:"ArrowRight",windowsVirtualKeyCode:39,nativeVirtualKeyCode:39});
    await send("Input.dispatchKeyEvent",{type:"keyUp",key:"ArrowRight",code:"ArrowRight",windowsVirtualKeyCode:39,nativeVirtualKeyCode:39});
    await until('JSON.parse(globalThis["document"].querySelector("#state").textContent).school === "tieban"');
    const resized=await read(`({width:innerWidth,orientation:${first}.closest('[role="tablist"]').dataset.orientation,
      state:JSON.parse(globalThis["document"].querySelector("#state").textContent),focus:globalThis["document"].activeElement.textContent.trim()})`);
    await send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
    const picker='globalThis["document"].querySelector(\'[data-testid="technique-subtabs"] [role="combobox"]\')';
    await until(`Boolean(${picker})`);
    const phone=await read(`({width:innerWidth,selected:${picker}.textContent.trim(),height:${picker}.getBoundingClientRect().height,hasTabs:!!${first}})`);
    const reading = `globalThis["document"].querySelector('[role="tablist"][aria-label="鬼谷信息页签"]')`;
    await read(`${reading}.closest('.nanji-inspector').style.inlineSize = '168px'`);
    await until(`${reading}.scrollWidth > ${reading}.clientWidth`);
    await read(`${reading}.querySelector('[role="tab"]').focus()`);
    await send("Input.dispatchKeyEvent", {type:"keyDown",key:"End",code:"End",windowsVirtualKeyCode:35,nativeVirtualKeyCode:35});
    await send("Input.dispatchKeyEvent", {type:"keyUp",key:"End",code:"End",windowsVirtualKeyCode:35,nativeVirtualKeyCode:35});
    const phoneReading = await read(`(() => {
      const track = ${reading};
      const selected = track.querySelector('[role="tab"][aria-selected="true"]');
      const trackBox = track.getBoundingClientRect();
      const selectedBox = selected.getBoundingClientRect();
      return {
        selected: selected.textContent.trim(),
        focused: selected === globalThis["document"].activeElement,
        visible: selectedBox.left >= trackBox.left - 1 && selectedBox.right <= trackBox.right + 1,
        scrollLeft: track.scrollLeft,
        pageWidth: globalThis["document"].documentElement.scrollWidth,
      };
    })()`);
    return {before,hover,shortDesktop,resized,phone,phoneReading};
  }finally{socket?.close();child.kill();}
}

describe.skipIf(!browser)("ShuSuan technique rail in Chromium",()=>{
  beforeAll(async()=>{
    if(!Number.isInteger(requestedPort)||requestedPort<0||requestedPort>65535)throw new Error("Invalid ShuSuan test port");
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-shusuan-rail-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-shusuan-rail-browser.jsx"],include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1",port:requestedPort,strictPort:requestedPort!==0,hmr:false,watch:null},plugins:[{name:"shusuan-rail-fixture",configureServer(vite){let pending:ServerResponse|undefined;
        vite.middlewares.use("/__shusuan_rail_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
        vite.middlewares.use("/__shusuan_rail",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__shusuan_rail_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-shusuan-rail-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-shusuan-rail-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1280,800"]);mobile=await capture(["--window-size=720,844"]);forced=await capture(["--window-size=720,844","--force-high-contrast"]);
    if(process.env.XUANYU_SHUSUAN_RAIL_QA_DIR){
      const dir=realpathSync(process.env.XUANYU_SHUSUAN_RAIL_QA_DIR),suffix=process.env.XUANYU_SHUSUAN_RAIL_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`shusuan-rail-paper-${suffix}.png`,"390,844","paper"],[`shusuan-rail-ink-${suffix}.png`,"1280,800","ink"]]){
        const target=join(dir,name);if(existsSync(target))throw new Error("Screenshot already exists: "+target);
        await run(browser!,[...common,`--window-size=${size}`,`--screenshot=${target}`,`${origin}/__shusuan_rail?visual=${theme}`],{timeout:90000});
      }
    }
  },240000);
  afterAll(async()=>{
    await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;
    const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-shusuan-rail-vite-"))throw new Error("Unexpected cache path: "+actual);
    rmSync(actual,{recursive:true});
  });
  it("supports responsive navigation and school selection in both themes",()=>{
    for(const sample of [desktop,mobile,forced])for(const theme of [sample.ink,sample.paper]){
      const compact=sample.width<=1023;
      expect(theme.orientation).toBe(compact?"horizontal":"vertical");expect(theme.count).toBe(9);expect(theme.tabStops).toBe(1);expect(theme.selected).toBe("true");
      expect(theme.reselected.calls).toEqual(["shaozi"]);expect(theme.next.school).toBe("tieban");expect(theme.next.calls).toEqual(["shaozi","tieban"]);expect(theme.nextFocus).toBe(true);
      expect(theme.last.school).toBe("zhengchuan");expect(theme.lastFocus).toBe(true);expect(theme.focusedVisible).toBe(true);expect(theme.home.school).toBe("shaozi");expect(theme.homeFocus).toBe(true);
      expect(theme.buttonHeight).toBeGreaterThanOrEqual(compact?44:38);expect(theme.buttonWidth).toBeGreaterThanOrEqual(44);expect(theme.bodyWidth).toBeLessThanOrEqual(sample.width+1);expect(theme.shell.left).toBeGreaterThanOrEqual(0);expect(theme.shell.right).toBeLessThanOrEqual(sample.width);
      expect(theme.placement).toBe(compact?"top":"right");
      if(compact)expect(theme.shell.bottom).toBeLessThanOrEqual(theme.stage.top);
      else {
        expect(theme.stage.right).toBeLessThanOrEqual(theme.shell.left);
        const topGap = theme.shell.top - theme.stage.top;
        const bottomGap = theme.stage.bottom - theme.shell.bottom;
        expect(topGap).toBeGreaterThanOrEqual(0);
        expect(Math.abs(topGap - bottomGap)).toBeLessThanOrEqual(1);
      }
      expect(theme.bgAlpha).toBe(255);expect(theme.backdrop).toBe("none");
      expect(sample.remaining).toBe(0);
      if(!sample.forced){
        expect(theme.bg).toBe(theme.surfaceToken);expect(theme.shadow).not.toBe("none");
        expect(theme.selectedColor).not.toBe(theme.inactiveColor);expect(theme.indicator).not.toBeNull();expect(theme.indicator.alpha).toBeGreaterThan(0);
        expect(Math.abs(theme.indicator.left-theme.selectedRect.left)).toBeLessThanOrEqual(1);expect(Math.abs(theme.indicator.top-theme.selectedRect.top)).toBeLessThanOrEqual(1);
        expect(Math.abs(theme.indicator.width-theme.selectedRect.width)).toBeLessThanOrEqual(1);expect(Math.abs(theme.indicator.height-theme.selectedRect.height)).toBeLessThanOrEqual(1);
      } else expect(theme.selectedBackground).not.toBe(theme.inactiveBackground);
    }
    expect(forced.forced).toBe(true);
  });
  it("fills the desktop reading pane with its tabs in both themes", () => {
    for (const theme of [desktop.ink, desktop.paper]) {
      const { track, available, trailing } = theme.readingWidth;
      expect(Math.abs(track - available)).toBeLessThanOrEqual(1);
      expect(trailing).toBeGreaterThanOrEqual(0);
      expect(trailing).toBeLessThanOrEqual(5);
    }
  });
  it("shows hover feedback and adapts when the real viewport changes",async()=>{
    const result=await hoverAndResize();
    expect(result.hover.hovered).toBe(true);expect(result.hover.background).not.toBe(result.before);
    expect(result.shortDesktop).toEqual({ inView: true, scrollable: true });
    expect(result.resized.width).toBe(720);expect(result.resized.orientation).toBe("horizontal");
    expect(result.resized.state.calls).toEqual(["tieban"]);expect(result.resized.focus).toBe("铁板神数");
    expect(result.phone).toMatchObject({width:390,selected:"铁板神数",hasTabs:false});
    expect(result.phone.height).toBeGreaterThanOrEqual(44);
    expect(result.phoneReading).toMatchObject({ selected: "断语", focused: true, visible: true });
    expect(result.phoneReading.scrollLeft).toBeGreaterThan(0);
    expect(result.phoneReading.pageWidth).toBeLessThanOrEqual(result.phone.width + 1);
  },90000);
});
