import { useMemo } from "react";
import { MoonPhaseIcon } from "@/components/shared/MoonPhaseIcon";
import { Button } from "@/components/ui/button";
import { Icon } from "../../design/icons";
import { useSolarTerm } from "../../design/useSolarTerm";
import { getRealtimeCosmicSnapshot } from "../../MobileDashboardPortal";
import buildHuangliDay from "../../platform/calendar/huangliDay.js";

export interface WanxiangAlmanacBarProps {
  onOpenAlmanac: () => void;
  onOpenPlanetarium: () => void;
  onQuickCast: () => void;
}

interface HuangliPreview {
  lunar?: { text?: string; dayGZ?: string };
  jianchu?: { name?: string };
  yi?: string[];
  ji?: string[];
}

export function WanxiangAlmanacBar({
  onOpenAlmanac,
  onOpenPlanetarium,
  onQuickCast,
}: WanxiangAlmanacBarProps) {
  const solarTerm = useSolarTerm();
  const now = new Date();
  const dayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

  const huangli = useMemo<HuangliPreview | null>(() => {
    try {
      const target = new Date();
      return buildHuangliDay(
        target.getFullYear(),
        target.getMonth() + 1,
        target.getDate(),
        12,
      ) as HuangliPreview;
    } catch {
      return null;
    }
  }, [dayKey]);

  const cosmic = useMemo(() => getRealtimeCosmicSnapshot(), [dayKey]);
  const yiItems = (huangli?.yi ?? []).slice(0, 2).join(" · ") || "诸事温和";
  const jiItems = (huangli?.ji ?? []).slice(0, 2).join(" · ") || "余事勿取";
  const termMeta = [
    huangli?.lunar?.text,
    huangli?.lunar?.dayGZ ? `${huangli.lunar.dayGZ}日` : "",
    huangli?.jianchu?.name ? `${huangli.jianchu.name}日` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <section className="xy-wx-almanac-bar" aria-label="今日时令与宜忌">
      <div className="xy-wx-almanac-term">
        <span className="xy-wx-almanac-dot" aria-hidden="true" />
        <span className="xy-wx-almanac-term-main">
          {solarTerm.current.name} · {solarTerm.pentad.label}
        </span>
        {termMeta ? (
          <span className="xy-wx-almanac-term-sub">{termMeta}</span>
        ) : null}
      </div>

      <div className="xy-wx-almanac-stream">
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="xy-wx-almanac-pill h-auto min-h-7 min-w-0 justify-start flex-nowrap gap-1.5 rounded-sm border border-transparent bg-transparent px-[9px] py-[3px] text-[12px] font-normal text-xy-text-secondary shadow-none hover:border-xy-hairline hover:bg-xy-surface-raised hover:text-xy-text max-lg:h-(--xy-touch) max-lg:min-h-(--xy-touch) max-lg:min-w-(--xy-touch) max-lg:border-xy-hairline max-lg:bg-xy-surface-raised max-lg:px-2.5 max-lg:py-1"
          aria-label="今日宜忌"
          onClick={onOpenAlmanac}
        >
          <span className="xy-wx-yi-tag">宜</span>
          <span className="xy-wx-almanac-items">{yiItems}</span>
          <span className="xy-wx-almanac-sep" aria-hidden="true">/</span>
          <span className="xy-wx-ji-tag">忌</span>
          <span className="xy-wx-almanac-items">{jiItems}</span>
        </Button>

        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="xy-wx-sky-pill h-auto min-h-7 min-w-0 justify-start flex-nowrap gap-1.5 rounded-sm border border-transparent bg-transparent px-[9px] py-[3px] text-[12px] font-normal text-xy-text-secondary shadow-none hover:border-xy-hairline hover:bg-xy-surface-raised hover:text-xy-text max-lg:h-(--xy-touch) max-lg:min-h-(--xy-touch) max-lg:min-w-(--xy-touch) max-lg:border-xy-hairline max-lg:bg-xy-surface-raised max-lg:px-2.5 max-lg:py-1"
          aria-label="实时天象"
          onClick={onOpenPlanetarium}
        >
          <MoonPhaseIcon elongation={cosmic.elongation} size={15} className="xy-wx-moon-svg" />
          <span>
            {cosmic.phaseName} · 日{cosmic.sunSign} · 月{cosmic.moonSign}
          </span>
        </Button>
      </div>

      <Button
        variant="ghost"
        size="sm"
        type="button"
        className="xy-wx-cast-btn h-[30px] min-h-[30px] shrink-0 gap-1.5 rounded-sm border border-[color-mix(in_srgb,var(--xy-accent)_36%,var(--xy-hairline-strong))] bg-transparent px-[11px] font-display text-[12px] font-semibold tracking-[0.06em] text-xy-accent shadow-none hover:border-xy-accent-fill hover:bg-xy-accent-fill hover:text-xy-accent-contrast max-lg:h-(--xy-touch) max-lg:min-h-(--xy-touch) max-lg:min-w-(--xy-touch) max-lg:gap-1 max-lg:px-3"
        onClick={onQuickCast}
      >
        <Icon name="qimenGrid" size={14} />
        <span>遁甲 · 此刻起局</span>
      </Button>
    </section>
  );
}
