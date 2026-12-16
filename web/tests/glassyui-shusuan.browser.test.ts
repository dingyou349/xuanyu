import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop:Record<string,any>,mobile:Record<string,any>,narrow:Record<string,any>,forced:Record<string,any>;

describe.skipIf(!browser)("ShuSuan settings and dock in Chromium",()=>{
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-shusuan-vite-",
      entry: "tests/fixtures/glassyui-shusuan-browser.jsx",
      route: "/__shusuan_glass",
      doneRoute: "/__shusuan_done",
    });
    desktop=await fixture.capture(["--window-size=1280,800"]);mobile=await fixture.capture(["--window-size=390,844"]);
    narrow=await fixture.capture(["--window-size=320,720"]);forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
    if(process.env.XUANYU_SHUSUAN_QA_DIR){
      const dir=realpathSync(process.env.XUANYU_SHUSUAN_QA_DIR),suffix=process.env.XUANYU_SHUSUAN_QA_SUFFIX??"baseline";
      if(!/^[a-z0-9-]+$/.test(suffix))throw new Error("Invalid screenshot suffix");
      for(const [name,size,theme] of [[`shusuan-mobile-paper-${suffix}.png`,"390,844","paper"],[`shusuan-desktop-ink-${suffix}.png`,"1280,800","ink"]]){
        await fixture.screenshot(join(dir, name), size, `?visual=1&theme=${theme}`);
      }
    }
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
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
