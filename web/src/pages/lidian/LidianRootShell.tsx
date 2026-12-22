import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, CalendarDays, Leaf, Sun } from "lucide-react";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { IosLargeTitleHeader } from "../../components/shared/IosLargeTitleHeader";
import { useSolarTerm } from "../../design/useSolarTerm";
import { ensureScriptConverter } from "../../dianji/dianjiScriptDisplay";
import { getRealtimeCosmicSnapshot } from "../../MobileDashboardPortal";
import { getShellScrollContainer, scrollShellTo, subscribeShellScroll } from "../../shell/shellScroll";
import {
  getLidianArchiveStats,
  loadLidianCoreData,
  prepareUpcomingAuspiciousDays,
} from "./lidianData";
import { LidianArchiveShelfGrid, type LidianArchiveShelfItem } from "./LidianArchiveShelfGrid";
import { LidianDailyAlmanacSection } from "./LidianDailyAlmanacSection";
import { LidianDailyCuration } from "./LidianDailyCuration";
import { LidianMonthCalendarView } from "./LidianMonthCalendarView";
import { LidianScriptToggle } from "./LidianScriptToggle";
import { LidianSectionHead } from "./LidianSectionHead";
import { LidianSolarTermsCodex } from "./LidianSolarTermsCodex";
import { getPentadGloss } from "./pentadGlosses";
import { normalizeLidianTab, type LidianTab } from "./lidianTabs";
import "./lidian-codex.css";
import "./lidian-mobile-views.css";

export { normalizeLidianTab, type LidianTab };

export type LidianViewId = "today" | "calendar" | "terms" | "curation";

const VIEW_ITEMS: ReadonlyArray<{ id: LidianViewId; label: string; icon: typeof Sun }> = [
  { id: "today", label: "今日黄历", icon: Sun },
  { id: "calendar", label: "月历择吉", icon: CalendarDays },
  { id: "terms", label: "节气物候", icon: Leaf },
  { id: "curation", label: "日读典藏", icon: BookOpen },
];

export interface LidianRootShellProps {
  /** 当前栏目，来自路由 subtab。 */
  activeTab?: string;
  onSelectTab: (tab: LidianTab) => void;
  /** 各栏目的真实去向；不传则回落到 onSelectTab。 */
  onOpenTongshu?: () => void;
  onOpenXuanshi?: () => void;
  onOpenAstrodata?: () => void;
  onOpenPlanetarium?: () => void;
  onOpenDianji?: () => void;
  onOpenVerify?: () => void;
  /** 携带指定日期与时辰进入历法工作台（老黄历 / 通书 / 农历 / 日子馆）。 */
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
  /** 携带指定日期与时辰进入排盘起局。 */
  onCastDate?: (date: string, hour?: number) => void;
  /** 携带当日黄历摘要进入 AI 问策。 */
  onAskDay?: (date: string, summary: string) => void;
}

function parseYmdDate(ymd: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * 历典：双端统一四栏视图（今日黄历 · 月历择吉 · 节气物候 · 日读典藏）。
 * 消除旧长页重复模块，吸顶分栏切换，跨栏共享所选日期。
 */
export function LidianRootShell({
  onSelectTab,
  onOpenTongshu,
  onOpenXuanshi,
  onOpenAstrodata,
  onOpenPlanetarium,
  onOpenDianji,
  onOpenVerify,
  onOpenAlmanacDate,
  onCastDate,
  onAskDay,
}: LidianRootShellProps) {
  const solarTerm = useSolarTerm();
  const [activeView, setActiveView] = useState<LidianViewId>("today");
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [stats, setStats] = useState(() => getLidianArchiveStats());
  const [curationReady, setCurationReady] = useState(false);
  const stickyRef = useRef<HTMLDivElement>(null);
  const cosmic = useMemo(() => getRealtimeCosmicSnapshot(), []);

  // 同步监测吸顶状态（无 React state 渲染滞后，滚动到顶透明、贴顶瞬间切实底）
  useEffect(() => {
    const syncStuck = () => {
      const el = stickyRef.current;
      if (!el) return;
      const container = getShellScrollContainer();
      const baseTop = container ? container.getBoundingClientRect().top : 0;
      const stickyTop = Number.parseFloat(getComputedStyle(el).top) || 0;
      const scrollPos = container ? container.scrollTop : window.scrollY;
      const next = el.getBoundingClientRect().top - baseTop <= stickyTop + 2 && scrollPos > 10;
      if (next) el.dataset.stuck = "true";
      else delete el.dataset.stuck;
    };
    const unsubscribe = subscribeShellScroll(syncStuck, { passive: true });
    window.addEventListener("resize", syncStuck, { passive: true });
    syncStuck();
    return () => {
      unsubscribe();
      window.removeEventListener("resize", syncStuck);
    };
  }, []);

  // 首帧后异步水合典藏语料与近十四日吉日缓存
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | undefined;

    const hydrateDeferred = () => {
      void Promise.all([
        loadLidianCoreData().then(() => {
          if (!cancelled) setStats(getLidianArchiveStats());
        }),
        prepareUpcomingAuspiciousDays(new Date(), 14),
        ensureScriptConverter("hans"),
      ])
        .then(() => {
          if (!cancelled) setCurationReady(true);
        })
        .catch(() => {
          if (!cancelled) setCurationReady(true);
        });
    };

    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      rafId = window.requestAnimationFrame(() => {
        timerId = setTimeout(hydrateDeferred, 0);
      });
    } else {
      timerId = setTimeout(hydrateDeferred, 0);
    }

    return () => {
      cancelled = true;
      if (rafId && typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(rafId);
      }
      if (timerId !== undefined) clearTimeout(timerId);
    };
  }, []);

  const switchView = useCallback((next: LidianViewId) => {
    setActiveView(next);
    const container = getShellScrollContainer();
    const scrollPos = container ? container.scrollTop : window.scrollY;
    if (scrollPos > 96) {
      scrollShellTo({ top: 0, behavior: "auto" });
    }
  }, []);

  const inspectDateInToday = useCallback((ymd: string) => {
    const parsed = parseYmdDate(ymd);
    if (parsed) setSelectedDate(parsed);
    switchView("today");
  }, [switchView]);

  const viewOptions = useMemo<readonly SegmentedOption<LidianViewId>[]>(
    () =>
      VIEW_ITEMS.map(({ id, label, icon: ViewIcon }) => ({
        value: id,
        label: (
          <span className="xy-lidian-view-tab-label">
            <ViewIcon className="xy-lidian-view-tab-icon size-3.5" aria-hidden="true" />
            <span>{label}</span>
          </span>
        ),
      })),
    [],
  );

  const archiveEntries: readonly LidianArchiveShelfItem[] = useMemo(
    () => [
      {
        tab: "dianji",
        shelf: "古籍书房",
        title: "典籍书房",
        description: "186 部术数古籍全文检索、繁简原字切换与双层校勘精读",
        metric: "186 种 · 662 万字",
        icon: "book",
      },
      {
        tab: "tongshu",
        shelf: "时令通书",
        title: "节气通书工作台",
        description: "完整农历月历、老黄历与五派通书择日",
        metric: `${solarTerm.current.name} · ${solarTerm.current.hexagram}卦当令`,
        icon: "calendar",
      },
      {
        tab: "xuanshi",
        shelf: "中华玄史",
        title: "中国玄学史",
        description: "历代天象大典、玄学万象、名家列传、玄学地图与朝代时间轴",
        metric: `${stats.xuanxueEvents.toLocaleString("zh-CN")} 史事 · ${stats.celestialEvents.toLocaleString("zh-CN")} 天象`,
        icon: "scrollTools",
      },
      {
        tab: "astrodata",
        shelf: "星盘典藏",
        title: "名人星盘数据库",
        description: "中外名人离线出生资料库，支持一键排盘",
        metric: `${stats.astrodataTotalCount.toLocaleString("zh-CN")} 档案 · ${stats.sageCasesCount} 先贤`,
        icon: "natalWheel",
      },
      {
        tab: "planetarium",
        shelf: "三维天象",
        title: "浑天星象馆",
        description: "实时三维星空穹顶、星官分野与天象模拟",
        metric: `${cosmic.phaseName} · 日${cosmic.sunSign} · 月${cosmic.moonSign}`,
        icon: "celestialSphere",
      },
      {
        tab: "verify",
        shelf: "统计验证",
        title: "实证检验台",
        description: "精确假设检验、分层森林图与事盘回访统计",
        metric: "精确检验 · 事盘回访",
        icon: "chart",
      },
    ],
    [solarTerm.current.name, solarTerm.current.hexagram, stats, cosmic.phaseName, cosmic.sunSign, cosmic.moonSign],
  );

  const openers: Record<LidianTab, (() => void) | undefined> = {
    tongshu: onOpenTongshu,
    xuanshi: onOpenXuanshi,
    astrodata: onOpenAstrodata,
    planetarium: onOpenPlanetarium,
    dianji: onOpenDianji,
    verify: onOpenVerify,
  };
  const openHall = (tab: LidianTab) => {
    const opener = openers[tab];
    if (opener) opener();
    else onSelectTab(tab);
  };

  const currentPentadGloss = getPentadGloss(solarTerm.pentad.name);

  return (
    <div className="xy-page xy-lidian">
      <IosLargeTitleHeader title="历典" subtitle={`${solarTerm.current.name} · ${solarTerm.pentad.label}`} />
      {/* 紧凑卷首眉题 */}
      <header className="xy-lidian-masthead">
        <div className="xy-lidian-masthead-top">
          <div className="xy-lidian-masthead-main">
            <div className="xy-lidian-masthead-eyebrow">
              <span className="xy-seal-badge">历典馆</span>
              <span className="xy-lidian-term-telemetry xy-telemetry-num">
                <i className="xy-lidian-term-dot" aria-hidden="true" />
                <span>
                  {solarTerm.current.name} · {solarTerm.current.hexagram}卦 · {solarTerm.pentad.label}
                </span>
              </span>
              <LidianScriptToggle className="xy-lidian-script-mobile" />
            </div>
            <h1 className="xy-lidian-masthead-title">东方天文历典馆</h1>
            <p className="xy-lidian-masthead-lead">
              观今日黄历与个人流日、翻农历月历择吉、赏二十四节气物候、读历代典藏
            </p>
          </div>

          <div className="xy-lidian-masthead-season">
            <div className="flex min-w-0 flex-col items-end gap-1 text-right">
              <span className="font-display text-[13.5px] font-semibold tracking-[0.06em] text-xy-accent">
                {solarTerm.pentad.label} · {solarTerm.pentad.name}
              </span>
              {currentPentadGloss ? (
                <span className="xy-lidian-masthead-gloss text-[12px] leading-[1.5] text-xy-text-secondary">
                  {currentPentadGloss}
                </span>
              ) : null}
            </div>
            <span className="xy-codex-slip xy-codex-slip--seal" aria-hidden="true">
              {solarTerm.current.name}·{solarTerm.pentad.label}
            </span>
          </div>
        </div>
      </header>

      {/* 吸顶 4 栏视图切换条 */}
      <div ref={stickyRef} className="xy-lidian-sticky-bar">
        <SegmentedControl<LidianViewId>
          value={activeView}
          options={viewOptions}
          onValueChange={switchView}
          ariaLabel="历典视图切换"
          size="sm"
          fullWidth
          className="xy-lidian-view-tabs"
          buttonClassName="xy-lidian-view-tab-btn max-md:h-[38px] max-md:min-h-[38px] max-md:px-1.5 max-[359px]:px-1 max-[359px]:text-[11px]"
        />
        <LidianScriptToggle className="xy-lidian-script-desktop" />
      </div>

      {/* 四栏独立工作区 */}
      <div className="xy-lidian-stage" data-view={activeView}>
        {activeView === "today" && (
          <LidianDailyAlmanacSection
            selectedDate={selectedDate}
            solarTerm={solarTerm}
            onSelectDate={setSelectedDate}
            onOpenCalendarView={() => switchView("calendar")}
            onOpenAlmanacDate={onOpenAlmanacDate}
            onCastDate={onCastDate}
            onAskDay={onAskDay}
          />
        )}

        {activeView === "calendar" && (
          <LidianMonthCalendarView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onInspectSelectedInToday={() => switchView("today")}
            onOpenAlmanacDate={onOpenAlmanacDate}
            onAskDay={onAskDay}
          />
        )}

        {activeView === "terms" && (
          <LidianSolarTermsCodex
            onInspectTermDate={inspectDateInToday}
            onOpenAlmanacDate={onOpenAlmanacDate}
          />
        )}

        {activeView === "curation" && (
          curationReady ? (
            <LidianDailyCuration
              onOpenXuanshi={() => openHall("xuanshi")}
              onOpenDianji={() => openHall("dianji")}
              onOpenAlmanacDate={onOpenAlmanacDate}
              rightSlot={<LidianArchiveShelfGrid entries={archiveEntries} onOpen={openHall} />}
            />
          ) : (
            <section
              className="xy-lidian-curation-section"
              aria-labelledby="xy-lidian-curation-heading"
              aria-busy="true"
            >
              <LidianSectionHead
                id="xy-lidian-curation-heading"
                title="日读典藏 · 六卷书目"
                lead="每日摘读正史天象与术数源流，一键直达六大离线典藏馆"
                summary="离线典藏精选 · 中外术数合流"
              />
              <div className="xy-lidian-curation-grid">
                <div className="xy-lidian-reading-card min-h-[360px]" aria-hidden="true">
                  <div className="flex items-center justify-between gap-3 border-b border-xy-hairline pb-3">
                    <Skeleton tone="subtle" className="h-7 w-48 rounded-full" />
                    <Skeleton tone="subtle" className="h-7 w-16 rounded-full" />
                  </div>
                  <Skeleton tone="strong" className="h-6 w-2/3 rounded-full" />
                  <Skeleton className="h-24 w-full rounded-lg" />
                  <Skeleton className="h-3.5 w-11/12 rounded-full" />
                  <Skeleton className="h-3.5 w-4/5 rounded-full" />
                </div>
                <LidianArchiveShelfGrid entries={archiveEntries} onOpen={openHall} />
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}
