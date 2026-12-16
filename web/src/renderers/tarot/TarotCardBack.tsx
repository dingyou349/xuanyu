import React, { useState } from "react";
import styles from "./tarot-back-art.module.css";

export const TAROT_BACK_ASSETS: Record<TarotBackFamily, string> = {
  celestial: "/assets/ritual/tarot-back-celestial.webp",
  thoth: "/assets/ritual/tarot-back-thoth.webp",
  renaissance: "/assets/ritual/tarot-back-renaissance.webp",
  marseille: "/assets/ritual/tarot-back-marseille.webp",
  parlor: "/assets/ritual/tarot-back-parlor.webp",
};

export type TarotBackFamily =
  | "celestial"
  | "thoth"
  | "renaissance"
  | "marseille"
  | "parlor";

export function resolveTarotBackFamily(deckId?: string): TarotBackFamily {
  const key = (deckId || "").trim().toLowerCase();
  if (key === "thoth") return "thoth";
  if (key === "visconti" || key === "minchiate") return "renaissance";
  if (key === "tdm" || key === "etteilla" || key === "wirth" || key === "egyptian") {
    return "marseille";
  }
  if (key === "lenormand" || key === "kipper" || key === "sibilla" || key === "cartomancy") {
    return "parlor";
  }
  return "celestial";
}

export interface TarotCardBackProps {
  /** Deck identifier to render the authentic school-specific gilded ritual back. */
  deckId?: string;
  /** Optional subtle prompt shown near bottom when awaiting flip on the altar. */
  prompt?: string;
  compact?: boolean;
  className?: string;
}

/** RWS / Golden Dawn / BOTA: Celestial compass, 8-pointed star & crescents. */
function CelestialBackMotif() {
  return (
    <>
      <rect x="6" y="6" width="108" height="188" rx="6" stroke="currentColor" strokeOpacity="0.62" strokeWidth="1.2" />
      <rect x="11" y="11" width="98" height="178" rx="4" stroke="currentColor" strokeOpacity="0.34" strokeWidth="0.8" />
      <path
        d="M16 24 L16 16 L24 16 M96 16 L104 16 L104 24 M16 176 L16 184 L24 184 M96 184 L104 184 L104 176"
        stroke="currentColor"
        strokeOpacity="0.6"
        strokeWidth="1"
      />
      <circle cx="20" cy="20" r="1.3" fill="currentColor" fillOpacity="0.5" />
      <circle cx="100" cy="20" r="1.3" fill="currentColor" fillOpacity="0.5" />
      <circle cx="20" cy="180" r="1.3" fill="currentColor" fillOpacity="0.5" />
      <circle cx="100" cy="180" r="1.3" fill="currentColor" fillOpacity="0.5" />
      <path d="M52 34 A10 10 0 1 0 68 34 A7.8 7.8 0 1 1 52 34 Z" fill="currentColor" fillOpacity="0.65" />
      <path d="M52 166 A10 10 0 1 1 68 166 A7.8 7.8 0 1 0 52 166 Z" fill="currentColor" fillOpacity="0.65" />
      <circle cx="60" cy="100" r="34" stroke="currentColor" strokeOpacity="0.32" strokeWidth="0.9" strokeDasharray="2 3" />
      <circle cx="60" cy="100" r="24" stroke="currentColor" strokeOpacity="0.52" strokeWidth="1" />
      <path
        d="M60 66 L64.5 92 L90 100 L64.5 108 L60 134 L55.5 108 L30 100 L55.5 92 Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeOpacity="0.82"
        strokeWidth="1"
      />
      <path
        d="M60 78 L63 97 L82 100 L63 103 L60 122 L57 103 L38 100 L57 97 Z"
        fill="currentColor"
        fillOpacity="0.55"
      />
      <circle cx="60" cy="100" r="4.5" fill="currentColor" />
      <line x1="60" y1="44" x2="60" y2="58" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.9" />
      <line x1="60" y1="142" x2="60" y2="156" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.9" />
    </>
  );
}

/** Thoth: Art-Deco Hermetic Rose Cross with diagonal sunbeams & elemental corner triangles. */
function ThothBackMotif() {
  return (
    <>
      <rect x="6" y="6" width="108" height="188" rx="4" stroke="currentColor" strokeOpacity="0.68" strokeWidth="1.25" />
      <rect x="11" y="11" width="98" height="178" rx="2" stroke="currentColor" strokeOpacity="0.36" strokeWidth="0.85" />
      {/* Corner Art-Deco stepped chevrons & elemental triangles */}
      <path
        d="M15 28 L15 15 L28 15 M92 15 L105 15 L105 28 M15 172 L15 185 L28 185 M92 185 L105 185 L105 172"
        stroke="currentColor"
        strokeOpacity="0.72"
        strokeWidth="1.1"
      />
      <polygon points="22,22 30,22 26,30" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.9" />
      <polygon points="98,22 90,22 94,30" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.9" />
      <polygon points="22,178 30,178 26,170" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.9" />
      <polygon points="98,178 90,178 94,170" stroke="currentColor" strokeOpacity="0.55" strokeWidth="0.9" />
      {/* Diagonal solar rays */}
      <path
        d="M60 100 L22 36 M60 100 L98 36 M60 100 L22 164 M60 100 L98 164 M60 100 L18 76 M60 100 L102 76 M60 100 L18 124 M60 100 L102 124"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="0.8"
      />
      {/* Stepped Hermetic Cross */}
      <path
        d="M52 38 H68 V74 H96 V126 H68 V162 H52 V126 H24 V74 H52 Z"
        fill="currentColor"
        fillOpacity="0.11"
        stroke="currentColor"
        strokeOpacity="0.78"
        strokeWidth="1.15"
      />
      <path
        d="M55 44 H65 V79 H90 V121 H65 V156 H55 V121 H30 V79 H55 Z"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="0.8"
      />
      {/* Central 8-petal Hermetic Rose */}
      <circle cx="60" cy="100" r="22" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeOpacity="0.74" strokeWidth="1" />
      <path
        d="M60 80 C65 89 65 95 60 100 C55 95 55 89 60 80 Z M60 120 C65 111 65 105 60 100 C55 105 55 111 60 120 Z M40 100 C49 95 55 95 60 100 C55 105 49 105 40 100 Z M80 100 C71 95 65 95 60 100 C65 105 71 105 80 100 Z"
        fill="currentColor"
        fillOpacity="0.42"
        stroke="currentColor"
        strokeOpacity="0.82"
        strokeWidth="0.8"
      />
      <circle cx="60" cy="100" r="6" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1" />
      <circle cx="60" cy="100" r="2.4" fill="currentColor" />
    </>
  );
}

/** Visconti / Minchiate: Florentine Gothic pointed trefoil arch & stamped gold brocade. */
function RenaissanceBackMotif() {
  return (
    <>
      <rect x="6" y="6" width="108" height="188" rx="6" stroke="currentColor" strokeOpacity="0.68" strokeWidth="1.25" />
      <rect x="11" y="11" width="98" height="178" rx="4" stroke="currentColor" strokeOpacity="0.38" strokeWidth="0.8" />
      {/* Upper & lower pointed Gothic trefoil arches */}
      <path
        d="M20 100 V54 C20 34 36 22 60 18 C84 22 100 34 100 54 V146 C100 166 84 178 60 182 C36 178 20 166 20 146 Z"
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeOpacity="0.68"
        strokeWidth="1.1"
      />
      <path
        d="M26 100 V56 C26 40 40 30 60 26 C80 30 94 40 94 56 V144 C94 160 80 170 60 174 C40 170 26 160 26 144 Z"
        stroke="currentColor"
        strokeOpacity="0.34"
        strokeWidth="0.75"
        strokeDasharray="3 2.5"
      />
      {/* Corner Florentine fleurons */}
      <circle cx="18" cy="18" r="2.6" stroke="currentColor" strokeOpacity="0.58" strokeWidth="0.9" />
      <circle cx="102" cy="18" r="2.6" stroke="currentColor" strokeOpacity="0.58" strokeWidth="0.9" />
      <circle cx="18" cy="182" r="2.6" stroke="currentColor" strokeOpacity="0.58" strokeWidth="0.9" />
      <circle cx="102" cy="182" r="2.6" stroke="currentColor" strokeOpacity="0.58" strokeWidth="0.9" />
      {/* Stamped gold-leaf lozenge field */}
      <path
        d="M60 44 L84 100 L60 156 L36 100 Z"
        fill="currentColor"
        fillOpacity="0.1"
        stroke="currentColor"
        strokeOpacity="0.62"
        strokeWidth="0.95"
      />
      {/* Heraldic central sunburst rosette */}
      <circle cx="60" cy="100" r="18" stroke="currentColor" strokeOpacity="0.64" strokeWidth="1" />
      <path
        d="M60 76 L63 94 L77 83 L66 97 L84 100 L66 103 L77 117 L63 106 L60 124 L57 106 L43 117 L54 103 L36 100 L54 97 L43 83 L57 94 Z"
        fill="currentColor"
        fillOpacity="0.46"
      />
      <circle cx="60" cy="100" r="4.8" fill="currentColor" />
      {/* Crown finials */}
      <path d="M60 32 L63.5 39 L60 43 L56.5 39 Z M60 168 L63.5 161 L60 157 L56.5 161 Z" fill="currentColor" fillOpacity="0.65" />
    </>
  );
}

/** Marseille / Etteilla / Wirth / Egyptian: Historic French woodcut diamond lattice (losange). */
function MarseilleBackMotif() {
  return (
    <>
      <rect x="6" y="6" width="108" height="188" rx="5" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.35" />
      <rect x="13" y="13" width="94" height="174" rx="2" stroke="currentColor" strokeOpacity="0.52" strokeWidth="0.95" />
      {/* Crisp woodcut diagonal losange lattice inside 16..104 x 16..184 */}
      <path
        d="M16 40 L40 16 M16 68 L68 16 M16 96 L96 16 M16 124 L104 36 M16 152 L104 64 M16 180 L104 92 M40 184 L104 120 M68 184 L104 148 M96 184 L104 176
           M104 40 L80 16 M104 68 L52 16 M104 96 L24 16 M104 124 L16 36 M104 152 L16 64 M104 180 L16 92 M80 184 L16 120 M52 184 L16 148 M24 184 L16 176"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="0.8"
      />
      {/* Woodcut corner rosettes */}
      <rect x="16" y="16" width="12" height="12" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeOpacity="0.6" strokeWidth="0.85" />
      <rect x="92" y="16" width="12" height="12" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeOpacity="0.6" strokeWidth="0.85" />
      <rect x="16" y="172" width="12" height="12" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeOpacity="0.6" strokeWidth="0.85" />
      <rect x="92" y="172" width="12" height="12" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeOpacity="0.6" strokeWidth="0.85" />
      {/* Central Marseille quatrefoil diamond */}
      <path
        d="M60 66 L88 100 L60 134 L32 100 Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeOpacity="0.82"
        strokeWidth="1.15"
      />
      <path
        d="M60 76 L79 100 L60 124 L41 100 Z"
        stroke="currentColor"
        strokeOpacity="0.52"
        strokeWidth="0.85"
      />
      <path
        d="M60 84 L64.5 95.5 L76 100 L64.5 104.5 L60 116 L55.5 104.5 L44 100 L55.5 95.5 Z"
        fill="currentColor"
        fillOpacity="0.66"
      />
      <circle cx="60" cy="100" r="3" fill="currentColor" />
    </>
  );
}

/** Lenormand / Kipper / Sibilla / Cartomancy: 19th-century Victorian parlor filigree oval. */
function ParlorBackMotif() {
  return (
    <>
      <rect x="6" y="6" width="108" height="188" rx="8" stroke="currentColor" strokeOpacity="0.64" strokeWidth="1.2" />
      <rect x="12" y="12" width="96" height="176" rx="5" stroke="currentColor" strokeOpacity="0.34" strokeWidth="0.8" />
      {/* Corner cartomancy diamond ornaments */}
      <path
        d="M22 20 L26 25 L22 30 L18 25 Z M98 20 L102 25 L98 30 L94 25 Z M22 170 L26 175 L22 180 L18 175 Z M98 170 L102 175 L98 180 L94 175 Z"
        fill="currentColor"
        fillOpacity="0.52"
      />
      {/* Ornate parlor oval cartouche */}
      <ellipse cx="60" cy="100" rx="34" ry="58" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.05" />
      <ellipse cx="60" cy="100" rx="28" ry="50" stroke="currentColor" strokeOpacity="0.38" strokeWidth="0.8" strokeDasharray="3 2.5" />
      {/* Delicate top & bottom floral stems */}
      <path
        d="M60 22 V40 M52 30 C56 30 60 34 60 38 C60 34 64 30 68 30 M60 178 V160 M52 170 C56 170 60 166 60 162 C60 166 64 170 68 170"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="1"
        strokeLinecap="round"
      />
      {/* Central parlor evening star & laurel ellipse */}
      <ellipse cx="60" cy="100" rx="14" ry="22" stroke="currentColor" strokeOpacity="0.52" strokeWidth="0.9" />
      <path
        d="M60 80 L63.5 96 L78 100 L63.5 104 L60 120 L56.5 104 L42 100 L56.5 96 Z"
        fill="currentColor"
        fillOpacity="0.54"
      />
      <circle cx="60" cy="100" r="3.2" fill="currentColor" />
    </>
  );
}

/**
 * Ornate gilded ritual Tarot card back SVG with 5 deck-family motifs used across
 * the fanned ritual deck, plain deck inspector, and 3D face-down altar cards.
 */
export function TarotCardBack({ deckId, prompt, compact = false, className }: TarotCardBackProps) {
  const family = resolveTarotBackFamily(deckId);
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      className={`tarot-card-back tarot-card-back--${family}${className ? ` ${className}` : ""}`}
      data-back-family={family}
      data-back-render={imgFailed ? "svg-fallback" : "webp-foil"}
      aria-hidden="true"
    >
      {imgFailed ? (
        <svg
          viewBox="0 0 120 200"
          className="tarot-card-back-svg"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {family === "thoth" ? (
            <ThothBackMotif />
          ) : family === "renaissance" ? (
            <RenaissanceBackMotif />
          ) : family === "marseille" ? (
            <MarseilleBackMotif />
          ) : family === "parlor" ? (
            <ParlorBackMotif />
          ) : (
            <CelestialBackMotif />
          )}
        </svg>
      ) : (
        <>
          <img
            src={TAROT_BACK_ASSETS[family]}
            alt=""
            width={120}
            height={200}
            decoding="async"
            draggable={false}
            className={styles.backArtImg}
            onError={() => setImgFailed(true)}
          />
          <span className={styles.backEdgeSheen} aria-hidden="true" />
        </>
      )}
      {prompt && !compact ? <span className="tarot-card-back-prompt">{prompt}</span> : null}
    </span>
  );
}
