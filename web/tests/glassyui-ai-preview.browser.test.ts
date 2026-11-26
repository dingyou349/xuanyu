import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache=join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells=existsSync(cache)?readdirSync(cache).filter(n=>n.startsWith("chromium_headless_shell-")).sort().reverse().map(n=>join(cache,n,"chrome-headless-shell-win64","chrome-headless-shell.exe")):[];
const browser=[process.env.CHROME_HEADLESS_SHELL,...shells,"/usr/bin/chromium-headless-shell"].find((p):p is string=>!!p&&existsSync(p));
const run=promisify(execFile);let server:ViteDevServer,origin="",cacheDirectory="";
let desktop:Record<string,any>,mobile:Record<string,any>,forced:Record<string,any>;
async function capture(flags:string[]) {
  const {stdout}=await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run","--dump-dom",...flags,`${origin}/__ai_preview`],{timeout:90000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];if(!data)throw new Error("Preview fixture did not finish: "+stdout.slice(-1000));
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));if(parsed.error)throw new Error(parsed.error);return parsed;
}
describe.skipIf(!browser)("AI preview surface and readable status in Chromium",()=>{
  beforeAll(async()=>{
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-preview-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-ai-preview-browser.jsx"],include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1",port:0,strictPort:false,hmr:false,watch:null},plugins:[{name:"preview-fixture",configureServer(vite){let pending:ServerResponse|undefined;
        vite.middlewares.use("/__ai_preview_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
        vite.middlewares.use("/__ai_preview",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__ai_preview_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-ai-preview-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-ai-preview-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1440,900"]);mobile=await capture(["--window-size=390,844"]);forced=await capture(["--window-size=390,844","--force-high-contrast"]);
  },240000);
  afterAll(async()=>{await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-preview-vite-"))throw new Error("Unexpected cache path: "+actual);rmSync(actual,{recursive:true});});
  // DESIGN.md assigns opaque, clear surfaces to content cards.
  it("keeps preview details and all connection statuses readable in both themes",()=>{
    for(const sample of [desktop,mobile])for(const theme of [sample.ink,sample.paper]){
      expect(theme.engine).toBeNull();expect(theme.opaque).toBe(true);expect(theme.backdrop).toBe("none");expect(theme.pseudoBackdrop).toBe("none");expect(theme.shadow).not.toBe("none");
      expect(theme.summaryContrast).toBeGreaterThanOrEqual(4.5);expect(theme.badgeContrast).toBeGreaterThanOrEqual(4.5);
      for(const contrast of theme.status)expect(contrast).toBeGreaterThanOrEqual(4.5);
      expect(theme.right).toBeLessThanOrEqual(sample.width+1);expect(theme.expanded).toBe(true);expect(theme.collapsed).toBe(true);expect(sample.remaining).toBe(0);
    }
    for(const sample of [desktop,mobile])expect(sample.ink.host).not.toBe(sample.paper.host);
  });
  it("keeps the compact preview visible and its system prompt expander reachable", () => {
    for (const [viewport, sample] of Object.entries({ desktop, mobile, forced })) {
      for (const [theme, { compact }] of Object.entries({ ink: sample.ink, paper: sample.paper })) {
        const label = `${viewport} ${theme} preview`;
        expect(compact.top, label).toBeGreaterThanOrEqual(0);
        expect(compact.left, label).toBeGreaterThanOrEqual(0);
        expect(compact.bottom, label).toBeLessThanOrEqual(sample.height);
        expect(compact.right, label).toBeLessThanOrEqual(sample.width);
        expect(compact.summaryReachable, label).toBe(true);
      }
    }
  });
  it("uses the accessible fallback in forced colors",()=>{
    expect(forced.forced).toBe(true);for(const theme of [forced.ink,forced.paper]){
      expect(theme.engine).toBeNull();expect(theme.opaque).toBe(true);expect(theme.backdrop).toBe("none");expect(theme.pseudoBackdrop).toBe("none");expect(theme.shadow).toBe("none");
      expect(theme.summaryContrast).toBeGreaterThanOrEqual(4.5);expect(theme.badgeContrast).toBeGreaterThanOrEqual(4.5);
      for(const contrast of theme.status)expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
    expect(forced.remaining).toBe(0);
  });
});
