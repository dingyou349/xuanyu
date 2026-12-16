import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle, contrast } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, narrow: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Astro settings drawer in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-astro-settings-vite-",
      entry: "tests/fixtures/glassyui-astro-settings-browser.jsx",
      route: "/__astro_settings_glass",
      doneRoute: "/__astro_settings_done",
    });
    desktop=await fixture.capture(["--window-size=1280,800"]);mobile=await fixture.capture(["--window-size=390,844"]);
    narrow=await fixture.capture(["--window-size=320,720"]);forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
    if (process.env.XUANYU_ASTRO_SETTINGS_QA_DIR) {
      const dir=realpathSync(process.env.XUANYU_ASTRO_SETTINGS_QA_DIR);
      for (const [name,size,theme] of [["astro-settings-mobile-paper-v3-20261105.png","390,844","paper"],["astro-settings-mobile-ink-v3-20261105.png","320,720","ink"]]) {
        await fixture.screenshot(join(dir, name), size, `?visual=1&theme=${theme}`);
      }
    }
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps the drawer, time-step popup and keyboard focus usable in both themes", () => {
    for (const sample of [desktop,mobile,narrow]) for (const theme of [sample.ink,sample.paper]) {
      expect(theme.focusInside).toBe(true);expect(theme.scroll).toBe("auto");
      expect(theme.starOverflow).toEqual(["visible", "visible", "visible"]);
      expect(theme.pane).toBe(true);
      expect(theme.material).not.toBe("rgba(0, 0, 0, 0)");expect(theme.backdrop).toBe("none");
      expect(theme.dateName).toBe("出生日期与时间");
      expect(theme.stepNames).toEqual(["后退一个时间步长","前进一个时间步长"]);
      expect(theme.selectName).toBe("时间步长"); expect(theme.editName).toBe("选择地点");
      expect(theme.timeEditorClosed).toBe(true);expect(theme.locationClosed).toBe(true);
      expect(theme.location.zoneName).toBe("地点时区");
      expect(theme.location.labels).toEqual(["手输经度", "手输纬度"]);
      expect(theme.popupAccessible).toBe(true);expect(theme.popup).not.toBeNull();
      expect(theme.popup.left).toBeGreaterThanOrEqual(-1);expect(theme.popup.right).toBeLessThanOrEqual(sample.width+1);
      expect(theme.popup.top).toBeGreaterThanOrEqual(-1);expect(theme.popup.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(theme.selected).toBe("一小时");expect(theme.drawerAfterSelect).toBe(true);expect(theme.popupClosed).toBe(true);
      expect(theme.drawerAfterEscape).toBe(true);expect(theme.selectFocus).toBe(true);expect(theme.closed).toBe(true);expect(theme.focusRestored).toBe(true);
    }
  });

  it("offers unclipped 44px mobile targets and legible editable fields", () => {
    for (const sample of [mobile,narrow,forced]) for (const theme of [sample.ink,sample.paper]) {
      const controls = {stepBack:theme.stepBack,stepForward:theme.stepForward,step:theme.select,now:theme.now,confirm:theme.confirm,
        place:theme.edit,savePlace:theme.location.save,house:theme.house,toggle:theme.toggle,filter:theme.filter,accordion:theme.accordion,
        star:theme.star,preset:theme.preset,apply:theme.apply,done:theme.done};
      for (const [name, control] of Object.entries(controls)) {
        expect(control.width, name).toBeGreaterThanOrEqual(44);expect(control.height, name).toBeGreaterThanOrEqual(44);
        expect(control.left).toBeGreaterThanOrEqual(-1);expect(control.right).toBeLessThanOrEqual(sample.width+1);
      }
      for (const input of [theme.date,theme.dateEditor.year,...theme.location.inputs]) expect(input.height).toBeGreaterThanOrEqual(44);
      expect(parseFloat(theme.dateEditor.yearFont)).toBeGreaterThanOrEqual(16);
      for (const size of theme.location.fontSizes) expect(parseFloat(size)).toBeGreaterThanOrEqual(16);
      if (sample.width <= 360) {
        expect(Math.abs(theme.now.top-theme.confirm.top)).toBeLessThan(1);
        if (theme.now.top > theme.stepBack.top + 1) expect(Math.abs(theme.now.width-theme.confirm.width)).toBeLessThan(1);
        else expect(theme.now.left).toBeGreaterThanOrEqual(theme.stepForward.right);
      }
      if (!sample.forced) {
        expect(contrast(theme.confirmColor.color,theme.confirmColor.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(theme.applyColor.color,theme.applyColor.background)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink,forced.paper]) {
      expect(theme.pane).toBe(true);expect(theme.backdrop).toBe("none");
      expect(theme.material).not.toBe("rgba(0, 0, 0, 0)");
    }
  });

  it("uses the same visible background behind the time controls and the collapsible settings", () => {
    for (const sample of [desktop, mobile, narrow]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.accordionBackgrounds).toHaveLength(8);
      expect(new Set(theme.accordionBackgrounds)).toEqual(new Set([theme.timePlaceBackground]));
    }
  });
});
