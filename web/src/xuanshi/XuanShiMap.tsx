import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ViewportControls } from "@/components/shared/ViewportControls";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { ensureScriptConverter, matchesUserQuery } from "@/locale/scriptMode";
import { CalendarRange, ChevronDown, ChevronRight, Search, X } from "lucide-react";
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import echarts from "./echartsCore";
import type { EChartsType } from "./echartsCore";
import chinaGeo from "../assets/china.geo.json";
import { fetchMap, type MapData, type MapPointItem } from "./dataService";
import { XuanShiPageHeader } from "./XuanShiPageHeader";

// 朝代游历 chips —— 1:1 对齐星阙原版 MAP_MACROS
export const MAP_MACROS = [
  "西周", "春秋", "战国", "秦", "西汉", "新莽", "东汉",
  "三国", "西晋", "东晋", "十六国", "南朝", "北朝", "隋",
  "唐", "五代", "北宋", "南宋", "辽", "金", "西夏", "元", "明"
];

let _mapRegistered = false;
export function ensureChinaRegistered(): boolean {
  if (_mapRegistered) return true;
  try {
    const CHINA = (chinaGeo && (chinaGeo as any).features)
      ? chinaGeo
      : ((chinaGeo && (chinaGeo as any).default) || chinaGeo);
    if (!CHINA || !CHINA.features) return false;
    echarts.registerMap("china", CHINA as any);
    _mapRegistered = true;
    return true;
  } catch {
    return false;
  }
}

// 投影中国地理经纬度到 SVG 平面坐标 (viewBox 0 0 900 600)
// 中国经纬跨度：经度 73°E ~ 135.5°E，纬度 17.5°N ~ 54°N
function projectLonLat(lon: number, lat: number, w = 900, h = 600): [number, number] {
  const x = 35 + ((lon - 73.0) / 62.5) * (w - 70);
  const y = 30 + ((54.0 - lat) / 36.5) * (h - 60);
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

// 从 china.geo.json 预生成全国所有省份与国界的多边形 SVG path 字符串
interface GeoPathFeature {
  name: string;
  paths: string[];
  closed: boolean;
}

function buildSvgPathsFromGeoJson(): GeoPathFeature[] {
  try {
    const CHINA = (chinaGeo && (chinaGeo as any).features)
      ? chinaGeo
      : ((chinaGeo && (chinaGeo as any).default) || chinaGeo);
    if (!CHINA || !Array.isArray(CHINA.features)) return [];

    return CHINA.features.map((f: any) => {
      const name = f.properties?.name || "";
      const geom = f.geometry;
      if (!geom) return { name, paths: [], closed: false };

      const ringList: number[][][] = [];
      const closed = geom.type === "Polygon" || geom.type === "MultiPolygon";
      if (geom.type === "Polygon") {
        ringList.push(...geom.coordinates);
      } else if (geom.type === "MultiPolygon") {
        for (const poly of geom.coordinates) {
          ringList.push(...poly);
        }
      } else if (geom.type === "MultiLineString") {
        ringList.push(...geom.coordinates);
      }

      const paths = ringList.map((ring) => {
        let d = "";
        for (let i = 0; i < ring.length; i++) {
          const pt = ring[i];
          const [px, py] = projectLonLat(pt[0], pt[1]);
          d += (i === 0 ? "M" : "L") + `${px},${py}`;
        }
        return d && closed ? d + "Z" : d;
      }).filter(Boolean);

      return { name, paths, closed };
    });
  } catch {
    return [];
  }
}

/**
 * 智能提纯最具代表性、字数精炼的历史古称（避免上百个古名长文本撑爆悬停浮层）
 */
export function getRepresentativeAncientNames(names?: string[], maxCount = 5): string[] {
  if (!names || !names.length) return [];
  const shortNames = names
    .filter(
      (n) =>
        n.length >= 2 &&
        n.length <= 4 &&
        !/宅|井|寺|观|道场|局|殿|池|坊|门|院|市|狱|中|等|系|道|路|山|县|桥|庵|堂/.test(n)
    )
    .sort((a, b) => a.length - b.length);
  const secondary = names
    .filter((n) => n.length >= 2 && n.length <= 4)
    .sort((a, b) => a.length - b.length);
  const combined = Array.from(new Set([...shortNames, ...secondary, ...names]));
  return combined.slice(0, maxCount);
}

export interface XuanShiMapProps {
  ui?: { map?: { period?: string } };
  onPersist?: (key: string, patch: { period: string }) => void;
  onHome?: () => void;
  onSelectPoint?: (pt: MapPointItem) => void;
}

const CITY_LIMIT = 50;
const EMPTY_POINTS: MapPointItem[] = [];
const MAP_ASPECT_SCALE = 0.85;
const MAP_ASPECT = 1.47;
const ZOOM_LIMIT = { min: 0.8, max: 5 };
const fitMapWidth = (width: number, height: number) => Math.max(1, Math.min(width - 32, (height - 28) * MAP_ASPECT));
const cityCount = (city: MapPointItem) => city.count ?? city.events_count ?? 0;

function cityCoordinates(city: MapPointItem): [number, number] | null {
  const lon = city.lng ?? city.lon;
  return Number.isFinite(lon) && Number.isFinite(city.lat) ? [lon, city.lat] : null;
}

function CityDetail({ city, period, onClose, focusOnOpen }: {
  city: MapPointItem; period: string; onClose: () => void; focusOnOpen: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const headingId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focusOnOpen) closeButton.current?.focus();
  }, [focusOnOpen]);
  const coordinates = cityCoordinates(city);
  const names = city.ancient_names || [];
  const displayedNames = expanded ? names : getRepresentativeAncientNames(names, 6);
  const groups = [
    { label: "朝代分布", entries: Object.entries(city.by_period ?? {}) },
    { label: period ? "典籍出处（全时期）" : "典籍出处", entries: Object.entries(city.by_history ?? {}) },
  ];

  return <Card as="section" variant="default" className="xuanshi-map-card xuanshi-map-detail gap-3" aria-labelledby={headingId}>
    <SectionHeader title={city.modern} titleAs="h2" titleId={headingId} titleClassName="xuanshi-map-panel-title"
      description={coordinates && <>经纬坐标：{coordinates[0].toFixed(2)}°E，{coordinates[1].toFixed(2)}°N</>}
      action={<Button ref={closeButton} type="button" size="icon-sm" variant="ghost" aria-label="关闭城市详情" onClick={onClose}><X aria-hidden="true" /></Button>} />
    <div className="flex flex-wrap items-center gap-2">
      <span className="xuanshi-map-event-count">{period ? `${period} ` : ""}{cityCount(city).toLocaleString()} 起事件</span>
      {period && typeof city.count_all === "number" && <span className="xuanshi-map-count">全时期 {city.count_all.toLocaleString()} 起</span>}
    </div>
    {names.length > 0 && <div className="xuanshi-map-detail-group">
      <div className="xuanshi-map-detail-heading">
        <h3>古称</h3>
        {names.length > 6 && <Button variant="ghost" size="xs" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起古称" : `展开全部 ${names.length} 个古称`}
        </Button>}
      </div>
      <div className={`xuanshi-map-tags${expanded ? " is-expanded" : ""}`}>
        {displayedNames.map((name, index) => <span key={`${name}-${index}`} className="xuanshi-chip">{name}</span>)}
      </div>
    </div>}
    {groups.filter(group => group.entries.length > 0).map(({ label, entries }) => <Collapsible className="xuanshi-map-detail-group" key={label}>
      <CollapsibleTrigger render={<Button variant="ghost" size="sm" type="button" className="xuanshi-map-disclosure" />}>
        {label}<span className="xuanshi-map-count">{entries.length} 项</span><ChevronDown aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="xuanshi-map-tags is-expanded">
        {entries.map(([name, count]) => <span key={name} className="xuanshi-chip">{name} {count}</span>)}
      </CollapsibleContent>
    </Collapsible>)}
  </Card>;
}

export const XuanShiMap: React.FC<XuanShiMapProps> = ({ ui, onPersist, onHome, onSelectPoint }) => {
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [period, setPeriod] = useState(() => MAP_MACROS.find(item => item === ui?.map?.period) ?? "");
  const [data, setData] = useState<MapData | null>(null);
  const [allTotal, setAllTotal] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [selected, setSelected] = useState<MapPointItem | null>(null);
  const [chartReady, setChartReady] = useState(false);
  const [allowRoam, setAllowRoam] = useState(false);
  const [showAllCities, setShowAllCities] = useState(false);
  const [search, setSearch] = useState("");
  const [scriptsReady, setScriptsReady] = useState(false);
  const mapElRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const requestRef = useRef(0);
  const cityTriggerRef = useRef<HTMLElement | null>(null);
  const geoOk = useMemo(() => ensureChinaRegistered(), []);
  const svgGeoFeatures = useMemo(buildSvgPathsFromGeoJson, []);
  const loading = !data && !err;
  const points = data?.points ?? EMPTY_POINTS;
  const ranked = useMemo(() => [...points].sort((a, b) => cityCount(b) - cityCount(a)), [points]);
  const cityQuery = search.trim();
  const hasQuery = !!cityQuery;
  useEffect(() => {
    if (!hasQuery || scriptsReady) return;
    let active = true;
    void ensureScriptConverter().then(ready => { if (active && ready) setScriptsReady(true); });
    return () => { active = false; };
  }, [hasQuery, scriptsReady]);
  const listedCities = useMemo(() => cityQuery ? ranked.filter(city =>
    [city.modern, ...(city.ancient_names ?? [])].some(name => matchesUserQuery(name, cityQuery, { anyScript: scriptsReady })),
  ) : ranked, [cityQuery, ranked, scriptsReady]);
  const maxCount = Math.max(1, ranked[0] ? cityCount(ranked[0]) : 0);
  const pinCount = points.reduce((sum, city) => sum + cityCount(city), 0);
  const canRoam = !phone || allowRoam;
  const activeCity = selected?.modern;

  const loadData = useCallback(async (next: string) => {
    const request = ++requestRef.current;
    setData(null);
    setErr("");
    try {
      const result = await fetchMap(next || undefined);
      if (request !== requestRef.current) return;
      setData(result);
      if (result.all_total !== undefined) setAllTotal(result.all_total);
      else if (!next) setAllTotal(result.total);
      onPersist?.("map", { period: next });
    } catch (error) {
      if (request === requestRef.current) setErr(error instanceof Error ? error.message : String(error));
    }
  }, [onPersist]);

  useEffect(() => {
    void loadData(period);
    return () => { requestRef.current += 1; };
  }, [loadData, period]);

  const pickCity = useCallback((city: MapPointItem, trigger?: HTMLElement) => {
    cityTriggerRef.current = trigger ?? mapElRef.current;
    setSelected(city);
    onSelectPoint?.(city);
    const chart = chartRef.current;
    const coordinates = cityCoordinates(city);
    if (!chart || !coordinates || !trigger) return;
    const position = chart.convertToPixel({ geoIndex: 0 }, coordinates);
    if (position && (position[0] < 25 || position[0] > chart.getWidth() - 25 ||
        position[1] < 25 || position[1] > chart.getHeight() - 25)) {
      chart.setOption({ geo: { center: coordinates } });
    }
  }, [onSelectPoint]);

  const closeDetails = () => {
    setSelected(null);
    if (!phone) cityTriggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    const el = mapElRef.current;
    if (!geoOk || !el) return;
    const byName = new Map(ranked.map(city => [city.modern, city]));
    const highlightCount = phone ? 3 : 5;
    const colors = () => {
      const style = getComputedStyle(el);
      return {
        land: style.getPropertyValue("--xy-surface-sunken").trim(),
        mutedBorder: style.getPropertyValue("--xy-border").trim(),
        surface: style.getPropertyValue("--xy-surface").trim(),
        text: style.getPropertyValue("--xy-text").trim(),
        point: style.getPropertyValue("--vermilion").trim(),
        selected: style.getPropertyValue("--xy-accent").trim(),
      };
    };
    const selectOnMap = ({ name, componentType }: { name?: string; componentType?: string }) => {
      const city = componentType === "series" && name && byName.get(name);
      if (city) pickCity(city);
    };
    let boundChart: EChartsType | null = null;

    const draw = () => {
      if (!el.clientWidth || !el.clientHeight) return;
      try {
        const palette = colors();
        const chart = chartRef.current ?? (chartRef.current = echarts.init(el, undefined, { renderer: "canvas" }));
        if (chart !== boundChart) {
          chart.on("click", selectOnMap);
          boundChart = chart;
        }
        chart.setOption({
          animation: false,
          tooltip: {
            trigger: "item",
            show: !phone,
            confine: true,
            renderMode: "richText",
            backgroundColor: palette.surface,
            borderColor: palette.mutedBorder,
            borderWidth: 1,
            textStyle: { color: palette.text, fontSize: 13 },
            formatter: (event: { name: string } | { name: string }[]) => {
              const city = !Array.isArray(event) && byName.get(event.name);
              if (!city) return !Array.isArray(event) ? event.name : "";
              const names = getRepresentativeAncientNames(city.ancient_names, 3);
              return [`${city.modern} · ${cityCount(city).toLocaleString()} 起事件`, names.join("、")].filter(Boolean).join("\n");
            },
          },
          geo: {
            map: "china",
            roam: canRoam,
            layoutCenter: ["50%", "50%"],
            layoutSize: fitMapWidth(el.clientWidth, el.clientHeight),
            aspectScale: MAP_ASPECT_SCALE,
            scaleLimit: ZOOM_LIMIT,
            itemStyle: { areaColor: palette.land, borderColor: palette.mutedBorder, borderWidth: 0.8 },
            emphasis: { disabled: true },
          },
          series: [{
            id: "history-locations",
            type: "scatter",
            coordinateSystem: "geo",
            data: ranked.flatMap((city, index) => {
              const coordinates = cityCoordinates(city);
              if (!coordinates) return [];
              const current = city.modern === activeCity;
              return [{
                name: city.modern,
                value: [...coordinates, cityCount(city)],
                label: { show: activeCity ? current : index < highlightCount },
                itemStyle: current ? { color: palette.selected, borderWidth: 2, opacity: 1 } : undefined,
              }];
            }),
            symbolSize: (value: number[]) => 5 + Math.sqrt(value[2] / maxCount) * (phone ? 12 : 17),
            itemStyle: { color: palette.point, borderColor: palette.surface, borderWidth: 1, opacity: 0.86 },
            label: { position: "right", formatter: "{b}", color: palette.text, fontSize: 11, textBorderColor: palette.surface, textBorderWidth: 3 },
            labelLayout: { hideOverlap: true },
            emphasis: { scale: 1.25, label: { show: true } },
          }],
        });
        setChartReady(true);
      } catch {
        chartRef.current?.dispose();
        chartRef.current = null;
        setChartReady(false);
      }
    };
    const resize = () => {
      if (!el.clientWidth || !el.clientHeight) return;
      const chart = chartRef.current;
      if (!chart) {
        draw();
        return;
      }
      chart.resize();
      chart.setOption({ geo: { layoutSize: fitMapWidth(el.clientWidth, el.clientHeight) } });
    };

    draw();
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    resizeObserver?.observe(el);
    window.addEventListener("resize", resize);
    const appearance = new MutationObserver(draw);
    appearance.observe(document.documentElement, { attributes: true, attributeFilter: ["data-horosa-appearance", "data-theme", "class", "style"] });
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      appearance.disconnect();
      if (boundChart && !boundChart.isDisposed()) boundChart.off("click", selectOnMap);
    };
  }, [geoOk, ranked, activeCity, phone, canRoam, maxCount, pickCity]);

  useEffect(() => () => {
    chartRef.current?.dispose();
    chartRef.current = null;
  }, []);

  const changePeriod = (next: string) => {
    if (next === period) return;
    requestRef.current += 1;
    setPeriod(next);
    setData(null);
    setErr("");
    setSelected(null);
    setShowAllCities(false);
  };

  const reloadMap = () => {
    setSelected(null);
    void loadData(period);
  };

  const zoomMap = (factor: number) => {
    const chart = chartRef.current;
    if (!chart) return;
    const geo = chart.getOption().geo as Array<{ zoom?: number }> | undefined;
    const zoom = (geo?.[0]?.zoom ?? 1) * factor;
    chart.setOption({ geo: { zoom: Math.min(ZOOM_LIMIT.max, Math.max(ZOOM_LIMIT.min, zoom)) } });
  };

  const detail = selected && <CityDetail key={selected.modern} city={selected} period={period} onClose={closeDetails} focusOnOpen={!phone} />;
  const listCount = cityQuery ? `${listedCities.length} / ${ranked.length}` : ranked.length;

  return (
    <div className="xuanshi-map-container">
      <XuanShiPageHeader title="玄学地图" group="图谱" onHome={onHome}>
        按朝代查看史料地点{allTotal === null ? "" : ` · ${allTotal} 座城市`}
      </XuanShiPageHeader>

      <div className="xuanshi-explore-toolbar">
        <div className="xuanshi-explore-field">
          <CalendarRange aria-hidden="true" />
          <NativeSelect className="xuanshi-explore-select" aria-label="按朝代筛选" value={period} onChange={event => changePeriod(event.target.value)}>
            <NativeSelectOption value="">全部朝代</NativeSelectOption>
            {MAP_MACROS.map(item => <NativeSelectOption key={item} value={item}>{item}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="xuanshi-explore-summary" role="status">
          {loading ? "载入舆图…" : err ? "地图数据暂不可用" : <><strong>{points.length}</strong> 个城市 · <strong>{pinCount.toLocaleString()}</strong> 起事件{period ? `（${period}）` : ""}</>}
        </div>
      </div>

      {err && <ResultFeedback error={`载入失败：${err}`} action={<Button size="sm" variant="outline" type="button" onClick={reloadMap}>重试</Button>} />}
      {data?.all_total === null && <div className="xuanshi-map-source">
        <ResultFeedback status="当前显示随包保存的部分城市。" />
        <Button size="field" variant="outline" type="button" onClick={reloadMap}>重新载入</Button>
      </div>}
      <div className="xuanshi-map-grid" aria-busy={loading}>
        <Card as="section" variant="default" className="xuanshi-map-card xuanshi-map-atlas gap-0" aria-label="地图事件分布">
          <SectionHeader title="事件分布" titleAs="h2" titleClassName="xuanshi-map-panel-title" className="xuanshi-map-head"
            action={<ViewportControls subject="地图" fitLabel="重置地图" disabled={!chartReady}
              pan={phone ? { enabled: allowRoam, toggle: () => setAllowRoam(value => !value) } : undefined}
              onZoom={zoomMap} onFit={() => chartRef.current?.setOption({ geo: { zoom: 1, center: null } })} />} />
          <div className="xuanshi-map-plot" data-roam={canRoam}>
            <div className="xuanshi-map-canvas" ref={mapElRef} role={chartReady ? "img" : undefined}
              tabIndex={-1} aria-label={chartReady ? "中国历史地理全境地图" : undefined} aria-hidden={!chartReady || undefined} />
            {!chartReady && <svg viewBox="0 0 900 600" role="img" aria-label="中国历史地理全境地图">
              <g className="xuanshi-china-provinces" fill="var(--xy-surface-sunken)" stroke="var(--xy-border)" strokeWidth="1">
                {svgGeoFeatures.map(feature => feature.paths.map((path, index) =>
                  <path key={`${feature.name}-${index}`} d={path} fill={feature.closed ? undefined : "none"} />))}
              </g>
              {ranked.map((city, index) => {
                const coordinates = cityCoordinates(city);
                if (!coordinates) return null;
                const [x, y] = projectLonLat(...coordinates);
                const current = activeCity === city.modern;
                return <g key={city.modern} transform={`translate(${x}, ${y})`} className="xuanshi-map-marker" onClick={() => pickCity(city)}>
                  <title>{city.modern} · {cityCount(city)} 起事件</title>
                  <circle r={5 + Math.sqrt(cityCount(city) / maxCount) * 14} fill={current ? "var(--xy-accent)" : "var(--vermilion)"}
                    stroke="var(--xy-surface)" strokeWidth="1.5" />
                  {(current || (!activeCity && index < 5)) && <text x={12} y={-9} fill="var(--xy-text)" fontSize="18">{city.modern}</text>}
                </g>;
              })}
            </svg>}
            {loading && <div className="xuanshi-map-layer-message">载入舆图…</div>}
            {!loading && !err && points.length === 0 && <div className="xuanshi-map-layer-message">当前朝代暂无定位钉点</div>}
          </div>
          <div className="xuanshi-map-footer">
            <span className="xuanshi-map-key"><span aria-hidden="true" />点大小对应事件数</span>
            {activeCity && <span className="xuanshi-map-key is-selected"><span aria-hidden="true" />{activeCity}</span>}
          </div>
        </Card>

        <aside className="xuanshi-map-rail" aria-label="城市资料">
          {!phone && detail}
          <Card as="section" variant="default" className="xuanshi-map-card xuanshi-citylist gap-0" aria-label="城市活跃榜">
            <div className="xuanshi-citylist-head">
              <SectionHeader title="城市活跃榜" titleAs="h2" titleClassName="xuanshi-map-panel-title"
                action={<span className="xuanshi-map-count">{listCount} 座</span>} />
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-xy-text-muted" aria-hidden="true" />
                <Input type="search" className="ps-8" aria-label="查找城市" placeholder="搜索今名或古称" value={search}
                  onChange={event => { setSearch(event.target.value); setShowAllCities(false); }} />
              </div>
            </div>
            {!listedCities.length && !loading && !err &&
              <ResultFeedback compact empty={cityQuery && points.length ? "没有匹配的城市" : period ? `「${period}」无定位城市` : "无数据"} />}
            <div className="xuanshi-citylist-rows">
              {listedCities.slice(0, showAllCities || cityQuery ? undefined : CITY_LIMIT).map(city => {
                const names = getRepresentativeAncientNames(city.ancient_names, 3);
                const more = (city.ancient_names?.length ?? 0) - names.length;
                return <Button type="button" variant="ghost" className="xuanshi-map-city" key={city.modern} aria-pressed={activeCity === city.modern}
                  onClick={event => pickCity(city, event.currentTarget)}>
                  <span className="xuanshi-cityrank" aria-hidden="true">{ranked.indexOf(city) + 1}</span>
                  <span className="xuanshi-city-caption">
                    <span className="xuanshi-city-name">{city.modern}</span>
                    {names.length > 0 && <span className="xuanshi-city-aliases">{names.join(" · ")}{more > 0 ? ` +${more}` : ""}</span>}
                  </span>
                  <span className="xuanshi-map-count">{cityCount(city).toLocaleString()} <span>起</span></span>
                  <ChevronRight aria-hidden="true" className="size-3 text-xy-text-muted" />
                </Button>;
              })}
            </div>
            {!cityQuery && ranked.length > CITY_LIMIT && <Button variant="ghost" type="button" size="sm" className="self-start"
              aria-expanded={showAllCities} onClick={() => setShowAllCities(!showAllCities)}>
              {showAllCities ? "收起" : "展开"}其余 {ranked.length - CITY_LIMIT} 座城市
            </Button>}
          </Card>
        </aside>
      </div>
      <ResponsiveDialog open={phone && !!selected} label={selected?.modern ?? "城市详情"} className="xuanshi-map-sheet"
        finalFocus={cityTriggerRef} onClose={closeDetails}>
        {phone && detail}
      </ResponsiveDialog>
    </div>
  );
};

export default XuanShiMap;
