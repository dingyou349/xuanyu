import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Compass,
  Globe,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  X,
} from "lucide-react";
import {
  ACG_THEME_PRESETS,
  computeCityLineHits,
  searchAcgCities,
  type AcgCityItem,
  type AcgThemeId,
} from "./acgThemePresets";

export interface AcgMapHudProps {
  phone: boolean;
  acgData: unknown;
  effectiveLines: Set<string>;
  themeFilter: AcgThemeId;
  onThemeChange: (next: AcgThemeId) => void;
  selectedCity: { name: string; lat: number; lon: number; region?: string } | null;
  onSelectCity: (city: AcgCityItem) => void;
  onClearSelectedCity?: () => void;
  projection: "equirect" | "mercator" | "orthographic";
  onSetProjection: (next: "equirect" | "mercator" | "orthographic") => void;
  globeRotate: [number, number];
  onGlobeRotate: (next: [number, number]) => void;
  birthCoord: { lat: number; lon: number; name?: string } | null;
  onFocusBirth: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
}

const GLOBE_HEMISPHERES: ReadonlyArray<{ id: string; label: string; rotate: [number, number] }> = [
  { id: "asia", label: "东亚", rotate: [-112, -28] },
  { id: "europe", label: "欧洲", rotate: [-12, -46] },
  { id: "americas", label: "美洲", rotate: [96, -34] },
  { id: "oceania", label: "大洋洲", rotate: [-144, 24] },
];

export function AcgMapSearchPill({
  acgData,
  effectiveLines,
  selectedCity,
  onSelectCity,
  onClearSelectedCity,
  compact = false,
}: {
  acgData: unknown;
  effectiveLines: Set<string>;
  selectedCity: { name: string; lat: number; lon: number; region?: string } | null;
  onSelectCity: (city: AcgCityItem) => void;
  onClearSelectedCity?: () => void;
  compact?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const listId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const suggestions = useMemo(() => searchAcgCities(query, 8), [query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (ev: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const pickCity = (city: AcgCityItem) => {
    onSelectCity(city);
    setQuery("");
    setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className={`acg-hud-search${compact ? " is-compact" : ""}${open ? " is-open" : ""}`}
    >
      <div className="acg-hud-search-field">
        <Search size={14} className="acg-hud-search-icon" aria-hidden="true" />
        <Input
          type="search"
          role="combobox"
          className="acg-hud-search-input border-0 bg-transparent shadow-none px-0 h-7 min-h-7 max-md:min-h-7 max-md:text-[13px] focus-visible:outline-none"
          aria-label="搜索城市定位落点"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          value={query}
          placeholder={
            selectedCity
              ? `当前：${selectedCity.name} · 搜其他城市…`
              : "搜全球城市（如 东京 / 上海 / 伦敦）"
          }
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActiveIdx((i) => Math.min(suggestions.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && open && suggestions[activeIdx]) {
              e.preventDefault();
              pickCity(suggestions[activeIdx]);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
        {(query || selectedCity) ? (
          <button
            type="button"
            className="acg-hud-search-clear"
            aria-label={query ? "清空搜索" : "清除已选城市"}
            onClick={() => {
              if (query) setQuery("");
              else onClearSelectedCity?.();
            }}
          >
            <X size={13} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {open ? (
        <div id={listId} role="listbox" aria-label="城市搜索建议" className="acg-hud-search-popover">
          {suggestions.length === 0 ? (
            <div className="acg-hud-search-empty">未找到匹配城市，可尝试输入城市中文或英文名</div>
          ) : (
            suggestions.map((city, idx) => {
              const hits = computeCityLineHits(
                acgData as Parameters<typeof computeCityLineHits>[0],
                city.lat,
                city.lng,
                effectiveLines,
                2.8,
              );
              const top = hits[0];
              return (
                <button
                  key={`${city.name}-${city.en}`}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIdx}
                  className={`acg-hud-search-item${idx === activeIdx ? " is-active" : ""}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => pickCity(city)}
                >
                  <MapPin size={13} className="acg-hud-search-pin" aria-hidden="true" />
                  <span className="acg-hud-search-city">
                    <strong>{city.name}</strong>
                    <small>{city.region}</small>
                  </span>
                  {top ? (
                    <span className={`acg-hud-search-badge is-${top.strength}`}>
                      {top.planetCn}{top.angleCn} · {top.orbDeg.toFixed(1)}°
                    </span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
      ) : null}
    </div>
  );
}

export function AcgThemeFilterBar({
  themeFilter,
  onThemeChange,
  compact = false,
}: {
  themeFilter: AcgThemeId;
  onThemeChange: (next: AcgThemeId) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`acg-theme-pill-strip${compact ? " is-compact" : ""}`}
      role="radiogroup"
      aria-label="行星线主题筛选"
    >
      {ACG_THEME_PRESETS.map((preset) => {
        const active = preset.id === themeFilter;
        return (
          <button
            key={preset.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={preset.hint}
            className={`acg-theme-pill${active ? " is-active" : ""}`}
            onClick={() => onThemeChange(preset.id)}
          >
            {compact ? preset.shortLabel : preset.label}
          </button>
        );
      })}
    </div>
  );
}

export function AcgFloatingMapControls({
  phone,
  projection,
  onSetProjection,
  globeRotate,
  onGlobeRotate,
  birthCoord,
  onFocusBirth,
  onZoomIn,
  onZoomOut,
  onResetZoom,
}: Pick<
  AcgMapHudProps,
  | "phone"
  | "projection"
  | "onSetProjection"
  | "globeRotate"
  | "onGlobeRotate"
  | "birthCoord"
  | "onFocusBirth"
  | "onZoomIn"
  | "onZoomOut"
  | "onResetZoom"
>) {
  const isGlobe = projection === "orthographic";

  return (
    <>
      {isGlobe ? (
        <div className="acg-globe-bar" role="group" aria-label="3D 地球视角切换">
          <button
            type="button"
            className="acg-globe-btn"
            aria-label="向左旋转地球"
            onClick={() => onGlobeRotate([globeRotate[0] + 35, globeRotate[1]])}
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
          {GLOBE_HEMISPHERES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="acg-globe-btn"
              onClick={() => onGlobeRotate(item.rotate)}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className="acg-globe-btn"
            aria-label="向右旋转地球"
            onClick={() => onGlobeRotate([globeRotate[0] - 35, globeRotate[1]])}
          >
            <RotateCw size={13} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className={`acg-floating-controls${phone ? " is-phone" : ""}`} role="group" aria-label="地图视角与缩放">
        <button
          type="button"
          className={`acg-float-btn${isGlobe ? " is-active" : ""}`}
          aria-label={isGlobe ? "切回平面地图" : "切换到 3D 地球"}
          title={isGlobe ? "切回平面地图" : "3D 地球仪视图"}
          onClick={() => onSetProjection(isGlobe ? "equirect" : "orthographic")}
        >
          <Globe size={15} aria-hidden="true" />
          <span className="acg-float-tag">{isGlobe ? "2D" : "3D"}</span>
        </button>

        {birthCoord ? (
          <button
            type="button"
            className="acg-float-btn"
            aria-label="定位出生地"
            title={birthCoord.name ? `定位到出生地：${birthCoord.name}` : "定位到出生地"}
            onClick={onFocusBirth}
          >
            <LocateFixed size={15} aria-hidden="true" />
          </button>
        ) : null}

        {!phone ? (
          <div className="acg-float-zoom-group">
            <button type="button" className="acg-float-btn" aria-label="放大地图" title="放大" onClick={onZoomIn}>
              <Plus size={15} aria-hidden="true" />
            </button>
            <button type="button" className="acg-float-btn" aria-label="缩小地图" title="缩小" onClick={onZoomOut}>
              <Minus size={15} aria-hidden="true" />
            </button>
            <button type="button" className="acg-float-btn" aria-label="显示地图全图" title="复原全图" onClick={onResetZoom}>
              <Compass size={15} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </>
  );
}
