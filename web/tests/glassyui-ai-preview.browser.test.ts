import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { findChromiumHeadlessShell, startChromiumFixture, type ChromiumFixtureHandle } from "./helpers/chromiumFixture";

const browser = findChromiumHeadlessShell();
let fixture: ChromiumFixtureHandle | undefined;
let desktop:Record<string,any>,mobile:Record<string,any>,forced:Record<string,any>;
// DESIGN.md assigns opaque, clear surfaces to content cards.

describe.skipIf(!browser)("AI preview surface and readable status in Chromium",()=>{
  beforeAll(async () => {
    fixture = await startChromiumFixture(browser!, {
      cachePrefix: ".glassy-preview-vite-",
      entry: "tests/fixtures/glassyui-ai-preview-browser.jsx",
      route: "/__ai_preview",
      doneRoute: "/__ai_preview_done",
    });
    desktop=await fixture.capture(["--window-size=1440,900"]);mobile=await fixture.capture(["--window-size=390,844"]);forced=await fixture.capture(["--window-size=390,844","--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await fixture?.close();
  });
  it("keeps preview details and all connection statuses readable in both themes",()=>{
    for(const sample of [desktop,mobile])for(const theme of [sample.ink,sample.paper]){
      expect(theme.engine).toBeNull();expect(theme.opaque).toBe(true);expect(theme.backdrop).toBe("none");expect(theme.pseudoBackdrop).toBe("none");expect(theme.shadow).not.toBe("none");
      expect(theme.summaryContrast).toBeGreaterThanOrEqual(4.5);expect(theme.badgeContrast).toBeGreaterThanOrEqual(4.5);
      for(const contrast of theme.status)expect(contrast).toBeGreaterThanOrEqual(4.5);
      expect(theme.right).toBeLessThanOrEqual(sample.width+1);expect(theme.expanded).toBe(true);expect(theme.collapsed).toBe(true);expect(sample.remaining).toBe(0);
    }
    for(const sample of [desktop,mobile])expect(sample.ink.host).not.toBe(sample.paper.host);
  });
  it("keeps the compact preview visible and its system prompt expander reachable", () => {
    for (const [viewport, sample] of Object.entries({ desktop, mobile, forced })) {
      for (const [theme, { compact }] of Object.entries({ ink: sample.ink, paper: sample.paper })) {
        const label = `${viewport} ${theme} preview`;
        expect(compact.top, label).toBeGreaterThanOrEqual(0);
        expect(compact.left, label).toBeGreaterThanOrEqual(0);
        expect(compact.bottom, label).toBeLessThanOrEqual(sample.height);
        expect(compact.right, label).toBeLessThanOrEqual(sample.width);
        expect(compact.summaryReachable, label).toBe(true);
      }
    }
  });
  it("uses the accessible fallback in forced colors",()=>{
    expect(forced.forced).toBe(true);for(const theme of [forced.ink,forced.paper]){
      expect(theme.engine).toBeNull();expect(theme.opaque).toBe(true);expect(theme.backdrop).toBe("none");expect(theme.pseudoBackdrop).toBe("none");expect(theme.shadow).toBe("none");
      expect(theme.summaryContrast).toBeGreaterThanOrEqual(4.5);expect(theme.badgeContrast).toBeGreaterThanOrEqual(4.5);
      for(const contrast of theme.status)expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
    expect(forced.remaining).toBe(0);
  });
});
