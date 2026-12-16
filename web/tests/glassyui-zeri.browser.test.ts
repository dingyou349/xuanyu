import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Zeri workbench in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-zeri-vite-",
      entry: "tests/fixtures/glassyui-zeri-browser.jsx",
      route: "/__zeri_glass",
      doneRoute: "/__zeri_glass_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.XUANYU_ZERI_QA_DIR) {
      const dir=realpathSync(process.env.XUANYU_ZERI_QA_DIR);
      await fixture.screenshot(join(dir, "zeri-desktop-paper-final-20261105.png"), "1000,800", `?visual=${"paper"}`);
      await fixture.screenshot(join(dir, "zeri-mobile-ink-final-20261105.png"), "390,844", `?visual=${"ink"}`);
    }
  }, 300000);
  afterAll(async () => {
    await fixture?.close();
  });
  it("themes the actual workbench and preserves selected and disabled controls", () => {
    for (const sample of [desktop,mobile]) for (const panel of [sample.ink,sample.paper]) {
      expect(panel.boardBg).toBe(panel.bgToken); expect(panel.boardText).toBe(panel.textToken);
      expect(panel.cardMaterial).toBe("card"); expect(panel.cardBg).toBe(panel.cardToken); expect(panel.cardAlpha).toBe(255);
      expect(panel.cardBackdrop).toBe("none"); expect(panel.cardShadow).not.toBe("none");
      expect(panel.tabSelected).toBe("true"); expect(panel.tabFocus).toBe(true); expect(parseFloat(panel.tabOutline)).toBeGreaterThan(0);
      expect(panel.indicator).not.toBeNull(); expect(panel.indicator.alpha).toBeGreaterThan(0);
      expect(Math.abs(panel.indicator.left-panel.tabRect.left)).toBeLessThanOrEqual(1); expect(Math.abs(panel.indicator.top-panel.tabRect.top)).toBeLessThanOrEqual(1);
      expect(Math.abs(panel.indicator.width-panel.tabRect.width)).toBeLessThanOrEqual(1); expect(Math.abs(panel.indicator.height-panel.tabRect.height)).toBeLessThanOrEqual(1);
      expect(panel.selectText).toBe(panel.textToken); expect(panel.exposesConditionJson).toBe(false); expect(panel.disabled).toBe(true); expect(panel.numeric).toBe("number:0");
      expect(panel.switchText).toBe(true); expect(panel.switchSelected).toBe("true"); expect(panel.horizontalOverflow).toBe(false);
      expect(panel.conditionInput.top).toBeGreaterThanOrEqual(panel.conditionField.top);
      expect(panel.conditionInput.top+panel.conditionInput.height).toBeLessThanOrEqual(panel.conditionField.top+panel.conditionField.height);
      if(sample.width<=680) {
        expect(panel.tabHeight).toBeGreaterThanOrEqual(44);
        expect(panel.conditionHeight).toBeGreaterThanOrEqual(44); expect(panel.conditionFont).toBe("16px");
      }
    }
    expect(desktop.ink.boardText).not.toBe(desktop.paper.boardText); expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0);
  });
  it("keeps an opaque usable fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for(const panel of [forced.ink,forced.paper]){
      expect(panel.cardAlpha).toBe(255); expect(panel.tabSelected).toBe("true");
      expect(panel.disabled).toBe(true); expect(panel.numeric).toBe("number:0"); expect(panel.switchText).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
