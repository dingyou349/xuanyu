import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  ZODIAC_GLYPH_LIST,
  ZODIAC_GLYPH_MAP,
  resolveZodiacSign,
  zodiacSignFromLongitude,
} from "../../shared/design/zodiacGlyphs";
import {
  ZodiacIcon,
  ZodiacSvgIcon,
  drawZodiacGlyphOnCanvas,
} from "../src/components/shared/ZodiacIcon";
import { ZodiacGlyph, ZodiacSvgGlyph } from "../src/renderers/astro/ZodiacGlyph";
import { ZODIAC_SIGNS } from "../src/renderers/astro/astroConstants";

describe("Bespoke 12-Zodiac Icon System", () => {
  it("defines all 12 signs in ecliptic order with valid closed evenodd paths", () => {
    expect(ZODIAC_GLYPH_LIST).toHaveLength(12);
    expect(ZODIAC_GLYPH_LIST.map((s) => s.id)).toEqual([
      "Aries",
      "Taurus",
      "Gemini",
      "Cancer",
      "Leo",
      "Virgo",
      "Libra",
      "Scorpio",
      "Sagittarius",
      "Capricorn",
      "Aquarius",
      "Pisces",
    ]);

    for (const spec of ZODIAC_GLYPH_LIST) {
      expect(ZODIAC_GLYPH_MAP[spec.id]).toBe(spec);
      expect(spec.viewBox).toBe("0 0 24 24");
      expect(spec.fillRule).toBe("evenodd");
      expect(spec.paths.length).toBeGreaterThanOrEqual(2);
      for (const d of spec.paths) {
        expect(d.startsWith("M")).toBe(true);
        expect(d.endsWith("Z")).toBe(true);
      }
    }
  });

  it("resolves canonical IDs, indices, Chinese/Sanskrit names, Unicode, and lowercase a-l keys while rejecting planet keys", () => {
    expect(resolveZodiacSign("Aries")?.id).toBe("Aries");
    expect(resolveZodiacSign("taurus")?.id).toBe("Taurus");
    expect(resolveZodiacSign(2)?.id).toBe("Gemini");
    expect(resolveZodiacSign("巨蟹座")?.id).toBe("Cancer");
    expect(resolveZodiacSign("獅子")?.id).toBe("Leo");
    expect(resolveZodiacSign("处女")?.id).toBe("Virgo");
    expect(resolveZodiacSign("Lib")?.id).toBe("Libra");
    expect(resolveZodiacSign("♏\uFE0E")?.id).toBe("Scorpio");
    expect(resolveZodiacSign("♐\uFE0F")?.id).toBe("Sagittarius");
    expect(resolveZodiacSign("Makara")?.id).toBe("Capricorn");
    expect(resolveZodiacSign("k")?.id).toBe("Aquarius");
    expect(resolveZodiacSign("雙魚座")?.id).toBe("Pisces");

    // Uppercase A-L are legacy ywastrochart planet keys (Sun..Pluto), NOT zodiac signs.
    expect(resolveZodiacSign("A")).toBeNull();
    expect(resolveZodiacSign("B")).toBeNull();
    expect(resolveZodiacSign(-1)).toBeNull();
    expect(resolveZodiacSign(12)).toBeNull();
    expect(resolveZodiacSign("")).toBeNull();
    expect(resolveZodiacSign(null)).toBeNull();
  });

  it("maps ecliptic longitudes with full wrap-around safety", () => {
    expect(zodiacSignFromLongitude(0).id).toBe("Aries");
    expect(zodiacSignFromLongitude(29.99).id).toBe("Aries");
    expect(zodiacSignFromLongitude(30).id).toBe("Taurus");
    expect(zodiacSignFromLongitude(359.9).id).toBe("Pisces");
    expect(zodiacSignFromLongitude(360).id).toBe("Aries");
    expect(zodiacSignFromLongitude(-15).id).toBe("Pisces");
  });

  it("renders ZodiacIcon across glyph, medallion, and seal variants with tone and accessibility contracts", () => {
    const { container: glyphRoot } = render(<ZodiacIcon sign="Leo" />);
    const glyphSvg = glyphRoot.querySelector("svg");
    expect(glyphSvg).not.toBeNull();
    expect(glyphSvg?.getAttribute("data-zodiac-sign")).toBe("Leo");
    expect(glyphSvg?.getAttribute("data-zodiac-element")).toBe("fire");
    expect(glyphSvg?.getAttribute("data-zodiac-variant")).toBe("glyph");
    expect(glyphSvg?.getAttribute("aria-hidden")).toBe("true");
    expect(glyphSvg?.querySelectorAll("path").length).toBe(ZODIAC_GLYPH_MAP.Leo.paths.length);

    const { container: medRoot } = render(
      <ZodiacIcon sign="Aquarius" variant="medallion" tone="element" size={32} label="水瓶座" />,
    );
    const medSvg = medRoot.querySelector("svg");
    expect(medSvg?.getAttribute("viewBox")).toBe("0 0 36 36");
    expect(medSvg?.getAttribute("role")).toBe("img");
    expect(medSvg?.getAttribute("aria-label")).toBe("水瓶座");
    expect(medSvg?.className.baseVal).toContain("xy-zodiac-icon--medallion");
    expect(medSvg?.className.baseVal).toContain("xy-zodiac-icon--element");
    expect(medSvg?.querySelectorAll("circle").length).toBe(2);

    const { container: sealRoot } = render(<ZodiacIcon sign="Capricorn" variant="seal" tone="accent" />);
    const sealSvg = sealRoot.querySelector("svg");
    expect(sealSvg?.getAttribute("viewBox")).toBe("0 0 32 32");
    expect(sealSvg?.querySelectorAll("rect").length).toBe(2);
    expect(sealSvg?.className.baseVal).toContain("xy-zodiac-icon--seal");
    expect(sealSvg?.className.baseVal).toContain("xy-zodiac-icon--accent");
  });

  it("renders ZodiacSvgIcon and upgraded ZodiacGlyph / ZodiacSvgGlyph adapters as vector paths without legacy font text", () => {
    const { container: svgHost } = render(
      <svg>
        <ZodiacSvgIcon sign="Virgo" x={120} y={80} size={24} color="#855B19" rotation={15} label="处女座" />
        <ZodiacSvgGlyph sign={ZODIAC_SIGNS[10]} x={60} y={60} textAnchor="middle" dominantBaseline="central" fontSize={20} fill="#156364" />
      </svg>,
    );
    const virgoG = svgHost.querySelector('g[data-zodiac-sign="Virgo"][data-vector-sign="Virgo"]');
    expect(virgoG).not.toBeNull();
    expect(virgoG?.getAttribute("transform")).toContain("translate(120 80) rotate(15)");
    expect(virgoG?.querySelectorAll("path").length).toBe(ZODIAC_GLYPH_MAP.Virgo.paths.length);

    const aquariusG = svgHost.querySelector('g[data-zodiac-sign="Aquarius"]');
    expect(aquariusG).not.toBeNull();
    expect(aquariusG?.getAttribute("aria-label")).toBe("水瓶座");
    expect(svgHost.querySelector("text")).toBeNull();

    const { container: spanHost } = render(<ZodiacGlyph sign="Scorpio" label="天蝎座" />);
    const span = spanHost.querySelector('.astro-zodiac-glyph[data-zodiac-sign="Scorpio"]');
    expect(span).not.toBeNull();
    expect(span?.querySelector("svg path")).not.toBeNull();
    // Must not render raw font letter "h" or purple emoji "♏"
    expect(span?.textContent).toBe("");
  });

  it("draws zodiac glyphs onto Canvas2D safely in headless environments", () => {
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      fillStyle: "",
      shadowColor: "",
      shadowBlur: 0,
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D;

    const ok = drawZodiacGlyphOnCanvas(mockCtx, "Pisces", {
      x: 128,
      y: 128,
      size: 160,
      color: "#89A8DC",
      shadowColor: "#000000",
      shadowBlur: 12,
    });
    expect(ok).toBe(true);
    expect(mockCtx.save).toHaveBeenCalledTimes(1);
    expect(mockCtx.restore).toHaveBeenCalledTimes(1);
    expect(mockCtx.fill).toHaveBeenCalled();

    const invalid = drawZodiacGlyphOnCanvas(mockCtx, "NotASign", {
      x: 0,
      y: 0,
      size: 24,
      color: "#fff",
    });
    expect(invalid).toBe(false);
  });
});
