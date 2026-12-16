import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;
let deckMockResolved = false;

describe.skipIf(!browser)("Qi Zheng dialogs in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-qizheng-vite-",
      entry: "tests/fixtures/glassyui-qizheng-browser.jsx",
      route: "/__qizheng_glass",
      doneRoute: "/__qizheng_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
    expect(deckMockResolved).toBe(true);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("themes quick reference, settings drawer and nested filter", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const panel of [theme.quick, theme.drawer, theme.filter]) {
        expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
        expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.text).toBe(panel.textToken);
        expect(panel.focus).toBe(true); expect(panel.locked).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.horizontalOverflow, JSON.stringify({width:sample.width,name:panel.name,scrollWidth:panel.scrollWidth,clientWidth:panel.clientWidth})).toBe(false);
        expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
        expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(panel.closed).toBe(true); expect(panel.focusRestored).toBe(true);
      }
      if (sample.width<=767) { expect(theme.quick.detailsOpen).toBe(true); expect(theme.quick.detailsClosed).toBe(true); expect(theme.quick.detailsFocusRestored).toBe(true); }
      expect(theme.quick.title).toBe(theme.quick.textToken); expect(theme.quick.body).toBe(true); expect(theme.quick.cardText).toBe(theme.quick.secondaryToken);
      expect(theme.filter.groups).toEqual(["相位容许度", "本命神煞", "流年神煞"]); expect(theme.filter.checkboxName).toBe("劫杀"); expect(theme.filter.before).toBe("true"); expect(theme.filter.after).toBe("false"); expect(theme.filter.restored).toBe("true");
      expect(theme.filter.parentLocked).toBe(true); expect(theme.filter.parentOpen).toBe(true); expect(theme.drawer.unlocked).toBe(true);
    }
    expect(desktop.ink.quick.text).not.toBe(desktop.paper.quick.text);
    for (const sample of [desktop, mobile]) expect(sample.remaining).toBe(0);
  });
  it("uses opaque, operable surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.quick, theme.drawer, theme.filter]) {
      expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.horizontalOverflow).toBe(false); expect(panel.closed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
