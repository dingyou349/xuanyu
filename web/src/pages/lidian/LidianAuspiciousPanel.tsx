import { useMemo, useState } from "react";
import { Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { Icon } from "../../design/icons";
import {
  AUSPICIOUS_PURPOSES,
  formatCivilYmd,
  getUpcomingAuspiciousDaysByPurpose,
  type AuspiciousPurposeId,
} from "./lidianData";
import { useAlmanacClock } from "./useAlmanacClock";

const PURPOSE_OPTIONS: readonly SegmentedOption<AuspiciousPurposeId>[] = AUSPICIOUS_PURPOSES.map((item) => ({
  value: item.id,
  label: item.label,
}));

export interface LidianAuspiciousPanelProps {
  onSelectYmd?: (ymd: string) => void;
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
}

export function LidianAuspiciousPanel({
  onSelectYmd,
  onOpenAlmanacDate,
}: LidianAuspiciousPanelProps) {
  const { now: anchor, todayYmd } = useAlmanacClock();
  const [purpose, setPurpose] = useState<AuspiciousPurposeId>("all");

  const upcomingDays = useMemo(
    () => getUpcomingAuspiciousDaysByPurpose(anchor, purpose),
    [anchor, purpose],
  );

  const activePurposeDef = AUSPICIOUS_PURPOSES.find((item) => item.id === purpose) ?? AUSPICIOUS_PURPOSES[0];

  const handleRowClick = (ymd: string) => {
    if (onSelectYmd) {
      onSelectYmd(ymd);
      return;
    }
    onOpenAlmanacDate?.(ymd, 12, "huangli");
  };

  return (
    <aside className="xy-lidian-auspicious-card" aria-label="近十四日通书吉日速递">
      <div className="xy-lidian-auspicious-head">
        <div>
          <h3>{purpose === "all" ? "近十四日吉日速递" : `近三十日「${activePurposeDef.label}」吉日`}</h3>
          <p>
            {purpose === "all"
              ? "黄道 · 建除吉 · 董公择净实算筛选"
              : `按「${activePurposeDef.label}」宜事匹配未来 30 日吉辰`}
          </p>
        </div>
        {onOpenAlmanacDate && (
          <Button
            variant="outline"
            size="compact"
            type="button"
            className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
            onClick={() => onOpenAlmanacDate(upcomingDays[0]?.ymd || todayYmd || formatCivilYmd(anchor), 12, "tongshu")}
          >
            <Calendar size={12} aria-hidden="true" />
            <span>更多吉日</span>
          </Button>
        )}
      </div>

      <SegmentedControl<AuspiciousPurposeId>
        value={purpose}
        options={PURPOSE_OPTIONS}
        onValueChange={setPurpose}
        ariaLabel="按生活事项筛选吉日"
        size="xs"
        className="xy-lidian-purpose-bar md:flex-wrap md:overflow-x-visible md:rounded-[14px]"
        buttonClassName="xy-lidian-seg-btn max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
      />

      {upcomingDays.length > 0 ? (
        <div className="xy-lidian-auspicious-list">
          {upcomingDays.map((item) => (
            <button
              key={item.ymd}
              type="button"
              className="xy-lidian-auspicious-row"
              onClick={() => handleRowClick(item.ymd)}
            >
              <span className="xy-lidian-auspicious-date">
                <strong className="xy-telemetry-num">{item.shortDate}</strong>
                <span>周{item.week} · {item.lunarText}</span>
              </span>
              <span className="xy-lidian-auspicious-mid">
                <span className="xy-lidian-auspicious-badges">
                  <span className="font-display font-semibold text-xy-text">{item.dayGZ}日</span>
                  <span className="is-good">{item.jianchu}日</span>
                  <span>{item.huangdao}</span>
                  {item.sanxing && <span className="is-sanxing">{item.sanxing}</span>}
                </span>
                <span className="xy-lidian-auspicious-yi">
                  宜 {item.yiTop.join(" · ") || "诸事平和"}
                </span>
              </span>
              <Icon name="arrowRight" size={14} className="xy-lidian-auspicious-arrow" />
            </button>
          ))}
        </div>
      ) : (
        <p className="m-0 py-6 text-center text-xs text-xy-text-muted">
          {purpose === "all"
            ? "近期十四日内暂无高分吉日，可进入通书查看年度吉日榜。"
            : `未来 30 日内暂无高分「${activePurposeDef.label}」吉日，可点右上角「更多吉日」扩大范围查看。`}
        </p>
      )}
    </aside>
  );
}
