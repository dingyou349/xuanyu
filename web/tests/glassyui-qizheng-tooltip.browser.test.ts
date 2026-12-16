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
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;
const common = ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run"];

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, [...common, "--dump-dom", ...flags, `${origin}/__qizheng_tooltip`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("QiZheng tooltip fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}
async function screenshot(dir: string, name: string, theme: string, size: string) {
  const target=join(dir,name); if (existsSync(target)) throw new Error("Screenshot already exists: " + target);
  await run(browser!, [...common, `--window-size=${size}`, `--screenshot=${target}`, `${origin}/__qizheng_tooltip?visual=${theme}`], {timeout:90000});
}

async function actualResize() {
  const child=spawn(browser!, [...common,"--window-size=1000,800","--remote-debugging-port=0",`${origin}/__qizheng_tooltip?visual=paper`], {stdio:["ignore","ignore","pipe"]});
  let socket: WebSocket | undefined;
  try {
    const address=await new Promise<string>((resolve,reject)=>{
      let output=""; const timer=setTimeout(()=>reject(new Error("Chrome keyboard endpoint timed out")),30000);
      child.stderr!.on("data",data=>{output+=String(data);const match=output.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:\d+)/);if(match){clearTimeout(timer);resolve(match[1].replace("ws://","http://"));}});
      child.once("exit",code=>{clearTimeout(timer);reject(new Error("Chrome exited before debugging endpoint: "+code));});
    });
    let targets: any[]=[];
    for(let i=0;i<100;i++){targets=await (await fetch(address+"/json/list")).json() as any[];if(targets.some(t=>t.type==="page"))break;await new Promise(r=>setTimeout(r,100));}
    const page=targets.find(t=>t.type==="page");if(!page)throw new Error("Missing keyboard test page");
    socket=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise<void>((resolve,reject)=>{socket!.addEventListener("open",()=>resolve(),{once:true});socket!.addEventListener("error",()=>reject(new Error("DevTools socket failed")),{once:true});});
    let next=1;const pending=new Map<number,{resolve:(value:any)=>void,reject:(reason:any)=>void}>();
    socket.addEventListener("message",event=>{const msg=JSON.parse(String(event.data));if(msg.id&&pending.has(msg.id)){const waiter=pending.get(msg.id)!;pending.delete(msg.id);msg.error?waiter.reject(msg.error):waiter.resolve(msg.result);}});
    const send=(method:string,params:Record<string,unknown>={})=>new Promise<any>((resolve,reject)=>{const id=next++;pending.set(id,{resolve,reject});socket!.send(JSON.stringify({id,method,params}));});
    const read=async (expression:string)=>(await send("Runtime.evaluate",{expression,returnByValue:true})).result.value;
    const until=async (expression:string)=>{for(let i=0;i<150;i++){const value=await read(expression);if(value)return value;await new Promise(r=>setTimeout(r,100));}throw new Error("Timed out waiting for: "+expression);};
    await send("Runtime.enable");
    await until('!!globalThis["document"].querySelector(".xuanyu-guolao-moira-tooltip") && globalThis["document"].querySelector("#result").textContent.includes("ready")');
    await send("Emulation.setDeviceMetricsOverride",{width:390,height:600,deviceScaleFactor:1,mobile:false});
    await until('globalThis["document"].querySelector(".xuanyu-guolao-moira-tooltip").getBoundingClientRect().right <= innerWidth');
    const result=await read(`(()=>{const r=globalThis["document"].querySelector(".xuanyu-guolao-moira-tooltip").getBoundingClientRect();return {width:innerWidth,height:innerHeight,left:r.left,right:r.right,top:r.top,bottom:r.bottom}})()`);
    return result;
  } finally {
    socket?.close();
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise<void>(resolve => child.once("exit", () => resolve()));
      child.kill();
      await exited;
    }
  }
}

describe.skipIf(!browser)("QiZheng tooltip in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-qizheng-tooltip-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-qizheng-tooltip-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"qizheng-tooltip-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__qizheng_tooltip_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__qizheng_tooltip", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__qizheng_tooltip_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-qizheng-tooltip-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-qizheng-tooltip-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.XUANYU_QIZHENG_TOOLTIP_QA_DIR) {
      const dir=realpathSync(process.env.XUANYU_QIZHENG_TOOLTIP_QA_DIR);
      await screenshot(dir,"qizheng-tooltip-paper-20261105.png","paper","1000,800");
      await screenshot(dir,"qizheng-tooltip-ink-20261105.png","ink","390,844");
    }
  }, 300000);
  afterAll(async () => {
    const closing = server?.close();
    const http = server?.httpServer;
    if (http && "closeAllConnections" in http) http.closeAllConnections();
    await closing; if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-qizheng-tooltip-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  }, 60000);
  it("shows the real wheel's tooltip within the viewport in both themes", () => {
    for (const sample of [desktop,mobile]) for (const panel of [sample.ink,sample.paper]) {
      expect(panel.left).toBeGreaterThanOrEqual(0); expect(panel.right).toBeLessThanOrEqual(sample.width);
      expect(panel.top).toBeGreaterThanOrEqual(0); expect(panel.bottom).toBeLessThanOrEqual(sample.height);
      expect(panel.role).toBe("tooltip"); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.shadow).not.toBe("none");
      expect(panel.text).toBe(panel.textToken); expect(panel.text).not.toBe(panel.bg);
      expect(panel.content).toBe(true); expect(panel.pointer).toBe("none"); expect(panel.closed).toBe(true);
    }
    expect(desktop.ink.text).not.toBe(desktop.paper.text); expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0);
  });
  it("repositions after the viewport actually shrinks", async () => {
    const panel=await actualResize();
    expect(panel.width).toBe(390); expect(panel.height).toBe(600);
    expect(panel.left).toBeGreaterThanOrEqual(0); expect(panel.right).toBeLessThanOrEqual(panel.width);
    expect(panel.top).toBeGreaterThanOrEqual(0); expect(panel.bottom).toBeLessThanOrEqual(panel.height);
  }, 60000);
  it("uses an opaque fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for(const panel of [forced.ink,forced.paper]){expect(panel.role).toBe("tooltip");expect(panel.engine).toBeNull();expect(panel.opaque).toBe(true);expect(panel.ownBackdrop).toBe("none");expect(panel.pseudoBackdrop).toBe("none");expect(panel.closed).toBe(true);}
    expect(forced.remaining).toBe(0);
  });
});
