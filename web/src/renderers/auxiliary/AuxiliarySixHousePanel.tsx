import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { FieldSelect, PlanetIcon, SwitchField, ZodiacIcon, resolveZodiacSign } from "../../components/shared";
import { StudioCommandBar, StudioModeSwitch } from "../../components/workbench/StudioCommandBar";
import { StudioProActions } from "../../components/workbench/StudioProActions";
import { StudioDeltaBadge, StudioProTable, type StudioProColumn } from "../../components/workbench/StudioProTable";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useChartCrossHighlight } from "../../hooks/useChartCrossHighlight";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { buildSixHousePlainModel } from "./auxPlainInsights";
import { auxTableHighlightProps } from "./labText";
import { AuxiliaryPlainDeck } from "./AuxiliaryPlainDeck";
import "./auxiliary-quant-workbench.css";
import { calculateChartNative } from "../../platform/tauriBridge";
import { getStoredUranianDisplay, URANIAN_DISPLAY_EVENT } from "../../ai/original/astro/UranianDialStyle";
import { AstroWheel } from "../astro/AstroWheel";
import { asRecord, type AstroRecord } from "../astro/astroTypes";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { tnpGlyph } from "../germany/uranian/UranianGlyphs.jsx";
import { SixHouseLongitude, SixHouseWheel, sixHousePointLabel, sixHousePointName } from "./SixHouseWheel";
import {
  SIX_HOUSE_FRAMES, ZODIAC_SIGNS, computeSixHouseFrames, planetHouse,
  type SixHouseFrame, type SixHouseFrameKey, type SixHousesResult,
} from "../../platform/auxiliary/sixHouses";

interface SixHouseFramePayload {
  cusps?: unknown;
  placements?: Record<string, unknown>;
  equal?: boolean;
}
interface SixHouseQuantPayload extends AstroRecord {
  tnp?: unknown;
  houseFrames?: { frames?: Partial<Record<SixHouseFrameKey, SixHouseFramePayload>> };
}
interface SixHouseNatalChart extends AstroRecord {
  result?: AstroRecord & { chart?: AstroRecord & { objects?: AstroRecord[]; houses?: AstroRecord[] } };
}
type Source = { natal: SixHouseNatalChart; quant: SixHouseQuantPayload };
type Load = { key: string; source?: Source; error?: string };

function requestValues(params: AstroRecord): AstroRecord {
  const values: AstroRecord = { ...asRecord(params.options), ...params, tradition: false, predictive: 0 };
  delete values.options; delete values.cityName; delete values.place; delete values.birth;
  return values;
}

function ready(values: AstroRecord): boolean {
  const present = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== "";
  return [values.date, values.time, values.zone, values.lat ?? values.latitude, values.lon ?? values.longitude].every(present);
}

/** Use the service's frame cusps, including its equatorial meridian frame. */
function framesFromSource(source: Source, params: AstroRecord): { result: SixHousesResult; fallback: boolean } {
  const result = computeSixHouseFrames(source.natal, {
    latitude: params.latitude ?? params.lat, longitude: params.longitude ?? params.lon, tnp: source.quant.tnp,
  });
  const returned = source.quant?.houseFrames?.frames;
  if (!returned || typeof returned !== "object") return { result, fallback: true };
  const frames: Partial<Record<SixHouseFrameKey, SixHouseFrame>> = {};
  for (const definition of SIX_HOUSE_FRAMES) {
    const item = returned[definition.key];
    if (!item || !Array.isArray(item.cusps) || item.cusps.length !== 12 ||
        !item.cusps.every((value): value is number => typeof value === "number" && Number.isFinite(value))) continue;
    const cusps = item.cusps.map((value) => ((value % 360) + 360) % 360);
    const placements: Record<string, number> = {};
    for (const point of result.points) {
      const house = item.placements?.[point.id];
      placements[point.id] = typeof house === "number" && Number.isInteger(house) && house >= 1 && house <= 12 ? house : planetHouse(point.lon, cusps);
    }
    frames[definition.key] = { key: definition.key, label: definition.label, cusps,
      equal: item.equal === true, firstCusp: cusps[0], tenthCusp: cusps[9], placements, anchorSource: "chart" };
  }
  if (Object.keys(frames).length === 0) return { result, fallback: true };
  return { result: { ...result, available: result.points.length > 0, frames }, fallback: false };
}

function axisPair(lon: number | null) {
  return lon === null ? "暂无数据" : <><SixHouseLongitude lon={lon} /> / <SixHouseLongitude lon={lon + 180} /></>;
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
      {result.frames[key] ? <SixHouseWheel frame={result.frames[key]!} points={result.points} size={wheelSize} showLabel={false} /> : <ResultFeedback  status={<>暂无数据</>} />}
    </div>)}
  </div>;
}

/** Six frameworks use the same birth details for a chart and a separate quant request. */
export function AuxiliarySixHousePanel({ natal, params, active }: {
  natal: unknown; params: AstroRecord; active: boolean; desktopFill?: boolean;
}) {
  const [frame, setFrame] = useState<SixHouseFrameKey>("meridian");
  const [overview, setOverview] = useState(false);
  const [display, setDisplay] = useState<{ school?: string }>(() => getStoredUranianDisplay() as { school?: string });
  const [revision, setRevision] = useState(0);
  const [load, setLoad] = useState<Load | null>(null);
  const loaded = useRef<Load | null>(null);
  const settings = useRelativeWheelSettings();
  const values = requestValues(params);
  const school = display.school || "classic";
  const key = JSON.stringify([values, school]);
  const isReady = ready(values);

  useEffect(() => {
    const update = (event: Event) => setDisplay(((event as CustomEvent<{ school?: string } | undefined>).detail || getStoredUranianDisplay()) as { school?: string });
    window.addEventListener(URANIAN_DISPLAY_EVENT, update);
    return () => window.removeEventListener(URANIAN_DISPLAY_EVENT, update);
  }, []);
  useEffect(() => {
    if (!active || !isReady || (loaded.current?.key === key && loaded.current.source)) return;
    let cancelled = false;
    const input = (JSON.parse(key) as [AstroRecord, string])[0];
    setLoad({ key });
    Promise.all([
      calculateChartNative<SixHouseNatalChart>({ kind: "astrology", name: "六宫框本命点", params: input, fullAstrology: true }),
      calculateChartNative<{ result?: SixHouseQuantPayload }>({ kind: "germany", name: "六宫框量化结果", params: { ...input, school, frames: true }, fullGermany: true }),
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
  const natalChart = natal && typeof natal === "object" && !Array.isArray(natal) ? (natal as SixHouseNatalChart) : undefined;
  const base = Array.isArray(natalChart?.result?.chart?.objects) ? natalChart : current?.source?.natal;
  const baseChart = base?.result?.chart;
  const frameChart = selected && base && Array.isArray(baseChart?.objects) ? {
    ...base, result: { ...base.result, chart: { ...baseChart,
      objects: baseChart.objects.map((point) => typeof point?.lon === "number" && Number.isFinite(point.lon)
        ? { ...point, house: planetHouse(point.lon, selected.cusps) } : point),
      houses: selected.cusps.map((lon, index, cusps) => ({ id: `House${index + 1}`, lon,
        size: ((cusps[(index + 1) % 12] - lon) % 360 + 360) % 360 || 30,
        sign: ZODIAC_SIGNS[Math.floor(lon / 30)].name, signlon: lon % 30 })),
    } },
  } : null;

  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("auxiliary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const highlight = useChartCrossHighlight(`${key}:${frame}`);

  const frameSelect = (
    <FieldSelect
      ariaLabel="六宫框选择"
      value={frame}
      onChange={setFrame}
      disabled={!result}
      options={SIX_HOUSE_FRAMES.map(item => ({ value: item.key, label: item.label, disabled: !!result && !result.frames[item.key] }))}
    />
  );
  const controls = <aside data-workbench-settings="" className="aux-six-house-controls">
      {drawerOpen || (!phone && pinnedSidebar) ? frameSelect : null}
      <p>{definition.desc}</p>
      <SwitchField className="aux-six-house-switch" size="sm" label="缩略全览（六框小轮）" checked={overview} onChange={setOverview} />
      {selected && <details className="aux-six-house-cusps">
        <summary>十二宫头真实黄经</summary>
        {selected.cusps.map((cusp, index) => <div key={index}>{index + 1} 宫头：<SixHouseLongitude lon={cusp} /></div>)}
      </details>}
      {composed?.fallback && <ResultFeedback  status={<>当前盘面暂未生成六宫框数据，请稍后重试</>} />}
    </aside>;
  const axes = result && <div aria-label="六宫框轴点" className="aux-six-house-axes">
    <span><b>地平圈</b> {axisPair(result.meta.asc)}</span>
    <span><b>子午圈</b> {axisPair(result.meta.mc)}</span>
    <span><b>卯酉圈</b> {axisPair(result.meta.vertex)}</span>
    <span><b>东点</b> {result.meta.eastPoint === null ? "暂无数据" : <SixHouseLongitude lon={result.meta.eastPoint} />}
      {result.meta.obliquity !== null ? ` · ε ${result.meta.obliquity.toFixed(6)}° (${result.meta.obliquitySource === "anchors" ? "锚点反解" : "平均交角"})` : ""}
    </span>
  </div>;

  const plainModel = useMemo(
    () => buildSixHousePlainModel({ frameLabel: selected?.label || definition.label, frameDesc: definition.desc, rows }),
    [selected?.label, definition.label, definition.desc, rows],
  );

  const getSummaryText = useMemo(() => {
    if (!selected || !rows.length) return undefined;
    return () => [
      `【六宫框 · ${selected.label}】共 ${rows.length} 项落宫`,
      ...rows.map((r) => `  ${sixHousePointName(r.point.id)}：第 ${r.house} 宫${[1, 4, 7, 10].includes(r.house) ? "（角宫）" : ""}`),
    ].join("\n");
  }, [selected, rows]);

  const sixColumns: StudioProColumn<(typeof rows)[number]>[] = useMemo(
    () => [
      {
        key: "id",
        header: "点位",
        nowrap: true,
        sortable: true,
        sortValue: (r) => sixHousePointName(r.point.id),
        searchValue: (r) => `${r.point.id} ${sixHousePointName(r.point.id)}`,
        render: ({ point }) => (
          <span className="aux-six-house-point whitespace-nowrap">
            {tnpGlyph(point.id, 14) || (
              <PlanetIcon
                planet={point.id}
                size="1.05em"
                className="aux-six-house-glyph"
                fallback={
                  resolveZodiacSign(point.id === "AriesPoint" ? "Aries" : point.id) ? (
                    <ZodiacIcon sign={point.id === "AriesPoint" ? "Aries" : point.id} size="1.05em" className="aux-six-house-glyph" />
                  ) : (
                    <span className="aux-six-house-glyph">{sixHousePointLabel(point)}</span>
                  )
                }
              />
            )}
            {sixHousePointName(point.id)}
          </span>
        ),
      },
      {
        key: "lon",
        header: "黄经",
        nowrap: true,
        sortable: true,
        sortValue: (r) => r.point.lon,
        render: ({ point }) => <SixHouseLongitude lon={point.lon} />,
      },
      {
        key: "house",
        header: "落宫",
        align: "right",
        nowrap: true,
        sortable: true,
        sortValue: (r) => r.house,
        render: ({ house }) => {
          const angular = [1, 4, 7, 10].includes(house);
          return (
            <StudioDeltaBadge tone={angular ? "angular" : "neutral"} title={angular ? "角宫（1/4/7/10）" : undefined}>
              {house}宫{angular ? "·角" : ""}
            </StudioDeltaBadge>
          );
        },
      },
    ],
    [],
  );

  const stage = !isReady ? <div role="status">请先设置出生日期、时间、时区和经纬度。</div> : current?.error ?
      <div role="alert">六宫框计算失败：{current.error} <Button size="sm" onClick={() => { loaded.current = null; setRevision(value => value + 1); }} variant="outline" type="button">重试</Button></div> :
      !result ? <div role="status">正在计算六宫框…</div> : !selected ? <div role="status">当前宫框暂无数据。</div> :
        <WorkbenchCanvas fit="flow" className="aux-six-house-chart">
          <div className="aux-six-house-desktop-axes">{axes}</div>
          <div className="aux-six-house-mobile-title">{selected.label}</div>
          <WorkbenchCanvas fit={overview ? "flow" : "square"} className="aux-six-house-chart-body">
            {overview ? <Overview result={result} /> : frameChart ?
              <AstroWheel showToolbar={false} showLegend={false} panZoomEnabled onToggleAspectLines={toggleRelativeAspectLines} chartData={frameChart} settings={{ ...settings, referencePalette: true }}
                selectedId={highlight.selectedId} hoveredId={highlight.hoveredId}
                onSelectObject={(obj) => obj?.id && highlight.toggleSelect(String(obj.id))}
                ariaLabel={`${selected.label}六宫框轮盘`} /> :
              <SixHouseWheel frame={selected} points={result.points} />}
          </WorkbenchCanvas>
        </WorkbenchCanvas>;
  const table = selected && result ? (
    <StudioProTable
      title={`${selected.label} · 落宫表`}
      note="点击点位行联动高亮左侧六宫框轮盘。"
      rows={rows}
      columns={sixColumns}
      {...auxTableHighlightProps(highlight, (r: { point: { id: string } }) => r.point.id)}
      searchable
      filters={[{ key: "angular", label: "仅看角宫 (1/4/7/10)", predicate: (r) => [1, 4, 7, 10].includes(r.house) }]}
      interactionHint="点击或悬停行，左侧轮盘即时高亮"
    />
  ) : null;

  const deck = viewMode === "plain" ? (
    <AuxiliaryPlainDeck
      model={plainModel}
      onSwitchToPro={() => setViewMode("pro")}
      onFocusPoint={highlight.toggleSelect}
      selectedFocusId={highlight.selectedId}
      testId="aux-sixhouses-plain-deck"
    />
  ) : table;

  return (
    <StudioWorkspaceShell
      className="aux-six-house-layout"
      dataMode={viewMode}
      dataTestId="aux-sixhouses-studio"
      commandBar={
        <StudioCommandBar
          ariaLabel="六宫框工作台控制栏"
          left={<StudioModeSwitch value={viewMode} onChange={setViewMode} compact={phone} ariaLabel="六宫框视图模式" />}
          center={
            !drawerOpen && (phone || !pinnedSidebar) ? (
              <div className="aux-six-house-bar-select">{frameSelect}</div>
            ) : (
              <span className="text-xs font-medium text-xy-text-secondary">{selected?.label || definition.label}</span>
            )
          }
          actions={<StudioProActions compact={phone} disabled={!selected} getSummaryText={getSummaryText} aiPrompt={plainModel.aiPrompts[0]?.prompt} />}
          sidebarControl={{
            canPin: !phone,
            pinned: pinnedSidebar,
            onTogglePin: togglePinnedSidebar,
            drawerOpen,
            onOpenDrawer: () => setDrawerOpen(true),
            settingsLabel: "宫框选择",
          }}
        />
      }
      settings={controls}
      pinnedSidebar={!phone && pinnedSidebar}
      settingsDrawerOpen={drawerOpen}
      onSettingsDrawerClose={() => setDrawerOpen(false)}
      settingsDrawerTitle="六宫框设置"
      stage={stage}
      deck={deck}
    />
  );
}
