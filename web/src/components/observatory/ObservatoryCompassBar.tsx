import { cn } from "../../design/cn";

export interface ObservatoryCompassBarProps {
  mode: "horizon" | "celestial";
  azimuthDeg?: number;
  altitudeDeg?: number;
  eclipticLonDeg?: number;
  fovDeg?: number;
  zoomPercent?: number;
  className?: string;
}

const CARDINALS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

function normalizeDeg(value: number): number {
  const mod = value % 360;
  return mod < 0 ? mod + 360 : mod;
}

function cardinalOf(deg: number): string {
  return CARDINALS[Math.round(normalizeDeg(deg) / 45) % 8];
}

export function ObservatoryCompassBar({
  mode,
  azimuthDeg,
  altitudeDeg,
  eclipticLonDeg,
  fovDeg,
  zoomPercent,
  className,
}: ObservatoryCompassBarProps) {
  const hasAz = typeof azimuthDeg === "number" && Number.isFinite(azimuthDeg);
  const hasAlt = typeof altitudeDeg === "number" && Number.isFinite(altitudeDeg);
  const hasLon = typeof eclipticLonDeg === "number" && Number.isFinite(eclipticLonDeg);
  const hasFov = typeof fovDeg === "number" && Number.isFinite(fovDeg);
  const hasZoom = typeof zoomPercent === "number" && Number.isFinite(zoomPercent);

  if (mode === "horizon") {
    const azNorm = hasAz ? normalizeDeg(azimuthDeg) : null;
    return (
      <div
        className={cn("xy-obs-compass", className)}
        data-canvas-glass="dense"
        data-compass-mode="horizon"
        role="status"
        aria-label="天球方位罗盘"
      >
        <span className="xy-obs-compass-item">
          <span className="xy-obs-compass-cardinal">{azNorm !== null ? cardinalOf(azNorm) : "--"}</span>
          <span className="xy-obs-compass-value">
            {azNorm !== null ? `${Math.round(azNorm).toString().padStart(3, "0")}°` : "--°"}
          </span>
        </span>
        {hasAlt && (
          <>
            <span className="xy-obs-compass-sep" aria-hidden="true">·</span>
            <span className="xy-obs-compass-item">
              <span className="xy-obs-compass-label">仰角</span>
              <span className="xy-obs-compass-value">{`${altitudeDeg.toFixed(1)}°`}</span>
            </span>
          </>
        )}
        {hasFov && (
          <>
            <span className="xy-obs-compass-sep" aria-hidden="true">·</span>
            <span className="xy-obs-compass-item">
              <span className="xy-obs-compass-label">视场</span>
              <span className="xy-obs-compass-value">{`${Math.round(fovDeg)}°`}</span>
            </span>
          </>
        )}
      </div>
    );
  }

  const lonNorm = hasLon ? normalizeDeg(eclipticLonDeg) : null;
  return (
    <div
      className={cn("xy-obs-compass", className)}
      data-canvas-glass="dense"
      data-compass-mode="celestial"
      role="status"
      aria-label="黄道观测罗盘"
    >
      <span className="xy-obs-compass-item">
        <span className="xy-obs-compass-label">黄经</span>
        <span className="xy-obs-compass-value">{lonNorm !== null ? `${lonNorm.toFixed(1)}°` : "--°"}</span>
      </span>
      {hasAlt && (
        <>
          <span className="xy-obs-compass-sep" aria-hidden="true">·</span>
          <span className="xy-obs-compass-item">
            <span className="xy-obs-compass-label">俯仰</span>
            <span className="xy-obs-compass-value">{`${altitudeDeg.toFixed(1)}°`}</span>
          </span>
        </>
      )}
      {hasZoom ? (
        <>
          <span className="xy-obs-compass-sep" aria-hidden="true">·</span>
          <span className="xy-obs-compass-item">
            <span className="xy-obs-compass-label">缩放</span>
            <span className="xy-obs-compass-value">{`${Math.round(zoomPercent)}%`}</span>
          </span>
        </>
      ) : hasFov ? (
        <>
          <span className="xy-obs-compass-sep" aria-hidden="true">·</span>
          <span className="xy-obs-compass-item">
            <span className="xy-obs-compass-label">视场</span>
            <span className="xy-obs-compass-value">{`${Math.round(fovDeg)}°`}</span>
          </span>
        </>
      ) : null}
    </div>
  );
}
