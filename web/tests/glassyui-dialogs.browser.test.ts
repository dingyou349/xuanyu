import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop:Record<string,any>, mobile:Record<string,any>, forced:Record<string,any>;
// DESIGN.md assigns opaque, theme-colored surfaces to dialog content. The
// dedicated poster illustration is painted inside its positioning wrapper.

describe.skipIf(!browser)("Help and AI dialog surfaces in Chromium",()=>{
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-dialogs-vite-",
      entry: "tests/fixtures/glassyui-dialogs-browser.jsx",
      route: "/__dialogs",
      doneRoute: "/__dialogs_done",
    });
    desktop=await fixture.capture(["--window-size=1000,800"]);mobile=await fixture.capture(["--window-size=390,844"]);forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });
  const dialogs = ["help", "sheet", "config", "poster"] as const;
  it("keeps dialog content opaque, positioned and keyboard-accessible in both themes",()=>{
    expect(desktop.width).toBeGreaterThanOrEqual(768);
    expect(mobile.width).toBeLessThan(768);

    for (const [viewport, sample] of [["desktop", desktop], ["mobile", mobile]] as const) {
      for (const themeName of ["ink", "paper"]) {
        const theme = sample[themeName];
        expect(theme.sideVisible, `${viewport} ${themeName}: uncovered navigation`).toBe(true);
        for (const name of dialogs) {
          const modal = theme[name];
          const context = `${viewport} ${themeName} ${name}`;
          expect(modal, context).toMatchObject({
            role: "dialog",
            opaque: true,
            backdrop: "none",
            pseudoBackdrop: "none",
            engine: null,
            focus: true,
            locked: true,
            sideCovered: true,
            closed: true,
            returnFocus: true,
          });
          expect(modal.name, context).toBeTruthy();
          expect(modal.textColor, context).not.toBe(modal.background);
          expect(modal.shadow, context).not.toBe("none");
          expect(modal.left, context).toBeGreaterThanOrEqual(-1);
          expect(modal.right, context).toBeLessThanOrEqual(sample.width + 1);
          expect(modal.top, context).toBeGreaterThanOrEqual(-1);
          expect(modal.bottom, context).toBeLessThanOrEqual(sample.height + 1);
        }
        expect(theme.sheet, viewport).toMatchObject({ scroll: "auto", unlocked: true });
        expect(theme.config, viewport).toMatchObject({ scroll: "auto", outerLocked: true, draft: true });
        expect(theme.poster, viewport).toMatchObject({ scroll: "auto", art: true });
      }
      for (const name of dialogs) {
        expect(sample.ink[name].background, `${viewport} ${name} theme fill`).not.toBe(sample.paper[name].background);
      }
      expect(sample.remaining).toBe(0);
    }
  });
  it("keeps an opaque accessible fallback in forced colors",()=>{
    expect(forced.forced).toBe(true);
    for (const themeName of ["ink", "paper"]) {
      for (const name of dialogs) {
        const modal = forced[themeName][name];
        expect(modal, `${themeName} ${name}`).toMatchObject({
          opaque: true, shadow: "none", backdrop: "none", pseudoBackdrop: "none", engine: null,
        });
        expect(modal.textColor).not.toBe(modal.background);
      }
    }
    expect(forced.remaining).toBe(0);
  });
});
