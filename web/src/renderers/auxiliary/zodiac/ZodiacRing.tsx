import { useEffect, useRef, useState, type SVGProps } from "react";
import { ZodiacSvgIcon } from "../../../components/shared/ZodiacIcon";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../../components/shared/PlanetIcon";
import { AstroMsg } from "../../astroClassical/astroText.js";
import type { ZodiacResult } from "../labResults";
import { numericText, pointName, SIGN_IDS } from "../labText";
import { spreadRingAngles, zodiacBandPath, zodiacRingPoint } from "./zodiacRingGeometry";
import { zodiacVersionLabel } from "./zodiacSettings";

const BODIES = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node"];

export function ZodiacRing({
  result,
  selectedId,
  hoveredId,
  onSelectId,
}: {
  result: ZodiacResult;
  selectedId?: string | null;
  hoveredId?: string | null;
  onSelectId?: (id: string) => void;
}) {
  const plot = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState(600);
  const [readout, setReadout] = useState("");
  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const update = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 0 && height > 0) setSize(Math.round(Math.max(240, Math.min(740, width, height))));
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => setReadout(""), [result]);

  const activeFocusId = hoveredId ?? selectedId;
  useEffect(() => {
    if (!activeFocusId) return;
    const row = result.rows.find((item) => item.id === activeFocusId);
    if (row) {
      const seg = row.versions[result.version];
      setReadout(`${pointName(row.id)} 回归黄经 ${numericText(row.lon)}° · ${seg ? `${seg.sign}` : ""} · 天文 ${row.conName}`);
    }
  }, [activeFocusId, result]);

  const center = size / 2;
  const outer = center - 12;
  const band = outer * 0.14;
  const inner = outer - band;
  const tropicalOuter = outer * 0.66;
  const tropicalInner = outer * 0.55;
  const radius = (inner + tropicalOuter) / 2;
  const origin = result.rows.find((row) => row.id === "Asc")?.lon ?? 0;
  const point = (lon: number, r: number) => zodiacRingPoint(origin, center, lon, r);
  const bodies = result.rows.filter((row) => BODIES.includes(row.id));
  const glyphSize = Math.min(25, Math.max(15, outer * 0.06));
  const display = spreadRingAngles(
    bodies.map((row) => row.lon),
    ((glyphSize * 1.25) / radius) * (180 / Math.PI),
  );
  const label = (lon: number, r: number, text: string, fontSize: number, extra: SVGProps<SVGTextElement> = {}) => {
    const [x, y] = point(lon, r);
    return (
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={fontSize} {...extra}>
        {text}
      </text>
    );
  };
  const selectedLabel = zodiacVersionLabel(result.version);

  return (
    <figure className="aux-zodiac-figure">
      <svg ref={plot} viewBox={`0 0 ${size} ${size}`} className="aux-zodiac-ring" role="group" aria-label={`${selectedLabel}黄道环交互图`}>
        {result.wheel.map((segment, index) => {
          const text = `${segment.sign} · ${numericText(segment.start)}°起 · 长${numericText(segment.length)}°`;
          return (
            <g
              key={index}
              role="button"
              tabIndex={0}
              aria-label={text}
              className="aux-zodiac-segment"
              onFocus={() => setReadout(text)}
              onPointerEnter={() => setReadout(text)}
              onClick={() => setReadout(text)}
              onKeyDown={(event) => {
                if (["Enter", " "].includes(event.key)) {
                  event.preventDefault();
                  setReadout(text);
                }
              }}
            >
              <path d={zodiacBandPath(point, segment.start, segment.length, inner, outer)} className="aux-zodiac-band" />
              {label(
                segment.start + segment.length / 2,
                (inner + outer) / 2,
                segment.sign,
                segment.length < 12 ? Math.max(9, Math.min(12, band * 0.3)) : Math.max(11, Math.min(16, band * 0.34)),
              )}
              <title>{text}</title>
            </g>
          );
        })}
        <g role="img" aria-label={`${selectedLabel}黄道环：外圈所选不等分版本，内圈回归十二座，上升在左，黄经逆时针增大。`}>
          {[outer, inner, tropicalOuter, tropicalInner].map((r) => (
            <circle key={r} cx={center} cy={center} r={r} className="aux-zodiac-rule" />
          ))}
          {SIGN_IDS.map((id, index) => {
            const [sx, sy] = point(index * 30 + 15, (tropicalInner + tropicalOuter) / 2);
            return (
              <g key={id}>
                <path d={zodiacBandPath(point, index * 30, 30, tropicalInner, tropicalOuter)} className="aux-zodiac-tropical-band" />
                <ZodiacSvgIcon sign={id} x={sx} y={sy} size={Math.max(13, Math.min(22, outer * 0.05))} color="currentColor" />
              </g>
            );
          })}
          {label(origin, tropicalInner - outer * 0.1, "ASC", Math.max(10, Math.min(13, outer * 0.032)))}
          {label(result.galacticCenter, inner - outer * 0.06, "银心", Math.max(10, Math.min(13, outer * 0.028)))}
          {(() => {
            const [x1, y1] = point(result.galacticCenter, outer);
            const [x2, y2] = point(result.galacticCenter, inner);
            return <line x1={x1} y1={y1} x2={x2} y2={y2} className="aux-zodiac-gc" />;
          })()}
          <text x={center} y={center - 8} textAnchor="middle" fontSize={Math.min(18, Math.max(11, size * 0.028))}>
            {selectedLabel}
          </text>
          <text x={center} y={center + 15} textAnchor="middle" className="aux-zodiac-center-note" fontSize={Math.min(12, Math.max(9, size * 0.018))}>
            外圈所选版本 · 内圈回归十二座
          </text>
        </g>
        {bodies.map((row, index) => {
          const [ox0, oy0] = point(row.lon, inner);
          const [ox1, oy1] = point(row.lon, inner - outer * 0.035);
          const [ix0, iy0] = point(row.lon, tropicalOuter);
          const [ix1, iy1] = point(row.lon, tropicalOuter + outer * 0.03);
          const [gx, gy] = point(display[index], radius);
          const text = `${pointName(row.id)} 回归黄经 ${numericText(row.lon)}° · 星座${row.conName}`;
          const isSelected = selectedId === row.id;
          const isHovered = hoveredId === row.id;
          return (
            <g
              key={row.id}
              className="aux-zodiac-body"
              data-selected={isSelected || undefined}
              data-hovered={isHovered || undefined}
              role="button"
              tabIndex={0}
              aria-label={text}
              onPointerEnter={() => setReadout(text)}
              onFocus={() => setReadout(text)}
              onClick={() => {
                setReadout(text);
                onSelectId?.(row.id);
              }}
              onKeyDown={(event) => {
                if (["Enter", " "].includes(event.key)) {
                  event.preventDefault();
                  setReadout(text);
                  onSelectId?.(row.id);
                }
              }}
            >
              <line x1={ox0} y1={oy0} x2={ox1} y2={oy1} />
              <line x1={ix0} y1={iy0} x2={ix1} y2={iy1} />
              <line x1={ox1} y1={oy1} x2={gx} y2={gy} className="aux-zodiac-leader" />
              <circle cx={gx} cy={gy} r={Math.max(13, glyphSize * 0.65)} className="aux-zodiac-hit" />
              {hasPlanetGlyph(row.id) ? (
                <PlanetSvgIcon planet={row.id} x={gx} y={gy} size={glyphSize} color="currentColor" pointerEvents="none" />
              ) : (
                <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fontFamily="ywastrochart" fontSize={glyphSize}>
                  {AstroMsg[row.id] || pointName(row.id)}
                </text>
              )}
              <title>{text}</title>
            </g>
          );
        })}
      </svg>
      <figcaption role="status" aria-label="黄道环读数" aria-live="polite">
        {readout || "点选星曜或聚焦分段查看读数；完整数值见结果表。"}
      </figcaption>
    </figure>
  );
}
