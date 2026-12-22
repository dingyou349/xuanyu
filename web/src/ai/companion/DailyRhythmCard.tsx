import { navigateAppPath } from "../../routes/router";
import { useEffect, useMemo, useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  Flame,
  Loader2,
  MessageSquareShare,
  Sparkles,
  Square,
  Sunrise,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cloudAccountEnabled, communityEnabled } from "../../cloudCapabilities";
import { computePersonalDailyRhythm } from "../../companion/dailyRhythmEngine";
import {
  getJournalStreak,
  getTodayCheckIn,
  hasJournalSourceKey,
  MOOD_META,
  recordDailyCheckIn,
  saveJournalEntry,
  useObservationJournal,
  type DailyMood,
} from "../../companion/observationJournalStore";
import type { UserProfile } from "../../profile/profileManager";
import { useVoicePlayer } from "../voice/useVoicePlayer";
import { persistDailyBriefing } from "./companionApi";
import "./companion.css";

export interface DailyRhythmCardProps {
  selfProfile: UserProfile | null;
  onSelectPrompt?: (prompt: string) => void;
}

const MOOD_ORDER: readonly DailyMood[] = ["smooth", "steady", "bumpy"];

export function DailyRhythmCard({ selfProfile, onSelectPrompt }: DailyRhythmCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const { playState, voiceNotice, play, stop } = useVoicePlayer();
  const journal = useObservationJournal();

  const rhythm = useMemo(() => computePersonalDailyRhythm(selfProfile), [selfProfile]);
  const todayCheckIn = useMemo(
    () => getTodayCheckIn(journal, rhythm.dateStr),
    [journal, rhythm.dateStr],
  );
  const streakDays = useMemo(
    () => getJournalStreak(journal, rhythm.dateStr),
    [journal, rhythm.dateStr],
  );
  const cardSourceKey = `daily-draw:${rhythm.dateStr}:${rhythm.dailyCard.id}`;
  const cardSaved = useMemo(
    () => hasJournalSourceKey(cardSourceKey, journal),
    [cardSourceKey, journal],
  );

  useEffect(() => {
    if (!cloudAccountEnabled()) return;
    void persistDailyBriefing({
      date: rhythm.dateStr,
      profileSig: selfProfile?.id || "default",
      title: `今日个人节律 · ${rhythm.monthDayLabel}`,
      summaryText: rhythm.voiceSummaryText,
      sections: [
        { key: "almanac", label: "岁时干支", content: [rhythm.lunarLabel, rhythm.ganzhiDay].filter(Boolean).join(" · ") },
        { key: "focus", label: "今日顺势", content: rhythm.actionTip },
        { key: "caution", label: "留白提醒", content: rhythm.cautionTip },
      ],
    });
  }, [rhythm, selfProfile?.id]);

  const handleToggleVoice = () => {
    if (playState === "playing" || playState === "loading") {
      stop();
      return;
    }
    setExpanded(true);
    void play(rhythm.voiceSummaryText);
  };

  const handlePickMood = (mood: DailyMood) => {
    recordDailyCheckIn({
      date: rhythm.dateStr,
      profileId: selfProfile?.id || "default",
      mood,
      note: todayCheckIn?.note,
      rhythmTitle: rhythm.themeTag,
      drawnCardTitle: cardFlipped ? rhythm.dailyCard.title : todayCheckIn?.drawnCardTitle,
    });
    setNoteDraft(todayCheckIn?.note || "");
    setNoteOpen(true);
  };

  const handleSaveNote = () => {
    if (!todayCheckIn) return;
    recordDailyCheckIn({
      date: rhythm.dateStr,
      profileId: selfProfile?.id || "default",
      mood: todayCheckIn.mood,
      note: noteDraft,
      rhythmTitle: rhythm.themeTag,
      drawnCardTitle: cardFlipped ? rhythm.dailyCard.title : todayCheckIn.drawnCardTitle,
    });
    setNoteOpen(false);
  };

  const handleSaveDailyCard = () => {
    saveJournalEntry({
      sourceKey: cardSourceKey,
      date: rhythm.dateStr,
      profileId: selfProfile?.id || "default",
      source: "daily_draw",
      title: `${rhythm.dailyCard.badge} · ${rhythm.dailyCard.title}`,
      summary: `${rhythm.dailyCard.verse} ${rhythm.dailyCard.plainAdvice}`,
      prompt: rhythm.dailyCard.followUpPrompt,
    });
  };

  const handleShareToResonance = () => {
    navigateAppPath("/community");
  };

  return (
    <section className="xy-briefing-card" aria-label="每日个人节律与微占">
      <div className="xy-briefing-head">
        <div className="xy-briefing-title-wrap">
          <span className="xy-briefing-dot" aria-hidden="true">
            <Sunrise className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="xy-briefing-title">
                {rhythm.isPersonalized ? `你的今日节律 · ${rhythm.monthDayLabel}` : `今日节律 · ${rhythm.monthDayLabel}`}
              </span>
              <span className="xy-rhythm-theme-pill">{rhythm.themeTag}</span>
              {streakDays > 0 && (
                <span className="xy-rhythm-streak" title="连续记录每日体感的观象印记">
                  <Flame className="size-3" aria-hidden="true" />
                  <span>观象 {streakDays} 天</span>
                </span>
              )}
            </div>
            <p className="xy-briefing-sub">
              {rhythm.oneLineSummary}
            </p>
          </div>
        </div>

        <div className="xy-briefing-actions">
          <Button
            type="button"
            variant={cardFlipped ? "secondary" : "outline"}
            size="xs"
            motionPreset="none"
            aria-expanded={cardFlipped}
            onClick={() => setCardFlipped((prev) => !prev)}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>{cardFlipped ? "收起今日签" : "今日一签"}</span>
          </Button>
          <Button
            type="button"
            variant={playState === "playing" ? "default" : "ghost"}
            size="xs"
            motionPreset="none"
            onClick={handleToggleVoice}
          >
            {playState === "loading" ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            ) : playState === "playing" ? (
              <Square className="size-3" aria-hidden="true" />
            ) : (
              <Volume2 className="size-3.5" aria-hidden="true" />
            )}
            <span>
              {playState === "loading" ? "准备语音…" : playState === "playing" ? "停止播报" : "听早报"}
            </span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            motionPreset="none"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
          >
            <span>{expanded ? "收起" : "时段与宜忌"}</span>
            {expanded ? <ChevronUp className="size-3.5" aria-hidden="true" /> : <ChevronDown className="size-3.5" aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {cardFlipped && (
        <div className="xy-daily-draw-panel" role="region" aria-label="今日一签指引">
          <div className="xy-daily-draw-head">
            <span className="xy-daily-draw-badge">{rhythm.dailyCard.badge}</span>
            <strong className="xy-daily-draw-title">{rhythm.dailyCard.title}</strong>
          </div>
          <p className="xy-daily-draw-verse">「{rhythm.dailyCard.verse}」</p>
          <p className="xy-daily-draw-advice">{rhythm.dailyCard.plainAdvice}</p>
          <div className="xy-daily-draw-actions">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              motionPreset="none"
              disabled={cardSaved}
              onClick={handleSaveDailyCard}
            >
              {cardSaved ? <BookmarkCheck className="size-3.5 text-xy-accent" aria-hidden="true" /> : <BookmarkPlus className="size-3.5" aria-hidden="true" />}
              <span>{cardSaved ? "已存入观象手账" : "存入观象手账"}</span>
            </Button>
            {onSelectPrompt && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                motionPreset="none"
                onClick={() => onSelectPrompt(rhythm.dailyCard.followUpPrompt)}
              >
                让灵枢细聊这支签
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="xy-rhythm-checkin-row" role="group" aria-label="记录今日体感">
        <span className="xy-rhythm-checkin-label">
          {todayCheckIn
            ? `今日已记「${MOOD_META[todayCheckIn.mood].label}」`
            : `当下 ${rhythm.currentShichenLabel} · 记一下今日体感`}
        </span>
        <div className="xy-rhythm-mood-group">
          {MOOD_ORDER.map((mood) => {
            const active = todayCheckIn?.mood === mood;
            return (
              <button
                key={mood}
                type="button"
                aria-pressed={active}
                className={`xy-rhythm-mood-chip${active ? " is-active" : ""}`}
                title={MOOD_META[mood].hint}
                onClick={() => handlePickMood(mood)}
              >
                {MOOD_META[mood].short}
              </button>
            );
          })}
          {todayCheckIn && !noteOpen && (
            <button
              type="button"
              className="xy-rhythm-note-trigger"
              onClick={() => {
                setNoteDraft(todayCheckIn.note || "");
                setNoteOpen(true);
              }}
            >
              {todayCheckIn.note ? "改备注" : "+ 一句话复盘"}
            </button>
          )}
        </div>
      </div>

      {noteOpen && todayCheckIn && (
        <div className="xy-rhythm-note-row">
          <Input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSaveNote();
              }
            }}
            placeholder="顺手记一句今天发生的事，几天后回手账看准不准（可留空）"
            aria-label="今日体感一句话备注"
            className="h-9 flex-1 text-sm"
          />
          <Button type="button" variant="outline" size="xs" motionPreset="none" onClick={handleSaveNote}>
            保存
          </Button>
          <Button type="button" variant="ghost" size="xs" motionPreset="none" onClick={() => setNoteOpen(false)}>
            跳过
          </Button>
        </div>
      )}

      {voiceNotice && (
        <p className="text-xs text-xy-text-muted" role="status">
          {voiceNotice}
        </p>
      )}

      {expanded && (
        <>
          <div className="xy-briefing-body">
            <div className="xy-briefing-cell">
              <span className="xy-briefing-cell-label">岁时与顺势时段</span>
              <span className="xy-briefing-cell-text">
                {[rhythm.lunarLabel, rhythm.ganzhiDay].filter(Boolean).join(" · ")}；黄金时段参考 {rhythm.goldenWindowLabel}。
              </span>
            </div>
            <div className="xy-briefing-cell">
              <span className="xy-briefing-cell-label">今日宜 · 顺势推进</span>
              <span className="xy-briefing-cell-text">宜{rhythm.yiText}。{rhythm.actionTip}</span>
            </div>
            <div className="xy-briefing-cell">
              <span className="xy-briefing-cell-label">今日忌 · 留白提醒</span>
              <span className="xy-briefing-cell-text">忌{rhythm.jiText}。{rhythm.cautionTip}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {communityEnabled() && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                motionPreset="none"
                onClick={handleShareToResonance}
              >
                <MessageSquareShare className="size-3.5" aria-hidden="true" />
                <span>发到今日共鸣</span>
              </Button>
            )}
            {onSelectPrompt && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                motionPreset="none"
                onClick={() => onSelectPrompt(rhythm.askDayPrompt)}
              >
                让灵枢细解今日流日
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
