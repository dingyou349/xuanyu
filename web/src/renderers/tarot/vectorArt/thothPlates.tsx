import React from "react";
import { ElementIcon, resolveElementGlyph } from "../../../components/shared/ElementIcon";
import { PlanetIcon, resolvePlanetGlyph } from "../../../components/shared/PlanetIcon";
import { ZodiacIcon, resolveZodiacSign } from "../../../components/shared/ZodiacIcon";
import { scaleColor, minorScaleColor } from "../engine/colorScales.js";
import type { TarotCardRecord } from "../tarotTypes";
import { ThothMajorArt } from "./thothMajorPlates";

const HEBREW_GLYPH: Record<string, string> = {
  Aleph: "א", Beth: "ב", Gimel: "ג", Daleth: "ד", Heh: "ה", Vav: "ו",
  Zayin: "ז", Cheth: "ח", Teth: "ט", Yod: "י", Kaph: "כ", Lamed: "ל",
  Mem: "מ", Nun: "נ", Samekh: "ס", Ayin: "ע", Peh: "פ", Tzaddi: "צ",
  Qoph: "ק", Resh: "ר", Shin: "ש", Tav: "ת",
};

function renderThothAstroSymbol(raw: unknown): React.ReactNode {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const zodiac = resolveZodiacSign(raw);
  if (zodiac) return <ZodiacIcon sign={zodiac.id} size="0.95em" />;
  const planet = resolvePlanetGlyph(raw);
  if (planet) return <PlanetIcon planet={planet.id} size="0.95em" />;
  const elem = resolveElementGlyph(raw);
  if (elem) return <ElementIcon element={elem.id} size="0.95em" />;
  return null;
}

const THOTH_NUMERAL: Record<string, string> = {
  the_fool: "0", the_magician: "I", high_priestess: "II", the_empress: "III",
  the_emperor: "IV", the_hierophant: "V", the_lovers: "VI", the_chariot: "VII",
  justice: "VIII", the_hermit: "IX", wheel_of_fortune: "X", strength: "XI",
  hanged_man: "XII", death: "XIII", temperance: "XIV", the_devil: "XV",
  the_tower: "XVI", the_star: "XVII", the_moon: "XVIII", the_sun: "XIX",
  judgement: "XX", the_world: "XXI",
};

const THOTH_TITLE: Record<string, string> = {
  the_fool: "THE FOOL", the_magician: "THE MAGUS", high_priestess: "THE PRIESTESS",
  the_empress: "THE EMPRESS", the_emperor: "THE EMPEROR", the_hierophant: "THE HIEROPHANT",
  the_lovers: "THE LOVERS", the_chariot: "THE CHARIOT", justice: "ADJUSTMENT",
  the_hermit: "THE HERMIT", wheel_of_fortune: "FORTUNE", strength: "LUST",
  hanged_man: "THE HANGED MAN", death: "DEATH", temperance: "ART",
  the_devil: "THE DEVIL", the_tower: "THE TOWER", the_star: "THE STAR",
  the_moon: "THE MOON", the_sun: "THE SUN", judgement: "THE AEON", the_world: "THE UNIVERSE",
};

const SUIT_ACCENT: Record<string, { primary: string; glow: string; dark: string }> = {
  wands: { primary: "#E88B42", glow: "rgba(232, 139, 66, 0.24)", dark: "#29140D" },
  cups: { primary: "#5CA8E6", glow: "rgba(92, 168, 230, 0.24)", dark: "#0D1A2B" },
  swords: { primary: "#D8C96E", glow: "rgba(216, 201, 110, 0.22)", dark: "#171B24" },
  pentacles: { primary: "#6CC48F", glow: "rgba(108, 196, 143, 0.22)", dark: "#0F2019" },
};

// Authentic Kabbalistic / Thoth geometric pip coordinates on viewBox 0 0 120 156
const PIP_LAYOUTS: Record<number, [number, number][]> = {
  2: [[40, 78], [80, 78]],
  3: [[60, 44], [36, 102], [84, 102]],
  4: [[38, 48], [82, 48], [38, 108], [82, 108]],
  5: [[36, 44], [84, 44], [60, 78], [36, 112], [84, 112]],
  6: [[60, 36], [34, 58], [86, 58], [34, 98], [86, 98], [60, 120]],
  7: [[60, 34], [34, 54], [86, 54], [60, 78], [34, 102], [86, 102], [60, 122]],
  8: [[36, 36], [84, 36], [28, 66], [92, 66], [28, 94], [92, 94], [36, 122], [84, 122]],
  9: [[34, 38], [60, 38], [86, 38], [34, 78], [60, 78], [86, 78], [34, 118], [60, 118], [86, 118]],
  // Exact Tree of Life 10 Sephiroth positions!
  10: [[60, 26], [86, 44], [34, 44], [86, 70], [34, 70], [60, 82], [86, 102], [34, 102], [60, 116], [60, 134]],
};

function ThothPipSymbol({ suit, cx, cy, scale = 1, accent }: { suit: string; cx: number; cy: number; scale?: number; accent: string }) {
  return (
    <g transform={`translate(${cx},${cy}) scale(${scale})`}>
      {suit === "wands" && (
        <>
          <line x1="0" y1="-15" x2="0" y2="15" stroke={accent} strokeWidth="2.1" strokeLinecap="round" />
          <path d="M0 -18 C-4 -11,-4 -5,0 -1 C4 -5,4 -11,0 -18 Z" fill={accent} fillOpacity="0.82" />
          <path d="M-5 3 L5 -3 M-4 9 L4 4" stroke="#F6E2B3" strokeWidth="1" strokeOpacity="0.7" />
          <circle cx="0" cy="15" r="2.2" fill={accent} />
        </>
      )}
      {suit === "cups" && (
        <>
          <path d="M-9 -9 H9 C8 2,4 6,0 7 C-4 6,-8 2,-9 -9 Z" fill={accent} fillOpacity="0.32" stroke={accent} strokeWidth="1.6" />
          <path d="M-6 -12 Q0 -17 6 -12" stroke="#DCEEFF" strokeWidth="1.1" fill="none" />
          <line x1="0" y1="7" x2="0" y2="13" stroke={accent} strokeWidth="1.8" />
          <path d="M-6 15 H6" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {suit === "swords" && (
        <>
          <path d="M0 -17 L3.2 6 H-3.2 Z" fill={accent} fillOpacity="0.34" stroke={accent} strokeWidth="1.3" />
          <line x1="0" y1="-16" x2="0" y2="14" stroke="#FFF4D6" strokeWidth="1.1" />
          <path d="M-8 6 Q0 9 8 6" stroke={accent} strokeWidth="1.9" fill="none" strokeLinecap="round" />
          <circle cx="0" cy="15" r="2.2" fill={accent} />
        </>
      )}
      {suit === "pentacles" && (
        <>
          <circle cx="0" cy="0" r="11.5" fill={accent} fillOpacity="0.2" stroke={accent} strokeWidth="1.6" />
          <circle cx="0" cy="0" r="8" fill="none" stroke="#F6E2B3" strokeWidth="0.9" strokeOpacity="0.7" />
          <polygon points="0,-7 2.2,-2.2 7,0 2.2,2.2 0,7 -2.2,2.2 -7,0 -2.2,-2.2" fill={accent} fillOpacity="0.72" />
        </>
      )}
    </g>
  );
}

function ThothCourtArt({ suit, court, accent }: { suit: string; court: string; accent: string }) {
  const rank = court.toLowerCase();
  const isKing = rank === "king";
  const isQueen = rank === "queen";
  const isKnight = rank === "knight";
  return (
    <g>
      {/* Art-Deco Heraldic Diamond Shield */}
      <polygon points="60,20 100,78 60,136 20,78" fill={accent} fillOpacity="0.14" stroke={accent} strokeWidth="1.7" />
      <polygon points="60,30 90,78 60,126 30,78" fill="none" stroke="#F6E2B3" strokeOpacity="0.45" strokeWidth="1" />
      {/* Rank Crown / Crest at Top */}
      {isKing && (
        <path d="M40 46 L46 32 L54 40 L60 28 L66 40 L74 32 L80 46 Z" fill={accent} fillOpacity="0.65" stroke="#FFF2C8" strokeWidth="1.4" />
      )}
      {isQueen && (
        <path d="M42 46 Q60 24 78 46 L72 48 Q60 36 48 48 Z" fill={accent} fillOpacity="0.6" stroke="#FFF2C8" strokeWidth="1.4" />
      )}
      {isKnight && (
        <polygon points="60,28 74,44 60,52 46,44" fill={accent} fillOpacity="0.62" stroke="#FFF2C8" strokeWidth="1.4" />
      )}
      {!isKing && !isQueen && !isKnight && (
        <path d="M46 46 Q60 34 74 46 M60 30 V44" fill="none" stroke="#FFF2C8" strokeWidth="1.8" strokeLinecap="round" />
      )}
      <ThothPipSymbol suit={suit} cx={60} cy={84} scale={1.75} accent={accent} />
    </g>
  );
}

export function ThothVectorFace({
  card,
  isReversed = false,
  compact = false,
}: {
  card: TarotCardRecord;
  isReversed?: boolean;
  compact?: boolean;
}) {
  const sid = String(card.sid || "");
  const isMajor = card.arcana === "major" || (typeof card.arcana === "string" && card.arcana.endsWith("_trump"));
  const suit = String(card.suit || "").toLowerCase();
  const court = card.court ? String(card.court).toLowerCase() : null;
  const num = Number.isInteger(card.number) ? Number(card.number) : null;

  const kingCol = isMajor ? scaleColor(card, "king") : minorScaleColor(card, "king");
  const queenCol = isMajor ? scaleColor(card, "queen") : minorScaleColor(card, "queen");
  const princeCol = isMajor ? scaleColor(card, "prince") : minorScaleColor(card, "prince");
  const princessCol = isMajor ? scaleColor(card, "princess") : minorScaleColor(card, "princess");

  const suitPalette = SUIT_ACCENT[suit] || { primary: "#DFBE7D", glow: "rgba(223,190,125,0.22)", dark: "#171828" };
  const primaryAccent = isMajor ? (kingCol?.hex || "#DFBE7D") : suitPalette.primary;
  const secondaryAccent = isMajor ? (queenCol?.hex || "#9CC4E8") : (minorScaleColor(card)?.hex || "#F5E2B4");

  const topLeft = isMajor
    ? THOTH_NUMERAL[sid] || String(num ?? "✦")
    : court
      ? ({ king: "KN", queen: "QN", knight: "PR", page: "PS" }[court] || court.slice(0, 2).toUpperCase())
      : num === 1
        ? "ACE"
        : String(num ?? "✦");

  const hebGlyph = typeof card.hebrew === "string" ? HEBREW_GLYPH[card.hebrew] || "" : "";
  const majorAstroNode = isMajor ? renderThothAstroSymbol(card.astro) : null;
  const decanPlanetNode = !isMajor ? renderThothAstroSymbol(card.decanPlanet) : null;
  const decanSignNode = !isMajor ? renderThothAstroSymbol(card.decanSign) : null;
  const astroNode: React.ReactNode = majorAstroNode ? (
    majorAstroNode
  ) : decanPlanetNode || decanSignNode ? (
    <>
      {decanPlanetNode}
      {decanSignNode}
    </>
  ) : null;
  const fallbackEl: React.ReactNode =
    renderThothAstroSymbol(card.element) ?? <ElementIcon element="spirit" size="0.9em" />;
  const topRightNode: React.ReactNode = hebGlyph || astroNode ? <>{hebGlyph}{astroNode}</> : fallbackEl;

  const footTitle = isMajor
    ? THOTH_TITLE[sid] || String(card.name_en || "")
    : !court && card.decanTitle && num && num >= 2
      ? String(card.decanTitle).toUpperCase()
      : String(card.name_en || "").toUpperCase();

  const pipCoords = !isMajor && !court && num && num >= 2 && num <= 10 ? PIP_LAYOUTS[num] : null;
  const pipScale = num && num >= 9 ? 0.72 : num && num >= 7 ? 0.8 : num && num >= 5 ? 0.9 : 1.05;

  const scaleSwatches = [kingCol?.hex, queenCol?.hex, princeCol?.hex, princessCol?.hex].filter(Boolean) as string[];

  return (
    <span
      className={`tarot-vector-face tarot-vector-thoth${isReversed ? " is-reversed-face" : ""}`}
      style={{
        ["--thoth-accent" as string]: primaryAccent,
        ["--thoth-bg-dark" as string]: isMajor ? "#131423" : suitPalette.dark,
      }}
      aria-hidden="true"
    >
      <span className="tarot-vector-face-top">
        <span>{topLeft}</span>
        <span className="tarot-thoth-glyphs">{topRightNode}</span>
      </span>

      <span className="tarot-vector-face-emblem">
        <svg viewBox="0 0 120 156" className="tarot-vector-plate-svg" fill="none" aria-hidden="true">
          {/* Art-Deco geometric corner brackets */}
          <path d="M8 20 V8 H20 M100 8 H112 V20 M112 136 V148 H100 M20 148 H8 V136" stroke={primaryAccent} strokeOpacity="0.52" strokeWidth="1.3" />
          {isMajor ? (
            <ThothMajorArt sid={sid} accent={primaryAccent} secondary={secondaryAccent} />
          ) : court ? (
            <ThothCourtArt suit={suit} court={court} accent={primaryAccent} />
          ) : num === 1 ? (
            <g>
              <circle cx="60" cy="78" r="38" fill={primaryAccent} fillOpacity="0.16" stroke={primaryAccent} strokeWidth="1.5" strokeDasharray="4 3" />
              <circle cx="60" cy="78" r="24" fill="none" stroke="#F6E2B3" strokeOpacity="0.45" strokeWidth="1.1" />
              <ThothPipSymbol suit={suit} cx={60} cy={78} scale={2.35} accent={primaryAccent} />
            </g>
          ) : pipCoords ? (
            <g>
              {pipCoords.map(([px, py], i) => (
                <ThothPipSymbol key={i} suit={suit} cx={px} cy={py} scale={pipScale} accent={primaryAccent} />
              ))}
            </g>
          ) : (
            <ThothPipSymbol suit={suit} cx={60} cy={78} scale={2} accent={primaryAccent} />
          )}
        </svg>
      </span>

      {!compact ? (
        <span className="tarot-vector-face-foot">
          {scaleSwatches.length > 0 ? (
            <span className="tarot-thoth-scale-bar">
              {scaleSwatches.map((hex, i) => (
                <span key={i} style={{ background: hex }} />
              ))}
            </span>
          ) : null}
          {footTitle ? <span className="tarot-vector-face-en">{footTitle}</span> : null}
        </span>
      ) : null}
    </span>
  );
}
