import { realpathSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Tarot detail drawer in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-tarot-drawer-vite-",
      entry: "tests/fixtures/glassyui-tarot-drawer-browser.jsx",
      route: "/__tarot_glass",
      doneRoute: "/__tarot_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.XUANYU_TAROT_QA_DIR) {
      const dir=realpathSync(process.env.XUANYU_TAROT_QA_DIR);
      await fixture.screenshot(join(dir, "tarot-glass-desktop-paper-20261105.png"), "1000,800", `?visual=${"paper"}`);
      await fixture.screenshot(join(dir, "tarot-glass-mobile-ink-20261105.png"), "390,844", `?visual=${"ink"}`);
    }
  }, 300000);
  afterAll(async () => {
    await fixture?.close();
  });
  it("keeps reading, navigation and focus usable in both themes and sizes", () => {
    for (const sample of [desktop,mobile]) for (const panel of [sample.ink,sample.paper]) {
      expect(panel.material).toBe("pane"); expect(panel.host).toBe(panel.surfaceToken); expect(panel.hostAlpha).toBe(255);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.shadow).not.toBe("none");
      expect(panel.text).toBe(panel.textToken); expect(panel.title).toBe(panel.titleToken); expect(panel.inputText).toBe(panel.textToken);
      expect(panel.focus).toBe(true); expect(panel.locked).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.scrollable).toBe(true); expect(panel.horizontalOverflow).toBe(false);
      expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
      expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(panel.navigated).toBe(true); expect(panel.closed).toBe(true); expect(panel.focusRestored).toBe(true); expect(panel.unlocked).toBe(true); expect(panel.backdropClosed).toBe(true);
    }
    expect(mobile.ink.closeSize).toBeGreaterThanOrEqual(44); expect(desktop.ink.text).not.toBe(desktop.paper.text);
    expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0);
  });
  it("keeps an opaque fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const panel of [forced.ink,forced.paper]) {expect(panel.hostAlpha).toBe(255); expect(panel.closed).toBe(true);}
    expect(forced.remaining).toBe(0);
  });
});
