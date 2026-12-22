import { useMemo } from "react";
import { Calendar, Compass, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computePersonalDailyRhythm } from "../../companion/dailyRhythmEngine";
import { getActiveProfile } from "../../profile/profileManager";
import type { useSolarTerm } from "../../design/useSolarTerm";
import "./lidian-today-hero.css";

const DAILY_MAXIMS: readonly { quote: string; source: string }[] = [
  { quote: "天行健，君子以自强不息；地势坤，君子以厚德载物。", source: "《周易》" },
  { quote: "凡事预则立，不预则废；顺时而动，则力半而功倍。", source: "《礼记 · 中庸》" },
  { quote: "静而后能安，安而后能虑，虑而后能得。", source: "《大学》" },
  { quote: "知止而后有定，不急一时之得失，方见长远之格局。", source: "《渊海子平》读记" },
  { quote: "观乎天文，以察时变；观乎人文，以化成天下。", source: "《周易 · 贲卦》" },
  { quote: "万物并作，吾以观复；夫物芸芸，各复归其根。", source: "《道德经》" },
  { quote: "不以物喜，不以己悲，行到水穷处，坐看云起时。", source: "东方时令札记" },
];

export interface LidianTodayHeroProps {
  solarTerm: ReturnType<typeof useSolarTerm>;
  pentadGloss?: string;
  onAskDay?: (date: string, summary: string) => void;
  onCastDate?: (date: string, hour?: number) => void;
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
}

export function LidianTodayHero({
  solarTerm,
  pentadGloss,
  onAskDay,
  onCastDate,
  onOpenAlmanacDate,
}: LidianTodayHeroProps) {
  const activeProfile = useMemo(() => getActiveProfile(), []);
  const rhythm = useMemo(() => computePersonalDailyRhythm(activeProfile), [activeProfile]);
  const maxim = useMemo(() => {
    const dayNum = Number(rhythm.dateStr.replace(/-/g, "")) || 1;
    return DAILY_MAXIMS[dayNum % DAILY_MAXIMS.length];
  }, [rhythm.dateStr]);

  const nowHour = new Date().getHours();

  return (
    <section className="xy-lidian-today-hero" aria-label="今日一页随身历">
      <div className="xy-lidian-today-main">
        <div className="xy-lidian-today-date-col">
          <div className="xy-lidian-today-eyebrow">
            <span className="xy-lidian-today-tag">今日一页</span>
            <span>{solarTerm.current.name} · {solarTerm.pentad.label}</span>
          </div>
          <div className="xy-lidian-today-date-row">
            <strong className="xy-lidian-today-day xy-telemetry-num">{rhythm.monthDayLabel}</strong>
            <div className="xy-lidian-today-lunar">
              <span>{rhythm.lunarLabel}</span>
              <span className="xy-telemetry-num">{rhythm.ganzhiDay}</span>
            </div>
          </div>
          {pentadGloss ? <p className="xy-lidian-today-gloss">{pentadGloss}</p> : null}
        </div>

        <div className="xy-lidian-today-rhythm-col">
          <div className="xy-lidian-today-shichen">
            <span className="xy-lidian-today-shichen-dot" aria-hidden="true" />
            <span>当下 {rhythm.currentShichenLabel}</span>
            <span className="xy-lidian-today-shichen-tone">节奏偏{rhythm.currentShichenTone}</span>
            <span className="xy-lidian-today-shichen-gold">顺势参考：{rhythm.goldenWindowLabel}</span>
          </div>

          <div className="xy-lidian-today-yiji">
            <div className="xy-lidian-today-yiji-item">
              <span className="xy-lidian-today-yi-badge">宜</span>
              <span>{rhythm.yiText}</span>
            </div>
            <div className="xy-lidian-today-yiji-item">
              <span className="xy-lidian-today-ji-badge">忌</span>
              <span>{rhythm.jiText}</span>
            </div>
          </div>

          <blockquote className="xy-lidian-today-maxim">
            <p>「{maxim.quote}」</p>
            <footer>— {maxim.source}</footer>
          </blockquote>
        </div>
      </div>

      <div className="xy-lidian-today-actions">
        {onAskDay && (
          <Button
            type="button"
            variant="default"
            size="sm"
            motionPreset="none"
            onClick={() => onAskDay(rhythm.dateStr, rhythm.askDayPrompt)}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>问灵枢今日运势</span>
          </Button>
        )}
        {onCastDate && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            motionPreset="none"
            onClick={() => onCastDate(rhythm.dateStr, nowHour)}
          >
            <Compass className="size-3.5" aria-hidden="true" />
            <span>以此刻起盘</span>
          </Button>
        )}
        {onOpenAlmanacDate && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            motionPreset="none"
            onClick={() => onOpenAlmanacDate(rhythm.dateStr, nowHour, "huangli")}
          >
            <Calendar className="size-3.5" aria-hidden="true" />
            <span>查看完整老黄历</span>
          </Button>
        )}
      </div>
    </section>
  );
}
