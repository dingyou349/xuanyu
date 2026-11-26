import { execFile } from "node:child_process";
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
const run=promisify(execFile);
let server:ViteDevServer,origin="",cacheDirectory="";
let desktop:Record<string,any>,mobile:Record<string,any>,forced:Record<string,any>;

async function capture(flags:string[]){
  const {stdout}=await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run","--dump-dom",...flags,`${origin}/__gephem_glass`],{timeout:90000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if(!data)throw new Error("Graphic ephemeris fixture did not finish: "+stdout.slice(-1200));
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));
  if(parsed.error)throw new Error(parsed.error);return parsed;
}

describe.skipIf(!browser)("Graphic ephemeris controls in Chromium",()=>{
  beforeAll(async()=>{
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-gephem-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-gephem-browser.jsx"],include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1",port:0,strictPort:false,hmr:false,watch:null},
      plugins:[{name:"gephem-fixture",enforce:"pre",
        resolveId(source,importer){if(importer?.includes("UranianGraphicEphemeris.tsx") && source.includes("graphicEphemerisRequest"))return resolve(process.cwd(),"tests/fixtures/glassyui-gephem-mock.js");},
        configureServer(vite){let pending:ServerResponse|undefined;
          vite.middlewares.use("/__gephem_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
          vite.middlewares.use("/__gephem_glass",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
            res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
              <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__gephem_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
              <script>import("/tests/fixtures/glassyui-gephem-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
        }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-gephem-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1280,800"]);mobile=await capture(["--window-size=390,844"]);
    forced=await capture(["--window-size=390,844","--force-high-contrast"]);
    if(process.env.HOROSA_GEPHEM_QA_DIR){
      const dir=realpathSync(process.env.HOROSA_GEPHEM_QA_DIR),suffix=process.env.HOROSA_GEPHEM_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`gephem-mobile-paper-${suffix}.png`,"390,844","paper"],[`gephem-desktop-ink-${suffix}.png`,"1280,800","ink"]]){
        const target=join(dir,name);if(existsSync(target))throw new Error("Screenshot already exists: "+target);
        await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run",`--window-size=${size}`,`--screenshot=${target}`,`${origin}/__gephem_glass?visual=1&theme=${theme}`],{timeout:90000});
      }
    }
  },240000);
  afterAll(async()=>{
    await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;
    const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-gephem-vite-"))throw new Error("Unexpected cache path: "+actual);
    rmSync(actual,{recursive:true});
  });

  it("preserves the plotted data and control behavior in both themes",()=>{
    for(const sample of [desktop,mobile,forced])for(const theme of [sample.ink,sample.paper]){
      expect.soft(theme.basePressed).toBe("true");expect.soft(theme.pathChanged).toBe(true);expect.soft(theme.baseRequests).toBe(0);
      expect.soft(theme.life).toBe(true);expect.soft(theme.lifeRequests).toBe(0);expect.soft(theme.ratePressed).toBe("true");
      expect.soft(theme.focusVisible).toBe(true);expect.soft(parseFloat(theme.outline)).toBeGreaterThan(0);
      expect.soft(sample.remaining).toBe(0);
      if(!sample.forced){
        for(const ratio of [theme.activeContrast,theme.inactiveContrast,theme.dateContrast,theme.dateFocusContrast])expect.soft(ratio).toBeGreaterThanOrEqual(4.5);
        expect.soft(theme.engine).toBeNull();expect.soft(theme.activeBackground).not.toBe(theme.inactiveBackground);
      }
    }
    expect.soft(forced.forced).toBe(true);
    for(const theme of [forced.ink,forced.paper]){expect.soft(theme.engine).toBeNull();expect.soft(theme.activeBackground).not.toBe(theme.inactiveBackground);}
  });
  it("keeps mobile controls reachable and chart labels readable without page overflow",()=>{
    for(const sample of [mobile,forced])for(const theme of [sample.ink,sample.paper]){
      for(const [index,control] of [theme.active,theme.inactive,theme.date].entries()){
        const details=JSON.stringify({width:sample.width,index,control,style:theme.controlStyles[index]});
        expect.soft(control.width,details).toBeGreaterThanOrEqual(44);expect.soft(control.height,details).toBeGreaterThanOrEqual(44);
        expect.soft(control.left).toBeGreaterThanOrEqual(-1);expect.soft(control.right).toBeLessThanOrEqual(sample.width+1);
      }
      expect.soft(parseFloat(theme.dateFont)).toBeGreaterThanOrEqual(16);expect.soft(theme.bodyWidth).toBeLessThanOrEqual(sample.width+1);
      expect.soft(theme.svgWidth).toBeGreaterThanOrEqual(680);expect.soft(theme.scrollWidth).toBeGreaterThan(theme.hostWidth);
      expect.soft(theme.scrollStyle).toBe("auto");expect.soft(theme.hostTabIndex).toBe(0);expect.soft(theme.hostRole).toBe("region");
      expect.soft(theme.tipDelta).toBeGreaterThanOrEqual(12);expect.soft(theme.tipDelta).toBeLessThanOrEqual(16);
    }
  });
});
