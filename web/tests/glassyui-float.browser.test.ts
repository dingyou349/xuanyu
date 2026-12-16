import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Glassy UI floats and tracks in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-float-vite-",
      entry: "tests/fixtures/glassyui-float-browser.jsx",
      route: "/__glassy_float",
      doneRoute: "/__glassy_float_done",
      maxBuffer: 2_000_000
    });
    desktop = await fixture.capture(["--window-size=1000,800"]);
    mobile = await fixture.capture(["--window-size=390,844"]);
    forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps tracks opaque and keyboard selection usable in both themes", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const track of [theme.segmented, theme.tabs]) {
        expect(track.opaque).toBe(true);
        expect(track.engine).toBeNull();
        expect(track.backdrop).toBe("none");
        expect(track.ownBackdrop).toBe("none");
      }
      expect(theme.segmented.shadow).not.toBe("none");
      expect(theme.tabs.borderWidth).toBe("1px");
      expect(theme.tabSelection.activeColor).not.toBe(theme.tabSelection.inactiveColor);
      expect(theme.tabSelection.indicatorVisible).toBe(true);
      expect(theme.tabSelection.indicatorUnderActive).toBe(true);
      expect(theme.tabSelection.indicatorBackground).not.toBe(theme.tabs.background);
      expect(theme.segmentSelected).toContain("乙");
    }
  });

  it("prioritizes open dialogs and menus, while keeping viewport-fixed content fixed", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const float of [theme.modal, theme.sheet, theme.drawer, theme.menu, theme.popover]) {
        expect(float, JSON.stringify(theme)).not.toBeNull();
        expect(float.opaque).toBe(true);
        expect(float.engine).toBeNull();
        expect(float.backdrop).toBe("none");
        expect(float.ownBackdrop).toBe("none");
        expect(float.shadow).not.toBe("none");
        expect(float.left).toBeGreaterThanOrEqual(-1);
        expect(float.right).toBeLessThanOrEqual(sample.width + 1);
      }
      expect(theme.probe).toEqual({left:23,top:17});
      expect(theme.closed).toBe(true);
    }
  });

  it("preserves typed zero, search and nested portal behavior", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.initial).toBe("0:0");
      expect(theme.nested).toBe(true);
      expect(theme.selectedZero).toContain("零");
      expect(theme.afterSelect).toBe("1:0");
      expect(theme.afterSearch).toBe("1:2");
      for (const float of [theme.selectFloat, theme.comboFloat]) {
        expect(float.opaque).toBe(true);
        expect(float.engine).toBeNull();
        expect(float.ownBackdrop).toBe("none");
      }
    }
  });

  it("keeps the About dialog readable and usable in each theme and viewport", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      const about = theme.about;
      expect(about.opaque).toBe(true);
      expect(about.engine).toBeNull();
      expect(about.shadow).not.toBe("none");
      expect(about.ownBackdrop).toBe("none");
      expect(about.titleColor).toBe(about.textToken);
      expect(about.introColor).toBe(about.secondaryToken);
      expect(about.scrollOverflow).toBe("auto");
      expect(about.horizontalOverflow).toBe(false);
      expect(about.focusInside).toBe(true);
      expect(about.closed).toBe(true);
      expect(about.focusRestored).toBe(true);
    }
    for (const theme of [forced.ink, forced.paper]) {
      expect(theme.about.opaque).toBe(true);
      expect(theme.about.engine).toBeNull();
      expect(theme.about.backdrop).toBe("none");
    }
  });

  it("keeps surfaces opaque and free of blur in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) {
      for (const float of [theme.segmented, theme.tabs, theme.modal, theme.sheet, theme.drawer, theme.menu, theme.popover, theme.selectFloat, theme.comboFloat]) {
        expect(float.opaque).toBe(true);
        expect(float.engine).toBeNull();
        expect(float.backdrop).toBe("none");
        expect(float.ownBackdrop).toBe("none");
      }
    }
  });
});
