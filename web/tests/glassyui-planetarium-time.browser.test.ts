import { execFile, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(cache) ? readdirSync(cache).filter(n => n.startsWith("chromium_headless_shell-"))
  .sort().reverse().map(n => join(cache, n, "chrome-headless-shell-win64", "chrome-headless-shell.exe")) : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"].find((p): p is string => !!p && existsSync(p));
const run = promisify(execFile);
let server: ViteDevServer, origin = "", cacheDirectory = "";
let desktop: Record<string, any>, mobile: Record<string, any>, small: Record<string, any>, forced: Record<string, any>;
const common = ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run"];

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, [...common, "--dump-dom", ...flags, `${origin}/__planet_time`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Planetarium time fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}
async function screenshot(dir: string, name: string, theme: string, size: string) {
  const target=join(dir,name); if (existsSync(target)) throw new Error("Screenshot already exists: " + target);
  await run(browser!, [...common, `--window-size=${size}`, `--screenshot=${target}`, `${origin}/__planet_time?visual=${theme}`], {timeout:90000});
}

async function actualFullscreen() {
  const child=spawn(browser!, [...common,"--window-size=1000,800","--remote-debugging-port=0",`${origin}/__planet_time?fullscreen=1`], {stdio:["ignore","ignore","pipe"]});
  let socket: WebSocket | undefined;
  try {
    const address=await new Promise<string>((resolve,reject)=>{
      let output=""; const timer=setTimeout(()=>reject(new Error("Chrome debugging endpoint timed out")),30000);
      child.stderr!.on("data",data=>{output+=String(data);const match=output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timer);resolve(match[1].replace("ws://","http://"));}});
      child.once("exit",code=>{clearTimeout(timer);reject(new Error("Chrome exited before debugging endpoint: "+code));});
    });
    let targets: any[]=[];
    for(let i=0;i<100;i++){targets=await (await fetch(address+"/json/list")).json() as any[];if(targets.some(t=>t.type==="page"))break;await new Promise(r=>setTimeout(r,100));}
    const page=targets.find(t=>t.type==="page");if(!page)throw new Error("Missing fullscreen test page");
    socket=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise<void>((resolve,reject)=>{socket!.addEventListener("open",()=>resolve(),{once:true});socket!.addEventListener("error",()=>reject(new Error("DevTools socket failed")),{once:true});});
    let next=1;const pending=new Map<number,{resolve:(value:any)=>void,reject:(reason:any)=>void}>();
    socket.addEventListener("message",event=>{const msg=JSON.parse(String(event.data));if(msg.id&&pending.has(msg.id)){const waiter=pending.get(msg.id)!;pending.delete(msg.id);msg.error?waiter.reject(msg.error):waiter.resolve(msg.result);}});
    const send=(method:string,params:Record<string,unknown>={})=>new Promise<any>((resolve,reject)=>{const id=next++;pending.set(id,{resolve,reject});socket!.send(JSON.stringify({id,method,params}));});
    const read=async (expression:string)=>(await send("Runtime.evaluate",{expression,returnByValue:true})).result.value;
    const until=async (expression:string)=>{for(let i=0;i<150;i++){const value=await read(expression);if(value)return value;await new Promise(r=>setTimeout(r,100));}throw new Error("Timed out waiting for: "+expression);};
    const click=async (selector:string)=>{const point=await read(`(()=>{const r=globalThis["document"].querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
      await send("Input.dispatchMouseEvent",{type:"mouseMoved",...point});await send("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...point});await send("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...point});};
    await send("Runtime.enable");
    await until('!!globalThis["document"].querySelector("#fullscreen-entry") && globalThis["document"].querySelector("#result").textContent.includes("ready")');
    await click("#fullscreen-entry");await until('!!globalThis["document"].fullscreenElement');await click(".planetarium-time-display");
    await until('!!globalThis["document"].querySelector(".planetarium-time-dialog:not([data-closed])")');
    await until('globalThis["document"].fullscreenElement.contains(globalThis["document"].querySelector(".planetarium-time-dialog"))');
    await until('globalThis["document"].querySelector(".planetarium-time-dialog").contains(globalThis["document"].activeElement)');
    const result=await read(`(()=>{const p=globalThis["document"].querySelector(".planetarium-time-dialog:not([data-closed])"),f=globalThis["document"].fullscreenElement,r=p.getBoundingClientRect();return {fullscreen:!!f,inside:!!f&&f.contains(p),visible:r.width>0&&r.height>0,focused:p.contains(globalThis["document"].activeElement)}})()`);
    if(result.inside){await click(".planetarium-time-dialog .civil-time-apply");result.closed=await until('!globalThis["document"].querySelector(".planetarium-time-dialog:not([data-closed])")');}
    await read('globalThis["document"].exitFullscreen()');
    return result;
  } finally { socket?.close(); child.kill(); }
}

describe.skipIf(!browser)("Planetarium time dialog in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-planet-time-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-planetarium-time-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"planet-time-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__planet_time_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__planet_time", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__planet_time_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-planetarium-time-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-planetarium-time-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); small = await capture(["--window-size=320,568"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.XUANYU_PLANET_TIME_QA_DIR) {
      const dir=realpathSync(process.env.XUANYU_PLANET_TIME_QA_DIR);
      await screenshot(dir,"planet-time-desktop-paper-final-20261105.png","paper","1000,800");
      await screenshot(dir,"planet-time-mobile-ink-final-20261105.png","ink","390,844");
    }
  }, 300000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-planet-time-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });
  it("keeps time editing, keyboard focus and geometry usable in both themes", () => {
    for (const sample of [desktop,mobile,small]) for (const panel of [sample.ink,sample.paper]) {
      expect(panel.pane).toBe(true); expect(panel.role).toBe("dialog");
      expect(panel.host).not.toBe("rgba(0, 0, 0, 0)"); expect(panel.backdrop).toBe("none");
      expect(panel.text).toBe(panel.textToken); expect(panel.focus).toBe(true); expect(panel.locked).toBe(true);
      expect(panel.labels).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.horizontalOverflow).toBe(false);
      expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
      expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(panel.initialZone).toBe("+05:30"); expect(panel.closeBg).not.toBe("rgba(0, 0, 0, 0)"); expect(panel.closeText).toBeTruthy();
      expect(panel.forward).toBe("2000-01-01 00:03:59 +05:30");
      expect(panel.reverse).toBe("1999-12-31 23:59:59 +05:30");
      expect(panel.month).toBe("2000-01-31 23:59:59 +05:30");
      expect(panel.editDate).toBe("2001-03-05 23:59:59 +05:30");
      expect(panel.completed).toBe(true); expect(panel.completedFocus).toBe(true); expect(panel.unlocked).toBe(true);
      expect(panel.escaped).toBe(true); expect(panel.focusRestored).toBe(true);
      if(sample.width<=680) expect(panel.stepHeight).toBeGreaterThanOrEqual(44);
    }
    expect(desktop.ink.text).not.toBe(desktop.paper.text);
  });
  it("keeps the dialog inside the actual fullscreen page", async () => {
    const panel=await actualFullscreen();
    expect(panel).toEqual({fullscreen:true,inside:true,visible:true,focused:true,closed:true});
  }, 60000);
  it("uses an opaque and operable fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for(const panel of [forced.ink,forced.paper]){
      expect(panel.backdrop).toBe("none"); expect(panel.host).not.toBe("rgba(0, 0, 0, 0)"); expect(panel.escaped).toBe(true);
    }
  });
});
