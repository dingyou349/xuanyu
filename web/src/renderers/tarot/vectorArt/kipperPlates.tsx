import React from "react";
import type { TarotCardRecord } from "../tarotTypes";

/**
 * 36 bespoke Victorian parlor gilded-medallion SVG vignettes for the
 * 19th-century German Kipperkarten oracle deck (kipper_01 .. kipper_36).
 */
function KipperSceneSvg({ num, ink, gold, accent }: { num: number; ink: string; gold: string; accent: string }) {
  switch (num) {
    case 1: // Main Man — Top hat gentleman cameo
      return (
        <g>
          <rect x="44" y="24" width="32" height="22" rx="2" fill={ink} />
          <line x1="34" y1="46" x2="86" y2="46" stroke={ink} strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="60" cy="64" r="15" fill={gold} fillOpacity="0.28" stroke={ink} strokeWidth="2" />
          <circle cx="65" cy="63" r="4.5" fill="none" stroke={accent} strokeWidth="1.5" />
          <path d="M36 112 C38 88,50 82,60 82 C70 82,82 88,84 112 Z" fill={ink} fillOpacity="0.86" />
          <polygon points="56,82 64,82 60,96" fill="#F8F0DC" />
        </g>
      );
    case 2: // Main Woman — Victorian lady cameo
      return (
        <g>
          <circle cx="60" cy="34" r="9" fill={ink} />
          <circle cx="60" cy="56" r="15" fill={gold} fillOpacity="0.28" stroke={ink} strokeWidth="2" />
          <path d="M45 54 Q60 40 75 54" fill={ink} />
          <path d="M34 112 C38 86,48 76,60 76 C72 76,82 86,86 112 Z" fill={accent} fillOpacity="0.65" stroke={ink} strokeWidth="1.8" />
          <path d="M51 77 Q60 85 69 77" fill="none" stroke="#F8F0DC" strokeWidth="1.8" strokeDasharray="2 2.5" />
        </g>
      );
    case 3: // Marriage — Twin interlocking golden rings & myrtle
      return (
        <g>
          <circle cx="48" cy="70" r="21" fill="none" stroke={gold} strokeWidth="4.2" />
          <circle cx="72" cy="70" r="21" fill="none" stroke={ink} strokeWidth="3.2" />
          <circle cx="72" cy="70" r="21" fill="none" stroke={gold} strokeWidth="1.6" />
          <polygon points="60,36 65,44 60,50 55,44" fill={accent} />
          <path d="M32 104 Q60 92 88 104" fill="none" stroke={ink} strokeWidth="1.8" />
        </g>
      );
    case 4: // Meeting — Two parlor teacups & lantern
      return (
        <g>
          <path d="M26 74 H54 C53 90,46 96,40 96 C34 96,27 90,26 74 Z" fill={gold} fillOpacity="0.35" stroke={ink} strokeWidth="1.8" />
          <path d="M66 74 H94 C93 90,86 96,80 96 C74 96,67 90,66 74 Z" fill={accent} fillOpacity="0.3" stroke={ink} strokeWidth="1.8" />
          <line x1="22" y1="100" x2="98" y2="100" stroke={ink} strokeWidth="2" />
          <path d="M40 66 Q44 58 40 52 M80 66 Q76 58 80 52" fill="none" stroke={gold} strokeWidth="1.6" />
          <polygon points="60,26 70,40 60,52 50,40" fill={gold} fillOpacity="0.45" stroke={ink} strokeWidth="1.5" />
        </g>
      );
    case 5: // Good Lord — Elder with laurel wreath
      return (
        <g>
          <circle cx="60" cy="56" r="16" fill={gold} fillOpacity="0.24" stroke={ink} strokeWidth="2" />
          <path d="M46 60 C46 76,54 82,60 82 C66 82,74 76,74 60" fill={ink} fillOpacity="0.22" stroke={ink} strokeWidth="1.8" />
          <path d="M34 112 C38 88,48 84,60 84 C72 84,82 88,86 112 Z" fill={ink} fillOpacity="0.82" />
          <path d="M30 46 Q42 26 60 28 Q78 26 90 46" fill="none" stroke={accent} strokeWidth="2.2" />
        </g>
      );
    case 6: // Good Lady — Gracious bonnet & rose
      return (
        <g>
          <path d="M36 56 C36 30,84 30,84 56" fill={accent} fillOpacity="0.26" stroke={ink} strokeWidth="2" />
          <circle cx="60" cy="60" r="14" fill={gold} fillOpacity="0.25" stroke={ink} strokeWidth="1.8" />
          <path d="M36 112 C40 86,48 78,60 78 C72 78,80 86,84 112 Z" fill={ink} fillOpacity="0.72" />
          <circle cx="76" cy="48" r="6" fill={accent} stroke={ink} strokeWidth="1.3" />
        </g>
      );
    case 7: // Pleasant Letter — Wax-sealed envelope & quill
      return (
        <g>
          <rect x="24" y="48" width="72" height="48" rx="3" fill="#FAF4E4" stroke={ink} strokeWidth="2" />
          <polyline points="24,48 60,76 96,48" fill="none" stroke={ink} strokeWidth="1.8" />
          <circle cx="60" cy="76" r="7.5" fill={accent} stroke={ink} strokeWidth="1.4" />
          <path d="M74 44 C84 26,96 22,100 22 C94 34,86 44,74 52 Z" fill={gold} stroke={ink} strokeWidth="1.3" />
        </g>
      );
    case 8: // False Person — Venetian half-mask
      return (
        <g>
          <path d="M24 58 C34 40,52 42,60 52 C68 42,86 40,96 58 C92 78,74 86,60 76 C46 86,28 78,24 58 Z" fill={ink} fillOpacity="0.82" stroke={gold} strokeWidth="2" />
          <ellipse cx="44" cy="60" rx="8" ry="4.5" fill="#FAF4E4" />
          <ellipse cx="76" cy="60" rx="8" ry="4.5" fill="#FAF4E4" />
          <line x1="92" y1="68" x2="96" y2="112" stroke={gold} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      );
    case 9: // Change — Turning compass & twin swallows
      return (
        <g>
          <circle cx="60" cy="70" r="30" fill="none" stroke={ink} strokeWidth="1.8" strokeDasharray="5 4" />
          <path d="M40 52 A26 26 0 0 1 82 54" fill="none" stroke={accent} strokeWidth="2.6" />
          <polygon points="84,56 76,46 86,44" fill={accent} />
          <path d="M80 88 A26 26 0 0 1 38 86" fill="none" stroke={gold} strokeWidth="2.6" />
          <polygon points="36,84 44,94 34,96" fill={gold} />
          <circle cx="60" cy="70" r="7" fill={ink} />
        </g>
      );
    case 10: // Journey — Coach wheel & winding road
      return (
        <g>
          <circle cx="60" cy="66" r="28" fill="none" stroke={ink} strokeWidth="3.2" />
          <circle cx="60" cy="66" r="6" fill={gold} stroke={ink} strokeWidth="1.8" />
          {[0, 45, 90, 135].map((a) => (
            <line key={a} x1="60" y1="38" x2="60" y2="94" stroke={ink} strokeWidth="1.8" transform={`rotate(${a} 60 66)`} />
          ))}
          <path d="M22 108 Q60 98 98 108" fill="none" stroke={accent} strokeWidth="2.2" />
        </g>
      );
    case 11: // Lots of Money — Overflowing treasury coins & sack
      return (
        <g>
          <path d="M38 54 C30 72,30 100,60 102 C90 100,90 72,82 54 L72 44 H48 Z" fill={gold} fillOpacity="0.4" stroke={ink} strokeWidth="2" />
          <path d="M44 34 L52 44 H68 L76 34" fill="none" stroke={ink} strokeWidth="2" />
          <ellipse cx="42" cy="96" rx="11" ry="5" fill={gold} stroke={ink} strokeWidth="1.5" />
          <ellipse cx="64" cy="102" rx="11" ry="5" fill={gold} stroke={ink} strokeWidth="1.5" />
          <ellipse cx="80" cy="94" rx="11" ry="5" fill={gold} stroke={ink} strokeWidth="1.5" />
        </g>
      );
    case 12: // Rich Girl — Lace parasol & jewel pendant
      return (
        <g>
          <path d="M24 62 Q60 22 96 62 Z" fill={accent} fillOpacity="0.34" stroke={ink} strokeWidth="2" />
          <line x1="60" y1="34" x2="60" y2="108" stroke={ink} strokeWidth="2.2" />
          <path d="M60 108 C60 116,52 116,52 110" fill="none" stroke={gold} strokeWidth="2.2" />
          <polygon points="60,72 68,82 60,92 52,82" fill={gold} stroke={ink} strokeWidth="1.4" />
        </g>
      );
    case 13: // Rich Lord — Pocket watch & sovereign crest
      return (
        <g>
          <circle cx="60" cy="74" r="26" fill={gold} fillOpacity="0.32" stroke={ink} strokeWidth="2.4" />
          <circle cx="60" cy="74" r="20" fill="#FAF4E4" stroke={gold} strokeWidth="1.4" />
          <circle cx="60" cy="40" r="6" fill="none" stroke={ink} strokeWidth="2.2" />
          <line x1="60" y1="74" x2="60" y2="60" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
          <line x1="60" y1="74" x2="72" y2="78" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 14: // Sad News — Black-edged letter & willow
      return (
        <g>
          <rect x="26" y="54" width="68" height="44" fill="#FAF4E4" stroke={ink} strokeWidth="4" />
          <polyline points="26,54 60,78 94,54" fill="none" stroke={ink} strokeWidth="1.8" />
          <path d="M36 32 Q60 24 84 32 M44 30 Q40 44 38 48 M76 30 Q80 44 82 48" fill="none" stroke={accent} strokeWidth="1.6" />
        </g>
      );
    case 15: // Love & Success — Crowned heart & rose rays
      return (
        <g>
          <path d="M60 102 C32 82,24 62,36 48 C46 38,56 46,60 54 C64 46,74 38,84 48 C96 62,88 82,60 102 Z" fill={accent} fillOpacity="0.65" stroke={ink} strokeWidth="2" />
          <path d="M44 38 L50 26 L60 34 L70 26 L76 38 Z" fill={gold} stroke={ink} strokeWidth="1.4" />
        </g>
      );
    case 16: // His Thoughts — Contemplative crescent & star bubble
      return (
        <g>
          <path d="M32 68 C26 52,42 36,60 38 C78 36,94 52,88 68 C94 82,78 90,64 86 C52 92,34 84,32 68 Z" fill={gold} fillOpacity="0.22" stroke={ink} strokeWidth="1.8" />
          <path d="M54 54 A12 12 0 1 0 70 70 A9 9 0 1 1 54 54 Z" fill={ink} />
          <circle cx="44" cy="98" r="5" fill={gold} stroke={ink} strokeWidth="1.3" />
          <circle cx="36" cy="108" r="3" fill={gold} stroke={ink} strokeWidth="1.2" />
        </g>
      );
    case 17: // A Gift — Ribboned keepsake box
      return (
        <g>
          <rect x="30" y="54" width="60" height="50" rx="3" fill={gold} fillOpacity="0.34" stroke={ink} strokeWidth="2" />
          <line x1="60" y1="54" x2="60" y2="104" stroke={accent} strokeWidth="4" />
          <line x1="30" y1="76" x2="90" y2="76" stroke={accent} strokeWidth="4" />
          <path d="M60 54 C44 34,34 46,48 54 M60 54 C76 34,86 46,72 54" fill="none" stroke={accent} strokeWidth="2.4" />
        </g>
      );
    case 18: // A Child — Daisy blossom & crescent cradle
      return (
        <g>
          <circle cx="60" cy="58" r="10" fill={gold} stroke={ink} strokeWidth="1.6" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <ellipse key={a} cx="60" cy="39" rx="4.5" ry="9" fill="#FAF4E4" stroke={ink} strokeWidth="1.3" transform={`rotate(${a} 60 58)`} />
          ))}
          <path d="M32 94 Q60 116 88 94" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
    case 19: // Bereavement — Classical urn & cypress silhouette
      return (
        <g>
          <path d="M44 46 H76 C74 68,78 80,68 90 H52 C42 80,46 68,44 46 Z" fill={ink} fillOpacity="0.72" stroke={gold} strokeWidth="1.8" />
          <line x1="60" y1="90" x2="60" y2="104" stroke={ink} strokeWidth="3" />
          <rect x="44" y="104" width="32" height="6" fill={ink} />
          <path d="M60 28 C54 36,54 42,60 44 C66 42,66 36,60 28 Z" fill={gold} />
        </g>
      );
    case 20: // House — Bavarian gabled house
      return (
        <g>
          <polygon points="22,64 60,30 98,64" fill={accent} fillOpacity="0.6" stroke={ink} strokeWidth="2.2" />
          <rect x="32" y="64" width="56" height="44" fill="#FAF4E4" stroke={ink} strokeWidth="2" />
          <rect x="52" y="82" width="16" height="26" fill={ink} fillOpacity="0.75" />
          <rect x="38" y="72" width="10" height="10" fill={gold} stroke={ink} strokeWidth="1.2" />
          <rect x="72" y="72" width="10" height="10" fill={gold} stroke={ink} strokeWidth="1.2" />
        </g>
      );
    case 21: // Living Room — Parlor lamp & draped window
      return (
        <g>
          <rect x="26" y="34" width="68" height="72" fill={gold} fillOpacity="0.16" stroke={ink} strokeWidth="2" />
          <path d="M26 34 Q42 54 32 106 M94 34 Q78 54 88 106" fill="none" stroke={accent} strokeWidth="2.4" />
          <polygon points="46,66 74,66 68,48 52,48" fill={gold} fillOpacity="0.65" stroke={ink} strokeWidth="1.6" />
          <line x1="60" y1="66" x2="60" y2="96" stroke={ink} strokeWidth="2.4" />
          <line x1="48" y1="96" x2="72" y2="96" stroke={ink} strokeWidth="2.4" />
        </g>
      );
    case 22: // Military Person — Crossed sabres & plumed crest
      return (
        <g>
          <line x1="30" y1="36" x2="90" y2="104" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <line x1="90" y1="36" x2="30" y2="104" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="60" cy="68" r="16" fill={gold} fillOpacity="0.45" stroke={ink} strokeWidth="2" />
          <polygon points="60,56 64,65 73,65 66,70 68,79 60,74 52,79 54,70 47,65 56,65" fill={accent} />
        </g>
      );
    case 23: // Court — Neoclassical pediment & scales
      return (
        <g>
          <polygon points="24,46 60,26 96,46" fill={gold} fillOpacity="0.35" stroke={ink} strokeWidth="2" />
          <line x1="34" y1="46" x2="34" y2="104" stroke={ink} strokeWidth="3.2" />
          <line x1="60" y1="46" x2="60" y2="104" stroke={ink} strokeWidth="3.2" />
          <line x1="86" y1="46" x2="86" y2="104" stroke={ink} strokeWidth="3.2" />
          <rect x="22" y="104" width="76" height="6" fill={ink} />
        </g>
      );
    case 24: // Theft — Ornate skeleton key & dark shadow
      return (
        <g>
          <circle cx="42" cy="68" r="14" fill="none" stroke={ink} strokeWidth="3" />
          <line x1="56" y1="68" x2="94" y2="68" stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="78" y1="68" x2="78" y2="82" stroke={ink} strokeWidth="2.8" />
          <line x1="88" y1="68" x2="88" y2="79" stroke={ink} strokeWidth="2.8" />
          <path d="M26 102 Q60 88 94 102" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="3 3" />
        </g>
      );
    case 25: // High Honors — Royal eight-point order star medal
      return (
        <g>
          <rect x="50" y="24" width="20" height="26" fill={accent} fillOpacity="0.72" stroke={ink} strokeWidth="1.6" />
          <polygon
            points="60,46 67,62 84,60 72,72 82,88 66,82 60,100 54,82 38,88 48,72 36,60 53,62"
            fill={gold}
            fillOpacity="0.65"
            stroke={ink}
            strokeWidth="1.6"
          />
          <circle cx="60" cy="72" r="8" fill="#FAF4E4" stroke={ink} strokeWidth="1.4" />
        </g>
      );
    case 26: // Great Fortune — Radiant rising sun & four-leaf clover
      return (
        <g>
          {[0, 30, 60, 90, 120, 150].map((a) => (
            <line key={a} x1="60" y1="26" x2="60" y2="112" stroke={gold} strokeWidth="1.6" strokeOpacity="0.65" transform={`rotate(${a} 60 68)`} />
          ))}
          <circle cx="60" cy="68" r="22" fill={gold} fillOpacity="0.72" stroke={ink} strokeWidth="2" />
          <circle cx="60" cy="68" r="10" fill="#FFF9E6" />
        </g>
      );
    case 27: // Unexpected Money — Open coffer with sparkling coins
      return (
        <g>
          <rect x="28" y="66" width="64" height="38" rx="3" fill={ink} fillOpacity="0.78" stroke={gold} strokeWidth="2" />
          <path d="M28 66 L36 46 H84 L92 66" fill={gold} fillOpacity="0.38" stroke={ink} strokeWidth="1.8" />
          <circle cx="48" cy="40" r="6" fill={gold} stroke={ink} strokeWidth="1.4" />
          <circle cx="66" cy="34" r="7" fill={gold} stroke={ink} strokeWidth="1.4" />
          <circle cx="76" cy="52" r="5" fill={gold} stroke={ink} strokeWidth="1.4" />
        </g>
      );
    case 28: // Expectation — Brass parlor hourglass
      return (
        <g>
          <line x1="36" y1="30" x2="84" y2="30" stroke={ink} strokeWidth="3.2" />
          <line x1="36" y1="108" x2="84" y2="108" stroke={ink} strokeWidth="3.2" />
          <path d="M40 30 C40 58,56 64,60 69 C64 64,80 58,80 30" fill={gold} fillOpacity="0.3" stroke={ink} strokeWidth="2" />
          <path d="M40 108 C40 80,56 74,60 69 C64 74,80 80,80 108" fill={gold} fillOpacity="0.52" stroke={ink} strokeWidth="2" />
          <line x1="60" y1="68" x2="60" y2="96" stroke={gold} strokeWidth="1.8" strokeDasharray="2 2" />
        </g>
      );
    case 29: // Prison — Arched iron bars & lock
      return (
        <g>
          <path d="M30 108 V56 A30 30 0 0 1 90 56 V108 Z" fill={ink} fillOpacity="0.16" stroke={ink} strokeWidth="2.4" />
          {[42, 54, 66, 78].map((x) => (
            <line key={x} x1={x} y1="34" x2={x} y2="108" stroke={ink} strokeWidth="2.4" />
          ))}
          <line x1="30" y1="68" x2="90" y2="68" stroke={ink} strokeWidth="2.4" />
        </g>
      );
    case 30: // Legal Person — Parchment scroll & judicial gavel
      return (
        <g>
          <rect x="34" y="34" width="44" height="66" rx="4" fill="#FAF4E4" stroke={ink} strokeWidth="2" />
          <line x1="44" y1="48" x2="68" y2="48" stroke={ink} strokeWidth="1.6" />
          <line x1="44" y1="58" x2="68" y2="58" stroke={ink} strokeWidth="1.6" />
          <line x1="44" y1="68" x2="62" y2="68" stroke={ink} strokeWidth="1.6" />
          <circle cx="76" cy="88" r="11" fill={accent} fillOpacity="0.72" stroke={ink} strokeWidth="1.6" />
        </g>
      );
    case 31: // Short Illness — Apothecary phial & herb sprig
      return (
        <g>
          <path d="M52 34 H68 V48 L82 88 C84 98,76 106,60 106 C44 106,36 98,38 88 L52 48 Z" fill={accent} fillOpacity="0.28" stroke={ink} strokeWidth="2" />
          <line x1="48" y1="34" x2="72" y2="34" stroke={ink} strokeWidth="3" />
          <line x1="52" y1="78" x2="68" y2="78" stroke={ink} strokeWidth="2.2" />
          <line x1="60" y1="70" x2="60" y2="86" stroke={ink} strokeWidth="2.2" />
        </g>
      );
    case 32: // Grief & Adversity — Storm cloud & rain over ridge
      return (
        <g>
          <path d="M30 62 C22 62,22 46,36 46 C40 34,58 30,68 40 C82 36,96 48,88 62 Z" fill={ink} fillOpacity="0.65" stroke={ink} strokeWidth="1.8" />
          {[38, 52, 66, 80].map((x) => (
            <line key={x} x1={x} y1="68" x2={x - 6} y2="88" stroke={accent} strokeWidth="2" strokeLinecap="round" />
          ))}
          <path d="M22 108 Q60 88 98 108" fill={ink} fillOpacity="0.24" stroke={ink} strokeWidth="1.8" />
        </g>
      );
    case 33: // Melancholy — Veiled dusk crescent & mist
      return (
        <g>
          <path d="M56 34 A24 24 0 1 0 82 78 A18 18 0 1 1 56 34 Z" fill={ink} fillOpacity="0.72" stroke={gold} strokeWidth="1.6" />
          <path d="M24 88 Q44 80 62 88 T96 88" fill="none" stroke={ink} strokeWidth="2" />
          <path d="M28 100 Q48 92 68 100 T92 100" fill="none" stroke={accent} strokeWidth="1.6" />
        </g>
      );
    case 34: // Work — Craftsman gear & drafting compass
      return (
        <g>
          <circle cx="60" cy="68" r="22" fill={gold} fillOpacity="0.3" stroke={ink} strokeWidth="2.6" strokeDasharray="7 4" />
          <circle cx="60" cy="68" r="9" fill="#FAF4E4" stroke={ink} strokeWidth="2" />
          <polyline points="42,106 60,34 78,106" fill="none" stroke={ink} strokeWidth="2.2" />
          <line x1="48" y1="84" x2="72" y2="84" stroke={accent} strokeWidth="2" />
        </g>
      );
    case 35: // Long Road — Winding cobblestone path to horizon
      return (
        <g>
          <circle cx="60" cy="40" r="10" fill={gold} fillOpacity="0.6" stroke={ink} strokeWidth="1.5" />
          <line x1="20" y1="54" x2="100" y2="54" stroke={ink} strokeWidth="1.5" />
          <path d="M56 54 C46 70,74 82,36 108 M64 54 C58 70,88 82,84 108" fill="none" stroke={ink} strokeWidth="2.2" />
        </g>
      );
    case 36: // Hope & Big Water — Anchor & guiding star over waves
    default:
      return (
        <g>
          <polygon points="60,22 63,31 72,31 65,36 67,45 60,40 53,45 55,36 48,31 57,31" fill={gold} stroke={ink} strokeWidth="1.1" />
          <circle cx="60" cy="54" r="5" fill="none" stroke={ink} strokeWidth="2.2" />
          <line x1="60" y1="59" x2="60" y2="96" stroke={ink} strokeWidth="2.6" />
          <line x1="46" y1="68" x2="74" y2="68" stroke={ink} strokeWidth="2.2" />
          <path d="M38 82 C40 100,80 100,82 82" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M22 104 Q38 96 54 104 T98 104" fill="none" stroke={accent} strokeWidth="2.4" />
        </g>
      );
  }
}

export function KipperVectorFace({
  card,
  isReversed = false,
  compact = false,
}: {
  card: TarotCardRecord;
  isReversed?: boolean;
  compact?: boolean;
}) {
  const num = Number.isInteger(card.number) ? Number(card.number) : 1;
  const polarity = typeof card.polarity === "number" ? card.polarity : 0;
  const accent = polarity > 0 ? "#2D7A5B" : polarity < 0 ? "#A83B35" : "#4A668A";
  const polarityMark = polarity > 0 ? "☀" : polarity < 0 ? "☾" : "◈";
  const enName = typeof card.name_en === "string" ? card.name_en : "";

  return (
    <span
      className={`tarot-vector-face tarot-vector-kipper${isReversed ? " is-reversed-face" : ""}`}
      style={{ ["--kipper-accent" as string]: accent }}
      aria-hidden="true"
    >
      <span className="tarot-vector-face-top">
        <span>{String(num).padStart(2, "0")}</span>
        <span className="tarot-kipper-polarity" style={{ color: accent }}>{polarityMark}</span>
      </span>

      <span className="tarot-vector-face-emblem">
        <svg viewBox="0 0 120 136" className="tarot-vector-plate-svg" fill="none" aria-hidden="true">
          {/* Victorian parlor gilded oval medallion */}
          <ellipse cx="60" cy="68" rx="48" ry="58" fill="#F6EFE0" stroke="#B68E45" strokeWidth="1.8" />
          <ellipse cx="60" cy="68" rx="43" ry="53" fill="none" stroke="#B68E45" strokeOpacity="0.45" strokeWidth="0.9" strokeDasharray="3 2.5" />
          <KipperSceneSvg num={num} ink="#24201A" gold="#C59843" accent={accent} />
        </svg>
      </span>

      {!compact && enName ? (
        <span className="tarot-vector-face-foot">
          <span className="tarot-vector-face-en">{enName}</span>
        </span>
      ) : null}
    </span>
  );
}
