import { Button } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { useRef, type ComponentProps } from "react";
import { MobileTechniquesPage, type TechniqueLibraryHandle } from "../../MobileTechniquesPage";
import { XQSection } from "../../components/xq-ui";
import { Icon } from "../../design/icons";
import { TECHNIQUE_MENU } from "../../design/techniqueMenu";
import { AboutSection } from "../home/AboutSection";
import { HomeHero } from "../home/HomeHero";
import { HowTo } from "../home/HowTo";
import { TodayCard } from "../home/TodayCard";
import { LIDIAN_ENTRIES } from "../lidian/LidianRootShell";
import "./wanxiang.css";

const MOBILE_FEATURED = new Set(["astrochart", "direction", "bazi", "ziwei", "guolao", "indiachart", "liureng", "guazhan"]);
const DESKTOP_FEATURED = new Set(["astrochart", "direction", "bazi", "ziwei", "guolao", "indiachart", "auxchart", "relativechart"]);
const TOUCH_FEATURED = TECHNIQUE_MENU.filter(item => MOBILE_FEATURED.has(item.id));
const WIDE_FEATURED = TECHNIQUE_MENU.filter(item => DESKTOP_FEATURED.has(item.id));

export function WanxiangPage({
  mobile,
  directory,
  onNavigatePage,
  onQuickCast,
  onOpenAi,
  onOpenAbout,
  onOpenLegal,
}: {
  mobile: boolean;
  directory: Omit<ComponentProps<typeof MobileTechniquesPage>, "ref">;
  onNavigatePage: (page: string) => void;
  onQuickCast: () => void;
  onOpenAi: () => void;
  onOpenAbout: () => void;
  onOpenLegal: () => void;
}) {
  const library = useRef<TechniqueLibraryHandle>(null);
  const featuredGrid = useRef<HTMLDivElement>(null);
  useHolographicMotion(featuredGrid);
  const featured = mobile ? TOUCH_FEATURED : WIDE_FEATURED;
  const openLidian = () => onNavigatePage("lidian");

  return (
    <div className={mobile ? "xy-home xy-mobile-home" : "xy-home"}>
      <HomeHero onBrowse={() => library.current?.browse()} onQuickCast={onQuickCast} showAlmanac={mobile} />
      <div className="xy-home-grid">
        <XQSection title="常用技法" ariaLabel="常用技法" className="xy-wanxiang-featured">
          <div ref={featuredGrid} className="xy-wanxiang-shortcuts">
            {featured.map(item => {
              const group = Boolean(item.subtabs?.length);
              return (
                <div key={item.id} className="xy-holographic-slot">
                  <Button type="button" variant="ghost" size="sm" data-solid-glass="card"
                    className="xy-technique-card xy-holographic-card"
                    aria-label={group ? `浏览${item.label}子技法` : undefined}
                    onClick={() => group ? library.current?.browse(item.id) : directory.onSelectTarget(item.id)}>
                    <HolographicLayers />
                    <span className="xy-technique-card-icon"><Icon name={item.icon} size={18} className="size-[18px]" /></span>
                    <span className="min-w-0 wrap-anywhere">{item.label}</span>
                    {group && <Icon name="chevron" size={12} className="xy-wanxiang-group-chevron" />}
                  </Button>
                </div>
              );
            })}
          </div>
        </XQSection>
        {mobile ? (
          <XQSection title="历典博物" ariaLabel="历典博物" className="xy-wanxiang-entries"
            action={<Button type="button" variant="ghost" size="sm" onClick={openLidian}>进入历典 <Icon name="chevron" size={14} /></Button>}>
            <div className="xy-wanxiang-shortcuts">
              {LIDIAN_ENTRIES.map(entry => (
                <Button key={entry.tab} type="button" variant="outline" size="sm"
                  onClick={() => entry.tab === "tongshu"
                    ? directory.onSelectTarget("calendar", "tongshu") : directory.onSelectTarget(entry.tab)}>
                  <Icon name={entry.icon} size={18} /> {entry.title}
                </Button>
              ))}
            </div>
          </XQSection>
        ) : <TodayCard />}
        <MobileTechniquesPage {...directory} ref={library} />
        {!mobile && (
          <>
            <section className="xy-card xy-home-ai" aria-labelledby="xy-home-ai-title">
              <span className="xy-eyebrow">AI · 命理导师</span>
              <h2 id="xy-home-ai-title">看不懂盘面？</h2>
              <p className="xy-secondary">带上当前盘面去问 AI，用白话解释格局、时间与选择。</p>
              <Button type="button" onClick={onOpenAi}>打开 AI 导师</Button>
            </section>
            <HowTo />
            <AboutSection onOpenAbout={onOpenAbout} onOpenLegal={onOpenLegal} />
          </>
        )}
      </div>
    </div>
  );
}
