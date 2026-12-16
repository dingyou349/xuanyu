import React, { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { PlanetSvgIcon, resolvePlanetGlyph } from "./PlanetIcon";
import { ZodiacSvgIcon, resolveZodiacSign } from "./ZodiacIcon";
import "./astro-dice.css";
import styles from "./astro-dice-3d.module.css";

export const ASTRO_DICE_ASSETS = {
  planet: "/assets/ritual/dice-planet.webp",
  zodiac: "/assets/ritual/dice-zodiac.webp",
  house: "/assets/ritual/dice-house.webp",
} as const;

const ROMAN_HOUSES = [
  "I", "II", "III", "IV", "V", "VI",
  "VII", "VIII", "IX", "X", "XI", "XII",
] as const;

export interface AstroDiceTriadProps {
  /** Rolled planet identifier (e.g. "Sun", "Mars", "North Node"). */
  planet: string;
  /** Rolled zodiac sign identifier (e.g. "Aries", "Scorpio"). */
  sign: string;
  /** Zero-based house index (0..11) OR 1-based when oneBasedHouse=true. */
  house: number;
  /** Localized planet caption shown beneath the Planet die. */
  planetLabel?: string;
  /** Localized sign caption shown beneath the Zodiac die. */
  signLabel?: string;
  /** Localized house caption shown beneath the House die (defaults to "第N宫"). */
  houseLabel?: string;
  /** Optional fallback text if planet is outside the 37-body library. */
  planetFallback?: string;
  /** Changing this key triggers a subtle CSS tumble animation (respects reduced motion). */
  rollKey?: string | number;
  /** Compact sizing for narrow drawers and mobile cards. */
  compact?: boolean;
  /** Pass true if `house` is already 1..12 instead of 0..11. */
  oneBasedHouse?: boolean;
  className?: string;
}

/**
 * Exact orthographic projection of a regular dodecahedron (D12) viewed face-on
 * to a regular pentagon (center 44,44; R_in=22.5, R_rad=39.5, R_mid=36.8).
 */
const D12_FACETS = {
  topLeft: "22.60,37.05 6.43,31.79 22.37,14.23 44.00,4.50 44.00,21.50",
  topRight: "44.00,21.50 44.00,4.50 65.63,14.23 81.57,31.79 65.40,37.05",
  lowerLeft: "30.77,62.20 20.78,75.96 9.00,55.37 6.43,31.79 22.60,37.05",
  lowerRight: "65.40,37.05 81.57,31.79 79.00,55.37 67.22,75.96 57.23,62.20",
  bottom: "57.23,62.20 67.22,75.96 44.00,80.80 20.78,75.96 30.77,62.20",
  center: "44.00,21.50 65.40,37.05 57.23,62.20 30.77,62.20 22.60,37.05",
  innerRim: "44.00,25.20 61.88,38.19 55.05,59.21 32.95,59.21 26.12,38.19",
  outerOutline: "44.00,4.50 65.63,14.23 81.57,31.79 79.00,55.37 67.22,75.96 44.00,80.80 20.78,75.96 9.00,55.37 6.43,31.79 22.37,14.23",
} as const;

function DodecahedronDie({
  tone,
  roleLabel,
  caption,
  ariaLabel,
  animated,
  compact,
  children,
}: {
  tone: "planet" | "zodiac" | "house";
  roleLabel: string;
  caption: string;
  ariaLabel: string;
  animated: boolean;
  compact: boolean;
  children: React.ReactNode;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [inspectFlip, setInspectFlip] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const flipTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    setTilt({
      rx: Math.max(-14, Math.min(14, -ny * 14)),
      ry: Math.max(-14, Math.min(14, nx * 14)),
    });
  };

  const handleInspectTap = () => {
    if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
    setInspectFlip(true);
    flipTimerRef.current = window.setTimeout(() => {
      setInspectFlip(false);
      flipTimerRef.current = null;
    }, 580);
  };

  const stageStyle: CSSProperties = {
    "--die-rx": `${tilt.rx.toFixed(1)}deg`,
    "--die-ry": `${tilt.ry.toFixed(1)}deg`,
  } as CSSProperties;

  return (
    <div
      className={`xy-dice-item xy-dice-item--${tone}${animated ? " xy-dice-item--animated" : ""}`}
      data-dice-die={tone}
      data-dice-render={imgFailed ? "svg-fallback" : "webp-3d"}
    >
      {imgFailed ? (
        <svg
          viewBox="0 0 88 92"
          className="xy-dice-svg"
          role="img"
          aria-label={ariaLabel}
          focusable="false"
        >
          <ellipse cx="44" cy="86.5" rx="22" ry="3.6" className="xy-dice-shadow" />
          <polygon points={D12_FACETS.topLeft} className="xy-dice-facet-hi" />
          <polygon points={D12_FACETS.topRight} className="xy-dice-facet-mid-hi" />
          <polygon points={D12_FACETS.lowerLeft} className="xy-dice-facet-mid-hi" />
          <polygon points={D12_FACETS.lowerRight} className="xy-dice-facet-mid-lo" />
          <polygon points={D12_FACETS.bottom} className="xy-dice-facet-deep" />
          <polygon points={D12_FACETS.center} className="xy-dice-facet-face" />
          <polygon points={D12_FACETS.outerOutline} className="xy-dice-bevel" />
          <line x1="44" y1="4.5" x2="44" y2="21.5" className="xy-dice-bevel" />
          <line x1="81.57" y1="31.79" x2="65.4" y2="37.05" className="xy-dice-bevel" />
          <line x1="67.22" y1="75.96" x2="57.23" y2="62.2" className="xy-dice-bevel" />
          <line x1="20.78" y1="75.96" x2="30.77" y2="62.2" className="xy-dice-bevel" />
          <line x1="6.43" y1="31.79" x2="22.6" y2="37.05" className="xy-dice-bevel" />
          <polygon points={D12_FACETS.center} className="xy-dice-bevel" />
          <polygon points={D12_FACETS.innerRim} className="xy-dice-inner-rim" />
          {children}
        </svg>
      ) : (
        <button
          type="button"
          className={`${styles.dieStage}${compact ? ` ${styles.dieStageCompact}` : ""}${inspectFlip ? ` ${styles.isInspectFlip}` : ""}`}
          style={stageStyle}
          aria-label={ariaLabel}
          title="轻点把玩骰体，正式投掷请点击掷骰按钮"
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
          onClick={handleInspectTap}
        >
          <span className={styles.dieShadow} aria-hidden="true" />
          <span className={`xy-dice-svg ${styles.dieBody}`}>
            <img
              src={ASTRO_DICE_ASSETS[tone]}
              alt=""
              width={84}
              height={84}
              decoding="async"
              draggable={false}
              className={styles.dieImg}
              onError={() => setImgFailed(true)}
            />
            <svg viewBox="0 0 88 88" className={styles.dieGlyphSvg} aria-hidden="true" focusable="false">
              {children}
            </svg>
          </span>
        </button>
      )}
      <div className="xy-dice-caption">
        <span className="xy-dice-role">{roleLabel}</span>
        <span className="xy-dice-label">{caption}</span>
      </div>
    </div>
  );
}

/**
 * Three-piece isometric dodecahedron (D12) astrological dice display:
 * Burnished Brass Planet die, Deep Lapis Zodiac die, and Carved Jade House die.
 */
export function AstroDiceTriad({
  planet,
  sign,
  house,
  planetLabel,
  signLabel,
  houseLabel,
  planetFallback,
  rollKey,
  compact = false,
  oneBasedHouse = false,
  className,
}: AstroDiceTriadProps) {
  const planetSpec = resolvePlanetGlyph(planet);
  const signSpec = resolveZodiacSign(sign);
  const houseNumber = Math.min(12, Math.max(1, oneBasedHouse ? Math.round(house) : Math.round(house) + 1));
  const roman = ROMAN_HOUSES[houseNumber - 1] ?? String(houseNumber);
  const romanSize = roman.length >= 4 ? 13 : roman.length === 3 ? 15 : 17.5;

  const resolvedPlanetLabel = planetLabel || planetSpec?.zh || planet;
  const resolvedSignLabel = signLabel || signSpec?.zhFull || sign;
  const resolvedHouseLabel = houseLabel || `第${houseNumber}宫`;
  const animated = rollKey !== undefined;

  return (
    <div
      key={rollKey !== undefined ? String(rollKey) : undefined}
      className={`xy-dice-triad${compact ? " xy-dice-triad--compact" : ""}${className ? ` ${className}` : ""}`}
      data-astro-dice-triad="true"
    >
      <DodecahedronDie
        tone="planet"
        roleLabel="行星"
        caption={resolvedPlanetLabel}
        ariaLabel={`行星骰子：${resolvedPlanetLabel}`}
        animated={animated}
        compact={compact}
      >
        {planetSpec ? (
          <PlanetSvgIcon planet={planet} x={44} y={44.5} size={23} color="currentColor" />
        ) : (
          <text x="44" y="49.5" textAnchor="middle" fontSize="14" className="xy-dice-roman">
            {planetFallback || resolvedPlanetLabel.slice(0, 2)}
          </text>
        )}
      </DodecahedronDie>

      <DodecahedronDie
        tone="zodiac"
        roleLabel="星座"
        caption={resolvedSignLabel}
        ariaLabel={`星座骰子：${resolvedSignLabel}`}
        animated={animated}
        compact={compact}
      >
        {signSpec ? (
          <ZodiacSvgIcon sign={sign} x={44} y={44.5} size={23} color="currentColor" />
        ) : (
          <text x="44" y="49.5" textAnchor="middle" fontSize="14" className="xy-dice-roman">
            {resolvedSignLabel.slice(0, 2)}
          </text>
        )}
      </DodecahedronDie>

      <DodecahedronDie
        tone="house"
        roleLabel="宫位"
        caption={resolvedHouseLabel}
        ariaLabel={`宫位骰子：${resolvedHouseLabel}（${roman}）`}
        animated={animated}
        compact={compact}
      >
        <text x="44" y="45" textAnchor="middle" dominantBaseline="central" fontSize={romanSize} className="xy-dice-roman">
          {roman}
        </text>
      </DodecahedronDie>
    </div>
  );
}
