import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { LiquidTabIndicator } from "@/components/ui/liquid-tab-indicator";
import { Skeleton } from "@/components/ui/skeleton";
import { Icon, type IconName } from "../../design/icons";
import { useSolarTerm } from "../../design/useSolarTerm";
import { ensureScriptConverter } from "../../dianji/dianjiScriptDisplay";
import { getRealtimeCosmicSnapshot } from "../../MobileDashboardPortal";
import {
  getLidianArchiveStats,
  loadLidianCoreData,
  prepareUpcomingAuspiciousDays,
} from "./lidianData";
import { LidianDailyAlmanacSection } from "./LidianDailyAlmanacSection";
import { LidianSolarTermsCodex } from "./LidianSolarTermsCodex";
import { LidianDailyCuration } from "./LidianDailyCuration";
import { LidianScriptToggle } from "./LidianScriptToggle";
import { LidianSectionHead } from "./LidianSectionHead";
import { getPentadGloss } from "./pentadGlosses";
import "./lidian-codex.css";

/**
 * 历典：文化与星象内容的一级主场（东方天文历典馆）。
 *
 * 四板块结构：
 * 1. 当日实时日课通书台（支持切日、四柱、宜忌、神煞方位与十二时辰互动横带）
 * 2. 典藏六卷活数据书目（节气通书 / 玄学史略 / 名人星盘 / 浑天星象 / 典籍 / 验证）
 * 3. 二十四节气 × 七十二候全年实算典录（支持四季筛选与驻留品鉴）
 * 4. 历典今日一读（玄学史略离线精选）与近十四日吉日速递
 */

import { normalizeLidianTab, type LidianTab } from "./lidianTabs";
export { normalizeLidianTab, type LidianTab };

interface Entry {
  tab: LidianTab;
  shelf: string;
  title: string;
  description: string;
  metric: string;
  icon: IconName;
}

const ARCHIVE_SHELF_SECTIONS = [
  { shelf: "典藏卷目", targetId: "xy-lidian-entries-section" },
  { shelf: "今日通书", targetId: "xy-lidian-almanac" },
  { shelf: "二十四节气", targetId: "xy-lidian-terms-heading" },
  { shelf: "典籍与吉日", targetId: "xy-lidian-curation-heading" },
] as const;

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

  const [stats, setStats] = useState(() => getLidianArchiveStats());
  const [curationReady, setCurationReady] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>(ARCHIVE_SHELF_SECTIONS[0].targetId);
  const cosmic = useMemo(() => getRealtimeCosmicSnapshot(), []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return;
    const targets = ARCHIVE_SHELF_SECTIONS
      .map((item) => document.getElementById(item.targetId))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;

    const visibleIds = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visibleIds.add(entry.target.id);
          else visibleIds.delete(entry.target.id);
        }
        if (visibleIds.size === 0) return;
        const firstVisible = ARCHIVE_SHELF_SECTIONS.find((item) => visibleIds.has(item.targetId));
        if (firstVisible) setActiveSectionId(firstVisible.targetId);
      },
      { rootMargin: "-15% 0px -65% 0px", threshold: [0, 0.1, 0.5] },
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [curationReady]);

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

  const entries: readonly Entry[] = useMemo(
    () => [
      {
        tab: "dianji",
        shelf: "古籍书库",
        title: "术数典籍",
        description: "186 种术数古籍全文检索、默认简体精读与底本对照",
        metric: "186 种 · 662 万字 · 22 门类",
        icon: "book",
      },
      {
        tab: "tongshu",
        shelf: "时令通书",
        title: "节气通书",
        description: "农历月历、老黄历与五派通书择日",
        metric: `${solarTerm.current.name} · ${solarTerm.current.hexagram}卦当令`,
        icon: "calendar",
      },
      {
        tab: "xuanshi",
        shelf: "史志源流",
        title: "玄学史略",
        description: "历代方士人物、正史天象志与地理图考",
        metric: `${stats.xuanxueEvents.toLocaleString("zh-CN")} 史事 · ${stats.celestialEvents.toLocaleString("zh-CN")} 天象`,
        icon: "scrollTools",
      },
      {
        tab: "astrodata",
        shelf: "星盘典藏",
        title: "名人星盘",
        description: "中外名人离线出生资料库，支持一键排盘",
        metric: `${stats.astrodataTotalCount.toLocaleString("zh-CN")} 份档案 · ${stats.sageCasesCount} 位先贤`,
        icon: "natalWheel",
      },
      {
        tab: "planetarium",
        shelf: "三维天象",
        title: "浑天星象",
        description: "实时三维星空穹顶、星官分野与天象模拟",
        metric: `${cosmic.phaseName} · 日${cosmic.sunSign} · 月${cosmic.moonSign}`,
        icon: "celestialSphere",
      },
      {
        tab: "verify",
        shelf: "统计验证",
        title: "实证检验",
        description: "精确假设检验、分层森林图与事盘回访统计",
        metric: "精确 Fisher/二项 · 事盘回访",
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
  const open = (tab: LidianTab) => {
    const opener = openers[tab];
    if (opener) opener();
    else onSelectTab(tab);
  };

  const currentPentadGloss = getPentadGloss(solarTerm.pentad.name);

  return (
    <div className="xy-page xy-lidian">
      {/* 书馆卷首眉题：东方天文历典馆 + 当候白话物候、竖排朱砂题签与简繁切换 */}
      <header className="xy-lidian-masthead">
        <div className="xy-lidian-masthead-top">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="xy-seal-badge">历典馆</span>
              <span className="xy-lidian-term-telemetry xy-telemetry-num">
                <i className="xy-lidian-term-dot" aria-hidden="true" />
                <span>
                  {solarTerm.current.name} · {solarTerm.current.hexagram}卦当令 · {solarTerm.current.traditionalColor}
                </span>
              </span>
            </div>
            <h1 className="m-0 font-display text-[clamp(26px,3.2vw,36px)] font-medium leading-[1.18] tracking-[0.1em] text-xy-text">
              东方天文历典馆
            </h1>
            <p className="xy-lidian-masthead-lead">
              阅历法通书、研百部典籍、考历代史志、观三维穹顶
            </p>
          </div>
          <div className="xy-lidian-masthead-season">
            <div className="flex min-w-0 flex-col items-start gap-1 text-left sm:items-end sm:text-right">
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

        <div className="xy-lidian-masthead-bar">
          <nav
            className="xy-lidian-masthead-nav xy-has-tab-indicator"
            aria-label="历典板块导航"
          >
            <LiquidTabIndicator />
            {ARCHIVE_SHELF_SECTIONS.map((item) => {
              const isActive = activeSectionId === item.targetId;
              return (
                <button
                  key={item.targetId}
                  type="button"
                  aria-current={isActive ? "location" : undefined}
                  className={`xy-lidian-masthead-link${isActive ? " is-active" : ""}`}
                  onClick={() => {
                    setActiveSectionId(item.targetId);
                    const target = document.getElementById(item.targetId);
                    if (!target) return;
                    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
                    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
                  }}
                >
                  <span className="font-display tracking-[0.04em]">{item.shelf}</span>
                </button>
              );
            })}
          </nav>

          <LidianScriptToggle />
        </div>
      </header>

      {/* 板块 01：典藏六卷活数据书目（首屏直达六馆） */}
      <section id="xy-lidian-entries-section" className="xy-lidian-codex-section xy-lidian-anchor-target" aria-labelledby="xy-lidian-entries">
        <LidianSectionHead
          id="xy-lidian-entries"
          title="典藏卷目"
          lead="六卷实算典藏，一键直达古籍、通书、史志与星象"
          summary={`六卷典藏 · 186 部术数典籍 · ${stats.historiesCount} 部古史索引`}
        />
        <div className="xy-lidian-grid">
          {entries.map((entry, index) => (
            <article
              key={entry.tab}
              data-slot="card"
              className="xy-lidian-volume-card"
              data-featured={index === 0 ? "true" : undefined}
            >
              <Button
                unstyled
                type="button"
                className="xy-lidian-entry"
                onClick={() => open(entry.tab)}
              >
                <span className="xy-lidian-volume-body">
                  <span className="xy-lidian-volume-top">
                    <span className="xy-lidian-volume-shelf">{entry.shelf}</span>
                    <span className="xy-lidian-volume-icon" aria-hidden="true">
                      <Icon name={entry.icon} size={18} />
                    </span>
                  </span>
                  <span className="xy-lidian-entry-copy">
                    <strong className="xy-lidian-volume-title">{entry.title}</strong>
                    <span className="xy-lidian-volume-desc">{entry.description}</span>
                  </span>
                </span>
                <span className="xy-lidian-volume-foot">
                  <span className="xy-lidian-volume-metric xy-telemetry-num">{entry.metric}</span>
                  <Icon name="arrowRight" size={14} className="xy-lidian-volume-arrow" />
                </span>
              </Button>
            </article>
          ))}
        </div>
      </section>

      {/* 板块 02：当日实时日课通书台 */}
      <div id="xy-lidian-almanac" className="xy-lidian-anchor-target">
        <LidianDailyAlmanacSection
          onOpenAlmanacDate={onOpenAlmanacDate}
          onCastDate={onCastDate}
          onAskDay={onAskDay}
        />
      </div>

      {/* 板块 03：二十四节气 × 七十二候全年典录 */}
      <LidianSolarTermsCodex onOpenAlmanacDate={onOpenAlmanacDate} />

      {/* 板块 04：典籍今日一读与近十四日吉日速递（首屏后异步载入，避免阻塞首帧） */}
      {curationReady ? (
        <LidianDailyCuration
          onOpenXuanshi={() => open("xuanshi")}
          onOpenDianji={() => open("dianji")}
          onOpenAlmanacDate={onOpenAlmanacDate}
        />
      ) : (
        <section
          className="xy-lidian-curation-section"
          aria-labelledby="xy-lidian-curation-heading"
          aria-busy="true"
        >
          <LidianSectionHead
            id="xy-lidian-curation-heading"
            title="典籍一读 · 近期吉日"
            lead="每日摘读正史天象与术数源流，速览近十四日通书吉辰"
            summary="离线典藏精选 · 十四日通书实算"
          />
          <div className="xy-lidian-curation-grid" aria-hidden="true">
            <div className="xy-lidian-reading-card min-h-[400px]">
              <div className="flex items-center justify-between gap-3 border-b border-xy-hairline pb-3">
                <Skeleton tone="subtle" className="h-7 w-48 rounded-full" />
                <Skeleton tone="subtle" className="h-7 w-16 rounded-full" />
              </div>
              <Skeleton tone="strong" className="h-6 w-2/3 rounded-full" />
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-3.5 w-11/12 rounded-full" />
              <Skeleton className="h-3.5 w-4/5 rounded-full" />
            </div>
            <div className="xy-lidian-auspicious-card min-h-[400px]">
              <div className="flex items-center justify-between gap-3">
                <Skeleton tone="strong" className="h-5 w-36 rounded-full" />
                <Skeleton tone="subtle" className="h-7 w-16 rounded-full" />
              </div>
              <Skeleton tone="subtle" className="h-8 w-full rounded-full" />
              <div className="flex flex-col gap-2.5 border-t border-xy-hairline pt-2.5">
                {[0, 1, 2, 3].map((row) => (
                  <Skeleton key={row} className="h-11 w-full rounded-lg" />
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
