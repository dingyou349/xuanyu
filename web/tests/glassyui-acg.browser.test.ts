import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop:Record<string,any>,mobile:Record<string,any>,medium:Record<string,any>,forced:Record<string,any>;

describe.skipIf(!browser)("Map drawer glass and controls in Chromium",()=>{
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-acg-vite-",
      entry: "tests/fixtures/glassyui-acg-browser.jsx",
      route: "/__acg_drawer",
      doneRoute: "/__acg_done",
    });
    desktop=await fixture.capture(["--window-size=1000,800"]);mobile=await fixture.capture(["--window-size=390,844"]);medium=await fixture.capture(["--window-size=700,844"]);forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });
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
