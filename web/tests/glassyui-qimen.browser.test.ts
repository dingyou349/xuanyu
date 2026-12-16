import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Qi Men settings in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-qimen-vite-",
      entry: "tests/fixtures/glassyui-qimen-browser.jsx",
      route: "/__qimen_glass",
      doneRoute: "/__qimen_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps the settings and nested select usable in both themes", () => {
    for (const sample of [desktop, mobile]) for (const form of [sample.ink, sample.paper]) {
      expect(form.role).toBe("dialog"); expect(form.name).toBeTruthy(); expect(form.engine).toBeNull(); expect(form.opaque).toBe(true);
      expect(form.backdrop).toBe("none"); expect(form.pseudoBackdrop).toBe("none"); expect(form.text).toBe(form.textToken); expect(form.title).toBe(form.textToken);
      expect(form.confirmText).toBe(form.confirmToken);
      expect(form.focus).toBe(true); expect(form.bodyLocked).toBe(true); expect(form.scroll).toBe("auto"); expect(form.horizontalOverflow).toBe(false);
      expect(form.left).toBeGreaterThanOrEqual(-1); expect(form.right).toBeLessThanOrEqual(sample.width+1);
      expect(form.top).toBeGreaterThanOrEqual(-1); expect(form.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(form.optionVisible).toBe(true); expect(form.optionAccessible).toBe(true); expect(form.selected).toBe("1"); expect(form.stillOpen).toBe(true);
      expect(form.closed).toBe(true); expect(form.focusRestored).toBe(true); expect(form.bodyUnlocked).toBe(true);
      expect(form.backdropClosed).toBe(true); expect(form.confirmed).toBe(1); expect(form.confirmClosed).toBe(true);
    }
    expect(desktop.ink.text).not.toBe(desktop.paper.text);
    for (const sample of [desktop, mobile]) expect(sample.remaining).toBe(0);
  });
  it("uses an opaque, operable surface in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const form of [forced.ink, forced.paper]) {
      expect(form.role).toBe("dialog"); expect(form.name).toBeTruthy(); expect(form.engine).toBeNull(); expect(form.opaque).toBe(true);
      expect(form.backdrop).toBe("none"); expect(form.pseudoBackdrop).toBe("none");
      expect(form.optionVisible).toBe(true); expect(form.selected).toBe("1"); expect(form.confirmClosed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
