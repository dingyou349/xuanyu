import { ChevronLeft, ChevronRight } from "lucide-react";
import { StudioModeSwitch, StudioSegmentedControl } from "@/components/workbench";
import { Button } from "@/components/ui/button";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";
import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { normalizeStarId } from "../astroSettings/astroSettingsConstants";
import type { SpaceWorkbenchSlots } from "../../SpaceChart";
import type { SuZhanWorkbenchModel } from "../suzhan/SuZhanPanel";
import type { FenZhiPlace } from "./FenZhiSettings";
import { EQUINOX_SOLSTICE_TERMS } from "./FenZhiTermCards";
import { OVERVIEW, VIEWS, type FenZhiChartView, type FenZhiView } from "./fenzhiTypes";

function formatLonCompact(lon: number): string {
  const norm = ((lon % 360) + 360) % 360;
  const idx = Math.min(11, Math.floor(norm / 30));
  const deg = Math.floor(norm - idx * 30);
  return `${ZODIAC_SIGNS[idx].zh} ${deg}°`;
}

export function FenZhiMobileSpaceSummary({
  selectedTerm,
  space,
  onOpenViewSheet,
}: {
  selectedTerm: string;
  space: SpaceWorkbenchSlots;
  onOpenViewSheet: () => void;
}) {
  const sun = space.bodies.find((b) => b.id === "Sun" || normalizeStarId(b.id) === "Sun");
  const moon = space.bodies.find((b) => b.id === "Moon" || normalizeStarId(b.id) === "Moon");
  return (
    <div className="fenzhi-mobile-inline-summary" aria-label="3D 天球精要摘要">
      <div className="fenzhi-mobile-inline-summary-head">
        <strong>
          {selectedTerm}天球 · {sun ? `☉ ${formatLonCompact(sun.lon)} (${sun.lon.toFixed(1)}°)` : `${space.bodies.length} 项天体`}
        </strong>
        <Button type="button" size="sm" variant="outline" onClick={onOpenViewSheet}>
          展开 3D 资料
        </Button>
      </div>
      <div className="fenzhi-mobile-inline-actions">
        {sun && (
          <Button type="button" size="sm" variant="outline" onClick={() => space.focusBodyById(sun.id)}>
            聚焦太阳
          </Button>
        )}
        {moon && (
          <Button type="button" size="sm" variant="outline" onClick={() => space.focusBodyById(moon.id)}>
            聚焦月亮
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={() => space.setCameraPreset("reset")}>
          复位镜头
        </Button>
      </div>
    </div>
  );
}

export function FenZhiMobileSuzhanSummary({
  selectedTerm,
  suzhan,
  onOpenViewSheet,
}: {
  selectedTerm: string;
  suzhan: SuZhanWorkbenchModel;
  onOpenViewSheet: () => void;
}) {
  const findLine = (ids: readonly string[]) => {
    for (const fact of suzhan.mansionFacts) {
      const idx = fact.planets.findIndex((p) => ids.includes(p.id));
      if (idx >= 0) return `${fact.name}宿 · ${fact.planetLines[idx] || ""}`.replace(/ · $/, "");
    }
    return null;
  };
  const sunLine = suzhan.ready ? findLine(["Sun"]) : null;
  const moonLine = suzhan.ready ? findLine(["Moon"]) : null;
  return (
    <div className="fenzhi-mobile-inline-summary" aria-label="宿盘精要摘要">
      <div className="fenzhi-mobile-inline-summary-head">
        <strong>{selectedTerm}宿盘速览</strong>
        <Button type="button" size="sm" variant="outline" onClick={onOpenViewSheet}>
          展开宿盘资料
        </Button>
      </div>
      <div className="fenzhi-mobile-inline-pills xy-telemetry-num">
        <span>☉ {sunLine ?? (suzhan.loading ? "推算中…" : "暂无数据")}</span>
        <span>☽ {moonLine ?? (suzhan.loading ? "推算中…" : "暂无数据")}</span>
      </div>
    </div>
  );
}

export function FenZhiMobileQuickbar({
  view,
  viewMode,
  yearLabel,
  selectedTerm,
  place,
  onViewModeChange,
  onViewChange,
  onShiftYear,
  onFocusTermOnly,
  onOpenTermInView,
}: {
  view: FenZhiView;
  viewMode: StudioViewMode;
  yearLabel: string;
  selectedTerm: string;
  place: FenZhiPlace;
  onViewModeChange: (mode: StudioViewMode) => void;
  onViewChange: (view: FenZhiView) => void;
  onShiftYear: (delta: -1 | 1) => void;
  onFocusTermOnly: (term: string) => void;
  onOpenTermInView: (term: string, targetView?: FenZhiChartView) => void;
}) {
  return (
    <div className="fenzhi-mobile-quickbar" aria-label="分至移动端快捷控制">
      <div className="fenzhi-mobile-quickbar-row">
        <StudioModeSwitch
          value={viewMode}
          onChange={onViewModeChange}
          ariaLabel="分至解读模式"
          compact
          compactPlainLabel="简明"
          compactProLabel="专业"
        />
        <div className="fenzhi-mobile-heading" role="group" aria-label="年份切换">
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label="上一年"
            onClick={() => onShiftYear(-1)}
          >
            <ChevronLeft size={14} aria-hidden="true" />
          </Button>
          <span className="fenzhi-mobile-year-label xy-telemetry-num">{yearLabel}</span>
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label="下一年"
            onClick={() => onShiftYear(1)}
          >
            <ChevronRight size={14} aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="fenzhi-mobile-quickbar-row">
        <StudioSegmentedControl<FenZhiView>
          ariaLabel="分至视图切换"
          value={view}
          onValueChange={onViewChange}
          className="fenzhi-mobile-view-seg"
          options={VIEWS.map((item) => ({
            value: item,
            label: item === OVERVIEW ? "总览" : item,
          }))}
        />
      </div>

      <div className="fenzhi-mobile-cardinal-bar" role="group" aria-label="快捷二分二至">
        {EQUINOX_SOLSTICE_TERMS.map((term) => {
          const active = selectedTerm === term;
          return (
            <button
              key={term}
              type="button"
              aria-pressed={active}
              className={`fenzhi-mobile-cardinal-pill${active ? " is-active" : ""}`}
              onClick={() => (view === OVERVIEW ? onFocusTermOnly(term) : onOpenTermInView(term, view))}
            >
              {term}
            </button>
          );
        })}
        <span className="fenzhi-mobile-coord-chip xy-telemetry-num">
          {place.name || "当前坐标"} · UTC{place.zone}
        </span>
      </div>
    </div>
  );
}
