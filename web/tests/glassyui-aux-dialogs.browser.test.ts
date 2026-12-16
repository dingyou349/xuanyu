import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;
// DESIGN.md keeps dialog content opaque and theme-colored without a lens.

describe.skipIf(!browser)("Auxiliary dialogs in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-aux-dialog-vite-",
      entry: "tests/fixtures/glassyui-aux-dialogs-browser.jsx",
      route: "/__aux_dialog_glass",
      doneRoute: "/__aux_dialog_done",
    });
    desktop = await fixture.capture(["--window-size=1000,800"]); mobile = await fixture.capture(["--window-size=390,844"]); forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });
  it("keeps both dialogs themed, on top and keyboard-operable", () => {
    for (const sample of [desktop,mobile]) for (const theme of [sample.ink,sample.paper]) {
      for (const dialog of [theme.school,theme.event]) {
        expect(dialog.engine).toBeNull(); expect(dialog.role).toBe("dialog"); expect(dialog.opaque).toBe(true);
        expect(dialog.ownBackdrop).toBe("none"); expect(dialog.pseudoBackdrop).toBe("none"); expect(dialog.focus).toBe(true); expect(dialog.locked).toBe(true); expect(dialog.onTop).toBe(true);
        expect(dialog.left).toBeGreaterThanOrEqual(-1); expect(dialog.right).toBeLessThanOrEqual(sample.width+1);
        expect(dialog.top).toBeGreaterThanOrEqual(-1); expect(dialog.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(dialog.closed).toBe(true); expect(dialog.focusRestored).toBe(true);
      }
      expect(theme.school.noApply).toBe(true); expect(theme.school.applied).toBe(true); expect(theme.school.confirmClosed).toBe(true); expect(theme.school.confirmFocusRestored).toBe(true);
      expect(theme.event.field).toBe(true); expect(theme.event.unlocked).toBe(true);
    }
    for (const sample of [desktop,mobile]) for (const name of ["school","event"]) expect(sample.ink[name].host).not.toBe(sample.paper[name].host);
    expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0);
  });
  it("keeps an opaque fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink,forced.paper]) for (const dialog of [theme.school,theme.event]) {
      expect(dialog.engine).toBeNull(); expect(dialog.opaque).toBe(true); expect(dialog.ownBackdrop).toBe("none");
      expect(dialog.pseudoBackdrop).toBe("none"); expect(dialog.closed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
