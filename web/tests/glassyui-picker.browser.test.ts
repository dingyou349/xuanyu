import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Glassy UI date and city pickers in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-picker-vite-",
      entry: "tests/fixtures/glassyui-picker-browser.jsx",
      route: "/__glassy_picker",
      doneRoute: "/__glassy_picker_done",
      maxBuffer: 2_000_000
    });
    desktop = await fixture.capture(["--window-size=1000,800"]);
    mobile = await fixture.capture(["--window-size=390,844"]);
    forced = await fixture.capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("themes both pickers and preserves selection and dialog behavior", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const picker of [theme.date, theme.city]) {
        expect(picker.opaque).toBe(true);
        expect(picker.engine).toBeNull();
        expect(picker.shadow).not.toBe("none");
        expect(picker.backdrop).toBe("none");
        expect(picker.ownBackdrop).toBe("none");
        expect(picker.textColor).toBe(picker.textToken);
        expect(picker.selectedColor).toBe(picker.textToken);
        expect(picker.scrollOverflow).toBe("auto");
        expect(picker.horizontalOverflow).toBe(false);
        expect(picker.focusInside).toBe(true);
        expect(picker.left).toBeGreaterThanOrEqual(-1);
        expect(picker.right).toBeLessThanOrEqual(sample.width + 1);
        expect(picker.closed).toBe(true);
        expect(picker.focusRestored).toBe(true);
      }
      expect(theme.date.lunarVisible).toBe(true);
      expect(theme.date.keyboard).toBe(true);
      expect(theme.city.keyboard).toBe(true);
      expect(theme.city.defaultCity).toBe(true);
      expect(theme.city.nestedSelect).toBe(true);
      expect(theme.city.nestedEscape).toBe(true);
      expect(theme.location.opaque).toBe(true);
      expect(theme.location.engine).toBeNull();
      expect(theme.location.shadow).not.toBe("none");
      expect(theme.location.backdrop).toBe("none");
      expect(theme.location.ownBackdrop).toBe("none");
      expect(theme.location.scrollOverflow).toBe("auto");
      expect(theme.location.horizontalOverflow).toBe(false);
      expect(theme.location.cityRowShadow).toBe("none");
      expect(theme.location.staged).toBe(true);
      expect(theme.location.zoneChoice).toBe(true);
      expect(theme.location.dragged).toBe(true);
      expect(theme.location.positionStableOnScroll).toBe(true);
      expect(theme.location.scrollReachable).toBe(true);
      expect(theme.location.confirmed).toBe(true);
      expect(theme.location.closed).toBe(true);
    }
    expect(desktop.ink.date.textColor).not.toBe(desktop.paper.date.textColor);
    expect(desktop.ink.city.textColor).not.toBe(desktop.paper.city.textColor);
  });

  it("uses opaque, unblurred surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const picker of [theme.date, theme.city, theme.location]) {
      expect(picker.opaque).toBe(true);
      expect(picker.engine).toBeNull();
      expect(picker.backdrop).toBe("none");
      expect(picker.ownBackdrop).toBe("none");
    }
  });
});
