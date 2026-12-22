import React, { Suspense, lazy } from "react";
import { MotionDirectionalSwap } from "@/components/motion/MotionPrimitives";
import type { UserProfile } from "../profile/profileManager";
import {
  convertCelestialToProfile,
  convertEventToProfile,
  type CelestialEventItem,
  type CoreBundle,
  type DailyPickResponse,
  type FigureItem,
  type XuanShiSummary,
  type XuanxueEventItem,
} from "./dataService";
import type { FacetSelection } from "./XuanShiFacetSearch";
import { XuanShiOverview } from "./XuanShiOverview";
import { XuanShiListSkeleton } from "./XuanShiSkeleton";
import type { SubpageKey, XuanShiChartTarget, XuanShiUiState } from "./xuanshiNavConfig";

// 高频/轻量核心子馆同步保留（兼容测试同步断言），重型图谱/大数据集子馆按需懒加载（隔离 ECharts/D3/300 卡微年表/长档案包体）
import XuanShiEvents from "./XuanShiEvents";
import { XuanShiCelestial } from "./XuanShiCelestial";
import XuanShiTimeline from "./XuanShiTimeline";

const XuanShiMap = lazy(() => import("./XuanShiMap"));
const XuanShiPersons = lazy(() => import("./XuanShiPersons"));
const XuanShiFigures = lazy(() => import("./XuanShiFigures"));
const XuanShiMicro = lazy(() =>
  import("./XuanShiMicro").then((m) => ({ default: m.XuanShiMicro })),
);
const XuanShiSearch = lazy(() => import("./XuanShiSearch"));
const XuanShiStories = lazy(() => import("./XuanShiStories"));
const XuanShiEncyclopedia = lazy(() => import("./XuanShiEncyclopedia"));
const XuanShiDesk = lazy(() => import("./XuanShiDesk"));

export interface XuanShiSubpageStageProps {
  subpage: SubpageKey;
  subpageDirection?: -1 | 0 | 1;
  uiState: XuanShiUiState;
  summary: XuanShiSummary | null;
  summaryLoading: boolean;
  summaryErr: string;
  coreBundle: CoreBundle;
  dailyPick?: DailyPickResponse | null;
  featuredEvents: XuanxueEventItem[];
  figuresTop: FigureItem[];
  searchSelection: FacetSelection;
  openEventId: string | null;
  openFigureSlug: string | null;
  selectedFigureSlug?: string;
  openStorySlug: string | null;
  openEncEntry: { cat: string; slug: string } | null;
  openCelestialEvent: string | null;
  encyclopediaTab: "techniques" | "dynasties" | "terms";
  onPersistUi: (key: string, patch: object) => void;
  onSetSubpage: (key: SubpageKey) => void;
  onSetSubpageDirect: (key: SubpageKey) => void;
  onClearEventId: () => void;
  onClearFigure: () => void;
  onSelectPersonFigure: (name: string) => void;
  onSetEncyclopediaTab: (tab: "techniques" | "dynasties" | "terms") => void;
  onReloadSummary: () => void;
  onGoEvent: (id: string) => void;
  onGoFigure: (slug: string) => void;
  onGoBookmark: (kind: string, ref: string | number) => void;
  onGoFacetSearch: (sel: Partial<FacetSelection>) => void;
  onImportProfile: (prof: UserProfile, label: string, target?: XuanShiChartTarget) => void;
  onProfileImported?: (profile: UserProfile, target?: XuanShiChartTarget) => void;
  notice?: (msg: string) => void;
}

export const XuanShiSubpageStage: React.FC<XuanShiSubpageStageProps> = ({
  subpage,
  subpageDirection = 0,
  uiState,
  summary,
  summaryLoading,
  summaryErr,
  coreBundle,
  dailyPick,
  featuredEvents,
  figuresTop,
  searchSelection,
  openEventId,
  openFigureSlug,
  selectedFigureSlug,
  openStorySlug,
  openEncEntry,
  openCelestialEvent,
  encyclopediaTab,
  onPersistUi,
  onSetSubpage,
  onSetSubpageDirect,
  onClearEventId,
  onClearFigure,
  onSelectPersonFigure,
  onSetEncyclopediaTab,
  onReloadSummary,
  onGoEvent,
  onGoFigure,
  onGoBookmark,
  onGoFacetSearch,
  onImportProfile,
  onProfileImported,
  notice,
}) => {
  const renderStage = () => {
    switch (subpage) {
    case "events":
      return (
        <XuanShiEvents
          openEventId={openEventId}
          uiState={uiState}
          onPersist={onPersistUi}
          onHome={() => {
            onClearEventId();
            onSetSubpage("overview");
          }}
          onImportProfile={(prof, title) => onImportProfile(prof, title || "事件档案")}
          onChartLink={(ev, target) => {
            const prof = convertEventToProfile(ev);
            if (!prof) {
              notice?.("这条事件缺少可用于排盘的日期。");
              return;
            }
            const tag = target === "guolao" ? "七政四余" : target === "planetarium" ? "天文馆" : "占星盘";
            onImportProfile(prof, `事件·${ev.title}·${tag}`, target);
          }}
        />
      );
    case "celestial":
      return (
        <XuanShiCelestial
          ui={uiState}
          onPersist={onPersistUi}
          onHome={() => onSetSubpage("overview")}
          onImportProfile={(prof, title) => onImportProfile(prof, title || "天象档案")}
          onChartLink={(d, target) => {
            const prof = convertCelestialToProfile(d as CelestialEventItem);
            if (!prof) {
              notice?.("这条天象记录缺少可用于排盘的日期。");
              return;
            }
            const tag = target === "astrochart" ? "占星盘" : target === "guolao" ? "七政四余" : "天文馆";
            onImportProfile(prof, `天象·${d.date_phrase || d.omen || ""}·${tag}`, target);
          }}
          openCelestialEvent={openCelestialEvent}
        />
      );
    case "micro":
      return (
        <XuanShiMicro
          ui={uiState}
          onPersist={onPersistUi}
          onOpenCelestial={(id) => onGoBookmark("celestial", id)}
          onHome={() => onSetSubpage("overview")}
          onImportProfile={(prof, title) => {
            onProfileImported?.(prof);
            notice?.(`已成功导入${title || "天象档案"}至档案库`);
          }}
        />
      );
    case "figures":
      return (
        <XuanShiFigures
          openFigureSlug={openFigureSlug || selectedFigureSlug}
          ui={uiState}
          onPersist={onPersistUi}
          onOpenEvent={onGoEvent}
          onNav={(key) => {
            if (key !== "figures") onClearFigure();
            onSetSubpage(key as SubpageKey);
          }}
          onHome={() => {
            onClearFigure();
            onSetSubpage("overview");
          }}
          onImportProfile={(prof, title) => onImportProfile(prof, title || "事件档案")}
        />
      );
    case "map":
      return <XuanShiMap ui={uiState} onPersist={onPersistUi} onHome={() => onSetSubpage("overview")} />;
    case "persons":
      return (
        <XuanShiPersons
          ui={uiState}
          onPersist={onPersistUi}
          onHome={() => onSetSubpage("overview")}
          onOpenPerson={(name) => {
            onSelectPersonFigure(name);
            onSetSubpage("figures");
          }}
        />
      );
    case "stories":
      return (
        <XuanShiStories
          ui={uiState}
          openStorySlug={openStorySlug}
          onPersist={onPersistUi}
          onHome={() => onSetSubpage("overview")}
        />
      );
    case "timeline":
      return (
        <XuanShiTimeline
          initialMacro={uiState.timeline?.macro || null}
          onPersist={onPersistUi}
          onHome={() => onSetSubpage("overview")}
          onOpenEvent={onGoEvent}
          onImportProfile={(prof, label) => onImportProfile(prof, label || "事件档案")}
        />
      );
    case "encyclopedia":
      return (
        <XuanShiEncyclopedia
          ui={{ ...uiState, encyclopedia: { ...(uiState.encyclopedia || {}), cat: encyclopediaTab } }}
          openEncEntry={openEncEntry}
          onHome={() => onSetSubpage("overview")}
          onPersist={(k, p) => {
            onPersistUi(k, p);
            if (p?.cat === "techniques" || p?.cat === "dynasties" || p?.cat === "terms") {
              onSetEncyclopediaTab(p.cat);
            }
          }}
        />
      );
    case "search":
      return (
        <XuanShiSearch
          ui={{ ...uiState, search: searchSelection }}
          onPersist={onPersistUi}
          onHome={() => onSetSubpageDirect("overview")}
          onOpenEvent={onGoEvent}
          onOpenFigure={onGoFigure}
          onOpenRef={(kind, ref) => onGoBookmark(kind, ref)}
        />
      );
    case "desk":
      return (
        <XuanShiDesk
          onHome={() => onSetSubpage("overview")}
          onNav={(k) => onSetSubpage(k as SubpageKey)}
          onOpen={onGoBookmark}
          onSearchHistory={(h) => {
            if (h && h.sel) {
              onGoFacetSearch(h.sel as Partial<FacetSelection>);
            } else {
              onGoFacetSearch({ tradition: "正史", q: (h && h.q) || "" });
            }
          }}
        />
      );
    case "overview":
    default:
      return (
        <XuanShiOverview
          summary={summary}
          summaryLoading={summaryLoading}
          summaryErr={summaryErr}
          coreBundle={coreBundle}
          dailyPick={dailyPick}
          featuredEvents={featuredEvents}
          figuresTop={figuresTop}
          searchTradition={searchSelection.tradition || "正史"}
          onReloadSummary={onReloadSummary}
          onSetSubpage={onSetSubpage}
          onFacetSearch={onGoFacetSearch}
          onOpenEvent={onGoEvent}
          onOpenFigure={onGoFigure}
          onOpenBookmark={onGoBookmark}
        />
      );
    }
  };

  return (
    <MotionDirectionalSwap
      contentKey={subpage}
      direction={subpageDirection}
      distance={22}
      feel="smooth"
      singleLayer
      className="xuanshi-stage-motion"
    >
      <Suspense fallback={<XuanShiListSkeleton rows={6} label="载入子馆视图…" />}>
        {renderStage()}
      </Suspense>
    </MotionDirectionalSwap>
  );
};
