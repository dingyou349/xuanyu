import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop:Record<string,any>,mobile:Record<string,any>,forced:Record<string,any>;

describe.skipIf(!browser)("Graphic ephemeris controls in Chromium",()=>{
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-gephem-vite-",
      entry: "tests/fixtures/glassyui-gephem-browser.jsx",
      route: "/__gephem_glass",
      doneRoute: "/__gephem_done",
    });
    desktop=await fixture.capture(["--window-size=1280,800"]);mobile=await fixture.capture(["--window-size=390,844"]);
    forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
    if(process.env.XUANYU_GEPHEM_QA_DIR){
      const dir=realpathSync(process.env.XUANYU_GEPHEM_QA_DIR),suffix=process.env.XUANYU_GEPHEM_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`gephem-mobile-paper-${suffix}.png`,"390,844","paper"],[`gephem-desktop-ink-${suffix}.png`,"1280,800","ink"]]){
        await fixture.screenshot(join(dir, name), size, `?visual=1&theme=${theme}`);
      }
    }
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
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
