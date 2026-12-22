import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ViewportControls } from "@/components/shared/ViewportControls";
import { MotionCollapse, MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { ensureScriptConverter, matchesUserQuery } from "@/locale/scriptMode";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import echarts from "./echartsCore";
import type { EChartsType } from "./echartsCore";
import { fetchMap, type MapData, type MapPointItem } from "./dataService";
import {
  XuanShiMapCityDetail,
  XuanShiMapCityList,
  XuanShiMapSvgFallback,
  XuanShiMapToolbar,
} from "./XuanShiMapCityDetail";
import { useXuanShiMobile } from "./XuanShiMobileShell";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import {
  MAP_MACROS,
  buildSvgPathsFromGeoJson,
  cityCoordinates,
  cityCount,
  ensureChinaRegistered,
  getRepresentativeAncientNames,
} from "./xuanshiMapGeo";

export { MAP_MACROS, ensureChinaRegistered };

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

const XuanShiMap: React.FC<XuanShiMapProps> = ({ ui, onPersist, onHome, onSelectPoint }) => {
  const { phone } = useXuanShiMobile();
  const [period, setPeriod] = useState(() => MAP_MACROS.find((item) => item === ui?.map?.period) ?? "");
  const [data, setData] = useState<MapData | null>(null);
  const [allTotal, setAllTotal] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [selected, setSelected] = useState<MapPointItem | null>(null);
  const [chartReady, setChartReady] = useState(false);
  const [allowRoam, setAllowRoam] = useState(false);
  const [showAllCities, setShowAllCities] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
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
  const ranked = useMemo(() => points.toSorted((a, b) => cityCount(b) - cityCount(a)), [points]);
  const cityQuery = search.trim();
  const hasQuery = !!cityQuery;
  useEffect(() => {
    if (!hasQuery || scriptsReady) return;
    let active = true;
    void ensureScriptConverter().then((ready) => {
      if (active && ready) setScriptsReady(true);
    });
    return () => {
      active = false;
    };
  }, [hasQuery, scriptsReady]);
  const listedCities = useMemo(
    () =>
      cityQuery
        ? ranked.filter((city) =>
            [city.modern, ...(city.ancient_names ?? [])].some((name) =>
              matchesUserQuery(name, cityQuery, { anyScript: scriptsReady }),
            ),
          )
        : ranked,
    [cityQuery, ranked, scriptsReady],
  );
  const maxCount = Math.max(1, ranked[0] ? cityCount(ranked[0]) : 0);
  const pinCount = points.reduce((sum, city) => sum + cityCount(city), 0);
  const canRoam = !phone || allowRoam;
  const activeCity = selected?.modern;

  const loadData = useCallback(
    async (next: string) => {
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
    },
    [onPersist],
  );

  useEffect(() => {
    void loadData(period);
    return () => {
      requestRef.current += 1;
    };
  }, [loadData, period]);

  const pickCity = useCallback(
    (city: MapPointItem, trigger?: HTMLElement) => {
      cityTriggerRef.current = trigger ?? mapElRef.current;
      setSelected(city);
      onSelectPoint?.(city);
      const chart = chartRef.current;
      const coordinates = cityCoordinates(city);
      if (!chart || !coordinates || !trigger) return;
      const position = chart.convertToPixel({ geoIndex: 0 }, coordinates);
      if (
        position &&
        (position[0] < 25 ||
          position[0] > chart.getWidth() - 25 ||
          position[1] < 25 ||
          position[1] > chart.getHeight() - 25)
      ) {
        chart.setOption({ geo: { center: coordinates } });
      }
    },
    [onSelectPoint],
  );

  const closeDetails = () => {
    setSelected(null);
    if (!phone) cityTriggerRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    const el = mapElRef.current;
    if (!geoOk || !el) {
      if (chartRef.current) { chartRef.current.dispose(); chartRef.current = null; setChartReady(false); }
      return;
    }
    const byName = new Map(ranked.map((city) => [city.modern, city]));
    const highlightCount = phone ? 3 : 5;
    const colors = () => {
      const style = getComputedStyle(el);
      const token = (name: string) => style.getPropertyValue(name).trim();
      return {
        land: token("--xs-map-land") || token("--xy-surface-sunken"),
        mutedBorder: token("--xs-map-border") || token("--xy-border"),
        surface: token("--xy-surface-raised") || token("--xy-surface"),
        text: token("--xy-text"),
        point: token("--vermilion"),
        selected: token("--xy-accent"),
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
              return [`${city.modern} · ${cityCount(city).toLocaleString()} 起事件`, names.join("、")]
                .filter(Boolean)
                .join("\n");
            },
          },
          geo: {
            map: "china",
            roam: canRoam,
            layoutCenter: ["50%", "50%"],
            layoutSize: fitMapWidth(el.clientWidth, el.clientHeight),
            aspectScale: MAP_ASPECT_SCALE,
            scaleLimit: ZOOM_LIMIT,
            itemStyle: { areaColor: palette.land, borderColor: palette.mutedBorder, borderWidth: 0.9 },
            emphasis: { disabled: true },
          },
          series: [
            {
              id: "history-locations",
              type: "scatter",
              coordinateSystem: "geo",
              data: ranked.flatMap((city, index) => {
                const coordinates = cityCoordinates(city);
                if (!coordinates) return [];
                const current = city.modern === activeCity;
                return [
                  {
                    name: city.modern,
                    value: [...coordinates, cityCount(city)],
                    label: { show: activeCity ? current : index < highlightCount },
                    itemStyle: current ? { color: palette.selected, borderWidth: 2, opacity: 1 } : undefined,
                  },
                ];
              }),
              symbolSize: (value: number[]) => 5 + Math.sqrt(value[2] / maxCount) * (phone ? 12 : 17),
              itemStyle: { color: palette.point, borderColor: palette.surface, borderWidth: 1, opacity: 0.86 },
              label: {
                position: "right",
                formatter: "{b}",
                color: palette.text,
                fontSize: 11,
                textBorderColor: palette.surface,
                textBorderWidth: 3,
              },
              labelLayout: { hideOverlap: true },
              emphasis: { scale: 1.25, label: { show: true } },
            },
          ],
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
    appearance.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-horosa-appearance", "data-xuanyu-tone", "data-theme", "class", "style"],
    });
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      appearance.disconnect();
      if (boundChart && !boundChart.isDisposed()) boundChart.off("click", selectOnMap);
    };
  }, [geoOk, ranked, activeCity, phone, canRoam, maxCount, pickCity, mobileView]);

  useEffect(
    () => () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    },
    [],
  );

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

  const detail = selected && (
    <XuanShiMapCityDetail key={selected.modern} city={selected} period={period} onClose={closeDetails} focusOnOpen={!phone} />
  );

  return (
    <div className="xuanshi-map-container">
      <XuanShiPageHeader title="玄学地图" group="图谱" onHome={onHome}>
        按朝代查看史料地点{allTotal === null ? "" : ` · ${allTotal} 座城市`}
      </XuanShiPageHeader>

      <XuanShiMapToolbar
        period={period}
        phone={phone}
        loading={loading}
        err={err}
        pointsCount={points.length}
        pinCount={pinCount}
        onChangePeriod={changePeriod}
      />

      {err && (
        <ResultFeedback
          error="地图数据载入失败，请稍后重试。"
          action={<Button size="sm" variant="outline" type="button" onClick={reloadMap}>重试</Button>}
        />
      )}
      {data?.all_total === null && (
        <div className="xuanshi-map-source">
          <ResultFeedback status="当前仅显示部分精选城市，点击「重新载入」获取完整舆图。" />
          <Button size="field" variant="outline" type="button" onClick={reloadMap}>重新载入</Button>
        </div>
      )}
      {phone && (
        <div className="mb-3" data-testid="xuanshi-map-mobile-toggle">
          <SegmentedControl<"list" | "map">
            ariaLabel="地理分野视图切换" fullWidth size="sm" value={mobileView} onValueChange={setMobileView}
            options={[{ value: "list", label: `名录榜单 (${points.length})` }, { value: "map", label: "可视化舆图" }]}
          />
        </div>
      )}
      <MotionContentSwap contentKey={phone ? mobileView : "desktop"} offsetY={phone ? 6 : 0}>
        <div className="xuanshi-map-grid" aria-busy={loading}>
          {(!phone || mobileView === "map") && (
          <Card as="section" variant="default" className="xuanshi-map-card xuanshi-map-atlas gap-0" aria-label="地图事件分布">
            <SectionHeader
              title="事件分布"
              titleAs="h2"
              titleClassName="xuanshi-map-panel-title"
              className="xuanshi-map-head"
              action={
                <div className="xuanshi-viewport-pill">
                  <ViewportControls
                    subject="地图"
                    fitLabel="重置地图"
                    disabled={!chartReady}
                    pan={phone ? { enabled: allowRoam, toggle: () => setAllowRoam((value) => !value) } : undefined}
                    onZoom={zoomMap}
                    onFit={() => chartRef.current?.setOption({ geo: { zoom: 1, center: null } })}
                  />
                </div>
              }
            />
            <div className="xuanshi-map-plot" data-roam={canRoam}>
              <div
                className="xuanshi-map-canvas"
                ref={mapElRef}
                role={chartReady ? "img" : undefined}
                tabIndex={-1}
                aria-label={chartReady ? "中国历史地理全境地图" : undefined}
                aria-hidden={!chartReady || undefined}
              />
              {!chartReady && (
                <XuanShiMapSvgFallback
                  svgGeoFeatures={svgGeoFeatures}
                  ranked={ranked}
                  activeCity={activeCity}
                  maxCount={maxCount}
                  onPickCity={pickCity}
                />
              )}
              {loading && <div className="xuanshi-map-layer-message">载入舆图…</div>}
              {!loading && !err && points.length === 0 && <div className="xuanshi-map-layer-message">当前朝代暂无定位钉点</div>}
            </div>
            <div className="xuanshi-map-footer">
              <span className="xuanshi-map-key"><span aria-hidden="true" />点大小对应事件数</span>
              {activeCity && <span className="xuanshi-map-key is-selected"><span aria-hidden="true" />{activeCity}</span>}
            </div>
          </Card>
          )}

          {(!phone || mobileView === "list") && (
          <aside className="xuanshi-map-rail" aria-label="城市资料">
            {!phone && (
              <MotionCollapse open={Boolean(detail)}>
                {detail ? <MotionContentSwap contentKey={selected?.modern ?? "city"} offsetY={4}>{detail}</MotionContentSwap> : null}
              </MotionCollapse>
            )}
            <XuanShiMapCityList
              ranked={ranked} listedCities={listedCities} pointsCount={points.length} cityQuery={cityQuery}
              period={period} loading={loading} err={err} search={search} activeCity={activeCity}
              showAllCities={showAllCities} cityLimit={CITY_LIMIT} hasDetail={Boolean(!phone && detail)}
              onSearchChange={(value) => { setSearch(value); setShowAllCities(false); }}
              onToggleShowAll={() => setShowAllCities(!showAllCities)} onPickCity={pickCity}
            />
          </aside>
          )}
        </div>
      </MotionContentSwap>
      <ResponsiveDialog
        open={phone && !!selected}
        label={selected?.modern ?? "城市详情"}
        className="xuanshi-map-sheet"
        finalFocus={cityTriggerRef}
        onClose={closeDetails}
      >
        {phone && detail}
      </ResponsiveDialog>
    </div>
  );
};

export default XuanShiMap;
