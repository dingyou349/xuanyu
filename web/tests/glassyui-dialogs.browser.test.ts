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
const run=promisify(execFile);
let server:ViteDevServer, origin="", cacheDirectory="";
let desktop:Record<string,any>, mobile:Record<string,any>, forced:Record<string,any>;
async function capture(flags:string[]) {
  const {stdout}=await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run","--dump-dom",...flags,`${origin}/__dialogs`],{timeout:90000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if(!data) throw new Error("Dialogs fixture did not finish: "+stdout.slice(-1000));
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));
  if(parsed.error) throw new Error(parsed.error); return parsed;
}
describe.skipIf(!browser)("Help and AI dialog surfaces in Chromium",()=>{
  beforeAll(async()=>{
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-dialogs-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-dialogs-browser.jsx"],include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1",port:0,strictPort:false,hmr:false,watch:null},plugins:[{name:"dialogs-fixture",configureServer(vite){
        let pending:ServerResponse|undefined;
        vite.middlewares.use("/__dialogs_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
        vite.middlewares.use("/__dialogs",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__dialogs_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-dialogs-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-dialogs-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1000,800"]);mobile=await capture(["--window-size=390,844"]);forced=await capture(["--window-size=390,844","--force-high-contrast"]);
  },240000);
  afterAll(async()=>{await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;
    const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-dialogs-vite-"))throw new Error("Unexpected cache path: "+actual);rmSync(actual,{recursive:true});});
  const dialogs = ["help", "sheet", "config", "poster"] as const;
  // DESIGN.md assigns opaque, theme-colored surfaces to dialog content. The
  // dedicated poster illustration is painted inside its positioning wrapper.
  it("keeps dialog content opaque, positioned and keyboard-accessible in both themes",()=>{
    expect(desktop.width).toBeGreaterThanOrEqual(768);
    expect(mobile.width).toBeLessThan(768);

    for (const [viewport, sample] of [["desktop", desktop], ["mobile", mobile]] as const) {
      for (const themeName of ["ink", "paper"]) {
        const theme = sample[themeName];
        expect(theme.sideVisible, `${viewport} ${themeName}: uncovered navigation`).toBe(true);
        for (const name of dialogs) {
          const modal = theme[name];
          const context = `${viewport} ${themeName} ${name}`;
          expect(modal, context).toMatchObject({
            role: "dialog",
            opaque: true,
            backdrop: "none",
            pseudoBackdrop: "none",
            engine: null,
            focus: true,
            locked: true,
            sideCovered: true,
            closed: true,
            returnFocus: true,
          });
          expect(modal.name, context).toBeTruthy();
          expect(modal.textColor, context).not.toBe(modal.background);
          expect(modal.shadow, context).not.toBe("none");
          expect(modal.left, context).toBeGreaterThanOrEqual(-1);
          expect(modal.right, context).toBeLessThanOrEqual(sample.width + 1);
          expect(modal.top, context).toBeGreaterThanOrEqual(-1);
          expect(modal.bottom, context).toBeLessThanOrEqual(sample.height + 1);
        }
        expect(theme.sheet, viewport).toMatchObject({ scroll: "auto", unlocked: true });
        expect(theme.config, viewport).toMatchObject({ scroll: "auto", outerLocked: true, draft: true });
        expect(theme.poster, viewport).toMatchObject({ scroll: "auto", art: true });
      }
      for (const name of dialogs) {
        expect(sample.ink[name].background, `${viewport} ${name} theme fill`).not.toBe(sample.paper[name].background);
      }
      expect(sample.remaining).toBe(0);
    }
  });
  it("keeps an opaque accessible fallback in forced colors",()=>{
    expect(forced.forced).toBe(true);
    for (const themeName of ["ink", "paper"]) {
      for (const name of dialogs) {
        const modal = forced[themeName][name];
        expect(modal, `${themeName} ${name}`).toMatchObject({
          opaque: true, shadow: "none", backdrop: "none", pseudoBackdrop: "none", engine: null,
        });
        expect(modal.textColor).not.toBe(modal.background);
      }
    }
    expect(forced.remaining).toBe(0);
  });
});
