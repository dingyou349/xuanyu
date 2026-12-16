import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  PLANET_GLYPH_LIST,
  PLANET_GLYPH_MAP,
  resolvePlanetGlyph,
} from "../../shared/design/planetGlyphs";
import {
  ASPECT_GLYPH_LIST,
  ASPECT_GLYPH_MAP,
  MOTION_GLYPH_MAP,
  resolveAspectGlyph,
  resolveMotionGlyph,
} from "../../shared/design/aspectGlyphs";
import {
  HEXAGRAM_LIST,
  TRIGRAM_LIST,
  TRIGRAM_MAP,
  hexagramFromTrigrams,
  resolveHexagram,
  resolveTrigram,
} from "../../shared/design/hexagramGlyphs";
import {
  ELEMENT_GLYPH_LIST,
  ELEMENT_GLYPH_MAP,
  MOON_PHASE_LIST,
  computeMoonTerminator,
  moonPhaseFromElongation,
  resolveElementGlyph,
  resolveMoonPhase,
} from "../../shared/design/celestialGlyphs";
import {
  PlanetIcon,
  PlanetSvgIcon,
  drawPlanetGlyphOnCanvas,
} from "../src/components/shared/PlanetIcon";
import {
  AspectIcon,
  AspectSvgIcon,
  MotionIcon,
  MotionSvgIcon,
  drawAspectGlyphOnCanvas,
  drawMotionGlyphOnCanvas,
} from "../src/components/shared/AspectIcon";
import { HexagramIcon, TrigramIcon } from "../src/components/shared/HexagramIcon";
import { MoonPhaseIcon } from "../src/components/shared/MoonPhaseIcon";
import { ElementIcon, ElementSvgIcon } from "../src/components/shared/ElementIcon";
import {
  AstrolabeAspectGlyph,
  AstrolabePlanetGlyph,
  AstrolabeRetroGlyph,
  hasPlanetVectorGlyph,
} from "../src/renderers/astro/astroGlyphVectors";

function createMockCanvasCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    fillStyle: "",
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;
}

describe("Bespoke Celestial & I-Ching Vector Symbol System", () => {
  describe("37 Celestial Bodies (Planets, Points, Asteroids, Hamburg TNPs & Angles)", () => {
    it("defines all 37 bodies with valid closed evenodd paths", () => {
      expect(PLANET_GLYPH_LIST).toHaveLength(37);
      const ids = new Set<string>();
      for (const spec of PLANET_GLYPH_LIST) {
        expect(ids.has(spec.id)).toBe(false);
        ids.add(spec.id);
        expect(PLANET_GLYPH_MAP[spec.id]).toBe(spec);
        expect(spec.paths.length).toBeGreaterThanOrEqual(1);
        for (const d of spec.paths) {
          expect(d.startsWith("M")).toBe(true);
          expect(d.endsWith("Z")).toBe(true);
        }
      }
    });

    it("resolves canonical, Chinese, Sanskrit, Unicode, Uranian, and case-sensitive ywastrochart keys while rejecting lowercase a-l zodiac keys", () => {
      expect(resolvePlanetGlyph("Sun")?.id).toBe("Sun");
      expect(resolvePlanetGlyph("太阳")?.id).toBe("Sun");
      expect(resolvePlanetGlyph("Surya")?.id).toBe("Sun");
      expect(resolvePlanetGlyph("☉")?.id).toBe("Sun");
      expect(resolvePlanetGlyph("A")?.id).toBe("Sun");
      expect(resolvePlanetGlyph("B")?.id).toBe("Moon");
      expect(resolvePlanetGlyph("♄")?.id).toBe("Saturn");
      expect(resolvePlanetGlyph("罗睺")?.id).toBe("North Node");
      expect(resolvePlanetGlyph("计都")?.id).toBe("South Node");
      expect(resolvePlanetGlyph("月孛")?.id).toBe("Lilith");
      expect(resolvePlanetGlyph("紫气")?.id).toBe("Purple Clouds");
      expect(resolvePlanetGlyph("福点")?.id).toBe("Pars Fortuna");
      expect(resolvePlanetGlyph("spi")?.id).toBe("Pars Spirit");
      expect(resolvePlanetGlyph("Poseidon")?.id).toBe("Poseidon");
      expect(resolvePlanetGlyph("pos")?.id).toBe("Poseidon");
      expect(resolvePlanetGlyph("Cupido")?.id).toBe("Cupido");
      expect(resolvePlanetGlyph("ASC")?.id).toBe("Asc");
      expect(resolvePlanetGlyph("天顶")?.id).toBe("MC");

      // Lowercase a-l belong to zodiac signs in ywastrochart and must NOT resolve as planets
      for (const zKey of ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"]) {
        expect(resolvePlanetGlyph(zKey)).toBeNull();
      }
      expect(resolvePlanetGlyph("")).toBeNull();
      expect(resolvePlanetGlyph(null)).toBeNull();
    });

    it("renders PlanetIcon, PlanetSvgIcon, and Canvas2D replay safely without accidental role=img", () => {
      const { container } = render(
        <div>
          <PlanetIcon planet="Saturn" variant="medallion" size={28} label="土星" />
          <PlanetIcon planet="Chiron" />
          <svg>
            <PlanetSvgIcon planet="Jupiter" x={50} y={60} size={18} color="#855B19" />
            <AstrolabePlanetGlyph planetId="Sun" x={20} y={20} size={16} color="#B53827" />
          </svg>
        </div>,
      );
      const saturnSvg = container.querySelector('svg[data-planet-id="Saturn"]');
      expect(saturnSvg?.getAttribute("role")).toBe("img");
      expect(saturnSvg?.getAttribute("aria-label")).toBe("土星");
      expect(saturnSvg?.querySelectorAll("circle").length).toBe(2);

      const chironSvg = container.querySelector('svg[data-planet-id="Chiron"]');
      expect(chironSvg?.getAttribute("aria-hidden")).toBe("true");
      expect(chironSvg?.getAttribute("role")).toBeNull();

      const jupiterG = container.querySelector('g[data-planet-id="Jupiter"]');
      expect(jupiterG).not.toBeNull();
      expect(jupiterG?.getAttribute("role")).toBeNull();

      expect(hasPlanetVectorGlyph("Sun")).toBe(true);
      expect(hasPlanetVectorGlyph("Poseidon")).toBe(true);
      expect(container.querySelector('g[data-planet-id="Sun"]')).not.toBeNull();

      const ctx = createMockCanvasCtx();
      expect(drawPlanetGlyphOnCanvas(ctx, "Pluto", { x: 100, y: 100, size: 24, color: "#161E1C" })).toBe(true);
      expect(ctx.fill).toHaveBeenCalled();
      expect(drawPlanetGlyphOnCanvas(ctx, "unknown_body", { x: 0, y: 0, size: 24, color: "#000" })).toBe(false);
    });
  });

  describe("13 Aspects & 3 Motion States", () => {
    it("defines all 13 aspects and 3 motion states with valid resolution and rendering", () => {
      expect(ASPECT_GLYPH_LIST).toHaveLength(13);
      expect(Object.keys(MOTION_GLYPH_MAP)).toEqual(["retrograde", "stationary", "direct"]);

      for (const spec of ASPECT_GLYPH_LIST) {
        expect(ASPECT_GLYPH_MAP[spec.id]).toBe(spec);
        expect(spec.paths.length).toBeGreaterThanOrEqual(1);
      }

      expect(resolveAspectGlyph(0)?.id).toBe("0");
      expect(resolveAspectGlyph("合相")?.id).toBe("0");
      expect(resolveAspectGlyph("△")?.id).toBe("120");
      expect(resolveAspectGlyph(180)?.id).toBe("180");
      expect(resolveAspectGlyph("parallel")?.id).toBe("parallel");
      expect(resolveAspectGlyph("反平行")?.id).toBe("contraparallel");

      expect(resolveMotionGlyph("R")?.id).toBe("retrograde");
      expect(resolveMotionGlyph("℞")?.id).toBe("retrograde");
      expect(resolveMotionGlyph("逆行")?.id).toBe("retrograde");
      expect(resolveMotionGlyph("S")?.id).toBe("stationary");
      expect(resolveMotionGlyph("D")?.id).toBe("direct");

      const { container } = render(
        <div>
          <AspectIcon aspect={120} tone="semantic" label="三分相" />
          <MotionIcon motion="retrograde" tone="semantic" />
          <svg>
            <AspectSvgIcon aspect={90} x={30} y={30} size={14} color="#B53827" />
            <MotionSvgIcon motion="retrograde" x={45} y={30} size={12} color="#B53827" />
            <AstrolabeAspectGlyph degree={180} x={60} y={30} size={14} color="#A3284A" />
            <AstrolabeRetroGlyph x={80} y={30} size={12} color="#B53827" />
          </svg>
        </div>,
      );

      expect(container.querySelector('svg[data-aspect-id="120"]')?.getAttribute("role")).toBe("img");
      expect(container.querySelector('svg[data-motion-id="retrograde"]')).not.toBeNull();
      expect(container.querySelector('g[data-aspect-id="90"]')).not.toBeNull();
      expect(container.querySelector('g[data-aspect-id="180"]')).not.toBeNull();
      expect(container.querySelectorAll('g[data-motion-id="retrograde"]').length).toBe(2);

      const ctx = createMockCanvasCtx();
      expect(drawAspectGlyphOnCanvas(ctx, 120, { x: 40, y: 40, size: 18, color: "#1E6E46" })).toBe(true);
      expect(drawMotionGlyphOnCanvas(ctx, "retrograde", { x: 40, y: 40, size: 14, color: "#B53827" })).toBe(true);
    });
  });

  describe("Song-Carved 8 Trigrams & 64 King Wen Hexagrams", () => {
    it("covers all 8 trigrams and all 64 unique 6-bit King Wen hexagrams bijectively", () => {
      expect(TRIGRAM_LIST).toHaveLength(8);
      expect(HEXAGRAM_LIST).toHaveLength(64);

      const seenBits = new Set<string>();
      const seenNumbers = new Set<number>();

      for (const hex of HEXAGRAM_LIST) {
        const key = hex.bits.join("");
        expect(seenBits.has(key)).toBe(false);
        seenBits.add(key);
        expect(seenNumbers.has(hex.kingWen)).toBe(false);
        seenNumbers.add(hex.kingWen);

        const lowerBits = TRIGRAM_MAP[hex.lower].bits;
        const upperBits = TRIGRAM_MAP[hex.upper].bits;
        expect(hex.bits).toEqual([...lowerBits, ...upperBits]);
        expect(hexagramFromTrigrams(hex.upper, hex.lower)).toBe(hex);
        expect(resolveHexagram(hex.kingWen)).toBe(hex);
        expect(resolveHexagram(hex.fullName)).toBe(hex);
        expect(resolveHexagram(hex.unicode)).toBe(hex);
      }

      expect(seenBits.size).toBe(64);
      expect(resolveTrigram("乾")?.id).toBe("Qian");
      expect(resolveTrigram("☷")?.id).toBe("Kun");
      expect(resolveTrigram("离")?.id).toBe("Li");
      expect(resolveHexagram("地天泰")?.kingWen).toBe(11);
      expect(resolveHexagram("泰")?.kingWen).toBe(11);
      expect(resolveHexagram("火水未济")?.kingWen).toBe(64);
    });

    it("renders TrigramIcon and HexagramIcon with vermilion moving-line markers", () => {
      const { container } = render(
        <div>
          <TrigramIcon trigram="Kan" variant="seal" size={24} label="坎卦" />
          <HexagramIcon hexagram="地天泰" movingLines={[1, 4]} variant="plate" size={32} label="地天泰" />
        </div>,
      );
      const trigramSvg = container.querySelector('svg[data-trigram-id="Kan"]');
      expect(trigramSvg?.getAttribute("role")).toBe("img");
      expect(trigramSvg?.getAttribute("data-trigram-bits")).toBe("010");

      const hexSvg = container.querySelector('svg[data-hexagram-kw="11"]');
      expect(hexSvg?.getAttribute("data-hexagram-bits")).toBe("111000");
      expect(hexSvg?.querySelectorAll('[data-moving-marker="yang"]').length).toBe(1);
      expect(hexSvg?.querySelectorAll('[data-moving-marker="yin"]').length).toBe(1);
    });
  });

  describe("Continuous Astronomical Moon Phase Engine & 5 Alchemical Elements", () => {
    it("computes mathematically accurate terminator geometry across the full 0-360 deg lunation cycle", () => {
      expect(MOON_PHASE_LIST).toHaveLength(8);

      const newMoon = computeMoonTerminator(0);
      expect(newMoon.isNew).toBe(true);
      expect(newMoon.illumination).toBe(0);
      expect(newMoon.litPath).toBe("");

      const fullMoon = computeMoonTerminator(180);
      expect(fullMoon.isFull).toBe(true);
      expect(fullMoon.illumination).toBe(1);

      const firstQ = computeMoonTerminator(90);
      expect(firstQ.illumination).toBeCloseTo(0.5, 5);
      expect(firstQ.isWaxing).toBe(true);
      expect(firstQ.litPath).toContain("L12");

      const lastQ = computeMoonTerminator(270);
      expect(lastQ.illumination).toBeCloseTo(0.5, 5);
      expect(lastQ.isWaxing).toBe(false);
      expect(lastQ.litPath).toContain("L12");

      const waxCresc = computeMoonTerminator(45);
      expect(waxCresc.illumination).toBeCloseTo((1 - Math.SQRT1_2) / 2, 5);
      expect(waxCresc.litPath.startsWith("M")).toBe(true);

      const wanGibb = computeMoonTerminator(225);
      expect(wanGibb.illumination).toBeCloseTo((1 + Math.SQRT1_2) / 2, 5);
      expect(wanGibb.litPath.startsWith("M")).toBe(true);

      expect(computeMoonTerminator(360).isNew).toBe(true);
      expect(moonPhaseFromElongation(180).id).toBe("full");
      expect(resolveMoonPhase("既望")?.spec.id).toBe("full");
      expect(resolveMoonPhase("上弦")?.elongation).toBe(90);
      expect(resolveMoonPhase("有明")?.spec.id).toBe("waning_crescent");
      expect(resolveMoonPhase("小望")?.spec.id).toBe("waxing_gibbous");
      expect(resolveMoonPhase("九夜")?.spec.id).toBe("first_quarter");
      expect(resolveMoonPhase("🌗")?.spec.id).toBe("last_quarter");
      expect(resolveMoonPhase("晦")?.spec.id).toBe("waning_crescent");
    });

    it("renders MoonPhaseIcon and all 5 copperplate ElementIcon glyphs cleanly", () => {
      expect(ELEMENT_GLYPH_LIST).toHaveLength(5);
      for (const spec of ELEMENT_GLYPH_LIST) {
        expect(ELEMENT_GLYPH_MAP[spec.id]).toBe(spec);
        expect(resolveElementGlyph(spec.id)).toBe(spec);
        expect(resolveElementGlyph(spec.nameZh)).toBe(spec);
      }
      expect(resolveElementGlyph("wands")?.id).toBe("fire");
      expect(resolveElementGlyph("cups")?.id).toBe("water");
      expect(resolveElementGlyph("swords")?.id).toBe("air");
      expect(resolveElementGlyph("pentacles")?.id).toBe("earth");

      const { container } = render(
        <div>
          <MoonPhaseIcon elongation={135} variant="medallion" size={40} label="盈凸月" />
          <MoonPhaseIcon phase="上弦" size={16} />
          <ElementIcon element="fire" variant="medallion" tone="element" label="火元素" />
          <ElementIcon element="air" />
          <svg>
            <ElementSvgIcon element="earth" x={24} y={24} size={18} fill="#855B19" />
          </svg>
        </div>,
      );

      const medallionMoon = container.querySelector('svg[data-moon-variant="medallion"]');
      expect(medallionMoon?.getAttribute("data-moon-phase")).toBe("waxing_gibbous");
      expect(medallionMoon?.getAttribute("role")).toBe("img");
      expect(medallionMoon?.querySelectorAll("line").length).toBe(4);

      const firstQMoon = container.querySelector('svg[data-moon-phase="first_quarter"]');
      expect(firstQMoon).not.toBeNull();

      expect(container.querySelector('svg[data-element-id="fire"]')?.getAttribute("role")).toBe("img");
      expect(container.querySelector('svg[data-element-id="air"]')?.getAttribute("aria-hidden")).toBe("true");
      expect(container.querySelector('g[data-element-id="earth"]')).not.toBeNull();
    });
  });
});
