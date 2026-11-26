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
  const {stdout,stderr}=await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run","--dump-dom","--timeout=60000",...flags,`${origin}/__bazi_settings_glass`],{timeout:75000,maxBuffer:12_000_000});
  const data=stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if(!data)throw new Error(`BaZi settings fixture did not finish (${flags.join(", ")}) at ${stdout.match(/data-fixture-stage="([^"]+)"/)?.[1]}: ${stderr.slice(-1500)}`);
  const parsed=JSON.parse(data.replaceAll("&quot;",'"').replaceAll("&amp;","&"));
  if(parsed.error)throw new Error(parsed.error);return parsed;
}

describe.skipIf(!browser)("BaZi settings drawer in Chromium",()=>{
  beforeAll(async()=>{
    cacheDirectory=mkdtempSync(join(resolve(process.cwd(),"node_modules"),".glassy-bazi-settings-vite-"));
    server=await createServer({cacheDir:cacheDirectory,configFile:"vite.config.ts",logLevel:"error",clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-bazi-settings-browser.jsx"],include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1",port:0,strictPort:false,hmr:false,watch:null},
      plugins:[{name:"bazi-settings-fixture",configureServer(vite){let pending:ServerResponse|undefined;
        vite.middlewares.use("/__bazi_settings_done",(_req,res)=>{pending?.end();pending=undefined;res.end("ok");});
        vite.middlewares.use("/__bazi_settings_glass",(_req,res)=>{pending=res;res.setHeader("Content-Type","text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__bazi_settings_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-bazi-settings-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen();await server.environments.client.transformRequest("/tests/fixtures/glassyui-bazi-settings-browser.jsx");await server.environments.client.waitForRequestsIdle();
    const addr=server.httpServer!.address();if(!addr||typeof addr==="string")throw new Error("Vite did not open a TCP port");origin=`http://127.0.0.1:${addr.port}`;
    desktop=await capture(["--window-size=1280,800"]);mobile=await capture(["--window-size=390,844"]);
    narrow=await capture(["--window-size=320,720"]);forced=await capture(["--window-size=390,844","--force-high-contrast"]);
    if(process.env.HOROSA_BAZI_SETTINGS_QA_DIR){
      const dir=realpathSync(process.env.HOROSA_BAZI_SETTINGS_QA_DIR),suffix=process.env.HOROSA_BAZI_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`bazi-settings-mobile-paper-${suffix}.png`,"390,844","paper"],[`bazi-settings-mobile-ink-${suffix}.png`,"320,720","ink"]]){
        const target=join(dir,name);if(existsSync(target))throw new Error("Screenshot already exists: "+target);
        await run(browser!,["--headless","--disable-gpu","--disable-background-networking","--no-first-run",`--window-size=${size}`,`--screenshot=${target}`,`${origin}/__bazi_settings_glass?visual=1&theme=${theme}`],{timeout:90000});
      }
    }
  },300000);
  afterAll(async()=>{
    await server?.close();if(!cacheDirectory||!existsSync(cacheDirectory))return;
    const parent=resolve(realpathSync(resolve(process.cwd(),"node_modules"))),actual=resolve(realpathSync(cacheDirectory));
    if(dirname(actual)!==parent||!basename(actual).startsWith(".glassy-bazi-settings-vite-"))throw new Error("Unexpected cache path: "+actual);
    rmSync(actual,{recursive:true});
  });

  it("keeps named controls, selection and keyboard focus in both themes",()=>{
    for(const sample of [desktop,mobile,narrow])for(const theme of [sample.ink,sample.paper]){
      expect(theme.focusInside).toBe(true);expect(theme.closeControls).toBe(1);expect(theme.dateName).toBe("出生日期与时间");
      for(const choice of theme.longChoices){expect(choice).not.toBeNull();expect(choice.scrollWidth).toBeLessThanOrEqual(choice.clientWidth+1);}
      expect(theme.god.width).toBeGreaterThan(theme.gender.width*1.5);
      expect(theme.pane).toBe(true);
      expect(theme.material).not.toBe("rgba(0, 0, 0, 0)");expect(theme.backdrop).toBe("none");
      expect(theme.stepNames).toEqual(["后退一个时间步长","前进一个时间步长"]);
      expect(theme.selectName).toBe("时间步长");expect(theme.editName).toBe("选择地点");
      expect(theme.timeEditorClosed).toBe(true);expect(theme.locationClosed).toBe(true);
      expect(theme.location.zoneName).toBe("地点时区");
      expect(theme.location.labels).toEqual(["手输经度", "手输纬度"]);expect(theme.switchToggled).toBe(true);
      expect(theme.popupAccessible).toBe(true);expect(theme.popup).not.toBeNull();
      expect(theme.popup.left).toBeGreaterThanOrEqual(-1);expect(theme.popup.right).toBeLessThanOrEqual(sample.width+1);
      expect(theme.popup.top).toBeGreaterThanOrEqual(-1);expect(theme.popup.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(theme.selected).toBe("一小时");expect(theme.drawerAfterSelect).toBe(true);expect(theme.popupClosed).toBe(true);
      expect(theme.drawerAfterEscape).toBe(true);expect(theme.selectFocus).toBe(true);expect(theme.closed).toBe(true);expect(theme.focusRestored).toBe(true);
      expect(theme.closedByButton).toBe(true);expect(theme.buttonFocusRestored).toBe(true);
    }
  });
  it("makes the open trigger and selected row distinct in both themes",()=>{
    for(const sample of [desktop,mobile,narrow])for(const theme of [sample.ink,sample.paper]){
      const material=theme.selectMaterial;
      expect(material.openFill).not.toBe(material.closedFill);
      expect(material.selectedFill).not.toBe(material.popupFill);
      expect(material.selectedContrast).toBeGreaterThanOrEqual(4.5);
      expect(material.gutter).toBeGreaterThan(0);
      if(sample.width<768)expect(material.rowHeight).toBeGreaterThanOrEqual(44);
    }
    for(const theme of [forced.ink,forced.paper])expect(theme.selectMaterial.selectedOutline).toBe("solid");
  });
  it("offers readable, unclipped mobile controls and preserves the switch geometry",()=>{
    for(const sample of [mobile,narrow,forced])for(const theme of [sample.ink,sample.paper]){
      for(const control of [theme.stepBack,theme.stepForward,theme.select,theme.now,theme.confirm,theme.edit,theme.gender,
        theme.section,theme.pill,theme.switch,theme.location.save]){
        expect(control.width).toBeGreaterThanOrEqual(44);expect(control.height).toBeGreaterThanOrEqual(44);
        expect(control.left).toBeGreaterThanOrEqual(-1);expect(control.right).toBeLessThanOrEqual(sample.width+1);
      }
      for(const input of [theme.date,theme.dateEditor.year,...theme.location.inputs])expect(input.height).toBeGreaterThanOrEqual(44);
      expect(parseFloat(theme.dateEditor.yearFont)).toBeGreaterThanOrEqual(16);
      for(const size of theme.location.fontSizes)expect(parseFloat(size)).toBeGreaterThanOrEqual(16);
      expect(theme.knob.left).toBeGreaterThanOrEqual(theme.switch.left);expect(theme.knob.right).toBeLessThanOrEqual(theme.switch.right);
      expect(theme.knob.top).toBeGreaterThanOrEqual(theme.switch.top);expect(theme.knob.bottom).toBeLessThanOrEqual(theme.switch.bottom);
      if(sample.width<=360){
        expect(Math.abs(theme.now.top-theme.confirm.top)).toBeLessThan(1);
        if(theme.now.top>theme.stepBack.top+1)expect(Math.abs(theme.now.width-theme.confirm.width)).toBeLessThan(1);
        else expect(theme.now.left).toBeGreaterThanOrEqual(theme.stepForward.right);
      }
      if(!sample.forced){for(const ratio of [theme.dateContrast,theme.placeContrast,theme.confirmContrast,theme.location.inputContrast])expect(ratio).toBeGreaterThanOrEqual(4.5);}
    }
    expect(forced.forced).toBe(true);
    for(const theme of [forced.ink,forced.paper]){expect(theme.pane).toBe(true);expect(theme.backdrop).toBe("none");expect(theme.material).not.toBe("rgba(0, 0, 0, 0)");}
  });

  it("uses the same theme on real single-select fields and keeps the system fallback", () => {
    for (const sample of [desktop, mobile, narrow]) for (const theme of [sample.ink, sample.paper]) {
      const native = theme.nativeSelect;
      expect(native.appearance).toBe(native.supportsPicker ? "base-select" : "auto");
      expect(native.fill).toBe(theme.selectMaterial.closedFill);
      expect(native.radius).toBe(theme.selectRadius);
      expect(native.value).toBe("zi");
      if (native.supportsPicker) expect(native.pickerFill).toBe(theme.selectMaterial.popupFill);
      if (sample.width < 768) expect(native.height).toBeGreaterThanOrEqual(44);
    }
    for (const theme of [forced.ink, forced.paper]) expect(theme.nativeSelect.appearance).toBe("auto");
  });
});
