import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;
// This fixture exercises the optional cloud-save login path without sending a request.

describe.skipIf(!browser)("Glassy UI form dialogs in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-form-vite-",
      entry: "tests/fixtures/glassyui-form-browser.jsx",
      route: "/__glassy_form",
      doneRoute: "/__glassy_form_done",
      maxBuffer: 2_000_000
    });
    desktop = await fixture.capture(["--window-size=1000,800"]);
    mobile = await fixture.capture(["--window-size=390,844"]);
    forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("themes and contains focus in login and save dialogs", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const form of [theme.auth, theme.save]) {
        expect(form.opaque).toBe(true);
        expect(form.engine).toBeNull();
        expect(form.shadow).not.toBe("none");
        expect(form.backdrop).toBe("none");
        expect(form.ownBackdrop).toBe("none");
        expect(form.textColor).toBe(form.textToken);
        expect(form.scrollOverflow).toBe("auto");
        expect(form.horizontalOverflow).toBe(false);
        expect(form.focusInside).toBe(true);
        expect(form.left).toBeGreaterThanOrEqual(-1);
        expect(form.right).toBeLessThanOrEqual(sample.width + 1);
        expect(form.closed).toBe(true);
        expect(form.focusRestored).toBe(true);
      }
      expect(theme.auth.primaryColor).toBe(theme.auth.primaryToken);
      expect(theme.auth.primaryBackground).toBe(theme.auth.primaryBackgroundToken);
      expect(theme.auth.register).toBe(true);
      expect(theme.save.hasControls).toBe(true);
      expect(theme.save.nestedOpened).toBe(true);
      expect(theme.save.nestedNotice).toBe(true);
      expect(theme.save.nestedClosed).toBe(true);
      expect(theme.save.remainsOpen).toBe(true);
      expect(theme.save.nestedFocusRestored).toBe(true);
      expect(theme.save.bodyStillLocked).toBe(true);
    }
    expect(desktop.ink.auth.textColor).not.toBe(desktop.paper.auth.textColor);
  });

  it("preserves profile drafts and nested picker focus", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.profile.opaque).toBe(true);
      expect(theme.profile.engine).toBeNull();
      expect(theme.profile.shadow).not.toBe("none");
      expect(theme.profile.backdrop).toBe("none");
      expect(theme.profile.ownBackdrop).toBe("none");
      expect(theme.profile.focusInside).toBe(true);
      expect(theme.profile.dateNative).toBe(true);
      expect(theme.profile.dateFocusable).toBe(true);
      expect(theme.profile.dateOpened).toBe(true);
      expect(theme.profile.dateClosed).toBe(true);
      expect(theme.profile.stillOpen).toBe(true);
      expect(theme.profile.draftPreserved).toBe(true);
      expect(theme.profile.nestedFocusRestored).toBe(true);
      expect(theme.profile.cityNative).toBe(true);
      expect(theme.profile.cityFocusable).toBe(true);
      expect(theme.profile.cityOpened).toBe(true);
      expect(theme.profile.cityClosed).toBe(true);
      expect(theme.profile.cityFocusRestored).toBe(true);
      expect(theme.profile.bodyStillLocked).toBe(true);
      expect(theme.profile.closed).toBe(true);
      expect(theme.profile.focusRestored).toBe(true);
    }
  });

  it("keeps quick profile selection and focus usable", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.quick.opaque).toBe(true);
      expect(theme.quick.engine).toBeNull();
      expect(theme.quick.shadow).not.toBe("none");
      expect(theme.quick.backdrop).toBe("none");
      expect(theme.quick.ownBackdrop).toBe("none");
      expect(theme.quick.focusInside).toBe(true);
      expect(theme.quick.bodyLocked).toBe(true);
      expect(theme.quick.presentation).toBe(sample.width <= 680 ? "drawer" : "dialog");
      if (sample.width <= 680) expect(theme.quick.closeHeight).toBeGreaterThanOrEqual(44);
      expect(theme.quick.categoryState).toBe(true);
      expect(theme.quick.filtered).toBe(true);
      expect(theme.quick.nativeChoice).toBe(true);
      expect(theme.quick.selected).toBe(true);
      expect(theme.quick.closedAfterSelect).toBe(true);
      expect(theme.quick.focusAfterSelect).toBe(true);
      expect(theme.quick.bodyUnlocked).toBe(true);
      expect(theme.quick.createOpened).toBe(true);
      expect(theme.quick.createClosed).toBe(true);
      expect(theme.quick.escapeClosed).toBe(true);
      expect(theme.quick.focusRestored).toBe(true);
    }
  });

  it("keeps relative selection a draft until recalculation", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.relative.opaque).toBe(true);
      expect(theme.relative.engine).toBeNull();
      expect(theme.relative.shadow).not.toBe("none");
      expect(theme.relative.backdrop).toBe("none");
      expect(theme.relative.ownBackdrop).toBe("none");
      expect(theme.relative.focusInside).toBe(true);
      expect(theme.relative.bodyLocked).toBe(true);
      expect(theme.relative.radioWidth).toBeGreaterThanOrEqual(14);
      expect(theme.relative.radioWidth).toBeLessThanOrEqual(24);
      expect(theme.relative.radioHeight).toBeGreaterThanOrEqual(14);
      expect(theme.relative.radioHeight).toBeLessThanOrEqual(48);
      expect(theme.relative.draftUpdated).toBe(true);
      expect(theme.relative.noRecalculate).toBe(true);
      expect(theme.relative.focusAfterConfirm).toBe(true);
      expect(theme.relative.bodyUnlocked).toBe(true);
      expect(theme.relative.escapeClosed).toBe(true);
      expect(theme.relative.focusRestored).toBe(true);
    }
  });

  it("uses opaque, unblurred surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) expect(theme.quick.activeCategoryBackground).not.toBe(theme.quick.inactiveCategoryBackground);
    for (const theme of [forced.ink, forced.paper]) for (const form of [theme.auth, theme.save, theme.profile, theme.quick, theme.relative]) {
      expect(form.opaque).toBe(true);
      expect(form.engine).toBeNull();
      expect(form.backdrop).toBe("none");
      expect(form.ownBackdrop).toBe("none");
    }
  });
});
