import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import React, { useMemo } from "react";
import { formatCount } from "./dataService";
import type { SubpageKey } from "./xuanshiNavConfig";

const CHRONOLOGICAL_DYNASTIES = [
  "先秦两汉",
  "东汉",
  "三国",
  "两晋",
  "南北朝",
  "隋",
  "唐",
  "五代",
  "宋",
  "辽金",
  "元",
  "明",
] as const;

const SHORT_LABEL: Record<string, string> = {
  先秦两汉: "先秦汉",
};

export interface XuanShiDynastyPulseProps {
  dynastyCounts: Array<[string, number]>;
  onSelectDynasty: (dynasty: string) => void;
  onOpenTimeline: (key: SubpageKey) => void;
}

export const XuanShiDynastyPulse: React.FC<XuanShiDynastyPulseProps> = ({
  dynastyCounts,
  onSelectDynasty,
  onOpenTimeline,
}) => {
  const items = useMemo(() => {
    const map = new Map<string, number>();
    for (const [name, count] of dynastyCounts) {
      if (name && typeof count === "number" && count > 0) {
        map.set(name, count);
      }
    }
    const ordered = CHRONOLOGICAL_DYNASTIES.map((name) => ({
      name,
      shortName: SHORT_LABEL[name] ?? name,
      count: map.get(name) ?? 0,
    })).filter((item) => item.count > 0);
    const maxCount = ordered.reduce((acc, item) => Math.max(acc, item.count), 1);
    return ordered.map((item) => {
      // 平方根缩放避免高密度朝代把其他朝代压成一条线，保留真实疏密层次
      const ratio = Math.sqrt(item.count) / Math.sqrt(maxCount);
      const pct = Math.max(24, Math.min(100, Math.round(ratio * 100)));
      return { ...item, pct };
    });
  }, [dynastyCounts]);

  if (items.length === 0) return null;

  return (
    <section className="xuanshi-ov-pulse" aria-label="三千年史脉">
      <div className="xuanshi-ov-pulse-head">
        <div className="xuanshi-ov-pulse-title-group">
          <h2 className="xuanshi-ov-pulse-title">三千年史脉</h2>
          <span className="xuanshi-ov-pulse-sub">正史各代术数实录疏密，轻点直达当朝卷帙</span>
        </div>
        <Button
          variant="ghost"
          size="xs"
          motionPreset="press"
          type="button"
          className="xuanshi-ov-sec-link h-auto rounded-full px-2.5 py-1"
          onClick={() => onOpenTimeline("timeline")}
        >
          <span>朝代时间轴</span>
          <ArrowRight className="size-3" aria-hidden="true" />
        </Button>
      </div>

      <ul className="xuanshi-ov-pulse-rail">
        {items.map((item) => (
          <li key={item.name} className="xuanshi-ov-pulse-item">
            <Button
              variant="ghost"
              motionPreset="press"
              type="button"
              className="xuanshi-ov-pulse-col h-auto w-full flex-col items-center justify-end gap-1.5 rounded-[14px] px-1.5 py-2 font-normal"
              aria-label={`按朝代浏览：${item.name}，共 ${formatCount(item.count)} 条`}
              onClick={() => onSelectDynasty(item.name)}
            >
              <span className="xuanshi-ov-pulse-num">{formatCount(item.count)}</span>
              <span className="xuanshi-ov-pulse-track" aria-hidden="true">
                <span className="xuanshi-ov-pulse-bar" style={{ height: `${item.pct}%` }} />
              </span>
              <span className="xuanshi-ov-pulse-name">{item.shortName}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
};
