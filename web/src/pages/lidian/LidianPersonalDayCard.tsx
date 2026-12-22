import { useEffect, useState } from "react";
import { Check, Copy, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDailyAlmanacShareText, type PersonalDayInsight } from "./lidianPersonalDay";
import { DAILY_MAXIMS_EXPANDED } from "./lidianAlmanacGlossary";
import type { HuangliDayData } from "./lidianHuangliTypes";

export interface LidianPersonalDayCardProps {
  day: HuangliDayData;
  insight: PersonalDayInsight;
  termName: string;
  pentadLabel: string;
  pentadGloss?: string;
  isViewingToday: boolean;
  onRedrawCard: () => void;
  onAskDay?: (date: string, summary: string) => void;
}

export function LidianPersonalDayCard({
  day,
  insight,
  termName,
  pentadLabel,
  pentadGloss,
  isViewingToday,
  onRedrawCard,
  onAskDay,
}: LidianPersonalDayCardProps) {
  const { rhythm, bazi } = insight;
  const [copied, setCopied] = useState(false);

  const daySeed = Number(day.solar.ymd.replace(/-/g, "")) || 1;
  const maxim = DAILY_MAXIMS_EXPANDED[daySeed % DAILY_MAXIMS_EXPANDED.length];

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(id);
  }, [copied]);

  const handleCopySlip = async () => {
    const text = formatDailyAlmanacShareText({
      day,
      termName,
      pentadLabel,
      rhythm,
      maxim,
    });
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      /* ignore clipboard denial */
    }
  };

  return (
    <section className="xy-lidian-personal-card" aria-label="个人流日共鸣与每日一签">
      <div className="xy-lidian-personal-head">
        <div className="xy-lidian-personal-title-group">
          <span className="xy-lidian-personal-eyebrow">
            {rhythm.isPersonalized ? `专属流日 · ${rhythm.tenGodLabel}` : "今日节律"}
          </span>
          <strong className="xy-lidian-personal-theme">{rhythm.themeTag}</strong>
        </div>
        {bazi && (
          <span className={`xy-lidian-resonance-pill is-${bazi.tone}`}>
            {bazi.verdict}
          </span>
        )}
      </div>

      {bazi && bazi.reasons.length > 0 && (
        <div className="xy-lidian-resonance-reasons" aria-label="本命冲合参考">
          {bazi.reasons.map((item) => (
            <span key={item.text} className={`xy-lidian-reason-chip is-${item.t}`}>
              {item.text}
            </span>
          ))}
        </div>
      )}

      {isViewingToday && (
        <div className="xy-lidian-rhythm-shichen">
          <span className="xy-lidian-rhythm-dot" aria-hidden="true" />
          <span>当下 {rhythm.currentShichenLabel}</span>
          <span className="xy-lidian-rhythm-tone">偏{rhythm.currentShichenTone}</span>
          <span className="xy-lidian-rhythm-gold">顺势窗口 {rhythm.goldenWindowLabel}</span>
        </div>
      )}

      <div className="xy-lidian-rhythm-tips">
        <p className="xy-lidian-rhythm-tip">
          <span className="xy-lidian-tip-badge is-good">顺</span>
          <span>{rhythm.actionTip}</span>
        </p>
        <p className="xy-lidian-rhythm-tip">
          <span className="xy-lidian-tip-badge is-caution">缓</span>
          <span>{rhythm.cautionTip}</span>
        </p>
      </div>

      {!rhythm.isPersonalized && (
        <p className="xy-lidian-personal-hint">
          在「档案」中完善你的生辰后，此处会自动计算当日十神与本命冲合。
        </p>
      )}

      {/* 每日一签（易象 / 塔罗） */}
      <div className="xy-lidian-daily-sign">
        <div className="xy-lidian-daily-sign-head">
          <span className="xy-lidian-sign-badge">{rhythm.dailyCard.badge}</span>
          <div className="xy-lidian-sign-actions">
            <button
              type="button"
              className="xy-lidian-sign-btn"
              onClick={onRedrawCard}
            >
              <RefreshCw size={12} aria-hidden="true" />
              <span>换一签</span>
            </button>
            {onAskDay && (
              <button
                type="button"
                className="xy-lidian-sign-btn is-accent"
                onClick={() => onAskDay(day.solar.ymd, rhythm.dailyCard.followUpPrompt)}
              >
                <Sparkles size={12} aria-hidden="true" />
                <span>问此签</span>
              </button>
            )}
          </div>
        </div>
        <strong className="xy-lidian-sign-title">{rhythm.dailyCard.title}</strong>
        <p className="xy-lidian-sign-verse">「{rhythm.dailyCard.verse}」</p>
        <p className="xy-lidian-sign-advice">{rhythm.dailyCard.plainAdvice}</p>
      </div>

      {/* 时令物候 + 每日箴言 + 一键复制日签 */}
      <blockquote className="xy-lidian-daily-maxim">
        <p>「{maxim.quote}」</p>
        <div className="xy-lidian-maxim-foot">
          <span>
            — {maxim.source}
            {pentadGloss ? ` · ${termName}${pentadLabel}` : ""}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="compact"
            motionPreset="none"
            className="xy-lidian-copy-slip-btn"
            onClick={() => void handleCopySlip()}
          >
            {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            <span>{copied ? "已复制日签" : "复制日签"}</span>
          </Button>
        </div>
      </blockquote>
    </section>
  );
}
