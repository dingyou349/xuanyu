import React from "react";
import { ElementIcon, resolveElementGlyph } from "../../components/shared/ElementIcon";
import { ThothVectorFace } from "./vectorArt/thothPlates";
import { KipperVectorFace } from "./vectorArt/kipperPlates";
import type { TarotCardRecord } from "./tarotTypes";

const ROMAN_NUMERALS = [
  "0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
  "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI",
];

const COURT_TAG: Record<string, string> = {
  page: "PG",
  knight: "KN",
  queen: "QN",
  king: "KG",
  princess: "PR",
  prince: "PN",
};

function topLeftCode(card: TarotCardRecord): string {
  const arcana = String(card.arcana || "");
  if (arcana === "major" || arcana.endsWith("_trump")) {
    if (typeof card.number === "number" && Number.isInteger(card.number) && card.number >= 0 && card.number < ROMAN_NUMERALS.length) {
      return ROMAN_NUMERALS[card.number];
    }
    return card.number != null ? String(card.number) : "✦";
  }
  if (card.court) {
    return COURT_TAG[String(card.court).toLowerCase()] || String(card.court).slice(0, 2).toUpperCase();
  }
  if (typeof card.number === "number" && Number.isInteger(card.number)) {
    return card.number === 1 ? "A" : String(card.number);
  }
  return card.symbol ? String(card.symbol) : "✦";
}

function renderTopRightInsignia(card: TarotCardRecord): React.ReactNode {
  const elemSpec =
    (typeof card.element === "string" ? resolveElementGlyph(card.element) : null) ??
    (typeof card.suit === "string" ? resolveElementGlyph(card.suit) : null);
  const hebrew = typeof card.hebrew === "string" && card.hebrew ? card.hebrew : "";
  if (elemSpec && hebrew) {
    return (
      <>
        <ElementIcon element={elemSpec.id} size="0.95em" /> {hebrew.slice(0, 3)}
      </>
    );
  }
  if (hebrew) return hebrew.slice(0, 4);
  if (elemSpec) return <ElementIcon element={elemSpec.id} size="0.95em" />;
  return <ElementIcon element="spirit" size="0.9em" />;
}

function SuitEmblemSvg({ card, renaissance = false }: { card: TarotCardRecord; renaissance?: boolean }) {
  const suit = String(card.suit || "").toLowerCase();
  const arcana = String(card.arcana || "").toLowerCase();
  const sid = String(card.sid || "");

  if (renaissance) {
    return (
      <svg viewBox="0 0 100 132" className="tarot-vector-plate-svg" fill="none" aria-hidden="true">
        {/* Florentine Gothic trefoil arch + punchwork diaper frame */}
        <path
          d="M12 122 V42 C12 24,28 14,50 10 C72 14,88 24,88 42 V122 Z"
          fill="#2B2113"
          fillOpacity="0.64"
          stroke="#E5C068"
          strokeWidth="1.8"
        />
        <path
          d="M18 116 V44 C18 30,32 22,50 18 C68 22,82 30,82 44 V116 Z"
          fill="none"
          stroke="#E5C068"
          strokeOpacity="0.45"
          strokeWidth="0.9"
          strokeDasharray="2.5 2.5"
        />
        {sid === "the_devil" && (
          <g stroke="#F0CF7A" strokeWidth="1.7">
            <path d="M28 42 C30 58,42 62,50 62 C58 62,70 58,72 42" fill="none" strokeLinecap="round" />
            <polygon points="50,48 56,64 72,64 59,74 64,90 50,80 36,90 41,74 28,64 44,64" fill="#A63A2E" fillOpacity="0.55" />
          </g>
        )}
        {sid === "the_tower" && (
          <g stroke="#F0CF7A" strokeWidth="1.7">
            <rect x="37" y="54" width="26" height="54" fill="#8C3B2B" fillOpacity="0.48" />
            <path d="M33 50 L41 38 L50 46 L59 38 L67 50 Z" fill="#E5C068" fillOpacity="0.65" />
            <polyline points="78,24 54,48 64,52 38,76" fill="none" stroke="#FFF0B8" strokeWidth="2.4" />
          </g>
        )}
        {sid !== "the_devil" && sid !== "the_tower" && (suit === "swords" || suit === "cups" || suit === "pentacles" || suit === "wands") && (
          <g transform="translate(10,16)">
            <SuitEmblemSvg card={card} renaissance={false} />
          </g>
        )}
        {sid !== "the_devil" && sid !== "the_tower" && (arcana === "major" || arcana.endsWith("_trump")) && (
          <g>
            <circle cx="50" cy="68" r="22" fill="#E5C068" fillOpacity="0.2" stroke="#F0CF7A" strokeWidth="1.5" />
            <path d="M50 38 L54 62 L76 68 L54 74 L50 98 L46 74 L24 68 L46 62 Z" fill="#F0CF7A" fillOpacity="0.65" />
          </g>
        )}
      </svg>
    );
  }

  if (suit === "wands" || suit === "clubs") {
    return (
      <svg viewBox="0 0 80 100" className="tarot-vector-face-svg" fill="none" aria-hidden="true">
        <line x1="40" y1="14" x2="40" y2="88" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M40 12 C33 22, 33 32, 40 38 C47 32, 47 22, 40 12 Z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.4" />
        <path d="M40 44 C31 40, 25 46, 29 53 M40 58 C49 54, 55 60, 51 67" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="40" cy="88" r="3" fill="currentColor" />
      </svg>
    );
  }
  if (suit === "cups" || suit === "hearts") {
    return (
      <svg viewBox="0 0 80 100" className="tarot-vector-face-svg" fill="none" aria-hidden="true">
        <path d="M22 24 H58 C57 46, 48 56, 40 58 C32 56, 23 46, 22 24 Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.7" />
        <line x1="40" y1="58" x2="40" y2="80" stroke="currentColor" strokeWidth="2.2" />
        <path d="M26 84 C31 79, 49 79, 54 84 Z" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.5" />
        <path d="M29 18 Q40 10 51 18" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.2" />
      </svg>
    );
  }
  if (suit === "swords" || suit === "spades") {
    return (
      <svg viewBox="0 0 80 100" className="tarot-vector-face-svg" fill="none" aria-hidden="true">
        <path d="M40 10 L45 64 H35 Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.5" />
        <line x1="40" y1="14" x2="40" y2="84" stroke="currentColor" strokeWidth="1.6" />
        <path d="M22 64 Q40 70 58 64" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="40" cy="86" r="4" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (suit === "pentacles" || suit === "disks" || suit === "coins" || suit === "diamonds") {
    return (
      <svg viewBox="0 0 80 100" className="tarot-vector-face-svg" fill="none" aria-hidden="true">
        <circle cx="40" cy="50" r="26" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="40" cy="50" r="21" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.9" />
        <polygon
          points="40,28 45.5,44 62,44 48.5,53.5 53.5,69.5 40,60 26.5,69.5 31.5,53.5 18,44 34.5,44"
          fill="currentColor"
          fillOpacity="0.24"
          stroke="currentColor"
          strokeWidth="1.3"
        />
      </svg>
    );
  }
  if (arcana === "major" || arcana.endsWith("_trump")) {
    return (
      <svg viewBox="0 0 80 100" className="tarot-vector-face-svg" fill="none" aria-hidden="true">
        <circle cx="40" cy="50" r="24" stroke="currentColor" strokeOpacity="0.48" strokeWidth="1.2" strokeDasharray="2.5 2.5" />
        <circle cx="40" cy="50" r="15" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.5" />
        <path
          d="M40 16 L43.5 42 L68 50 L43.5 58 L40 84 L36.5 58 L12 50 L36.5 42 Z"
          fill="currentColor"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.2"
        />
        <circle cx="40" cy="50" r="3.5" fill="currentColor" />
      </svg>
    );
  }
  return <span className="tarot-vector-face-glyph">{card.symbol || "✦"}</span>;
}

export interface TarotVectorCardFaceProps {
  card: TarotCardRecord;
  deckId?: string;
  isReversed?: boolean;
  compact?: boolean;
}

/**
 * High-art esoteric vector card faces:
 * - Thoth: 78 bespoke Art-Deco plates (22 unique Major plates + exact geometric pip formations + 4-Color-Scale bars)
 * - Kipper: 36 unique 19th-century Victorian parlor gilded medallion vignettes
 * - Visconti / Minchiate historical gaps: Florentine Renaissance illuminated gold-leaf补面 plates
 * - Symbol mode / fallback: dark-gold occult foil emblem face
 */
export function TarotVectorCardFace({
  card,
  deckId,
  isReversed = false,
  compact = false,
}: TarotVectorCardFaceProps) {
  if (deckId === "thoth") {
    return <ThothVectorFace card={card} isReversed={isReversed} compact={compact} />;
  }
  if (deckId === "kipper" || card?.arcana === "kipper") {
    return <KipperVectorFace card={card} isReversed={isReversed} compact={compact} />;
  }

  const isRenaissanceGap = deckId === "visconti" || deckId === "minchiate";
  const code = topLeftCode(card);
  const insignia = renderTopRightInsignia(card);
  const enName = typeof card.name_en === "string" ? card.name_en : "";

  return (
    <span
      className={`tarot-vector-face${isRenaissanceGap ? " tarot-vector-renaissance" : ""}${isReversed ? " is-reversed-face" : ""}`}
      aria-hidden="true"
    >
      <span className="tarot-vector-face-top">
        <span>{code}</span>
        <span>{insignia}</span>
      </span>
      <span className="tarot-vector-face-emblem">
        <SuitEmblemSvg card={card} renaissance={isRenaissanceGap} />
      </span>
      {!compact && (enName || isRenaissanceGap) ? (
        <span className="tarot-vector-face-foot">
          {isRenaissanceGap ? (
            <span className="tarot-vector-gap-badge">馆藏原佚 · 补面</span>
          ) : null}
          {enName ? <span className="tarot-vector-face-en">{enName}</span> : null}
        </span>
      ) : null}
    </span>
  );
}
