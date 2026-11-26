import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { SectionHeader } from "../../components/shared/SectionHeader";
import { Icon, type IconName } from "../../design/icons";
import { useSolarTerm } from "../../design/useSolarTerm";
import { seasonHeadline, seasonSubline } from "../../design/solarTerms";
import "./lidian.css";

/**
 * 历典：文化与星象内容的一级主场。
 *
 * 本批只做入口层（四栏目 + 当令节气卷首），四个去向都落在**已有的真实页面**上：
 * 节气通书走黄历技法，其余三栏目交给既有页面路由。后续批次再把各栏目内容并入本页。
 */

export type LidianTab = "tongshu" | "xuanshi" | "astrodata" | "planetarium";

export const LIDIAN_TABS: { value: LidianTab; label: string }[] = [
  { value: "tongshu", label: "节气通书" },
  { value: "xuanshi", label: "玄学史略" },
  { value: "astrodata", label: "名人星盘" },
  { value: "planetarium", label: "浑天星象" },
];

export function normalizeLidianTab(value?: string | null): LidianTab {
  const found = LIDIAN_TABS.find((tab) => tab.value === value);
  return found ? found.value : "tongshu";
}

interface Entry {
  tab: LidianTab;
  title: string;
  description: string;
  icon: IconName;
}

export const LIDIAN_ENTRIES: readonly Entry[] = [
  { tab: "tongshu", title: "节气通书", description: "黄历宜忌、建除十二神与择日检索", icon: "calendar" },
  { tab: "xuanshi", title: "玄学史略", description: "人物、典籍、星象与地图上的源流", icon: "book" },
  { tab: "astrodata", title: "名人星盘", description: "离线可查的名人案例与出生资料", icon: "database" },
  { tab: "planetarium", title: "浑天星象", description: "三维星空与当下可见天象", icon: "compass" },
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
}

export function LidianRootShell({
  onSelectTab,
  onOpenTongshu,
  onOpenXuanshi,
  onOpenAstrodata,
  onOpenPlanetarium,
}: LidianRootShellProps) {
  const solarTerm = useSolarTerm();
  const entryGrid = useRef<HTMLDivElement>(null);
  useHolographicMotion(entryGrid);
  const today = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric", month: "long", day: "numeric",
  }).format(new Date());
  const openers: Record<LidianTab, (() => void) | undefined> = {
    tongshu: onOpenTongshu,
    xuanshi: onOpenXuanshi,
    astrodata: onOpenAstrodata,
    planetarium: onOpenPlanetarium,
  };
  const open = (tab: LidianTab) => {
    const opener = openers[tab];
    if (opener) opener();
    else onSelectTab(tab);
  };

  return (
    <div className="xy-page xy-lidian">
      <section className="xy-song-frame xy-lidian-hero" aria-labelledby="xy-lidian-title">
        <div className="xy-lidian-hero-head">
          <div>
            <span className="xy-eyebrow">历典 · 时令与故实</span>
            <time className="xy-lidian-today">{today}</time>
            <h1 id="xy-lidian-title" className="xy-lidian-title">
              {seasonHeadline(solarTerm)}
            </h1>
            <p className="xy-lidian-sub">
              {seasonSubline(solarTerm)} · {solarTerm.pentad.label}
              {solarTerm.pentad.name} · {solarTerm.current.traditionalColor}
            </p>
          </div>
          <div className="xy-hexagram-yao xy-lidian-hexagram" aria-hidden="true">
            {solarTerm.current.lines.map((line, index) => (
              <span key={index} className={`xy-hexagram-yao-line ${line === 1 ? "is-yang" : "is-yin"}`}>
                {line === 1 ? null : (
                  <>
                    <span />
                    <span />
                  </>
                )}
              </span>
            ))}
          </div>
        </div>
        <p className="xy-lidian-hero-note">
          {solarTerm.current.hexagram}卦当令 · {solarTerm.current.motto}
        </p>
      </section>

      <section className="xy-section" aria-labelledby="xy-lidian-entries">
        <SectionHeader title="历典栏目" titleAs="h2" titleId="xy-lidian-entries" />
        <div ref={entryGrid} className="xy-lidian-grid">
          {LIDIAN_ENTRIES.map((entry) => (
            <div key={entry.tab} className="xy-holographic-slot grid">
              <Card as="section" size="sm" className="xy-holographic-card overflow-visible">
                <HolographicLayers />
                <CardContent>
                  <Button variant="ghost" type="button" className="xy-lidian-entry hover:bg-transparent dark:hover:bg-transparent"
                    onClick={() => open(entry.tab)}>
                    <span className="xy-lidian-entry-icon" aria-hidden="true">
                      <Icon name={entry.icon} size={20} />
                    </span>
                    <span className="xy-lidian-entry-copy">
                      <strong>{entry.title}</strong>
                      <span>{entry.description}</span>
                    </span>
                    <Icon name="chevron" size={16} />
                  </Button>
                </CardContent>
              </Card>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
