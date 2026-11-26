import { memo, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Slider } from "@/components/ui/slider";
import { UNICODE_FALLBACK } from "../astro/astroConstants";
import { normalizeStarId } from "../astroSettings/astroSettingsConstants";
import {
  isDirectionOnly, layoutProjectionLabels, orthographicCamera, projectCelestialGrid, projectionLabelHeight, projectionVector,
  type ProjectionScale, type ProjectionView, type SpaceCoordinate, type SpaceOrbit,
} from "./spaceProjectionModel";

const DEFAULT_VIEW = { yaw: 0, pitch: 25, zoom: 1 };
const PITCH_LIMIT = 85;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const wrapYaw = (value: number) => ((Math.round(value) % 360) + 360) % 360;
const zoomStep = (value: number) => clamp(Math.round(value * 10) / 10, MIN_ZOOM, MAX_ZOOM);

type Drag = { id: number; x: number; y: number; start: ProjectionView; active: boolean };

export const SpaceProjection = memo(function SpaceProjection({ active, panelId, tabId, center, bodies, orbits, maxDistance, bodyName }: {
  active: boolean;
  panelId: string;
  tabId: string;
  center: string;
  bodies: SpaceCoordinate[];
  orbits: SpaceOrbit[];
  maxDistance: number;
  bodyName: (id: string) => string;
}) {
  const descriptionId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState({ width: 640, height: 420 });
  const [mode, setMode] = useState<ProjectionScale>("sky");
  const [view, setView] = useState<ProjectionView>(DEFAULT_VIEW);
  const [selectedId, setSelectedId] = useState<string>();
  const { yaw, pitch, zoom } = view;

  useEffect(() => {
    const element = frame.current;
    if (!active || !element) return;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width && height) setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [active]);

  useEffect(() => {
    const element = svg.current;
    if (!active || !element) return;
    const wheel = (event: WheelEvent) => {
      if (document.activeElement !== element || event.ctrlKey || event.metaKey || drag.current || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      setView(previous => ({ ...previous, zoom: zoomStep(previous.zoom - Math.sign(event.deltaY) * 0.1) }));
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [active]);

  const catalog = useMemo(() => bodies.map((body, index) => {
    const id = typeof body.id === "string" && body.id.trim() ? body.id : `天体${index + 1}`;
    const canonicalId = normalizeStarId(id);
    const localizedName = bodyName(canonicalId);
    const name = typeof localizedName === "string" ? localizedName : id;
    const characters = Array.from(name);
    const label = characters.length > 14 ? `${characters.slice(0, 13).join("")}…` : name;
    const symbol = UNICODE_FALLBACK.planets[canonicalId];
    const glyph = typeof symbol === "string" && symbol.length === 1 ? symbol : undefined;
    const labelWidth = Array.from(label).reduce((width, char) => width + (/^[\u0000-\u007f]$/.test(char) ? 9 : 13), glyph ? 30 : 14);
    return { id, name, label, glyph, index, width: labelWidth, vector: projectionVector(body, mode, maxDistance) };
  }), [bodies, bodyName, mode, maxDistance]);
  const tracks = useMemo(() => mode === "distance" ? orbits.map(orbit => ({
    id: orbit.id,
    points: orbit.points.map(point => projectionVector(point, mode, maxDistance)),
  })) : [], [orbits, mode, maxDistance]);
  const selected = Math.max(0, catalog.findIndex(item => item.id === selectedId));
  const currentBody = bodies[selected];
  const { width, height } = size;
  const { cx, cy, radius, project } = useMemo(() => orthographicCamera(view, width, height), [view, width, height]);
  const grid = useMemo(() => projectCelestialGrid(project), [project]);
  const points = useMemo(() => catalog.map(item => ({ ...item, point: project(item.vector) })), [catalog, project]);
  const labels = layoutProjectionLabels(points, width, height, selected, { x: cx - 8, y: cy - 8, width: 16, height: 16 });

  function move(event: PointerEvent<SVGSVGElement>) {
    const pointer = drag.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
    if (!pointer.active) {
      if (Math.hypot(dx, dy) < 5) return;
      if (event.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) return;
      pointer.active = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setView(previous => ({
      ...previous,
      yaw: wrapYaw(pointer.start.yaw + dx / 2),
      pitch: clamp(Math.round(pointer.start.pitch + dy / 2), -PITCH_LIMIT, PITCH_LIMIT),
    }));
  }

  function finish(event: PointerEvent<SVGSVGElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function rotateWithKeyboard(event: KeyboardEvent<SVGSVGElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const horizontal = event.key === "ArrowRight" ? 10 : event.key === "ArrowLeft" ? -10 : 0;
    const vertical = event.key === "ArrowUp" ? 10 : event.key === "ArrowDown" ? -10 : 0;
    const magnify = event.key === "+" || event.key === "=" ? 0.1 : event.key === "-" ? -0.1 : 0;
    if (!horizontal && !vertical && !magnify && event.key !== "0") return;
    event.preventDefault();
    setView(previous => event.key === "0" ? DEFAULT_VIEW : {
      yaw: wrapYaw(previous.yaw + horizontal),
      pitch: clamp(previous.pitch + vertical, -PITCH_LIMIT, PITCH_LIMIT),
      zoom: zoomStep(previous.zoom + magnify),
    });
  }

  return <section id={panelId} role="tabpanel" aria-labelledby={tabId} tabIndex={active ? 0 : -1}
    className={`space-projection ${active ? "view-visible" : "view-hidden"}`}>
    <div className="space-projection-toolbar">
      <div className="flex min-w-0 gap-1" role="group" aria-label="投影尺度">
        <Button type="button" variant="outline" size="field" title="按黄经和黄纬绘于同一半径" aria-pressed={mode === "sky"} onClick={() => setMode("sky")}>天球方位</Button>
        <Button type="button" variant="outline" size="field" title="轨道来自星历采样，径向距离按对数压缩" aria-pressed={mode === "distance"} onClick={() => setMode("distance")}>压缩距离</Button>
      </div>
      <div className="space-projection-legend" aria-label="投影图例">
        <span className="space-projection-legend-origin"><i aria-hidden="true" />{center}</span>
        <span><i aria-hidden="true" />黄道</span><span><i aria-hidden="true" />后半球</span>
      </div>
    </div>
    <p id={descriptionId} className="sr-only">
      {mode === "sky" ? "星体按黄经和黄纬绘于同一半径。" : "轨道来自星历采样，径向距离按对数压缩。"}
      拖动或使用方向键旋转。聚焦盘面后可用滚轮或加减键缩放。点按标签或使用下方列表查看星体坐标。
    </p>
    <div className="space-projection-frame" ref={frame}>
      <svg ref={svg} viewBox={`0 0 ${width} ${height}`} className="space-view" role="img" aria-label={`三维星图 · ${center}`} aria-describedby={descriptionId} tabIndex={0}
        onPointerDown={event => {
          if (event.button !== 0 || event.isPrimary === false) return;
          drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: view, active: false };
          event.currentTarget.focus({ preventScroll: true });
        }}
        onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onPointerLeave={event => { if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) finish(event); }}
        onKeyDown={rotateWithKeyboard}>
        <g aria-hidden="true" className="space-projection-grid">
          <circle cx={cx} cy={cy} r={radius} className="space-projection-disc" />
          <path d={grid.farGrid} className="space-projection-back" />
          <path d={grid.grid} />
          <path d={grid.farEcliptic} className="space-projection-ecliptic space-projection-back" />
          <path d={grid.ecliptic} className="space-projection-ecliptic" />
        </g>
        {tracks.map(track => <polyline key={track.id} aria-label={`${track.id}实际轨道`} className="space-projection-track"
          points={track.points.map(vector => { const p = project(vector); return `${p.x.toFixed(2)},${p.y.toFixed(2)}`; }).join(" ")} />)}
        <circle cx={cx} cy={cy} r="3" className="space-projection-origin" aria-label={center} />
        {points.map(({ point, id, index, glyph, label }) => {
          const box = labels.get(index);
          return <g key={`${id}-${index}`} className="space-projection-body" data-selected={index === selected} onClick={() => setSelectedId(id)}>
            {box && <line className="space-projection-leader" x1={point.x} y1={point.y}
              x2={clamp(point.x, box.x, box.x + box.width)} y2={clamp(point.y, box.y, box.y + box.height)} />}
            <circle className="space-projection-marker" cx={point.x} cy={point.y} r="4" aria-label={id} data-far={point.depth < 0} />
            {box && <>
              <rect className="space-projection-label" x={box.x} y={box.y} width={box.width} height={box.height} rx="6" />
              {glyph && <text x={box.x + 7} y={box.y + projectionLabelHeight / 2} className="space-projection-glyph" aria-hidden="true">{glyph}</text>}
              <text x={box.x + (glyph ? 23 : 7)} y={box.y + projectionLabelHeight / 2}>{label}</text>
            </>}
          </g>;
        })}
      </svg>
    </div>
    {currentBody && <div className="space-projection-readout" role="group" aria-label="投影星体坐标">
      <NativeSelect aria-label="查看星体坐标" value={String(selected)} className="space-projection-picker" onChange={event => setSelectedId(catalog[Number(event.target.value)]?.id)}>
        {catalog.map(({ id, index, name }) => <NativeSelectOption key={`${id}-${index}`} value={index}>{name}</NativeSelectOption>)}
      </NativeSelect>
      <dl aria-live="polite">
        <div><dt>黄经</dt><dd>{currentBody.lon.toFixed(4)}°</dd></div>
        <div><dt>黄纬</dt><dd>{currentBody.lat.toFixed(4)}°</dd></div>
        <div><dt>距离</dt><dd>{isDirectionOnly(currentBody) ? "仅方位" : `${currentBody.dist.toFixed(6)} AU`}</dd></div>
      </dl>
    </div>}
    <div className="space-projection-controls" role="group" aria-label="正交投影视角">
      <div><span>水平旋转 <span aria-hidden="true">{yaw}°</span></span>
        <Slider thumbLabel="水平旋转" thumbValueText={`${yaw}°`} min={0} max={360} value={yaw} onValueChange={value => setView(previous => ({ ...previous, yaw: value }))} />
      </div>
      <div><span>垂直旋转 <span aria-hidden="true">{pitch}°</span></span>
        <Slider thumbLabel="垂直旋转" thumbValueText={`${pitch}°`} min={-PITCH_LIMIT} max={PITCH_LIMIT} value={pitch} onValueChange={value => setView(previous => ({ ...previous, pitch: value }))} />
      </div>
      <div><span>缩放 <span aria-hidden="true">{Math.round(zoom * 100)}%</span></span>
        <Slider thumbLabel="缩放" thumbValueText={`${Math.round(zoom * 100)}%`} min={MIN_ZOOM} max={MAX_ZOOM} step={0.1} value={zoom} onValueChange={value => setView(previous => ({ ...previous, zoom: value }))} />
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => setView(DEFAULT_VIEW)}><RotateCcw aria-hidden="true" />重置视角</Button>
    </div>
  </section>;
});
