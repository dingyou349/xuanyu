import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(cache)
  ? readdirSync(cache).filter(name => name.startsWith("chromium_headless_shell-")).sort().reverse()
      .map(name => join(cache, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe"))
  : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"]
  .find((path): path is string => !!path && existsSync(path));
const run = promisify(execFile);
let server: ViteDevServer, origin = "", cacheDirectory = "", profile = "";
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>, reducedMotion: Record<string, any>;
let mobileReducedMotion: Record<string, any>;

async function capture(width: number, extra: string[] = []) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking",
    "--disable-renderer-backgrounding", "--no-first-run", `--user-data-dir=${profile}`,
    `--window-size=${width},900`, "--dump-dom", ...extra, `${origin}/__technique_glass`],
    {timeout:60000, maxBuffer:2_000_000});
  const value = stdout.match(/<output id="result"[^>]*>([^<]+)<\/output>/)?.[1];
  if (!value) throw Error("Technique browser fixture did not finish: " + stdout.slice(-1500));
  const parsed = JSON.parse(value.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw Error(parsed.error);
  return parsed;
}

function expectIconWithin(icon: any, input: any) {
  expect(icon.rect.width).toBeGreaterThanOrEqual(14);
  expect(icon.rect.top).toBeGreaterThanOrEqual(input.rect.top - 1);
  expect(icon.rect.bottom).toBeLessThanOrEqual(input.rect.bottom + 1);
  expect(icon.rect.left).toBeGreaterThanOrEqual(input.rect.left);
  expect(icon.rect.right).toBeLessThan(input.rect.right);
}

function sampledCards(sample: Record<string, any>) {
  return [sample.libraryInkHover, sample.libraryPaperHover, sample.wanxiang.featuredHover,
    sample.home.favoriteMotion, sample.home.recentMotion, sample.home.profileInkMotion, sample.home.profilePaperMotion,
    sample.lidian.entryHover, sample.profile.tabHover, sample.picker.tileHover, sample.picker.searchHover];
}

describe.skipIf(!browser)("technique navigation glass in Chromium", () => {
  beforeAll(async () => {
    profile = mkdtempSync(join(tmpdir(), "horosa-technique-browser-"));
    const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
    cacheDirectory = mkdtempSync(join(root, "horosa-technique-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glass-technique-navigation-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, hmr:false,watch:null},
      plugins:[{name:"technique-glass-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__technique_done", (_req, res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__technique_glass", (_req, res) => {
          pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><meta charset="utf-8"><style id="disable-motion">*,*::before,*::after {transition:none!important;animation:none!important}</style></head>
            <body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));
              globalThis.addEventListener("unhandledrejection", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));
              const out=globalThis["document"].getElementById("result"); let sent=false;
              const done=()=>{if(!sent && out.textContent){sent=true;fetch("/__technique_done")}};
              new MutationObserver(done).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glass-technique-navigation-browser.jsx").catch(e => {
              globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)});
            });</script></body></html>`);
        });
      }}]});
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glass-technique-navigation-browser.jsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw Error("No test port");
    origin = `http://127.0.0.1:${address.port}`;
    desktop = await capture(1440);
    mobile = await capture(390);
    forced = await capture(1440, ["--force-high-contrast"]);
    reducedMotion = await capture(1440, ["--force-prefers-reduced-motion"]);
    mobileReducedMotion = await capture(390, ["--force-prefers-reduced-motion"]);
  }, 180000);
  afterAll(async () => {
    await server?.close();
    if (cacheDirectory && existsSync(cacheDirectory)) {
      const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
      const actual = realpathSync(cacheDirectory);
      if (dirname(actual) !== root || !basename(actual).startsWith("horosa-technique-vite-")) throw Error("Unexpected cache path: " + actual);
      rmSync(actual, {recursive:true, force:true});
    }
    if (profile && existsSync(profile)) {
      const base = resolve(realpathSync(tmpdir())), actual = resolve(realpathSync(profile));
      if (!actual.startsWith(base + sep) || !basename(actual).startsWith("horosa-technique-browser-")) throw Error("Unexpected profile path: " + actual);
      rmSync(actual, {recursive:true, force:true});
    }
  }, 30000);

  it("animates navigation and nested overlays without moving focus or animating reduced motion",()=>{
    for (const [sample,presentation] of [[desktop,"dialog"],[mobile,"drawer"]] as const) {
      const { motion }=sample;
      expect(motion.navigation).toEqual({initialAnimations:0,duration:160,stable:true,changed:true});
      expect(motion.presentation).toBe(presentation);
      expect(Number.parseFloat(motion.popupTiming)).toBeCloseTo(.24);
      expect(Number.parseFloat(motion.menuTiming)).toBeCloseTo(.16);
      expect(motion.menuEnding).toBe(true);
      expect(motion.dialogEnding).toBe(true);
      expect(motion).toMatchObject({menuFocus:true,dialogClosed:true,returnFocus:true});
      expect(motion.opacity).toBe("1");
      expect(motion.transform).toBe("none");
    }
    expect(reducedMotion.motion.navigation).toEqual({initialAnimations:0,duration:0,stable:true,changed:true});
    expect(Number.parseFloat(reducedMotion.motion.popupTiming)).toBeLessThan(.001);
    expect(Number.parseFloat(reducedMotion.motion.menuTiming)).toBeLessThan(.001);
    expect(reducedMotion.motion).toMatchObject({menuFocus:true,dialogClosed:true,returnFocus:true});
  });

  it("keeps library cards readable and supports keyboard categories and alias search", () => {
    for (const sample of [desktop, mobile]) {
      for (const s of [sample.libraryInk, sample.libraryPaper]) {
        expect(s.search.bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
        expect(s.cards).toHaveLength(28);
        for (const [index, card] of s.cards.entries()) {
          expect(card.bg, `Technique card ${index + 1}`).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
          expect(card.image).toContain("linear-gradient");
          expect(card.blur, `Technique card ${index + 1}`).toBe("none");
        }
        expect(s.icon.image).toContain("linear-gradient");
        expect(s.subtab.image).toContain("linear-gradient");
        expect(s.hasShortcutEditor).toBe(false);
        expect(s.cards[1].border).toBe("1px");
        expect(s.cards[1].shadow).not.toBe("none");
        expect(s.tiles[0].current).toBe("true");
        expect(s.tiles[1].current).toBeNull();
        expect(s.tiles[0].bg).toBe(s.tiles[1].bg);
        expect(s.tiles[1].shadow).toBe("none");
        expect(s.cards[1].rect.left).toBeGreaterThan(s.cards[0].rect.left);
        expect(s.documentWidth).toBeLessThanOrEqual(s.viewport);
        expectIconWithin(s.searchIcon, s.search);
        const vertical = s.orientation === "vertical";
        expect(s.categories).toHaveLength(4);
        expect(new Set(s.categories.map(({ rect }: any) => rect.left)).size).toBe(vertical ? 1 : 2);
        expect(new Set(s.categories.map(({ rect }: any) => rect.top)).size).toBe(vertical ? 4 : 2);
        expect(new Set(s.categories.map(({ rect, count }: any) => rect.right - count.right)).size).toBe(1);
        for (const { rect, icon, label, count } of s.categories) {
          expect(rect.height).toBeGreaterThanOrEqual(44);
          expectIconWithin({ rect:icon }, { rect });
          expect(icon.right).toBeLessThan(label.left);
          expect(label.right).toBeLessThan(count.left);
        }
      }
      expect(sample.libraryInk.search.bg).not.toBe(sample.libraryPaper.search.bg);
      expect(sample.libraryInk.cards[1].bg).not.toBe(sample.libraryPaper.cards[1].bg);
      expect(sample.filtered).toEqual(["紫微", "择日"]);
      expect(sample.realmKeyboard).toEqual({focused:true, current:"全部"});
      expect(sample.scrollHighlight).toEqual(["全部", "命盘与推运", "易与三式", "工具工作台", "命盘与推运"]);
      expect(sample.realmJump).toEqual({moved:true,current:"工具工作台",focused:true,visible:true,cardsRetained:true,
        overview:"全部",overviewFocused:true});
      expect(sample.libraryAlias).toEqual({cards:["辅盘"], labelled:"调波盘（泛音 / 谐波）", target:["auxchart", "harmonic"]});
    }
    expect(desktop.libraryPaper.orientation).toBe("vertical");
    expect(mobile.libraryPaper.orientation).toBe("horizontal");
    expect(mobile.libraryPaper.tiles[0].rect.height).toBeGreaterThanOrEqual(44);
    expect(mobile.libraryPaper.subtab.rect.height).toBeGreaterThanOrEqual(44);
    expect(mobile.home.favorite.rect.height).toBeGreaterThanOrEqual(44);
    expect(mobile.home.recentMotion.restingCard.rect.height).toBeGreaterThanOrEqual(44);
  });

  it("tilts and lights shared cards on mouse hover and touch with a steady hit area", () => {
    for (const sample of [desktop, mobile]) {
      for (const [hover, rest] of [[sample.libraryInkHover, sample.libraryInk], [sample.libraryPaperHover, sample.libraryPaper]]) {
        expect(hover.tile.bg).toBe(rest.tiles[1].bg);
        expect(hover.tile.image).toBe(rest.tiles[1].image);
        expect(hover.card.bg).toBe(rest.cards[1].bg);
        expect(hover.card.image).toBe(rest.cards[1].image);
      }
      for (const hover of [sample.wanxiang.featuredHover, sample.picker.tileHover, sample.picker.searchHover,
        sample.home.favoriteMotion, sample.home.recentMotion, sample.home.profileInkMotion, sample.home.profilePaperMotion]) {
        const { bg, image, shadow } = hover.restingCard;
        expect(hover.cssHover).toMatchObject({bg, image, shadow});
      }
      for (const hover of sampledCards(sample)) {
        expect(hover.restingCard.transform).toBe("none");
        expect(hover.card.transform).toMatch(/^matrix3d\(/);
        expect(hover.highlight.opacity).toBeGreaterThan(0);
        expect(hover.highlight.shadow).not.toBe("none");
        expect(hover.slot).toEqual(hover.restingSlot);
      }
      expect(sample.lidian.restored).toBe(true);
      expect(sample.profile.restored).toBe(true);
    }
    for (const sample of [reducedMotion, forced]) {
      for (const hover of sampledCards(sample)) {
        expect(hover.card.transform).toBe("none");
        expect(hover.highlight.opacity).toBe(0);
        expect(hover.foil.transform).toBe(hover.restingFoil.transform);
      }
    }
  });

  it("adds a light theme-aware foil to technique cards with a stable accessibility fallback", () => {
    for (const sample of [desktop, mobile]) {
      const {wanxiang, libraryInkHover, libraryPaperHover} = sample;
      for (const {restingFoil, foil} of sampledCards(sample)) {
        expect(restingFoil).toMatchObject({pointerEvents:"none", display:"block"});
        expect(restingFoil.image).toContain("repeating-linear-gradient");
        expect(restingFoil.mask).toContain("radial-gradient");
        expect(foil.opacity).toBeGreaterThan(restingFoil.opacity);
        expect(foil.transform).not.toBe(restingFoil.transform);
      }
      for (const material of [wanxiang.material, sample.picker.tileMaterial, sample.picker.resultMaterial, ...sample.home.material]) {
        expect(material).toEqual({ink:sample.libraryInk.material, paper:sample.libraryPaper.material});
      }
      expect(libraryPaperHover.restingFoil.opacity).toBeGreaterThan(libraryInkHover.restingFoil.opacity);
      expect(sample.lidian.foils).toHaveLength(4);
      expect(sample.profile.foils).toHaveLength(6);
      for (const foil of [...sample.lidian.foils, ...sample.profile.foils]) {
        expect(foil).toMatchObject({display:"block", pointerEvents:"none", opacity:0.028});
      }
      expect(libraryInkHover.foil.image).not.toBe(libraryPaperHover.foil.image);
      expect(sample.home.profileInkMotion.foil.image).toBe(libraryInkHover.foil.image);
      expect(sample.home.profilePaperMotion.foil.image).toBe(libraryPaperHover.foil.image);
      expect(wanxiang.lidianFoil).toBeNull();
      expect(sample.reduced.foil.display).toBe("none");
    }
    expect(reducedMotion.libraryInkHover.foil.opacity).toBe(reducedMotion.libraryInkHover.restingFoil.opacity);
    expect(reducedMotion.wanxiang.featuredHover.foil.opacity).toBe(reducedMotion.wanxiang.featuredHover.restingFoil.opacity);
    expect(forced.libraryPaperHover.foil.display).toBe("none");
    expect(forced.libraryPaper.cards.every((card: any) => card.image === "none")).toBe(true);
    expect(forced.libraryPaper.icon.image).toBe("none");
    expect(forced.libraryPaper.subtab.image).toBe("none");
    expect(forced.wanxiang.featuredHover.foil.display).toBe("none");
    for (const material of [forced.wanxiang.material, forced.picker.tileMaterial, forced.picker.resultMaterial, ...forced.home.material]) {
      expect(material.paper.face).toMatchObject({backgroundImage:"none", boxShadow:"none"});
      expect(material.paper.icon).toMatchObject({backgroundImage:"none", boxShadow:"none"});
    }
    expect(forced.home.favoriteMotion.foil.display).toBe("none");
    expect(forced.home.recentMotion.foil.display).toBe("none");
    expect(forced.home.profileInkMotion.foil.display).toBe("none");
    expect(forced.home.profilePaperMotion.foil.display).toBe("none");
    expect(forced.lidian.entryHover.foil.display).toBe("none");
    expect(forced.profile.tabHover.foil.display).toBe("none");
    expect(forced.picker.tileHover.foil.display).toBe("none");
    expect(forced.picker.searchHover.foil.display).toBe("none");
  });

  it("shows shortcut feedback without a hover fill over the card face", () => {
    for (const sample of [desktop, mobile]) {
      expect(sample.lidian.buttonHover.bg).toBe(sample.lidian.button.bg);
      expect(sample.profile.hoverFill).toBe(sample.profile.tabHover.restingCard.bg);
      expect(sample.profile.sagesSelected).toBe(true);
      expect(sample.home.favoriteHover.borderColor).toBe(sample.home.favorite.borderColor);
      expect(sample.modalInfo.choiceHover.borderColor).not.toBe(sample.modalInfo.choice.borderColor);
      for (const hovered of [sample.libraryInkHover.tile, sample.libraryPaperHover.tile, sample.home.favoriteHover, sample.modalInfo.choiceHover]) {
        expect(hovered.image).not.toContain("radial-gradient");
      }
    }
    expect(mobile.profile.buttonHeight).toBeGreaterThanOrEqual(44);
    expect(forced.libraryPaperHover.tile.image).toBe("none");
    expect(forced.home.favoriteHover.image).toBe("none");
    expect(forced.modalInfo.choiceHover.image).toBe("none");
  });

  it("toggles real shortcut checkboxes, discards the draft on Escape and saves on request", () => {
    for (const sample of [desktop, mobile]) {
      expect(sample.modalInfo.title).toBe(true);
      expect(sample.modalInfo.portaled).toBe(true);
      expect(sample.modalInfo.dialog.rect.left).toBeGreaterThanOrEqual(0);
      expect(sample.modalInfo.dialog.rect.right).toBeLessThanOrEqual(sample.modalInfo.width);
      expect(sample.modalEscape).toEqual({closed:true, focusReturned:true, saves:0});
      expect(sample.modalSave).toEqual({initialChoice:"false", edited:"true", restored:"false",
        saved:["astrology", "bazi", "ziwei"], closed:true, focusReturned:true, shortcutAdded:true});
    }
  });

  it("gives 观象 the personal flows and 万象 the public landing sections", () => {
    for (const sample of [desktop, mobile]) {
      expect(sample.home.recent).toBe(true);
      expect(sample.home.hasLibrarySearch).toBe(false);
      expect(sample.home.duplicateNavigation).toBe(false);
      expect(sample.home.target).toBe("history");
      expect(sample.home.profileControls).toHaveLength(2);
      for (const control of sample.home.profileControls) {
        expect(control.rect.height).toBeGreaterThanOrEqual(44);
      }
      expect(sample.libraryPaper.subtab.shadow).toBe("none");
      expect(sample.wanxiang.shortcuts).toBe(false);
      expect(sample.wanxiang.profile).toBe(false);
      expect(sample.wanxiang.libraryFocused).toBe(true);
      expect(sample.wanxiang.target).toEqual(["direction", null]);
      expect(sample.wanxiang.quickCastCalls).toBe(1);
      expect(sample.wanxiang.width).toBeLessThanOrEqual(sample.wanxiang.viewport);
      expect(sample.wanxiang.featured.rect.height).toBeGreaterThanOrEqual(44);
    }
    expect(desktop.wanxiang.today).toBe(true);
    expect(mobile.wanxiang.lidian).toBe(true);
  });

  it("keeps a matched technique continuous while filtering and quickly clearing search", () => {
    for (const [result, duration] of [[desktop, 160], [mobile, 200]] as const) {
      const sample = result.searchContinuity;
      expect(sample).toMatchObject({ same: true, focused: true, noninteractive: true, hitAction: "量化盘（含90°中点盘）", clean: true });
      expect(sample.start?.duration).toBe(duration);
      expect(sample.start.at.top).toBeCloseTo(sample.before.top, 0);
      expect(sample.retarget.at.top).toBeCloseTo(sample.midpoint.top, 0);
      expect(sample.exitLayout).toEqual(sample.directLayout);
      expect(sample.held).toBe(true);
      expect(sample.released).toBe(true);
    }
    const reduced = reducedMotion.searchContinuity;
    expect(reduced.start).toBeNull();
    expect(reduced.fade?.duration).toBe(150);
    expect(reduced.fade.frames.every((frame: Keyframe) => !frame.transform)).toBe(true);
  });

  it("moves one primary indicator along the rail without moving the buttons", () => {
    for (const [result, axis, duration, coordinate] of [[desktop, "y", 260, "top"], [mobile, "x", 400, "left"]] as const) {
      const sample = result.navContinuity;
      expect(sample).toMatchObject({ axis, selected: "历典", stationary: true });
      expect(sample.start?.duration).toBe(duration);
      expect(sample.start.at[coordinate]).toBeCloseTo(sample.before[coordinate], 0);
      expect(sample.retarget.at[coordinate]).toBeCloseTo(sample.midpoint[coordinate], 0);
      expect(sample.settled[coordinate]).toBeCloseTo(sample.anchor[coordinate], 0);
      expect(sample.keyboard.duration).toBe(160);
    }
    expect(mobile.navContinuity.aiOpacity).toBe("0");
    expect(reducedMotion.navContinuity.start?.duration).toBe(150);
    expect(reducedMotion.navContinuity.start.frames.every((frame: Keyframe) => !frame.transform)).toBe(true);
  });

  it("carries the same technique title across interrupted opens and returns", () => {
    for (const [result, duration] of [[desktop, 280], [mobile, 450]] as const) {
      const { source, start, midpoint, reverse, entered, restored, clean, sourceInk, startInk, targetInk, endInk, departure, departureCopy } = result.pickerContinuity;
      expect(start?.duration).toBe(duration);
      expect(start.at.left).toBeCloseTo(source.left, 0);
      expect(start.at.top).toBeCloseTo(source.top, 0);
      expect(reverse?.at.left).toBeCloseTo(midpoint.left, 0);
      expect(reverse?.at.top).toBeCloseTo(midpoint.top, 0);
      expect(startInk).toBeCloseTo(sourceInk, 0);
      expect(endInk).toBeCloseTo(targetInk, 0);
      expect(departureCopy).toEqual(departure);
      expect(entered).toBe("辅盘的子技法");
      expect(restored).toBe(true);
      expect(clean).toBe(true);
    }
    expect(reducedMotion.pickerContinuity.start).toBeNull();
    expect(reducedMotion.pickerContinuity.fade?.duration).toBe(150);
    expect(reducedMotion.pickerContinuity.fade.frames.every((frame: Keyframe) => !frame.transform)).toBe(true);
  });

  it("scrubs the mobile picker return, rebounds after cancellation and restores the original card", () => {
    expect(mobile.pickerSwipes.map((sample: any) => sample.name)).toEqual(["paper", "ink"]);
    for (const sample of mobile.pickerSwipes) {
      expect(sample).toMatchObject({ browseInert: true, vertical: true, interior: true, mouse: true,
        cancelled: true, interrupted: true, returned: true });
      expect(sample.halfway.height).toBeLessThan(sample.box.height);
      expect(sample.rebounding.height).toBeGreaterThan(sample.halfway.height);
      expect(sample.closing.height).toBeLessThan(sample.halfway.height);
    }
  });

  it("restores the mobile picker card with reduced motion in both themes", () => {
    expect(mobileReducedMotion.pickerSwipes.map((sample: any) => sample.name)).toEqual(["paper", "ink"]);
    for (const sample of mobileReducedMotion.pickerSwipes) {
      expect(sample).toMatchObject({ browseInert: true, halfway: null, rebounding: null, closing: null,
        cancelled: true, interrupted: true, returned: true });
    }
  });

  it("keeps the picker readable with side-by-side desktop and stacked phone navigation", () => {
    for (const sample of [desktop, mobile]) {
      expectIconWithin(sample.picker.icon, sample.picker.search);
      expect(sample.picker.item.shadow).toBe("none");
      expect(sample.picker.closeIcon.rect.width).toBeGreaterThanOrEqual(18);
      expect(sample.picker.details.count).toBe(14);
      expect(sample.picker.details.subtab.shadow).toBe("none");
      expect(sample.picker.details.subtab.image).toBe(sample.libraryPaper.subtab.image);
      expect(sample.picker.portaled).toBe(true);
      expect(sample.picker.closed).toBe(true);
      expect(sample.picker.focusReturned).toBe(true);
      expect(sample.picker.searchResultFocused).toBe(true);
      expect(sample.picker.tileRestored).toBe(true);
      expect(sample.picker.fixed.left).toBe(23);
      expect(sample.picker.fixed.top).toBe(17);
      expect(sample.picker.sheet.bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
      expect(sample.picker.sheet.blur).toBe("none");
      expect(sample.picker.sheet.rect.height).toBeLessThanOrEqual(sample.picker.viewport[1]);
      expect(sample.picker.catalogue.scrollWidth).toBeLessThanOrEqual(sample.picker.catalogue.clientWidth);
    }
    expect(desktop.picker.searchInitiallyFocused).toBe(true);
    expect(desktop.picker.details.rect.left).toBeCloseTo(desktop.picker.details.catalogue.right);
    expect(desktop.picker.categories.rect.right).toBeCloseTo(desktop.picker.catalogue.rect.left);
    expect(mobile.picker.searchInitiallyFocused).toBe(false);
    expect(mobile.picker.close.rect.height).toBeGreaterThanOrEqual(44);
    expect(mobile.picker.item.rect.height).toBeGreaterThanOrEqual(44);
    expect(mobile.picker.details.subtab.rect.height).toBeGreaterThanOrEqual(44);
    expect(mobile.picker.details.active).toBe("返回技法列表");
    expect(mobile.picker.returned).toEqual({focus:true, scroll:true, visibility:true});
  });

  it("keeps an opaque fallback under reduced transparency and forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const sample of [desktop.reduced, mobile.reduced, forced.libraryInk, forced.libraryPaper]) {
      for (const surface of [sample.search, ...sample.cards]) {
        expect(surface.blur).toBe("none");
        expect(surface.bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
        expect(surface.image).toBe("none");
        expect(surface.shadow).toBe("none");
      }
    }
    for (const surface of [desktop.reduced.dialog, mobile.reduced.dialog, forced.modalInfo.dialog]) {
      expect(surface.blur).toBe("none");
      expect(surface.bg).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
      expect(surface.shadow).toBe("none");
    }
    for (const surface of [desktop.reduced.home, mobile.reduced.home, forced.home.card]) {
      expect(surface.blur).toBe("none");
      expect(surface.shadow).toBe("none");
    }
  });
});
