import { useState } from "react";
import { Check, PenLine, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  MOOD_META,
  recordDailyCheckIn,
  saveJournalEntry,
  type DailyCheckInRecord,
  type DailyMood,
} from "../../companion/observationJournalStore";
import { useSolarTerm } from "../../design/useSolarTerm";
import { haptic } from "../../mobile/mobileHaptics";
import type { UserProfile } from "../../profile/profileManager";

const MOOD_ORDER: readonly DailyMood[] = ["smooth", "steady", "bumpy"];

export interface JournalInlineCheckInCardProps {
  todayCheckIn: DailyCheckInRecord | null;
  activeProfile?: UserProfile;
  notice?: (message: string) => void;
}

export function JournalInlineCheckInCard({
  todayCheckIn,
  activeProfile,
  notice,
}: JournalInlineCheckInCardProps) {
  const solarTerm = useSolarTerm();
  const [moodDraft, setMoodDraft] = useState<DailyMood>(() => todayCheckIn?.mood ?? "smooth");
  const [checkInNote, setCheckInNote] = useState(() => todayCheckIn?.note ?? "");
  const [savedFlash, setSavedFlash] = useState(false);

  const handleSaveCheckIn = () => {
    haptic("selection");
    recordDailyCheckIn({
      profileId: activeProfile?.id,
      mood: moodDraft,
      note: checkInNote,
      rhythmTitle: `${solarTerm.current.name} · ${solarTerm.current.pentads[0]}`,
    });
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1800);
    notice?.("已记下今日观象体感");
  };

  return (
    <div className="xy-ios-group xy-ios-glass-surface xy-prof-checkin-card" data-testid="journal-inline-checkin">
      <div className="xy-prof-checkin-head">
        <div className="flex items-center gap-2 min-w-0">
          <Sun size={15} className="text-xy-accent shrink-0" aria-hidden="true" />
          <strong className="text-sm font-semibold text-xy-text">今日体感打卡</strong>
          <span className="xy-prof-meta-chip">
            {solarTerm.current.name} · {solarTerm.current.traditionalColor}
          </span>
        </div>
        {todayCheckIn ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-xy-accent">
            <Check size={13} aria-hidden="true" />
            <span>今日已记 · {MOOD_META[todayCheckIn.mood].label}</span>
          </span>
        ) : (
          <span className="text-xs text-xy-text-muted">选一项今日状态</span>
        )}
      </div>

      <div className="xy-prof-mood-picker" role="radiogroup" aria-label="选择今日体感状态">
        {MOOD_ORDER.map((mood) => {
          const active = moodDraft === mood;
          return (
            <button
              key={mood}
              type="button"
              role="radio"
              aria-checked={active}
              data-slot="glass-card"
              className={`xy-ios-glass-card xy-prof-mood-pill${active ? " is-active" : ""}`}
              data-mood={mood}
              onClick={() => {
                haptic("selection");
                setMoodDraft(mood);
              }}
            >
              <span className="xy-prof-mood-pill-title">{MOOD_META[mood].label}</span>
              <span className="xy-prof-mood-pill-hint">{MOOD_META[mood].hint}</span>
            </button>
          );
        })}
      </div>

      <div className="xy-prof-checkin-form">
        <Input
          value={checkInNote}
          onChange={(e) => setCheckInNote(e.target.value)}
          aria-label="今日体感简记"
          placeholder="写一句今天的节奏、情绪或关键事件（选填）…"
          maxLength={120}
          className="flex-1"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleSaveCheckIn();
            }
          }}
        />
        <Button type="button" variant="default" size="sm" onClick={handleSaveCheckIn}>
          {savedFlash ? (
            <>
              <Check className="size-3.5" aria-hidden="true" />
              <span>已记下</span>
            </>
          ) : (
            <span>{todayCheckIn ? "更新打卡" : "记下今日体感"}</span>
          )}
        </Button>
      </div>
    </div>
  );
}

export interface JournalInlineNoteComposerProps {
  activeProfile?: UserProfile;
  notice?: (message: string) => void;
  onClose: () => void;
}

export function JournalInlineNoteComposer({
  activeProfile,
  notice,
  onClose,
}: JournalInlineNoteComposerProps) {
  const [entryTitle, setEntryTitle] = useState("");
  const [entrySummary, setEntrySummary] = useState("");

  const handleCreate = () => {
    const title = entryTitle.trim();
    const summary = entrySummary.trim();
    if (!title || !summary) return;
    haptic("selection");
    saveJournalEntry({
      profileId: activeProfile?.id,
      source: "chart_note",
      title,
      summary,
    });
    setEntryTitle("");
    setEntrySummary("");
    onClose();
    notice?.("已存入观象手账");
  };

  return (
    <div className="xy-ios-group xy-ios-glass-surface xy-prof-composer-card" data-testid="journal-inline-composer">
      <div className="flex items-center justify-between gap-2">
        <strong className="inline-flex items-center gap-1.5 text-sm font-semibold text-xy-text">
          <PenLine size={14} className="text-xy-accent" aria-hidden="true" />
          <span>新增观象笔记</span>
        </strong>
        {activeProfile ? <span className="xy-prof-meta-chip">关联：{activeProfile.name}</span> : null}
      </div>
      <Input
        value={entryTitle}
        onChange={(e) => setEntryTitle(e.target.value)}
        aria-label="手账标题"
        placeholder="标题（例如：本月事业节点观察、流年相位实证…）"
        maxLength={80}
      />
      <Textarea
        value={entrySummary}
        onChange={(e) => setEntrySummary(e.target.value)}
        aria-label="手账内容"
        placeholder="记下你的推演判断、事件细节或想法，过几天再回来标出吻合度…"
        rows={3}
        maxLength={420}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="xs" onClick={onClose}>
          取消
        </Button>
        <Button
          type="button"
          variant="default"
          size="xs"
          disabled={!entryTitle.trim() || !entrySummary.trim()}
          onClick={handleCreate}
        >
          存入观象手账
        </Button>
      </div>
    </div>
  );
}
