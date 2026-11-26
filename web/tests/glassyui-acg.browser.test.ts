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
let desktop:Record<string,any>,mobile:Record<string,any>,medium:Record<string,any>,forced:Record<string,any>;
async function capture(flags:string[]) {
  const {stdout}=await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run","--dump-dom",...flags,`${origin}/__acg_drawer`],{timeout:90000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];if(!data)throw new Error("ACG fixture did not finish: "+stdout.slice(-1000));
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));if(parsed.error)throw new Error(parsed.error);return parsed;
}
describe.skipIf(!browser)("Map drawer glass and controls in Chromium",()=>{
  beforeAll(async()=>{
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-acg-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-acg-browser.jsx"],include:["use-sync-external-store/shim"]},server:{host:"127.0.0.1",port:0,strictPort:false,hmr:false,watch:null},
      plugins:[{name:"acg-fixture",configureServer(vite){let pending:ServerResponse|undefined;
        vite.middlewares.use("/__acg_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
        vite.middlewares.use("/__acg_drawer",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__acg_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-acg-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-acg-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1000,800"]);mobile=await capture(["--window-size=390,844"]);medium=await capture(["--window-size=700,844"]);forced=await capture(["--window-size=390,844","--force-high-contrast"]);
  },240000);
  afterAll(async()=>{await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-acg-vite-"))throw new Error("Unexpected cache path: "+actual);rmSync(actual,{recursive:true});});
  it("preserves focus, scrolling, dismissal and material in light and dark",()=>{
    for(const sample of [desktop,mobile,medium])for(const theme of [sample.ink,sample.paper]){
      expect(theme.engine).toBeNull();expect(theme.opaque,JSON.stringify(theme)).toBe(true);expect(theme.sectionOpaque).toBe(true);
      expect(theme.ownBackdrop).toBe("none");expect(theme.backdrop).toBe("none");
      expect(theme.focused,JSON.stringify(theme)).toBe(true);expect(theme.locked,JSON.stringify(theme)).toBe(true);expect(theme.covered,JSON.stringify(theme)).toBe(true);expect(theme.scroll).toBe("auto");expect(theme.scrolled).toBe(true);expect(theme.overflow).toBe(false);
      expect(theme.left).toBeGreaterThanOrEqual(-1);expect(theme.right).toBeLessThanOrEqual(sample.width+1);expect(theme.fixedLeft).toBeCloseTo(12);expect(theme.fixedTop).toBeCloseTo(10);
      expect(theme.selectedContrast, JSON.stringify(theme)).toBeGreaterThanOrEqual(4.5);
      for(const bounds of [theme.switchOnBounds,theme.switchOffBounds]){expect(bounds.left).toBeGreaterThanOrEqual(0);expect(bounds.right).toBeGreaterThanOrEqual(0);}
      expect(theme.maskClosed).toBe(true);expect(theme.returnFocus).toBe(true);expect(theme.unlocked).toBe(true);
      expect(theme.draft).toBe(true);expect(theme.lockedMaskStays).toBe(true);expect(theme.escapeClosed).toBe(true);expect(theme.escapeFocus).toBe(true);expect(sample.remaining).toBe(0);
    }
    for(const sample of [desktop,mobile,medium]){
      expect(sample.ink.host).not.toBe(sample.paper.host);expect(sample.ink.sectionBackground).not.toBe(sample.paper.sectionBackground);
    }
    for(const sample of [mobile,medium])for(const theme of [sample.ink,sample.paper]){
      for(const key of ["switchWidth","switchHeight","closeWidth","closeHeight","checkHeight","segmentHeight","draftHeight","selectHeight","dateHeight"])expect(theme[key],JSON.stringify({width:sample.width,key,theme})).toBeGreaterThanOrEqual(44);
    }
  });
  it("keeps selected controls distinct and the surface opaque in forced colors",()=>{
    expect(forced.forced).toBe(true);for(const theme of [forced.ink,forced.paper]){
      expect(theme.engine).toBeNull();expect(theme.opaque,JSON.stringify(theme)).toBe(true);expect(theme.sectionOpaque).toBe(true);expect(theme.ownBackdrop).toBe("none");expect(theme.backdrop).toBe("none");
      expect(theme.selectedBackground).not.toBe(theme.unselectedBackground);expect(theme.selectedContrast, JSON.stringify(theme)).toBeGreaterThanOrEqual(4.5);
      expect(theme.switchOnContrast, JSON.stringify(theme)).toBeGreaterThanOrEqual(3);expect(theme.switchOffContrast, JSON.stringify(theme)).toBeGreaterThanOrEqual(3);
    }expect(forced.remaining).toBe(0);
  });
});
