import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Qi Men drawer dialogs in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-qimen-drawer-vite-",
      entry: "tests/fixtures/glassyui-qimen-drawer-browser.jsx",
      route: "/__qimen-drawer_glass",
      doneRoute: "/__qimen-drawer_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("themes the drawer and keeps its select and nested dialog above it", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const panel of [theme.drawer, theme.nested]) {
        expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
        expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.text).toBe(panel.textToken);
        expect(panel.focus).toBe(true); expect(panel.locked).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.horizontalOverflow).toBe(false);
        expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
        expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(panel.closed).toBe(true); expect(panel.focusRestored).toBe(true);
      }
      expect(theme.drawer.innerBackground).toBe("rgba(0, 0, 0, 0)"); expect(theme.drawer.selectOnTop).toBe(true);
      expect(theme.drawer.selectAccessible).toBe(true); expect(theme.drawer.selectClosed).toBe(true); expect(theme.drawer.unlocked).toBe(true); expect(theme.drawer.recalculated).toBe(0);
      expect(theme.nested.onTop).toBe(true); expect(theme.nested.accessible).toBe(true); expect(theme.nested.parentOpen).toBe(true); expect(theme.nested.parentLocked).toBe(true);
    }
    expect(desktop.ink.drawer.text).not.toBe(desktop.paper.drawer.text);
    for (const theme of [mobile.ink, mobile.paper]) {
      expect(theme.drawer.dockHidden).toBe(true);
      expect(theme.drawer.dockRestored).toBe(true);
    }
    for (const sample of [desktop, mobile]) expect(sample.remaining).toBe(0);
  });
  it("falls back to opaque surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.drawer, theme.nested]) {
      expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.closed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
