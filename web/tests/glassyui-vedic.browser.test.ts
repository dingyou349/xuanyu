import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Vedic dialogs in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-vedic-vite-",
      entry: "tests/fixtures/glassyui-vedic-browser.jsx",
      route: "/__vedic_glass",
      doneRoute: "/__vedic_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("themes the current Vedic settings and location dialogs and keeps actions working", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect.soft(theme.quickBarHidden).toBe(true);
      expect.soft(theme.switched).toBe(true);
      const panels = sample === mobile ? [theme.settings, theme.geo] : [theme.geo];
      for (const panel of panels) {
        expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true);
        expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.lens).toBe("none"); expect.soft(panel.text).toBe(panel.textToken); expect.soft(panel.title).toBe(panel.textToken);
        expect.soft(panel.focus).toBe(true); expect.soft(panel.locked).toBe(true); expect.soft(panel.scroll).toBe("auto"); expect.soft(panel.horizontalOverflow).toBe(false);
        expect.soft(panel.left).toBeGreaterThanOrEqual(-1); expect.soft(panel.right).toBeLessThanOrEqual(sample.width+1);
        expect.soft(panel.top).toBeGreaterThanOrEqual(-1); expect.soft(panel.bottom).toBeLessThanOrEqual(sample.height+1);
        expect.soft(panel.closed).toBe(true); expect.soft(panel.focusRestored).toBe(true);
      }
      expect.soft(theme.geo.labelCount).toBe(3); expect.soft(theme.geo.manualApplied).toBe(true); expect.soft(theme.geo.staged).toBe(true);
      expect.soft(theme.geo.saved).toEqual({cityName:"北京", longitude:116.4074, latitude:39.9042, zone:"+08:00"}); expect.soft(theme.geo.unlocked).toBe(true);
    }
    expect.soft(desktop.ink.geo.text).not.toBe(desktop.paper.geo.text);
    expect.soft(desktop.ink.geo.host).not.toBe(desktop.paper.geo.host);
    expect.soft(mobile.ink.settings.host).not.toBe(mobile.paper.settings.host);
    for (const sample of [desktop, mobile]) expect.soft(sample.remaining).toBe(0);
  });
  it("uses opaque surfaces and releases filters in forced colors", () => {
    expect.soft(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.settings, theme.geo]) {
      expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true); expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.closed).toBe(true);
    }
    expect.soft(forced.remaining).toBe(0);
  });
});
