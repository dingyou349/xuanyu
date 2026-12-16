import { useMemo, useRef, type PointerEvent } from "react";
import { ZodiacSvgIcon } from "../../components/shared/ZodiacIcon";
import { SOLAR_TERMS, type SolarTermDef } from "../../design/solarTerms";
import type { SolarTermHookValue } from "../../design/useSolarTerm";
import {
  BRANCH_POINTS,
  DIAL_CX as CX,
  DIAL_CY as CY,
  arcPath,
  dialAngleFromPoint,
  fmt,
  polar,
  sectorPath,
  termEclipticDeg,
  termFromDialAngle,
  termStartAngleDeg,
  type BranchPoint,
} from "./armillaryGeometry";

export { termEclipticDeg, termFromDialAngle, termStartAngleDeg, type BranchPoint };

export interface ArmillaryDialSvgProps {
  solarTerm: SolarTermHookValue;
  eclipticLongitudeDeg: number;
  needleAngleDeg: number;
  isScrubbing?: boolean;
  hoveredTerm: SolarTermDef | null;
  lockedTerm: SolarTermDef | null;
  hoveredCardinal: BranchPoint | null;
  lockedCardinal: BranchPoint | null;
  onToggleTermLock: (term: SolarTermDef) => void;
  onHoverTerm: (term: SolarTermDef | null) => void;
  onToggleCardinalLock: (pt: BranchPoint) => void;
  onHoverCardinal: (pt: BranchPoint | null) => void;
  onClearLock: () => void;
  onScrubStart?: () => void;
  onScrubMove?: (angleDeg: number) => void;
  onScrubEnd?: (finalAngleDeg: number) => void;
}

/**
 * 浑天星历仪 SVG 精密表盘（Apple Watch Astronomy 工艺层）
 */
export function ArmillaryDialSvg({
  solarTerm,
  eclipticLongitudeDeg,
  needleAngleDeg,
  isScrubbing = false,
  hoveredTerm,
  lockedTerm,
  hoveredCardinal,
  lockedCardinal,
  onToggleTermLock,
  onHoverTerm,
  onToggleCardinalLock,
  onHoverCardinal,
  onClearLock,
  onScrubStart,
  onScrubMove,
  onScrubEnd,
}: ArmillaryDialSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const scrubRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    dragging: boolean;
    lastAngle: number;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const handleRingPointerDown = (event: PointerEvent<SVGGElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const svg = svgRef.current;
    if (!svg) return;
    const angle = dialAngleFromPoint(event.clientX, event.clientY, svg.getBoundingClientRect());
    scrubRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
      lastAngle: angle,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // jsdom or synthetic pointer events without active pointer capture
    }
  };

  const handleRingPointerMove = (event: PointerEvent<SVGGElement>) => {
    const state = scrubRef.current;
    const svg = svgRef.current;
    if (!state || state.pointerId !== event.pointerId || !svg) return;
    const dist = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (!state.dragging) {
      if (dist < 6) return;
      state.dragging = true;
      onScrubStart?.();
    }
    const angle = dialAngleFromPoint(event.clientX, event.clientY, svg.getBoundingClientRect());
    state.lastAngle = angle;
    onScrubMove?.(angle);
  };

  const finishRingScrub = (event: PointerEvent<SVGGElement>) => {
    const state = scrubRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // ignore if capture was not set
    }
    scrubRef.current = null;
    if (state.dragging) {
      suppressNextClickRef.current = true;
      onScrubEnd?.(state.lastAngle);
    }
  };
  const bezelTicks = useMemo(() => {
    const minor: string[] = [];
    const medium: string[] = [];
    const major: string[] = [];
    for (let deg = 0; deg < 360; deg += 1) {
      const isMajor = deg % 10 === 0;
      const isMedium = !isMajor && deg % 5 === 0;
      const rOuter = 243.5;
      const rInner = isMajor ? 232 : isMedium ? 236 : 239.2;
      const p1 = polar(rOuter, deg);
      const p2 = polar(rInner, deg);
      const seg = `M${fmt(p1.x)} ${fmt(p1.y)}L${fmt(p2.x)} ${fmt(p2.y)}`;
      if (isMajor) major.push(seg);
      else if (isMedium) medium.push(seg);
      else minor.push(seg);
    }
    return { minor: minor.join(""), medium: medium.join(""), major: major.join("") };
  }, []);

  const termSegments = useMemo(() => {
    return SOLAR_TERMS.map((term) => {
      const startDeg = termStartAngleDeg(term.index);
      const endDeg = (startDeg + 15) % 360;
      const midDeg = (startDeg + 7.5) % 360;
      const labelPos = polar(216.5, midDeg);
      const uprightRotation = midDeg > 95 && midDeg < 265 ? midDeg + 180 : midDeg;
      return {
        term,
        labelPos,
        uprightRotation,
        eclipticStart: termEclipticDeg(term.index),
        sectorD: sectorPath(202, 231, startDeg, endDeg),
        dividerStart: polar(202, startDeg),
        dividerEnd: polar(231, startDeg),
      };
    });
  }, []);

  const currentStartDeg = termStartAngleDeg(solarTerm.current.index);
  const progressClamped = Math.max(0.015, Math.min(0.995, solarTerm.progress));
  const fullTermArcPath = arcPath(230.5, currentStartDeg, currentStartDeg + 15);
  const progressArcPath = arcPath(230.5, currentStartDeg, currentStartDeg + progressClamped * 15);

  return (
    <svg
      ref={svgRef}
      className={`xy-armillary-svg${isScrubbing ? " is-scrubbing" : ""}`}
      viewBox="0 0 520 520"
      role="img"
      aria-label={`浑天星历仪，当前节气${solarTerm.current.name}${solarTerm.pentad.label}${solarTerm.pentad.name}，太阳黄经${eclipticLongitudeDeg.toFixed(1)}度`}
    >
      <defs>
        <radialGradient id="xy-armillary-plate-sheen" cx="50%" cy="24%" r="72%">
          <stop offset="0%" stopColor="var(--xy-surface-raised)" stopOpacity="0.98" />
          <stop offset="68%" stopColor="var(--xy-surface)" stopOpacity="0.98" />
          <stop offset="100%" stopColor="var(--xy-surface-sunken)" stopOpacity="0.99" />
        </radialGradient>
        <radialGradient id="xy-armillary-center-crystal" cx="50%" cy="28%" r="72%">
          <stop offset="0%" stopColor="var(--xy-surface-raised)" stopOpacity="1" />
          <stop offset="100%" stopColor="var(--xy-surface)" stopOpacity="0.98" />
        </radialGradient>
        <radialGradient id="xy-armillary-term-aura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--xy-term-accent)" stopOpacity="0.14" />
          <stop offset="70%" stopColor="var(--xy-term-accent)" stopOpacity="0.03" />
          <stop offset="100%" stopColor="var(--xy-term-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* 外圈机加工光学表圈与节气柔晕 */}
      <circle cx={CX} cy={CY} r={253.5} className="xy-armillary-case-outer" />
      <circle cx={CX} cy={CY} r={248.5} fill="url(#xy-armillary-plate-sheen)" className="xy-armillary-case-bevel" />
      <circle cx={CX} cy={CY} r={244.5} className="xy-armillary-case-inner-rim" />
      <circle cx={CX} cy={CY} r={202} fill="url(#xy-armillary-term-aura)" />

      {/* 360° 游标微刻（1° / 5° / 10°） */}
      <g className="xy-armillary-bezel-ticks" aria-hidden="true">
        <path d={bezelTicks.minor} className="xy-armillary-tick-minor" />
        <path d={bezelTicks.medium} className="xy-armillary-tick-medium" />
        <path d={bezelTicks.major} className="xy-armillary-tick-major" />
      </g>

      {/* 24 节气可交互黄道扇区 */}
      <circle cx={CX} cy={CY} r={231} className="xy-armillary-ring-hairline" />
      <circle cx={CX} cy={CY} r={202} className="xy-armillary-ring-hairline" />

      <g
        className="xy-armillary-term-ring"
        role="group"
        aria-label="二十四节气黄道刻度（支持点击锁定或沿环拨转）"
        onPointerDown={handleRingPointerDown}
        onPointerMove={handleRingPointerMove}
        onPointerUp={finishRingScrub}
        onPointerCancel={finishRingScrub}
      >
        {termSegments.map((seg) => {
          const isCurrent = seg.term.name === solarTerm.current.name;
          const isHovered = hoveredTerm?.name === seg.term.name;
          const isLocked = lockedTerm?.name === seg.term.name;
          return (
            <g
              key={seg.term.name}
              className={`xy-armillary-term-seg${isCurrent ? " is-current" : ""}${isHovered ? " is-hovered" : ""}${isLocked ? " is-locked" : ""}`}
              tabIndex={0}
              role="button"
              aria-pressed={isLocked}
              aria-label={`${seg.term.name}，${seg.term.month}，${seg.term.hexagram}卦，黄经${seg.eclipticStart}度`}
              onClick={() => {
                if (suppressNextClickRef.current) {
                  suppressNextClickRef.current = false;
                  return;
                }
                onToggleTermLock(seg.term);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onToggleTermLock(seg.term);
                } else if (event.key === "Escape") {
                  onClearLock();
                }
              }}
              onMouseEnter={() => {
                onHoverCardinal(null);
                onHoverTerm(seg.term);
              }}
              onMouseLeave={() => onHoverTerm(null)}
              onFocus={() => {
                onHoverCardinal(null);
                onHoverTerm(seg.term);
              }}
              onBlur={() => onHoverTerm(null)}
            >
              <path d={seg.sectorD} className="xy-armillary-term-sector" />
              <line
                x1={seg.dividerStart.x}
                y1={seg.dividerStart.y}
                x2={seg.dividerEnd.x}
                y2={seg.dividerEnd.y}
                className="xy-armillary-term-spoke"
              />
              <text
                x={seg.labelPos.x}
                y={seg.labelPos.y}
                transform={`rotate(${fmt(seg.uprightRotation)} ${fmt(seg.labelPos.x)} ${fmt(seg.labelPos.y)})`}
                className="xy-armillary-term-label"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {seg.term.name}
              </text>
            </g>
          );
        })}
      </g>

      {/* 当令节气 15° 底座弧 + 实算进度弧 */}
      <path d={fullTermArcPath} className="xy-armillary-active-track" aria-hidden="true" />
      <path d={progressArcPath} className="xy-armillary-active-progress" aria-hidden="true" />

      {/* 十二地支与二分二至方位 */}
      <circle cx={CX} cy={CY} r={176} className="xy-armillary-ring-hairline" />
      <g className="xy-armillary-branches" role="group" aria-label="十二地支与二分二至方位">
        {BRANCH_POINTS.map((pt) => {
          const pBranch = polar(189, pt.angleDeg);
          const tickOut = polar(201, pt.angleDeg);
          const tickIn = polar(pt.isCardinal ? 176 : 196.5, pt.angleDeg);
          const isCardHover = hoveredCardinal?.branch === pt.branch;
          const isCardLocked = lockedCardinal?.branch === pt.branch;
          return (
            <g
              key={pt.branch}
              className={`xy-armillary-branch-node${pt.isCardinal ? " is-cardinal" : ""}${isCardHover ? " is-hovered" : ""}${isCardLocked ? " is-locked" : ""}`}
              tabIndex={pt.isCardinal ? 0 : undefined}
              role={pt.isCardinal ? "button" : undefined}
              aria-pressed={pt.isCardinal ? isCardLocked : undefined}
              aria-label={pt.cardinalTitle}
              onClick={pt.isCardinal ? () => onToggleCardinalLock(pt) : undefined}
              onKeyDown={
                pt.isCardinal
                  ? (event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onToggleCardinalLock(pt);
                      } else if (event.key === "Escape") {
                        onClearLock();
                      }
                    }
                  : undefined
              }
              onMouseEnter={
                pt.isCardinal
                  ? () => {
                      onHoverTerm(null);
                      onHoverCardinal(pt);
                    }
                  : undefined
              }
              onMouseLeave={pt.isCardinal ? () => onHoverCardinal(null) : undefined}
              onFocus={
                pt.isCardinal
                  ? () => {
                      onHoverTerm(null);
                      onHoverCardinal(pt);
                    }
                  : undefined
              }
              onBlur={pt.isCardinal ? () => onHoverCardinal(null) : undefined}
            >
              {!pt.isCardinal && (
                <line x1={tickOut.x} y1={tickOut.y} x2={tickIn.x} y2={tickIn.y} className="xy-armillary-branch-tick" />
              )}
              {pt.isCardinal && <circle cx={pBranch.x} cy={pBranch.y} r={13} className="xy-armillary-cardinal-hit" />}
              <text
                x={pBranch.x}
                y={pt.isCardinal ? pBranch.y - 3.2 : pBranch.y}
                className={`xy-armillary-branch-text${pt.isCardinal ? " is-cardinal" : ""}`}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {pt.branch}
              </text>
              {pt.zodiacSign && (
                <ZodiacSvgIcon
                  sign={pt.zodiacSign}
                  x={pBranch.x}
                  y={pBranch.y + 7.2}
                  size={10.5}
                  className="xy-armillary-zodiac-glyph"
                  pointerEvents="none"
                />
              )}
            </g>
          );
        })}
      </g>

      {/* 内陷光学晶面与宋刻双细线 */}
      <circle cx={CX} cy={CY} r={166} fill="url(#xy-armillary-center-crystal)" className="xy-armillary-song-outer" />
      <circle cx={CX} cy={CY} r={160} className="xy-armillary-song-inner" />

      <g className="xy-armillary-reticle" aria-hidden="true">
        <line x1={CX} y1={CY - 157} x2={CX} y2={CY - 146} />
        <line x1={CX} y1={CY + 146} x2={CX} y2={CY + 157} />
        <line x1={CX - 157} y1={CY} x2={CX - 146} y2={CY} />
        <line x1={CX + 146} y1={CY} x2={CX + 157} y2={CY} />
        <circle cx={CX} cy={CY} r={146} className="xy-armillary-inner-dashed" />
      </g>

      {/* 实时太阳黄经指针 */}
      <g className="xy-armillary-needle" transform={`rotate(${fmt(needleAngleDeg)} ${CX} ${CY})`} aria-hidden="true">
        <line x1={CX} y1={CY - 166} x2={CX} y2={CY - 239} className="xy-armillary-needle-shaft" />
        <circle cx={CX} cy={CY - 216.5} r={5.3} className="xy-armillary-needle-reticle" />
        <polygon points={`${CX},${CY - 245} ${CX - 3.5},${CY - 236.5} ${CX + 3.5},${CY - 236.5}`} className="xy-armillary-needle-tip" />
        <circle cx={CX} cy={CY - 166} r={2.6} className="xy-armillary-needle-jewel" />
      </g>
    </svg>
  );
}
