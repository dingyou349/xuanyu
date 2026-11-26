import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { XQSelect, XQSwitch } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import "./auxiliaryQuantWorkbench.css";
import { calculateChartNative } from "../../platform/tauriBridge";
import { getStoredUranianDisplay, URANIAN_DISPLAY_EVENT } from "../../ai/original/astro/UranianDialStyle";
import { AstroWheel } from "../AstroWheel";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { tnpGlyph } from "../germany/uranian/UranianGlyphs.jsx";
import { SixHouseLongitude, SixHouseWheel, sixHousePointLabel, sixHousePointName } from "./SixHouseWheel";
import {
  SIX_HOUSE_FRAMES, ZODIAC_SIGNS, computeSixHouseFrames, planetHouse,
  type SixHouseFrame, type SixHouseFrameKey, type SixHousesResult,
} from "../../platform/auxiliary/sixHouses";

type Source = { natal: any; quant: any };
type Load = { key: string; source?: Source; error?: string };

function requestValues(params: Record<string, any>): Record<string, any> {
  const values = { ...(params.options || {}), ...params, tradition: false, predictive: 0 };
  delete values.options; delete values.cityName; delete values.place; delete values.birth;
  return values;
}

function ready(values: Record<string, any>): boolean {
  const present = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";
  return [values.date, values.time, values.zone, values.lat ?? values.latitude, values.lon ?? values.longitude].every(present);
}

/** Use the service's frame cusps, including its equatorial meridian frame. */
function framesFromSource(source: Source, params: Record<string, any>): { result: SixHousesResult; fallback: boolean } {
  const result = computeSixHouseFrames(source.natal, {
    latitude: params.latitude ?? params.lat, longitude: params.longitude ?? params.lon, tnp: source.quant.tnp,
  });
  const returned = source.quant?.houseFrames?.frames;
  if (!returned || typeof returned !== "object") return { result, fallback: true };
  const frames: Partial<Record<SixHouseFrameKey, SixHouseFrame>> = {};
  for (const definition of SIX_HOUSE_FRAMES) {
    const item = returned[definition.key];
    if (!item || !Array.isArray(item.cusps) || item.cusps.length !== 12 ||
        !item.cusps.every((value: unknown) => typeof value === "number" && Number.isFinite(value))) continue;
    const cusps = item.cusps.map((value: number) => ((value % 360) + 360) % 360);
    const placements: Record<string, number> = {};
    for (const point of result.points) {
      const house = item.placements?.[point.id];
      placements[point.id] = Number.isInteger(house) && house >= 1 && house <= 12 ? house : planetHouse(point.lon, cusps);
    }
    frames[definition.key] = { key: definition.key, label: definition.label, cusps,
      equal: item.equal === true, firstCusp: cusps[0], tenthCusp: cusps[9], placements, anchorSource: "chart" };
  }
  if (Object.keys(frames).length === 0) return { result, fallback: true };
  return { result: { ...result, available: result.points.length > 0, frames }, fallback: false };
}

function axisPair(lon: number | null) {
  return lon === null ? "未取数" : <><SixHouseLongitude lon={lon} /> / <SixHouseLongitude lon={lon + 180} /></>;
}

function Overview({ result }: { result: SixHousesResult }) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [wheelSize, setWheelSize] = useState(200);
  useEffect(() => {
    if (!container) return;
    const update = (width: number, height: number) => {
      if (width > 0 && height > 0) setWheelSize(Math.max(200, Math.min(width / 2 - 16, (height - 84) / 3, 420)));
    };
    const initial = container.getBoundingClientRect();
    update(initial.width, initial.height);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(entries => {
      const entry = entries.find(item => item.target === container);
      if (entry) update(entry.contentRect.width, entry.contentRect.height);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [container]);
  return <div ref={setContainer} className="aux-six-house-overview">
    {SIX_HOUSE_FRAMES.map(({ key, label }) => <div key={key} className="aux-six-house-overview-item">
      <div>{label}</div>
      {result.frames[key] ? <SixHouseWheel frame={result.frames[key]!} points={result.points} size={wheelSize} showLabel={false} /> : <ResultFeedback  status={<>未取数</>} />}
    </div>)}
  </div>;
}

/** Six frameworks use the same birth details for a chart and a separate quant request. */
export function AuxiliarySixHousePanel({ natal, params, active, desktopFill = false }: {
  natal: any; params: Record<string, any>; active: boolean; desktopFill?: boolean;
}) {
  const [frame, setFrame] = useState<SixHouseFrameKey>("meridian");
  const [overview, setOverview] = useState(false);
  const [display, setDisplay] = useState<any>(() => getStoredUranianDisplay());
  const [revision, setRevision] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const loaded = useRef<Load | null>(null);
  const settings = useRelativeWheelSettings();
  const values = requestValues(params);
  const school = display.school || "classic";
  const key = JSON.stringify([values, school]);
  const isReady = ready(values);

  useEffect(() => {
    const update = (event: Event) => setDisplay((event as CustomEvent).detail || getStoredUranianDisplay());
    window.addEventListener(URANIAN_DISPLAY_EVENT, update);
    return () => window.removeEventListener(URANIAN_DISPLAY_EVENT, update);
  }, []);
  useEffect(() => {
    if (!active || !isReady || (loaded.current?.key === key && loaded.current.source)) return;
    let cancelled = false;
    const input = JSON.parse(key)[0];
    setLoad({ key });
    Promise.all([
      calculateChartNative<any>({ kind: "astrology", name: "六宫框本命点", params: input, fullAstrology: true }),
      calculateChartNative<any>({ kind: "germany", name: "六宫框量化结果", params: { ...input, school, frames: true }, fullGermany: true }),
    ]).then(([nextNatal, nextQuant]) => {
      if (!Array.isArray(nextNatal?.result?.chart?.objects) || !Array.isArray(nextQuant?.result?.tnp))
        throw new Error("结果缺少星体或虚星数据");
      if (!cancelled) {
        const next = { key, source: { natal: nextNatal, quant: nextQuant.result } };
        loaded.current = next; setLoad(next);
      }
    }).catch(error => {
      if (!cancelled) setLoad({ key, error: error instanceof Error ? error.message : String(error) });
    });
    return () => { cancelled = true; };
  }, [active, isReady, key, revision]);

  const current = load?.key === key ? load : null;
  const composed = useMemo(() => current?.source ? framesFromSource(current.source, values) : null, [current?.source, key]);
  const result = composed?.result;
  useEffect(() => {
    if (!result || result.frames[frame]) return;
    const first = SIX_HOUSE_FRAMES.find(item => result.frames[item.key]);
    if (first) setFrame(first.key);
  }, [result, frame]);
  const selected = result?.frames[frame];
  const definition = SIX_HOUSE_FRAMES.find(item => item.key === frame)!;
  const rows = selected && result ? result.points.map(point => ({ point, house: selected.placements[point.id] ?? planetHouse(point.lon, selected.cusps) }))
    .sort((a, b) => a.house - b.house || a.point.lon - b.point.lon) : [];

  // Reference's main wheel keeps the natal objects/aspects and replaces its house cusps.
  const base = Array.isArray(natal?.result?.chart?.objects) ? natal : current?.source?.natal;
  const baseChart = base?.result?.chart;
  const frameChart = selected && Array.isArray(baseChart?.objects) ? {
    ...base, result: { ...base.result, chart: { ...baseChart,
      objects: baseChart.objects.map((point: any) => typeof point?.lon === "number" && Number.isFinite(point.lon)
        ? { ...point, house: planetHouse(point.lon, selected.cusps) } : point),
      houses: selected.cusps.map((lon, index, cusps) => ({ id: `House${index + 1}`, lon,
        size: ((cusps[(index + 1) % 12] - lon) % 360 + 360) % 360 || 30,
        sign: ZODIAC_SIGNS[Math.floor(lon / 30)].name, signlon: lon % 30 })),
    } },
  } : null;

  const controls = <aside data-workbench-settings="" className="aux-six-house-controls">
      <XQSelect ariaLabel="六宫框选择" value={frame} onChange={setFrame} disabled={!result}
        options={SIX_HOUSE_FRAMES.map(item => ({ value: item.key, label: item.label, disabled: !!result && !result.frames[item.key] }))} />
      <p>{definition.desc}</p>
      <XQSwitch className="aux-six-house-switch" size="sm" label="缩略全览（六框小轮）" checked={overview} onChange={setOverview} />
      {selected && <details className="aux-six-house-cusps">
        <summary>十二宫头真实黄经</summary>
        {selected.cusps.map((cusp, index) => <div key={index}>{index + 1} 宫头：<SixHouseLongitude lon={cusp} /></div>)}
      </details>}
      {composed?.fallback && <ResultFeedback  status={<>服务未返回宫框，已用本命盘可用的真实锚点计算。</>} />}
    </aside>;
  const axes = result && <div aria-label="六宫框轴点" className="aux-six-house-axes">
    <span><b>地平圈</b> {axisPair(result.meta.asc)}</span>
    <span><b>子午圈</b> {axisPair(result.meta.mc)}</span>
    <span><b>卯酉圈</b> {axisPair(result.meta.vertex)}</span>
    <span><b>东点</b> {result.meta.eastPoint === null ? "未取数" : <SixHouseLongitude lon={result.meta.eastPoint} />}
      {result.meta.obliquity !== null ? ` · ε ${result.meta.obliquity.toFixed(6)}° (${result.meta.obliquitySource === "anchors" ? "锚点反解" : "平均交角"})` : ""}
    </span>
  </div>;
  const stage = !isReady ? <div role="status">请先设置出生日期、时间、时区和经纬度。</div> : current?.error ?
      <div role="alert">六宫框计算失败：{current.error} <Button size="sm" onClick={() => { loaded.current = null; setRevision(value => value + 1); }} variant="outline" type="button">重试</Button></div> :
      !result ? <div role="status">正在计算六宫框…</div> : !selected ? <div role="status">当前宫框未取数。</div> :
        <WorkbenchCanvas fit="flow" className="aux-six-house-chart">
          <div className="aux-six-house-desktop-axes">{axes}</div>
          <div className="aux-six-house-mobile-title">{selected.label}</div>
          <WorkbenchCanvas fit={overview ? "flow" : "square"} className="aux-six-house-chart-body">
            {overview ? <Overview result={result} /> : frameChart ?
              <AstroWheel onToggleAspectLines={toggleRelativeAspectLines} chartData={frameChart} settings={{ ...settings, referencePalette: true }} ariaLabel={`${selected.label}六宫框轮盘`} /> :
              <SixHouseWheel frame={selected} points={result.points} />}
          </WorkbenchCanvas>
        </WorkbenchCanvas>;
  const table = selected && result ? <aside className="aux-six-house-table" aria-label="六宫框落宫表">
          <div className="aux-six-house-table-title"><strong>{selected.label} · 落宫表</strong><span>{rows.length}</span><small>● 角宫</small></div>
          <SharedTable fitToPane density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}}><thead><tr><th>点</th><th>黄经</th><th>落宫</th></tr></thead><tbody>
            {rows.map(({ point, house }) => {
              const angular = [1, 4, 7, 10].includes(house);
              return <tr key={point.id}><td><span className="aux-six-house-point">
                {tnpGlyph(point.id, 14) || <span className="aux-six-house-glyph">{sixHousePointLabel(point)}</span>}{sixHousePointName(point.id)}
              </span></td><td><SixHouseLongitude lon={point.lon} /></td><td>
                <span className={angular ? "aux-six-house-angular" : "aux-six-house-house"} title={angular ? "角宫（1/4/7/10）" : undefined}>{house}</span>
              </td></tr>;
            })}
          </tbody></SharedTable>
        </aside> : null;

  return <ResponsiveWorkbench desktopColumns="standard" desktopFill={desktopFill} title="六宫框" className="aux-six-house-layout" workspaceLabel="六宫框"
    active={active} settings={controls} stage={stage} details={table} detailsLabel="落宫"
    mobileDetails={<>{axes}{table ?? <p>当前宫框没有可显示的落宫数据。</p>}</>} />;
}
