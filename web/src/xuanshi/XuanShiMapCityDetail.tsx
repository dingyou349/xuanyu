import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { MapPointItem } from "./dataService";
import {
  cityCoordinates,
  cityCount,
  getRepresentativeAncientNames,
  projectLonLat,
  type GeoPathFeature,
} from "./xuanshiMapGeo";

export function XuanShiMapCityDetail({
  city,
  period,
  onClose,
  focusOnOpen,
}: {
  city: MapPointItem;
  period: string;
  onClose: () => void;
  focusOnOpen: boolean;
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

  return (
    <Card as="section" variant="default" className="xuanshi-map-card xuanshi-map-detail gap-3" aria-labelledby={headingId}>
      <SectionHeader
        title={city.modern}
        titleAs="h2"
        titleId={headingId}
        titleClassName="xuanshi-map-panel-title"
        description={coordinates && <>经纬坐标：{coordinates[0].toFixed(2)}°E，{coordinates[1].toFixed(2)}°N</>}
        action={
          <Button ref={closeButton} type="button" size="icon-sm" variant="ghost" aria-label="关闭城市详情" onClick={onClose}>
            <X aria-hidden="true" />
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <span className="xuanshi-map-event-count">
          {period ? `${period} ` : ""}{cityCount(city).toLocaleString()} 起事件
        </span>
        {period && typeof city.count_all === "number" && (
          <span className="xuanshi-map-count">全时期 {city.count_all.toLocaleString()} 起</span>
        )}
      </div>
      {names.length > 0 && (
        <div className="xuanshi-map-detail-group">
          <div className="xuanshi-map-detail-heading">
            <h3>古称</h3>
            {names.length > 6 && (
              <Button variant="ghost" size="xs" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? "收起古称" : `展开全部 ${names.length} 个古称`}
              </Button>
            )}
          </div>
          <div className={`xuanshi-map-tags${expanded ? " is-expanded" : ""}`}>
            {displayedNames.map((name, index) => (
              <span key={`${name}-${index}`} className="xuanshi-chip">{name}</span>
            ))}
          </div>
        </div>
      )}
      {groups
        .filter((group) => group.entries.length > 0)
        .map(({ label, entries }) => (
          <Collapsible className="xuanshi-map-detail-group" key={label}>
            <CollapsibleTrigger render={<Button variant="ghost" size="sm" type="button" className="xuanshi-map-disclosure" />}>
              {label}<span className="xuanshi-map-count">{entries.length} 项</span><ChevronDown aria-hidden="true" />
            </CollapsibleTrigger>
            <CollapsibleContent className="xuanshi-map-tags is-expanded">
              {entries.map(([name, count]) => (
                <span key={name} className="xuanshi-chip">{name} {count}</span>
              ))}
            </CollapsibleContent>
          </Collapsible>
        ))}
    </Card>
  );
}

export function XuanShiMapSvgFallback({
  svgGeoFeatures,
  ranked,
  activeCity,
  maxCount,
  onPickCity,
}: {
  svgGeoFeatures: GeoPathFeature[];
  ranked: MapPointItem[];
  activeCity?: string;
  maxCount: number;
  onPickCity: (city: MapPointItem) => void;
}) {
  return (
    <svg viewBox="0 0 900 600" role="img" aria-label="中国历史地理全境地图">
      <g className="xuanshi-china-provinces" fill="var(--xs-map-land)" stroke="var(--xs-map-border)" strokeWidth="1">
        {svgGeoFeatures.map((feature) =>
          feature.paths.map((path, index) => (
            <path key={`${feature.name}-${index}`} d={path} fill={feature.closed ? undefined : "none"} />
          )),
        )}
      </g>
      {ranked.map((city, index) => {
        const coordinates = cityCoordinates(city);
        if (!coordinates) return null;
        const [x, y] = projectLonLat(...coordinates);
        const current = activeCity === city.modern;
        return (
          <g key={city.modern} transform={`translate(${x}, ${y})`} className="xuanshi-map-marker" onClick={() => onPickCity(city)}>
            <title>{city.modern} · {cityCount(city)} 起事件</title>
            <circle
              r={5 + Math.sqrt(cityCount(city) / maxCount) * 14}
              fill={current ? "var(--xy-accent)" : "var(--vermilion)"}
              stroke="var(--xy-surface)"
              strokeWidth="1.5"
            />
            {(current || (!activeCity && index < 5)) && (
              <text x={12} y={-9} fill="var(--xy-text)" fontSize="18">{city.modern}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function XuanShiMapCityList({
  ranked,
  listedCities,
  pointsCount,
  cityQuery,
  period,
  loading,
  err,
  search,
  activeCity,
  showAllCities,
  cityLimit,
  onSearchChange,
  onToggleShowAll,
  onPickCity,
}: {
  ranked: MapPointItem[];
  listedCities: MapPointItem[];
  pointsCount: number;
  cityQuery: string;
  period: string;
  loading: boolean;
  err: string;
  search: string;
  activeCity?: string;
  showAllCities: boolean;
  cityLimit: number;
  onSearchChange: (value: string) => void;
  onToggleShowAll: () => void;
  onPickCity: (city: MapPointItem, trigger: HTMLElement) => void;
}) {
  const listCount = cityQuery ? `${listedCities.length} / ${ranked.length}` : ranked.length;
  return (
    <Card as="section" variant="default" className="xuanshi-map-card xuanshi-citylist gap-0" aria-label="城市活跃榜">
      <div className="xuanshi-citylist-head">
        <SectionHeader
          title="城市活跃榜"
          titleAs="h2"
          titleClassName="xuanshi-map-panel-title"
          action={<span className="xuanshi-map-count">{listCount} 座</span>}
        />
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-xy-text-muted" aria-hidden="true" />
          <Input
            type="search"
            className="ps-8"
            aria-label="查找城市"
            placeholder="搜索今名或古称"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </div>
      </div>
      {!listedCities.length && !loading && !err && (
        <ResultFeedback compact empty={cityQuery && pointsCount ? "没有匹配的城市" : period ? `「${period}」无定位城市` : "无数据"} />
      )}
      <div className="xuanshi-citylist-rows">
        {listedCities.slice(0, showAllCities || cityQuery ? undefined : cityLimit).map((city) => {
          const names = getRepresentativeAncientNames(city.ancient_names, 3);
          const more = (city.ancient_names?.length ?? 0) - names.length;
          return (
            <Button
              type="button"
              variant="ghost"
              className="xuanshi-map-city"
              key={city.modern}
              aria-pressed={activeCity === city.modern}
              onClick={(event) => onPickCity(city, event.currentTarget)}
            >
              <span className="xuanshi-cityrank" aria-hidden="true">{ranked.indexOf(city) + 1}</span>
              <span className="xuanshi-city-caption">
                <span className="xuanshi-city-name">{city.modern}</span>
                {names.length > 0 && (
                  <span className="xuanshi-city-aliases">
                    {names.join(" · ")}{more > 0 ? ` +${more}` : ""}
                  </span>
                )}
              </span>
              <span className="xuanshi-map-count">{cityCount(city).toLocaleString()} <span>起</span></span>
              <ChevronRight aria-hidden="true" className="size-3 text-xy-text-muted" />
            </Button>
          );
        })}
      </div>
      {!cityQuery && ranked.length > cityLimit && (
        <Button
          variant="ghost"
          type="button"
          size="sm"
          className="self-start"
          aria-expanded={showAllCities}
          onClick={onToggleShowAll}
        >
          {showAllCities ? "收起" : "展开"}其余 {ranked.length - cityLimit} 座城市
        </Button>
      )}
    </Card>
  );
}
