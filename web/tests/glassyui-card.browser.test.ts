import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop: Record<string, any>, forced: Record<string, any>;

describe.skipIf(!browser)("Glassy UI card integration in Chromium", () => {
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-card-vite-",
      entry: "tests/fixtures/glassyui-card-browser.jsx",
      route: "/__glassy_card",
      doneRoute: "/__glassy_card_done",
      timeoutMs: 60000,
      maxBuffer: 2_000_000
    });
    desktop = await fixture.capture(["--window-size=1000,800"]);
    forced = await fixture.capture(["--window-size=1000,800", "--force-high-contrast"]);
  }, 120000);
  afterAll(async () => {
    await fixture?.close();
  });

  it("keeps themed cards opaque with a solid edge and fixed descendants", () => {
    for (const card of [desktop.ink, desktop.paper]) {
      expect(card.engine).toBeNull();
      expect(card.opaque).toBe(true);
      expect(card.backdrop).toBe("none");
      expect(card.pseudoBackdrop).toBe("none");
      expect(card.shadow).not.toBe("none");
      expect([card.fixedLeft, card.fixedTop]).toEqual([23, 17]);
    }
    expect(desktop.ink.background).not.toBe(desktop.paper.background);
  });

  it("keeps scrolled and forced-color cards opaque without blur", () => {
    for (const card of [desktop.scrolled.first, desktop.scrolled.second, forced.ink, forced.paper, forced.scrolled.second]) {
      expect(card.engine).toBeNull();
      expect(card.opaque).toBe(true);
      expect(card.backdrop).toBe("none");
      expect(card.pseudoBackdrop).toBe("none");
    }
    expect(forced.forced).toBe(true);
  });

  it("keeps technique card surfaces solid and their selected tiles distinct", () => {
    for (const [tiles, cards] of [[desktop.inkTiles, desktop.inkTileCards], [desktop.paperTiles, desktop.paperTileCards]]) {
      for (const card of cards) {
        expect(card.opaque).toBe(true);
        expect(card.backdrop).toBe("none");
        expect(card.shadow).not.toBe("none");
      }
      expect(tiles[1].background).toBe(tiles[0].background);
      expect(cards[1].border).not.toBe(cards[0].border);
    }
  });

  it("does not replace an existing sticky positioning contract", () => {
    expect(desktop.sticky.position).toBe("sticky");
  });

  it("preserves positioning and disabled state when classes or controls change", () => {
    expect(desktop.dynamicSticky.position).toBe("sticky");
    expect(desktop.dynamicExcluded.position).toBe("sticky");
    expect(desktop.dynamicRestored.position).toBe("sticky");
    expect(desktop.buttonDisabled.disabled).toBe(true);
    expect(Number(desktop.buttonDisabled.opacity)).toBeLessThan(1);
    expect(desktop.buttonRestored.disabled).toBe(false);
  });

  it("keeps workbench buttons focusable and operable", () => {
    expect(desktop.focusedButton.focused).toBe(true);
    expect(desktop.focusedButton.shadow).not.toBe("none");
    expect(desktop.focusedButton.clicked).toBe("11");
    expect(forced.focusedButton.focused).toBe(true);
    expect(forced.focusedButton.outline).not.toBe("0px");
  });

  it("keeps the time editor opaque and preserves Escape", () => {
    expect(desktop.timeEditor.opaque).toBe(true);
    expect(desktop.timeEditor.backdrop).toBe("none");
    expect(desktop.timeEditor.shadow).not.toBe("none");
    expect(desktop.timeEditorClosed).toBe(true);
    expect(forced.timeEditor.opaque).toBe(true);
    expect(forced.timeEditor.backdrop).toBe("none");
  });
});
