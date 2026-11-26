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
let desktop:Record<string,any>,mobile:Record<string,any>,narrow:Record<string,any>,forced:Record<string,any>;

async function capture(flags:string[]){
  const {stdout}=await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run","--dump-dom",...flags,`${origin}/__shusuan_glass`],{timeout:90000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if(!data)throw new Error("ShuSuan fixture did not finish: "+stdout.slice(-1200));
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));
  if(parsed.error)throw new Error(parsed.error);return parsed;
}

describe.skipIf(!browser)("ShuSuan settings and dock in Chromium",()=>{
  beforeAll(async()=>{
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-shusuan-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-shusuan-browser.jsx"],include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1",port:0,strictPort:false,hmr:false,watch:null},
      plugins:[{name:"shusuan-fixture",configureServer(vite){let pending:ServerResponse|undefined;
        vite.middlewares.use("/__shusuan_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
        vite.middlewares.use("/__shusuan_glass",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__shusuan_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-shusuan-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-shusuan-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1280,800"]);mobile=await capture(["--window-size=390,844"]);
    narrow=await capture(["--window-size=320,720"]);forced=await capture(["--window-size=390,844","--force-high-contrast"]);
    if(process.env.HOROSA_SHUSUAN_QA_DIR){
      const dir=realpathSync(process.env.HOROSA_SHUSUAN_QA_DIR),suffix=process.env.HOROSA_SHUSUAN_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`shusuan-mobile-paper-${suffix}.png`,"390,844","paper"],[`shusuan-desktop-ink-${suffix}.png`,"1280,800","ink"]]){
        const target=join(dir,name);if(existsSync(target))throw new Error("Screenshot already exists: "+target);
        await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run",`--window-size=${size}`,`--screenshot=${target}`,`${origin}/__shusuan_glass?visual=1&theme=${theme}`],{timeout:90000});
      }
    }
  },240000);
  afterAll(async()=>{
    await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;
    const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-shusuan-vite-"))throw new Error("Unexpected cache path: "+actual);
    rmSync(actual,{recursive:true});
  });

  it("preserves time stepping, form values and dock actions in both themes",()=>{
    for(const sample of [desktop,mobile,narrow,forced])for(const theme of [sample.ink,sample.paper]){
      expect(theme.triggerName).toBe("数算时间");expect(theme.dateName).toBe("年份");expect(theme.timeName).toBe("分钟");expect(theme.timeEditorClosed).toBe(true);
      expect(theme.genderName).toBe("起盘性别");expect(theme.genderControls).toHaveLength(2);
      for(const control of theme.genderControls)expect(control.material).toBe("segment");
      expect(theme.schoolText).not.toBeNull();
      expect(theme.schoolText.scrollWidth).toBeLessThanOrEqual(theme.schoolText.clientWidth+1);
      expect(theme.steppedBack.date).toBe("2023-12-31");expect(theme.steppedBack.time).toBe("23:58:00");
      expect(theme.steppedForward.date).toBe("2024-01-01");expect(theme.steppedForward.time).toBe("00:02:00");
      expect(theme.afterExecute.gender).toBe("female");expect(theme.afterExecute.pillars.year).toBe("甲子");expect(theme.afterExecute.calls).toBe(1);
      expect(theme.firstOpened).toBe(true);expect(theme.popup).not.toBeNull();expect(theme.popup.left).toBeGreaterThanOrEqual(-1);expect(theme.popup.right).toBeLessThanOrEqual(sample.width+1);
      expect(theme.popup.top).toBeGreaterThanOrEqual(-1);expect(theme.popup.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(theme.sidebarScroll).toBeGreaterThan(0);expect(theme.shellStable).toBe(true);
      expect(theme.afterSchool.school).toBe("北派(中州)");
      expect(theme.schoolFocus).toBe(true);expect(theme.closedAfterSelection).toBe(true);expect(theme.openedAgain,JSON.stringify(theme.reopenState)).toBe(true);
      expect(theme.closedByEscape,JSON.stringify({target:theme.escapeTarget,remaining:theme.remainingList})).toBe(true);expect(theme.escapeFocus).toBe(true);
      expect(theme.resizedPair.sameRow).toBe(sample.width>=340);
      expect(theme.resizedPair.text.scrollWidth).toBeLessThanOrEqual(theme.resizedPair.text.clientWidth+1);
      expect(theme.afterDock.tab).toBe("pillars");expect(theme.afterDock.calls).toBe(2);expect(theme.alternatePressed).toBe("true");
      expect(theme.focus).toBe(true);expect(parseFloat(theme.outline)).toBeGreaterThan(0);expect(sample.remaining).toBe(0);
      expect(theme.shellAlpha).toBe(1);expect(theme.dockAlpha).toBe(1);
      expect(theme.shellBackdrop).toBe("none");expect(theme.dockBackdrop).toBe("none");
      if(!sample.forced){
        expect(theme.shellBackground).toBe(theme.surfaceToken);expect(theme.dockBackground).toBe(theme.surfaceToken);
        expect(theme.shellShadow).not.toBe("none");expect(parseFloat(theme.dockBorder)).toBeGreaterThan(0);
        for(const contrast of [theme.dateContrast,theme.timeContrast,theme.pillarContrast,theme.backContrast,theme.executeContrast])expect(contrast).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(forced.forced).toBe(true);
    for(const theme of [forced.ink,forced.paper])expect(theme.activeBackground).not.toBe(theme.inactiveBackground);
  });
  it("keeps controls usable on narrow screens without page overflow",()=>{
    for(const sample of [mobile,narrow,forced])for(const theme of [sample.ink,sample.paper]){
      for(const control of [theme.date,theme.time,theme.pillar,theme.back,theme.forward,theme.execute,theme.dockExecute,...theme.dockControls,...theme.genderControls]){
        expect(control.width).toBeGreaterThanOrEqual(44);expect(control.height).toBeGreaterThanOrEqual(44);
      }
      for(const control of [theme.date,theme.time,theme.pillar,theme.back,theme.forward,theme.execute]){
        expect(control.left).toBeGreaterThanOrEqual(-1);expect(control.right).toBeLessThanOrEqual(sample.width+1);
      }
      expect(parseFloat(theme.dateFont)).toBeGreaterThanOrEqual(16);expect(parseFloat(theme.pillarFont)).toBeGreaterThanOrEqual(16);
      expect(theme.bodyWidth).toBeLessThanOrEqual(sample.width+1);
    }
  });
});
