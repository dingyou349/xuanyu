import { useMemo, useState } from "react";
import {
  BookMarked,
  CheckCircle2,
  Cloud,
  Download,
  Flame,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SearchField } from "@/components/ui/search-field";
import { useAuthSession } from "../../auth/useAuthSession";
import {
  downloadJournalMarkdown,
  type JournalSyncStatus,
} from "../../companion/journalCloudSync";
import {
  getJournalStats,
  getTodayCheckIn,
  MOOD_META,
  removeJournalEntry,
  updateJournalVerdict,
  useObservationJournal,
  VERDICT_META,
  type JournalVerdict,
} from "../../companion/observationJournalStore";
import type { UserProfile } from "../../profile/profileManager";
import { JournalHeatmapCalendar } from "./JournalHeatmapCalendar";
import {
  JournalInlineCheckInCard,
  JournalInlineNoteComposer,
} from "./ProfileJournalComposerCards";
import {
  useJournalCloudSyncQuery,
  useManualJournalSyncMutation,
} from "./profileQueries";
import "./profile-journal.css";

const VERDICT_ORDER: readonly JournalVerdict[] = ["accurate", "partial", "miss"];
type VerdictFilter = "all" | "pending" | JournalVerdict;

const FILTER_OPTIONS: ReadonlyArray<{ id: VerdictFilter; label: string }> = [
  { id: "all", label: "全部" },
  { id: "pending", label: "待复盘" },
  { id: "accurate", label: "吻合" },
  { id: "partial", label: "半准" },
  { id: "miss", label: "有偏差" },
];

export interface ProfileObservationJournalProps {
  activeProfile?: UserProfile;
  notice?: (message: string) => void;
}

export function ProfileObservationJournal({
  activeProfile,
  notice,
}: ProfileObservationJournalProps = {}) {
  const { authenticated } = useAuthSession();
  const journal = useObservationJournal();
  const stats = useMemo(() => getJournalStats(journal), [journal]);
  const todayCheckIn = useMemo(() => getTodayCheckIn(journal), [journal]);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>("all");
  const [keyword, setKeyword] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [verdictNoteDraft, setVerdictNoteDraft] = useState("");

  const syncQuery = useJournalCloudSyncQuery();
  const manualSyncMutation = useManualJournalSyncMutation();

  const syncStatus: JournalSyncStatus = !authenticated
    ? "local"
    : manualSyncMutation.isPending || syncQuery.isLoading
      ? "syncing"
      : (manualSyncMutation.data?.status ?? syncQuery.data?.status ?? "synced");

  const handleManualSync = async () => {
    await manualSyncMutation.mutateAsync();
  };

  const openVerdictNoteEditor = (entryId: string, existing?: string) => {
    setEditingNoteId(entryId);
    setVerdictNoteDraft(existing ?? "");
  };

  const commitVerdictNote = (entryId: string, verdict: JournalVerdict) => {
    updateJournalVerdict(entryId, verdict, verdictNoteDraft);
    setEditingNoteId(null);
    setVerdictNoteDraft("");
    notice?.("已保存复盘评语");
  };

  const visibleCheckIns = useMemo(() => {
    if (selectedDate) return journal.checkIns.filter((c) => c.date === selectedDate);
    return journal.checkIns.slice(0, 14);
  }, [journal.checkIns, selectedDate]);

  const visibleEntries = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return journal.entries.filter((entry) => {
      if (selectedDate && entry.date !== selectedDate) return false;
      if (verdictFilter === "pending" && entry.verdict) return false;
      if (verdictFilter !== "all" && verdictFilter !== "pending" && entry.verdict !== verdictFilter) return false;
      if (q && !`${entry.title} ${entry.summary} ${entry.verdictNote || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [journal.entries, keyword, selectedDate, verdictFilter]);

  return (
    <section className="xy-journal-section xy-prof-journal-ios" aria-label="我的观象手账与准验复盘">
      <header className="xy-journal-head">
        <div>
          <h2 className="xy-journal-title">
            <BookMarked className="size-4 text-xy-accent" aria-hidden="true" />
            <span>我的观象手账</span>
          </h2>
          <p className="xy-journal-sub">
            随时记录今日体感与推演笔记，隔日回头标出吻合度与复盘评语，逐步建立属于你自己的准验标尺。
          </p>
        </div>

        <div className="xy-journal-stats">
          <div className="xy-journal-stat">
            <span className="xy-journal-stat-val xy-telemetry-num">
              <Flame className="size-3.5 text-xy-accent" aria-hidden="true" />
              {stats.streakDays} 天
            </span>
            <span className="xy-journal-stat-label">连续观象</span>
          </div>
          <div className="xy-journal-stat">
            <span className="xy-journal-stat-val xy-telemetry-num">{stats.totalCheckIns}</span>
            <span className="xy-journal-stat-label">体感记录</span>
          </div>
          <div className="xy-journal-stat">
            <span className="xy-journal-stat-val xy-telemetry-num">
              {stats.accuratePercent !== null ? `${stats.accuratePercent}%` : "—"}
            </span>
            <span className="xy-journal-stat-label">复盘吻合度</span>
          </div>
        </div>
      </header>

      <JournalInlineCheckInCard
        todayCheckIn={todayCheckIn}
        activeProfile={activeProfile}
        notice={notice}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-xy-text-muted">
          <span className="inline-flex items-center gap-1">
            <Cloud className="size-3.5 text-xy-accent" aria-hidden="true" />
            {syncStatus === "synced"
              ? "已与云端合并同步"
              : syncStatus === "syncing"
                ? "正在同步观象手账…"
                : syncStatus === "error"
                  ? "本机已保存（稍后自动重试云端同步）"
                  : "本机离线保存（登录后自动跨设备同步）"}
          </span>
          {authenticated ? (
            <Button type="button" variant="ghost" size="xs" onClick={() => void handleManualSync()}>
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>立即同步</span>
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant={composerOpen ? "secondary" : "default"}
            size="xs"
            onClick={() => setComposerOpen((v) => !v)}
          >
            {composerOpen ? <X className="size-3.5" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />}
            <span>{composerOpen ? "收起笔记" : "记一笔手账"}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={journal.checkIns.length === 0 && journal.entries.length === 0}
            onClick={() => downloadJournalMarkdown(journal)}
          >
            <Download className="size-3.5" aria-hidden="true" />
            <span>导出 Markdown</span>
          </Button>
        </div>
      </div>

      {composerOpen ? (
        <JournalInlineNoteComposer
          activeProfile={activeProfile}
          notice={notice}
          onClose={() => setComposerOpen(false)}
        />
      ) : null}

      <JournalHeatmapCalendar
        checkIns={journal.checkIns}
        entries={journal.entries}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />

      {selectedDate ? (
        <div className="flex items-center gap-2 text-xs text-xy-text-secondary">
          <span>
            当前仅显示 <strong className="xy-telemetry-num text-xy-text">{selectedDate}</strong> 的记录
          </span>
          <Button type="button" variant="ghost" size="xs" onClick={() => setSelectedDate(null)}>
            <X className="size-3" aria-hidden="true" />
            <span>查看全部日期</span>
          </Button>
        </div>
      ) : null}

      {visibleCheckIns.length > 0 && (
        <div className="xy-journal-block">
          <h3 className="xy-journal-block-title">
            {selectedDate ? `${selectedDate} 体感记录` : "近期每日体感节律"}
          </h3>
          <div className="xy-journal-mood-strip">
            {visibleCheckIns.map((item) => (
              <div key={item.date} className="xy-journal-mood-card" data-mood={item.mood}>
                <div className="xy-journal-mood-top">
                  <span className="xy-telemetry-num">{item.date.slice(5)}</span>
                  <span className="xy-journal-mood-badge">{MOOD_META[item.mood].label}</span>
                </div>
                <span className="xy-journal-mood-theme">{item.rhythmTitle}</span>
                {item.note && <p className="xy-journal-mood-note">{item.note}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="xy-journal-block">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="xy-journal-block-title">
            收藏与准验复盘（{visibleEntries.length} / {journal.entries.length}）
          </h3>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="复盘状态筛选">
            {FILTER_OPTIONS.map((opt) => (
              <Button
                key={opt.id}
                type="button"
                variant={verdictFilter === opt.id ? "secondary" : "ghost"}
                size="xs"
                aria-label={`筛选：${opt.label}`}
                aria-pressed={verdictFilter === opt.id}
                onClick={() => setVerdictFilter(opt.id)}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {journal.entries.length > 0 ? (
          <SearchField
            size="sm"
            value={keyword}
            onValueChange={setKeyword}
            aria-label="筛选观象手账"
            placeholder="按关键词筛选手账标题、摘要或评语…"
            className="max-w-sm"
          />
        ) : null}

        {visibleEntries.length === 0 ? (
          <div className="xy-journal-empty">
            {journal.entries.length === 0 ? (
              <div className="flex flex-col items-center gap-2.5 text-center">
                <span>还没有观象笔记。点上方「记一笔手账」直接记录，或在问策与解盘时一键收藏到这里。</span>
                <Button type="button" variant="outline" size="xs" onClick={() => setComposerOpen(true)}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  <span>现在记第一笔</span>
                </Button>
              </div>
            ) : (
              "当前筛选条件下没有手账记录，可以切换日期或清除关键词查看全部。"
            )}
          </div>
        ) : (
          <div className="xy-journal-entry-list">
            {visibleEntries.map((entry) => {
              const isEditingNote = editingNoteId === entry.id;
              return (
                <article key={entry.id} className="xy-ios-glass-card xy-journal-entry-card">
                  <div className="xy-journal-entry-top">
                    <div className="min-w-0">
                      <span className="xy-journal-entry-source">
                        {entry.source === "daily_draw"
                          ? "今日一签"
                          : entry.source === "ai_turn"
                            ? "问策解盘"
                            : "排盘笔记"}
                      </span>
                      <span className="xy-journal-entry-date xy-telemetry-num">{entry.date}</span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      motionPreset="none"
                      aria-label={`删除手账记录：${entry.title}`}
                      onClick={() => removeJournalEntry(entry.id)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <h4 className="xy-journal-entry-title">{entry.title}</h4>
                  <p className="xy-journal-entry-summary">{entry.summary}</p>

                  {entry.verdictNote && !isEditingNote ? (
                    <p className="xy-prof-verdict-note">复盘评语：{entry.verdictNote}</p>
                  ) : null}

                  <div className="xy-journal-verdict-row" role="group" aria-label="事后准验复盘">
                    <span className="xy-journal-verdict-label">
                      {entry.verdict ? (
                        <>
                          <CheckCircle2 className="size-3.5 text-xy-accent" aria-hidden="true" />
                          <span>已复盘：{VERDICT_META[entry.verdict].label}</span>
                        </>
                      ) : (
                        <span>事后验证：这条准吗？</span>
                      )}
                    </span>
                    <div className="xy-journal-verdict-btns">
                      {VERDICT_ORDER.map((v) => {
                        const active = entry.verdict === v;
                        return (
                          <button
                            key={v}
                            type="button"
                            aria-pressed={active}
                            className={`xy-journal-verdict-btn${active ? " is-active" : ""}`}
                            onClick={() => updateJournalVerdict(entry.id, v)}
                          >
                            {VERDICT_META[v].label}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        className="xy-journal-verdict-btn"
                        aria-label={entry.verdictNote ? "编辑复盘评语" : "写复盘评语"}
                        onClick={() =>
                          isEditingNote
                            ? setEditingNoteId(null)
                            : openVerdictNoteEditor(entry.id, entry.verdictNote)
                        }
                      >
                        <MessageSquarePlus className="inline size-3 mr-1 align-[-2px]" aria-hidden="true" />
                        <span>{entry.verdictNote ? "改评语" : "写评语"}</span>
                      </button>
                    </div>
                  </div>

                  {isEditingNote ? (
                    <div className="xy-prof-verdict-editor">
                      <Input
                        value={verdictNoteDraft}
                        onChange={(e) => setVerdictNoteDraft(e.target.value)}
                        aria-label="复盘评语内容"
                        placeholder="写下事后实际发生的情况与验证心得…"
                        maxLength={200}
                        className="flex-1"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            commitVerdictNote(entry.id, entry.verdict ?? "accurate");
                          }
                        }}
                      />
                      <Button
                        type="button"
                        variant="default"
                        size="xs"
                        onClick={() => commitVerdictNote(entry.id, entry.verdict ?? "accurate")}
                      >
                        保存评语
                      </Button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
