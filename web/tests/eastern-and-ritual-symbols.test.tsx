import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  CHINESE_ZODIAC_LIST,
  FOUR_SYMBOL_LIST,
  LUNAR_MANSION_LIST,
  SOLAR_TERM_LIST,
  WUXING_GLYPH_LIST,
  resolveChineseZodiac,
  resolveFourSymbol,
  resolveLunarMansion,
  resolveSolarTermGlyph,
  resolveWuXingGlyph,
} from "../../shared/design/easternGlyphs";
import {
  ASPECT_PATTERN_LIST,
  resolveAspectPatternGlyph,
} from "../../shared/design/aspectPatternGlyphs";
import {
  AspectPatternIcon,
  ChineseZodiacIcon,
  FourSymbolsIcon,
  LunarMansionIcon,
  SolarTermIcon,
  WuXingIcon,
} from "../src/components/shared/EasternSymbolIcon";
import { AstroDiceTriad } from "../src/components/shared/AstroDiceTriad";
import { GeoMancyFigureMarks } from "../src/renderers/geomancy/GeomancyFigureMarks";
import { LingQiChessBoard } from "../src/renderers/lingqi/LingQiChessBoard";
import {
  TarotCardBack,
  resolveTarotBackFamily,
} from "../src/renderers/tarot/TarotCardBack";
import { HeroPlate } from "../../site/src/components/landing/HeroPlate";
import { SiteGroupGlyph } from "../../site/src/components/SiteGlyph";

describe("Eastern & Aspect Pattern Bespoke Vector Library (83 Glyphs)", () => {
  it("exports all 5 WuXing carved stone seals and resolves stems/branches/names", () => {
    expect(WUXING_GLYPH_LIST).toHaveLength(5);
    for (const spec of WUXING_GLYPH_LIST) {
      expect(spec.paths.length).toBeGreaterThan(0);
      expect(resolveWuXingGlyph(spec.id)?.id).toBe(spec.id);
      expect(resolveWuXingGlyph(spec.zh)?.id).toBe(spec.id);
      const { container } = render(
        <WuXingIcon wuxing={spec.zh} variant="seal" tone="wuxing" label={spec.zh} />,
      );
      const svg = container.querySelector(`[data-wuxing-id="${spec.id}"]`);
      expect(svg).toBeTruthy();
      expect(svg?.querySelectorAll("path").length).toBeGreaterThanOrEqual(spec.paths.length);
    }
    expect(resolveWuXingGlyph("甲")?.id).toBe("wood");
    expect(resolveWuXingGlyph("午")?.id).toBe("fire");
    expect(resolveWuXingGlyph("辰")?.id).toBe("earth");
    expect(resolveWuXingGlyph("庚")?.id).toBe("metal");
    expect(resolveWuXingGlyph("癸")?.id).toBe("water");
  });

  it("exports all 4 Han-tile Four Symbols and renders medallion/glyph variants", () => {
    expect(FOUR_SYMBOL_LIST).toHaveLength(4);
    for (const spec of FOUR_SYMBOL_LIST) {
      expect(spec.paths.length).toBeGreaterThan(0);
      expect(resolveFourSymbol(spec.id)?.id).toBe(spec.id);
      expect(resolveFourSymbol(spec.shortZh)?.id).toBe(spec.id);
      expect(resolveFourSymbol(spec.direction)?.id).toBe(spec.id);
      const { container } = render(
        <FourSymbolsIcon symbol={spec.id} variant="medallion" tone="wuxing" />,
      );
      expect(container.querySelector(`[data-four-symbol="${spec.id}"]`)).toBeTruthy();
    }
  });

  it("exports all 12 Bronze-Mirror Chinese Zodiac animals and resolves branches/names/indices", () => {
    expect(CHINESE_ZODIAC_LIST).toHaveLength(12);
    for (const spec of CHINESE_ZODIAC_LIST) {
      expect(spec.paths.length).toBeGreaterThan(0);
      expect(resolveChineseZodiac(spec.id)?.id).toBe(spec.id);
      expect(resolveChineseZodiac(spec.animalZh)?.id).toBe(spec.id);
      expect(resolveChineseZodiac(spec.branchZh)?.id).toBe(spec.id);
      expect(resolveChineseZodiac(spec.index)?.id).toBe(spec.id);
      const { container } = render(<ChineseZodiacIcon animal={spec.branchZh} size={20} />);
      expect(container.querySelector(`[data-chinese-zodiac="${spec.id}"]`)).toBeTruthy();
    }
  });

  it("exports all 28 Suzhou Star-Chart Lunar Mansions and resolves short/full/traditional names", () => {
    expect(LUNAR_MANSION_LIST).toHaveLength(28);
    for (const spec of LUNAR_MANSION_LIST) {
      expect(spec.paths.length).toBeGreaterThan(0);
      expect(resolveLunarMansion(spec.id)?.id).toBe(spec.id);
      expect(resolveLunarMansion(spec.fullZh)?.id).toBe(spec.id);
      const { container } = render(<LunarMansionIcon mansion={spec.fullZh} size={22} />);
      expect(container.querySelector(`[data-lunar-mansion="${spec.id}"]`)).toBeTruthy();
    }
    expect(resolveLunarMansion("角")?.id).toBe("Jiao");
    expect(resolveLunarMansion("参")?.id).toBe("Shen");
    expect(resolveLunarMansion("參")?.id).toBe("Shen");
    expect(resolveLunarMansion("轸")?.id).toBe("Zhen");
  });

  it("exports all 24 Song-Carved Solar Terms and resolves longitude/names/traditional aliases", () => {
    expect(SOLAR_TERM_LIST).toHaveLength(24);
    for (const spec of SOLAR_TERM_LIST) {
      expect(spec.paths.length).toBeGreaterThan(0);
      expect(resolveSolarTermGlyph(spec.id)?.id).toBe(spec.id);
      expect(resolveSolarTermGlyph(spec.nameZh)?.id).toBe(spec.id);
      expect(resolveSolarTermGlyph(spec.longitude)?.id).toBe(spec.id);
      const { container } = render(<SolarTermIcon term={spec.nameZh} tone="season" />);
      expect(container.querySelector(`[data-solar-term="${spec.id}"]`)).toBeTruthy();
    }
    expect(resolveSolarTermGlyph("驚蟄")?.id).toBe("jingzhe");
    expect(resolveSolarTermGlyph("穀雨")?.id).toBe("guyu");
  });

  it("exports all 10 Western Aspect Pattern vector diagrams and resolves aliases", () => {
    expect(ASPECT_PATTERN_LIST).toHaveLength(10);
    for (const spec of ASPECT_PATTERN_LIST) {
      expect(spec.paths.length).toBeGreaterThan(0);
      expect(resolveAspectPatternGlyph(spec.id)?.id).toBe(spec.id);
      expect(resolveAspectPatternGlyph(spec.nameZh)?.id).toBe(spec.id);
      const { container } = render(
        <AspectPatternIcon pattern={spec.id} tone="semantic" />,
      );
      expect(container.querySelector(`[data-aspect-pattern="${spec.id}"]`)).toBeTruthy();
    }
    expect(resolveAspectPatternGlyph("T-Square")?.id).toBe("t_square");
    expect(resolveAspectPatternGlyph("Grand Trine")?.id).toBe("grand_trine");
    expect(resolveAspectPatternGlyph("Sign Stellium")?.id).toBe("stellium_sign");
  });
});

describe("Four Bespoke Divination Ritual Artifacts", () => {
  it("renders isometric D12 AstroDiceTriad with brass planet, lapis zodiac, and jade Roman house dice", () => {
    const { container } = render(
      <AstroDiceTriad
        planet="Mars"
        sign="Scorpio"
        house={9}
        planetLabel="火星"
        signLabel="天蝎座"
        houseLabel="第10宫"
        rollKey={1}
      />,
    );
    expect(container.querySelector('[data-astro-dice-triad="true"]')).toBeTruthy();
    expect(container.querySelector('[data-dice-die="planet"] [data-planet-id="Mars"]')).toBeTruthy();
    expect(container.querySelector('[data-dice-die="zodiac"] [data-zodiac-sign="Scorpio"]')).toBeTruthy();
    expect(container.querySelector('[data-dice-die="house"]')?.textContent).toContain("X");
    expect(container.textContent).toContain("第10宫");
    expect(screen.getByRole("button", { name: "宫位骰子：第10宫（X）" })).toBeTruthy();
  });

  it("renders all 4 museum-grade GeomancyFigureMarks styles preserving data-mark contracts", () => {
    const dots: (0 | 1)[] = [1, 0, 1, 0];
    for (const style of ["dots", "lines", "bindu_rekha", "tablets"] as const) {
      const { container } = render(
        <GeoMancyFigureMarks name="道路" dots={dots} style={style} />,
      );
      const svg = container.querySelector(`svg[data-mark-style="${style}"]`);
      expect(svg).toBeTruthy();
      expect(svg?.querySelectorAll("[data-mark]").length).toBeGreaterThanOrEqual(4);
    }
  });

  it("renders 12 circular Han LingQi chess pieces with obverse seal glyphs and cloud-thunder reverses", () => {
    const { container } = render(
      <LingQiChessBoard
        coins={{
          upper: [true, false, true, false],
          middle: [true, true, false, false],
          lower: [false, true, true, true],
        }}
        counts={{ u: 2, m: 2, l: 3 }}
        toggleCoin={vi.fn()}
        manualMode={false}
        gua={{ index: 1, name: "大通", xiang: "阳泰", attr: "上上", pattern: "二上二中三下" } as any}
        busy={false}
        tossing={false}
        status=""
      />,
    );
    const coins = container.querySelectorAll(".lingqi-coin");
    expect(coins).toHaveLength(12);
    expect(container.querySelectorAll('[data-lingqi-render="webp-3d"] img')).toHaveLength(24);
    const firstCoinImg = container.querySelector('[data-lingqi-render="webp-3d"] img');
    expect(firstCoinImg).toBeTruthy();
    fireEvent.error(firstCoinImg!);
    expect(container.querySelectorAll(".lingqi-piece-svg")).toHaveLength(24);
    expect(container.querySelectorAll('.lingqi-coin[data-face="front"] .lingqi-piece-glyph')).toHaveLength(7);
    expect(container.querySelectorAll('.lingqi-coin[data-face="back"]')).toHaveLength(5);
  });

  it("renders 5 deck-family gilded TarotCardBack motifs across all 14 tarot decks", () => {
    expect(resolveTarotBackFamily("rws")).toBe("celestial");
    expect(resolveTarotBackFamily("golden_dawn")).toBe("celestial");
    expect(resolveTarotBackFamily("bota")).toBe("celestial");
    expect(resolveTarotBackFamily("thoth")).toBe("thoth");
    expect(resolveTarotBackFamily("visconti")).toBe("renaissance");
    expect(resolveTarotBackFamily("minchiate")).toBe("renaissance");
    expect(resolveTarotBackFamily("tdm")).toBe("marseille");
    expect(resolveTarotBackFamily("etteilla")).toBe("marseille");
    expect(resolveTarotBackFamily("wirth")).toBe("marseille");
    expect(resolveTarotBackFamily("egyptian")).toBe("marseille");
    expect(resolveTarotBackFamily("lenormand")).toBe("parlor");
    expect(resolveTarotBackFamily("kipper")).toBe("parlor");
    expect(resolveTarotBackFamily("sibilla")).toBe("parlor");
    expect(resolveTarotBackFamily("cartomancy")).toBe("parlor");

    for (const deckId of ["rws", "thoth", "visconti", "tdm", "lenormand"]) {
      const { container } = render(<TarotCardBack deckId={deckId} compact />);
      const back = container.querySelector(`[data-back-family="${resolveTarotBackFamily(deckId)}"]`);
      expect(back).toBeTruthy();
      expect(back).toHaveAttribute("data-back-render", "webp-foil");
      const img = back?.querySelector("img");
      expect(img).toBeTruthy();
      fireEvent.error(img!);
      expect(back).toHaveAttribute("data-back-render", "svg-fallback");
      expect(back?.querySelector("svg")).toBeTruthy();
    }
  });
});

describe("Official Site Zero-Dependency Vector Sync", () => {
  it("renders 24 shared Song-carved solar term emblems inside site HeroPlate and group glyphs", () => {
    const { container } = render(<HeroPlate />);
    const emblemGroup = container.querySelector(".xy-plate__emblem");
    expect(emblemGroup).toBeTruthy();
    expect(emblemGroup?.querySelectorAll(":scope > g")).toHaveLength(24);

    for (const group of ["all", "命", "卜", "工具"]) {
      const view = render(<SiteGroupGlyph group={group} />);
      expect(view.container.querySelector("svg path")).toBeTruthy();
    }
  });
});
