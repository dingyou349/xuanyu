// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import fs from "node:fs";
import path from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_THEMES, contrastRatio } from "../src/design/tokens";
import { clearObservatoryFocus, getObservatoryFocus } from "../src/ai/observatoryBus";
import { AstroDiceTriad } from "../src/components/shared/AstroDiceTriad";
import { LingQiChessBoard } from "../src/renderers/lingqi/LingQiChessBoard";
import { TarotCardBack } from "../src/renderers/tarot/TarotCardBack";
import {
  AncientBronzeCoin,
  COIN_BACK_ASSET,
  COIN_FRONT_ASSET,
} from "../src/renderers/liuyao/AncientBronzeCoin";
import { LiuYaoCoinRitualStage } from "../src/renderers/liuyao/LiuYaoCoinRitualStage";
import {
  dialAngleFromPoint,
  termFromDialAngle,
} from "../src/pages/observatory/armillaryGeometry";
import { LiveArmillaryDial } from "../src/pages/observatory/LiveArmillaryDial";
import { ObservatoryFocusSyncPill } from "../src/pages/observatory/ObservatoryFocusSyncPill";
import { LidianRootShell } from "../src/pages/lidian/LidianRootShell";
import { LidianSolarTermsCodex, LIDIAN_SEASON_PLATES } from "../src/pages/lidian/LidianSolarTermsCodex";
import { GeoMancyHakata, HAKATA_TABLET_ASSETS } from "../src/renderers/geomancy/GeomancyHakata";
import { DIANJI_CATEGORY_PLATES, resolveDianjiCategoryPlate } from "../src/dianji/dianjiPlate";
import { WanxiangIntentHub } from "../src/pages/technique/WanxiangIntentHub";
import type { UserProfile } from "../src/profile/profileManager";

const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

function readWebFile(relPath: string): string {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), "utf-8");
}

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf-8");
}

const TEST_PROFILE: UserProfile = {
  id: "craft-1",
  name: "沈清和",
  gender: "male",
  date: "1994-09-23",
  time: "09:15:00",
  zone: "+08:00",
  cityName: "杭州",
  longitude: 120.15,
  latitude: 30.28,
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
};

afterEach(() => {
  clearObservatoryFocus();
  cleanup();
});

describe("全站设计工程化 6-Wave 综合契约回归", () => {
  it("Wave 1 · 松墨苹果暗房主 CTA 切换为高反差素银胶囊，清除顶部暖金光斑且与官网同步", () => {
    expect(APP_THEMES.ink.colors.accentFill).toBe("#F5F5F7");
    expect(APP_THEMES.ink.colors.accentContrast).toBe("#0A0B0B");
    expect(contrastRatio(APP_THEMES.ink.colors.accentContrast, APP_THEMES.ink.colors.accentFill)).toBeGreaterThan(17);

    const webTokens = readWebFile("src/styles/v2/tokens.css");
    expect(webTokens).toContain("--xy-canvas-skylight: none;");
    expect(webTokens).toContain("--xy-control-primary-hover: #FFFFFF;");

    const siteColors = readRepoFile("site/src/styles/theme-colors.css");
    expect(siteColors).toContain("--xy-accent-fill: #F5F5F7;");
  });

  it("Wave 2 · 全套 14 件 3D 透明实物 WebP 资产轻量化落盘，CSS 模块零裸 HEX 且遵循降动效", () => {
    const assets = [
      "coin-front.webp",
      "coin-back.webp",
      "lingqi-upper.webp",
      "lingqi-middle.webp",
      "lingqi-lower.webp",
      "lingqi-back.webp",
      "dice-planet.webp",
      "dice-zodiac.webp",
      "dice-house.webp",
      "tarot-back-celestial.webp",
      "tarot-back-thoth.webp",
      "tarot-back-renaissance.webp",
      "tarot-back-marseille.webp",
      "tarot-back-parlor.webp",
    ];
    for (const file of assets) {
      const full = path.join(WEB_ROOT, "public/assets/ritual", file);
      expect(fs.existsSync(full), `${file} missing`).toBe(true);
      const bytes = fs.statSync(full).size;
      expect(bytes, `${file} too small`).toBeGreaterThan(3_000);
      expect(bytes, `${file} too large`).toBeLessThan(65_000);
    }

    for (const relCss of [
      "src/renderers/liuyao/liuyao-coin-ritual.module.css",
      "src/renderers/lingqi/lingqi-piece-3d.module.css",
      "src/components/shared/astro-dice-3d.module.css",
      "src/renderers/tarot/tarot-back-art.module.css",
      "src/pages/observatory/observatory-focus-sync.module.css",
    ]) {
      const css = readWebFile(relCss);
      expect(css, `${relCss} missing reduced-motion`).toContain("@media (prefers-reduced-motion: reduce)");
      expect(css.replace(/\/\*[\s\S]*?\*\//g, ""), `${relCss} leaks raw hex`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });

  it("Wave 2 · 灵棋 12 棋子、占星 D12 三骰与塔罗 5 系牌背均渲染 3D WebP 并具备 SVG 异常回落", () => {
    // LingQi
    const lq = render(
      <LingQiChessBoard
        coins={{
          upper: [true, false, false, false],
          middle: [true, false, false, false],
          lower: [true, false, false, false],
        }}
        counts={{ u: 1, m: 1, l: 1 }}
        toggleCoin={vi.fn()}
        manualMode={true}
        gua={{ index: 1, name: "大通", pattern: "上1中1下1", xiang: "升腾", attr: "吉" } as any}
        busy={false}
        tossing={false}
        status=""
      />,
    );
    expect(lq.container.querySelectorAll('[data-lingqi-render="webp-3d"]').length).toBe(24);
    const lqImg = lq.container.querySelector("img")!;
    fireEvent.error(lqImg);
    expect(lq.container.querySelectorAll("svg.lingqi-piece-svg").length).toBeGreaterThan(0);
    cleanup();

    // AstroDice
    const dice = render(<AstroDiceTriad planet="Sun" sign="Aries" house={0} />);
    expect(dice.container.querySelectorAll('[data-dice-render="webp-3d"]')).toHaveLength(3);
    const firstDieImg = dice.container.querySelector("img")!;
    fireEvent.error(firstDieImg);
    expect(dice.container.querySelector('[data-dice-die="planet"]')).toHaveAttribute("data-dice-render", "svg-fallback");
    cleanup();

    // TarotCardBack across 5 families
    for (const [deckId, family] of [
      ["rws", "celestial"],
      ["thoth", "thoth"],
      ["visconti", "renaissance"],
      ["tdm", "marseille"],
      ["lenormand", "parlor"],
    ] as const) {
      const tb = render(<TarotCardBack deckId={deckId} />);
      const root = tb.container.querySelector(".tarot-card-back")!;
      expect(root).toHaveAttribute("data-back-family", family);
      expect(root).toHaveAttribute("data-back-render", "webp-foil");
      fireEvent.error(tb.container.querySelector("img")!);
      expect(root).toHaveAttribute("data-back-render", "svg-fallback");
      cleanup();
    }
  });

  it("Wave 4 · AncientBronzeCoin 支持连点轮换 3 种物理花式、拖拽角动量甩动及 SVG 异常回落", () => {
    const { container } = render(
      <AncientBronzeCoin
        isBack={false}
        tossing={false}
        index={0}
        tossRun={0}
        arcStyle={{}}
      />,
    );

    const disc = container.querySelector(".liuyao-coin-disc") as HTMLElement;
    expect(disc).toHaveAttribute("data-coin-render", "webp-3d");
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    expect(imgs[0]).toHaveAttribute("src", COIN_FRONT_ASSET);
    expect(imgs[1]).toHaveAttribute("src", COIN_BACK_ASSET);

    const hitBtn = screen.getByRole("button", { name: /轻拨第1枚铜钱/ });
    // Consecutive clicks cycle toss720 -> gyroWobble -> sideFlip
    fireEvent.click(hitBtn);
    expect(disc).toHaveAttribute("data-coin-trick", "toss720");

    // Drag-flick triggers inertialFling
    fireEvent.pointerDown(hitBtn, { pointerId: 2, button: 0, pointerType: "mouse", clientX: 50, clientY: 50 });
    fireEvent.pointerMove(hitBtn, { pointerId: 2, pointerType: "mouse", clientX: 110, clientY: 54 });
    fireEvent.pointerUp(hitBtn, { pointerId: 2, pointerType: "mouse", clientX: 110, clientY: 54 });
    expect(disc).toHaveAttribute("data-coin-trick", "inertialFling");

    // Image error falls back cleanly to inline SVG
    fireEvent.error(imgs[0]);
    expect(disc).toHaveAttribute("data-coin-render", "svg-fallback");
    expect(container.querySelector("svg.liuyao-coin-svg")).not.toBeNull();
  });

  it("Wave 4 · 浑天仪极坐标拨转实时驱动 observatoryBus 跨面板同步左侧灵枢焦点条", () => {
    const rect = { left: 100, top: 100, width: 400, height: 400 };
    expect(dialAngleFromPoint(300, 140, rect)).toBeCloseTo(0, 1);
    expect(dialAngleFromPoint(460, 300, rect)).toBeCloseTo(90, 1);
    expect(dialAngleFromPoint(300, 460, rect)).toBeCloseTo(180, 1);
    expect(dialAngleFromPoint(140, 300, rect)).toBeCloseTo(270, 1);
    expect(termFromDialAngle(90).term.name).toBe("秋分");
    expect(termFromDialAngle(270).term.name).toBe("春分");

    const { container } = render(
      <>
        <ObservatoryFocusSyncPill />
        <LiveArmillaryDial
          activeProfile={TEST_PROFILE}
          theme="ink"
          onSelectTechnique={vi.fn()}
          onOpenProfile={vi.fn()}
          onNavigatePage={vi.fn()}
        />
      </>,
    );

    expect(screen.queryByTestId("observatory-focus-sync")).toBeNull();

    const svg = container.querySelector("svg.xy-armillary-svg") as SVGSVGElement;
    vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      right: 400,
      bottom: 400,
      width: 400,
      height: 400,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const ring = container.querySelector(".xy-armillary-term-ring") as SVGGElement;
    fireEvent.pointerDown(ring, { pointerId: 1, button: 0, pointerType: "mouse", clientX: 200, clientY: 20 });
    fireEvent.pointerMove(ring, { pointerId: 1, pointerType: "mouse", clientX: 380, clientY: 200 });

    expect(svg).toHaveClass("is-scrubbing");
    const syncBar = screen.getByTestId("observatory-focus-sync");
    expect(syncBar).toHaveTextContent("秋分");
    expect(syncBar).toHaveTextContent("λ 180.0°");
    expect(getObservatoryFocus()?.isLiveScrub).toBe(true);

    fireEvent.pointerUp(ring, { pointerId: 1, pointerType: "mouse", clientX: 380, clientY: 200 });
    expect(getObservatoryFocus()?.isLocked).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "解锁" }));
    expect(screen.queryByTestId("observatory-focus-sync")).toBeNull();
  });

  it("Wave 3 & Wave 5 · 全站去伪专业微文案、扁平化嵌套框与官网去光斑契约", () => {
    expect(readWebFile("src/verify/VerifyWorkspace.tsx")).not.toContain("STATISTICAL VERIFICATION");
    expect(readWebFile("src/verify/VerifyWorkspace.tsx")).not.toContain("三栏证明台");
    expect(readWebFile("src/dianji/DianJiWorkspace.tsx")).not.toContain("CLASSICAL CODEX");
    expect(readWebFile("src/xuanshi/XuanShiView.tsx")).not.toContain("CHINESE METAPHYSICS HISTORY");
    expect(readWebFile("src/MobileDashboardPortal.tsx")).not.toContain("COSMIC RESONANCE");
    expect(readWebFile("src/MobileDashboardPortal.tsx")).not.toContain("问事寻津 · 零门槛向导");
    expect(readWebFile("src/Membership.tsx")).not.toContain('<span className="eyebrow">会员与订单</span>');
    expect(readWebFile("src/dianji/shelf/dianji-shelf-filters.css")).toContain("border: 0; border-left: 2px solid");
    expect(readRepoFile("site/src/components/landing/LandingClosing.css")).toContain(".xy-closing__glow {\n    display: none;");
    expect(readRepoFile("site/src/components/landing/CelestialField.tsx")).not.toContain("for (const ratio of [0.36, 0.62])");

    const ritual = render(
      <LiuYaoCoinRitualStage
        question="近期新项目推进"
        onQuestionChange={vi.fn()}
        askType="career"
        onAskTypeChange={vi.fn()}
        coinFace="standard"
        randomAlgo="coins"
        hasExistingReading={true}
        onCompleteRitual={vi.fn()}
        onUseTimeCast={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(ritual.container.querySelectorAll('.liuyao-coin-disc[data-coin-render="webp-3d"]')).toHaveLength(3);
    expect(ritual.container.textContent).not.toContain("周易纳甲 · 诚心起卦");
    expect(ritual.container.querySelectorAll(".liuyao-ritual-ask-pill")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: /常用事项快选/ }));
    expect(ritual.container.querySelectorAll(".liuyao-ritual-ask-pill").length).toBeGreaterThan(0);
    cleanup();

    const lidian = render(<LidianRootShell onSelectTab={vi.fn()} />);
    expect(lidian.container.textContent).not.toMatch(/VOL\.0[1-6]/);
    expect(lidian.container.querySelector(".xy-lidian-volume-code")).toBeNull();
    cleanup();

    const wanxiang = render(
      <WanxiangIntentHub
        onSelectTarget={vi.fn()}
        onQuickCast={vi.fn()}
        onOpenAi={vi.fn()}
        onBrowseLibrary={vi.fn()}
      />,
    );
    expect(wanxiang.container.querySelector(".xy-wx-intent-num")).toBeNull();
  });

  it("全量生图升级 · Hakata 古骨片、历典四季物候与典籍 6 类书函肌理轻量化落盘并支持异常回落", () => {
    // 1. Hakata bone tablets under ritual/ (< 65 KB)
    for (const file of ["hakata-open.webp", "hakata-closed.webp"]) {
      const full = path.join(WEB_ROOT, "public/assets/ritual", file);
      expect(fs.existsSync(full), `${file} missing`).toBe(true);
      const bytes = fs.statSync(full).size;
      expect(bytes, `${file} too small`).toBeGreaterThan(3_000);
      expect(bytes, `${file} too large`).toBeLessThan(65_000);
    }

    // 2. Lidian 4 seasons (< 48 KB) & DianJi 6 category plates (< 32 KB)
    for (const file of [
      "season-spring.webp",
      "season-summer.webp",
      "season-autumn.webp",
      "season-winter.webp",
    ]) {
      const full = path.join(WEB_ROOT, "public/assets/editorial", file);
      expect(fs.existsSync(full), `${file} missing`).toBe(true);
      const bytes = fs.statSync(full).size;
      expect(bytes, `${file} too small`).toBeGreaterThan(3_000);
      expect(bytes, `${file} too large`).toBeLessThan(48_000);
    }
    for (const spec of Object.values(DIANJI_CATEGORY_PLATES)) {
      const rel = spec.src.replace(/^\/+/, "");
      const full = path.join(WEB_ROOT, "public", rel);
      expect(fs.existsSync(full), `${rel} missing`).toBe(true);
      const bytes = fs.statSync(full).size;
      expect(bytes, `${rel} too small`).toBeGreaterThan(2_000);
      expect(bytes, `${rel} too large`).toBeLessThan(32_000);
    }

    // 3. GeoMancyHakata dual bone visual + error fallback
    const hakata = render(
      <GeoMancyHakata
        result={{
          tablets: [
            { id: "1", label: "长者", open: true },
            { id: "2", label: "主妇", open: false },
            { id: "3", label: "长子", open: true },
            { id: "4", label: "幼女", open: false },
          ],
          figure_zh: "正途",
          figure: "Via",
          reading: "循道而行",
          orientation: "主开合平衡",
          tone: "good",
        } as any}
      />,
    );
    const hakataImgs = hakata.container.querySelectorAll("img.xy-geomancy-hakata-img");
    expect(hakataImgs).toHaveLength(4);
    expect(hakataImgs[0]).toHaveAttribute("src", HAKATA_TABLET_ASSETS.open);
    expect(hakataImgs[1]).toHaveAttribute("src", HAKATA_TABLET_ASSETS.closed);
    fireEvent.error(hakataImgs[0]);
    expect(hakata.container.querySelectorAll(".xy-geomancy-hakata-fallback")).toHaveLength(1);
    cleanup();

    // 4. LidianSolarTermsCodex seasonal plate + collapse on error
    const codex = render(<LidianSolarTermsCodex />);
    const plateFigure = codex.container.querySelector(".xy-lidian-season-plate") as HTMLElement;
    expect(plateFigure).not.toBeNull();
    const plateImg = plateFigure.querySelector("img")!;
    expect(Object.values(LIDIAN_SEASON_PLATES).map((p) => p.src)).toContain(plateImg.getAttribute("src"));
    fireEvent.error(plateImg);
    expect(codex.container.querySelector(".xy-lidian-season-plate")).toBeNull();
    cleanup();

    // 5. DianJi 6-category deterministic plate mapping
    expect(resolveDianjiCategoryPlate("子平命理", "命理大成").key).toBe("mingli");
    expect(resolveDianjiCategoryPlate("紫微斗数", "斗數根源").key).toBe("xingxiang");
    expect(resolveDianjiCategoryPlate("奇门遁甲", "三式奇門").key).toBe("sanshi");
    expect(resolveDianjiCategoryPlate("周易六爻", "六爻實鑑").key).toBe("yichan");
    expect(resolveDianjiCategoryPlate("风水堪舆", "堪輿祖經").key).toBe("kanyu");
    expect(resolveDianjiCategoryPlate("官修择吉", "官修擇吉").key).toBe("zeji");
  });
});
