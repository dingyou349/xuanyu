import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle, contrast as baseContrast } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;
const contrast = (c: string, b: string) => baseContrast(c, b, { allowTranslucent: true });
function actionContrast(action: {color: string; background: string; image: string}): number {
  const stops = action.image.match(/rgba?\([^)]*\)/g) ?? [];
  if (stops.length) return Math.min(...stops.map(stop => contrast(action.color, stop)));
  return contrast(action.color, action.background);
}

describe.skipIf(!browser)("Direction floating surfaces in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-direction-vite-",
      entry: "tests/fixtures/glassyui-direction-browser.jsx",
      route: "/__direction_glass",
      doneRoute: "/__direction_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.XUANYU_DIRECTION_MOBILE_QA_DIR) {
      const dir = realpathSync(process.env.XUANYU_DIRECTION_MOBILE_QA_DIR);
      for (const [name, visual, theme] of [["direction-drawer-paper-20261105.png", "drawer", "paper"], ["direction-extension-ink-20261105.png", "extension", "ink"]]) {
        await fixture.screenshot(join(dir, name), "390,844", `?visual=${visual}&theme=${theme}`);
      }
    }
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps anchored arrows, controls and an opaque mobile drawer in both themes", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const panel of [theme.extension, theme.column, theme.drawer]) {
        expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true);
        expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.afterBackdrop).toBe("none"); expect.soft(panel.closed).toBe(true);
        expect.soft(panel.left).toBeGreaterThanOrEqual(-1); expect.soft(panel.right).toBeLessThanOrEqual(sample.width + 1);
        expect.soft(panel.top).toBeGreaterThanOrEqual(-1); expect.soft(panel.bottom).toBeLessThanOrEqual(sample.height + 1);
      }
      expect.soft(theme.extension.checked).toBe(true); expect.soft(theme.column.toggled).toBe(true);
      expect.soft(theme.extension.focus).toBe(true); expect.soft(theme.column.focus).toBe(true); expect.soft(theme.drawer.scroll).toBe("auto");
      expect.soft(theme.drawer.focusInside).toBe(true); expect.soft(theme.drawer.locked).toBe(true); expect.soft(theme.drawer.namedControls).toBe(true);
      expect.soft(theme.drawer.focusRestored).toBe(true); expect.soft(theme.drawer.unlocked).toBe(true); expect.soft(theme.drawer.backdropClosed).toBe(true);
      expect.soft(actionContrast(theme.drawer.action), JSON.stringify(theme.drawer.action)).toBeGreaterThanOrEqual(4.5);
      if (sample.width < 768) {
        expect.soft(actionContrast(theme.extension.action), JSON.stringify(theme.extension.action)).toBeGreaterThanOrEqual(4.5);
        expect.soft(theme.drawer.extensionFocus).toBe(true); expect.soft(theme.drawer.extensionClosed).toBe(true); expect.soft(theme.drawer.extensionReturn).toBe(true);
        expect.soft(theme.drawer.columnFocus).toBe(true); expect.soft(theme.drawer.columnClosed).toBe(true); expect.soft(theme.drawer.columnReturn).toBe(true);
      }
      if (sample.width >= 768) {
        expect.soft(theme.extension.beforeWidth).toBe("10px"); expect.soft(theme.column.beforeWidth).toBe("10px");
        expect.soft(theme.extension.beforeTransform).not.toBe("none"); expect.soft(theme.column.beforeTransform).not.toBe("none");
      }
      for (const panel of [theme.filter, theme.date]) {
        expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true);
        expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.beforeBackdrop).toBe("none"); expect.soft(panel.closed).toBe(true);
        expect.soft(panel.left).toBeGreaterThanOrEqual(-1); expect.soft(panel.right).toBeLessThanOrEqual(sample.width + 1);
        expect.soft(panel.top).toBeGreaterThanOrEqual(-1); expect.soft(panel.bottom).toBeLessThanOrEqual(sample.height + 1);
      }
      expect.soft(theme.filter.focus).toBe(true); expect.soft(theme.filter.committed).toBe("Sun");
      expect.soft(theme.date.focus).toBe(true); expect.soft(theme.date.committed).toBe("2035");
      expect.soft(sample.remaining).toBe(0);
    }
    for (const sample of [desktop, mobile]) for (const name of ["extension", "column", "drawer", "filter", "date"]) {
      expect.soft(sample.ink[name].host, name).not.toBe(sample.paper[name].host);
    }
  });
  it("uses opaque surfaces and releases filters in forced colors", () => {
    expect.soft(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.extension, theme.column, theme.drawer, theme.filter, theme.date]) {
      expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true); expect.soft(panel.ownBackdrop).toBe("none");
    }
    expect.soft(forced.remaining).toBe(0);
  });
});
