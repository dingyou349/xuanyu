import { Button } from "@/components/ui/button";
import { useMemo } from "react";

import { Icon } from "../../design/icons";
import { useSolarTerm } from "../../design/useSolarTerm";
import { formatTermMoment, seasonHeadline } from "../../design/solarTerms";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";

/**
 * 万象继承原观象卷首的节气内容与当下起局入口。
 *
 * 桌面端下方另有独立的 TodayCard 展示完整干支与月相，因此桌面默认关闭内嵌宜忌条
 * （`showAlmanac={false}`），避免同一屏出现两份今日宜忌；移动端首屏只保留紧凑的
 * 单行宜忌摘要，为常用技法和历典入口留出空间。
 */
export function HomeHero({
  onBrowse,
  onQuickCast,
  showAlmanac = false,
}: {
  onBrowse: () => void;
  /** 用当前时间进入遁甲工作台。 */
  onQuickCast?: () => void;
  showAlmanac?: boolean;
}) {
  const solarTerm = useSolarTerm();
  const moment =
    solarTerm.isPinned || solarTerm.isFallback || !solarTerm.startedAt
      ? ""
      : ` · ${formatTermMoment(solarTerm.startedAt)} 交节`;
  const termLine = `${seasonHeadline(solarTerm)} · ${solarTerm.pentad.label}${solarTerm.pentad.name} · ${solarTerm.current.hexagram}卦 · ${solarTerm.current.traditionalColor}${moment}`;
  const almanac = useMemo(() => {
    if (!showAlmanac) return null;
    const now = new Date();
    try {
      const day = buildHuangliDay(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12) as any;
      if (!day?.lunar) return null;
      return {
        lunarText: day.lunar?.text || "",
        dayGZ: day.lunar?.dayGZ || "",
        yi: (Array.isArray(day.yi) ? day.yi : []).slice(0, 2),
        ji: (Array.isArray(day.ji) ? day.ji : []).slice(0, 2),
      };
    } catch {
      return null;
    }
  }, [showAlmanac]);

  return (
    <section className="xy-home-hero" aria-labelledby="xy-home-title" data-term={solarTerm.current.name}>
      <div className="xy-hero-main">
        <div className="xy-hero-brand-line">
          <span className="xy-seal" aria-hidden="true">玄</span>
          <p className="xy-eyebrow">二十四节气 · {solarTerm.current.name}</p>
        </div>

        <h1 id="xy-home-title" className="xy-hero-title">以星为镜，知时而行。</h1>
        <p className="xy-hero-sub">
          {solarTerm.current.motto}
        </p>
        <p className="xy-term-line">{termLine}</p>

        {showAlmanac ? (
          <div className="xy-hero-almanac-strip" aria-label="今日宜忌">
            <span className="xy-hero-almanac-date">
              {almanac?.dayGZ || almanac?.lunarText || "今日"}
            </span>
            <span className="xy-hero-almanac-pair">
              <em className="is-yi">宜</em> {almanac?.yi?.length ? almanac.yi.join("·") : "未取数"}
            </span>
            <span className="xy-hero-almanac-pair">
              <em className="is-ji">忌</em> {almanac?.ji?.length ? almanac.ji.join("·") : "未取数"}
            </span>
          </div>
        ) : null}
      </div>

      <div className="xy-hero-actions">
        <Button type="button" onClick={onBrowse}>
          <Icon name="search" size={16} />
          浏览全部技法
        </Button>
        {onQuickCast && (
          <Button variant="outline" type="button" onClick={onQuickCast}>
            <Icon name="compass" size={16} />
            遁甲 · 此刻起局
          </Button>
        )}
      </div>
    </section>
  );
}
