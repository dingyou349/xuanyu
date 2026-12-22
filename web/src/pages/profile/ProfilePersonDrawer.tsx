import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  Cake,
  ChevronRight,
  Compass,
  FolderArchive,
  HeartHandshake,
  MessageSquare,
  Pencil,
} from "lucide-react";
import { SlideDrawer } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { getChatSessions } from "../../aiModelService";
import { archiveKindLabel, formatArchiveTime } from "../../archive/archiveWorkspacePrefs";
import { archiveRepository } from "../../archive/repository";
import type { ArchiveSummary } from "../../archive/types";
import { useObservationJournal, VERDICT_META } from "../../companion/observationJournalStore";
import { requestRestoreOracleChat } from "../../mobile/mobileHomeBridge";
import { consumeSharedElementZoom } from "../../design/sharedElementMorph";
import type { UserProfile } from "../../profile/profileManager";
import { navigateAppPath } from "../../routes/router";
import type { ResultProvenance, SavedCalculation } from "../../types";
import type { ProfileAstroPreviewResult } from "./ProfileBirthCardGrid";
import { findUpcomingBirthdays } from "./UpcomingBirthStrip";

export interface ProfilePersonDrawerProps {
  profile: UserProfile | null;
  preview?: ProfileAstroPreviewResult;
  isActive: boolean;
  onClose: () => void;
  onEdit: (profile: UserProfile) => void;
  onUseForChart: (profile: UserProfile, preferredKind?: string) => void;
  onCompareWithActive?: (profile: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onOpenSavedChart?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
}

const QUICK_TECHNIQUES: readonly { kind: string; label: string }[] = [
  { kind: "bazi", label: "八字" },
  { kind: "ziwei", label: "紫微" },
  { kind: "astrology", label: "占星" },
  { kind: "qizheng", label: "七政" },
];

const PILLAR_NAMES = ["年", "月", "日", "时"] as const;

/**
 * iOS 27 Glass Contact Sheet for a single person:
 * Unifies birth telemetry, 1-tap multi-technique launch, solar-return countdown,
 * linked saved charts from local archive, observation journal entries, and chat threads.
 */
export function ProfilePersonDrawer({
  profile,
  preview,
  isActive,
  onClose,
  onEdit,
  onUseForChart,
  onCompareWithActive,
  onAskProfile,
  onOpenSavedChart,
}: ProfilePersonDrawerProps) {
  const journal = useObservationJournal();
  const [savedCharts, setSavedCharts] = useState<ArchiveSummary[]>([]);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!profile) return;
    let anim: Animation | null = null;
    const rafId = window.requestAnimationFrame(() => {
      const sheet = bodyRef.current?.closest<HTMLElement>(".xy-prof-person-sheet") ?? bodyRef.current;
      anim = consumeSharedElementZoom(sheet, ".xy-prof-person-sheet", 280);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      anim?.cancel();
    };
  }, [profile]);

  useEffect(() => {
    if (!profile) {
      setSavedCharts([]);
      return;
    }
    let alive = true;
    const nameKey = profile.name.trim().toLowerCase();
    const dateKey = profile.date?.trim() || "";
    void archiveRepository
      .listLocal("")
      .then((rows) => {
        if (!alive) return;
        const matched = rows
          .filter((row) => {
            const hay = `${row.name} ${row.notesPreview || ""} ${row.group || ""}`.toLowerCase();
            if (nameKey.length >= 2 && hay.includes(nameKey)) return true;
            if (dateKey && hay.includes(dateKey)) return true;
            return false;
          })
          .slice(0, 8);
        setSavedCharts(matched);
      })
      .catch(() => {
        if (alive) setSavedCharts([]);
      });
    return () => {
      alive = false;
    };
  }, [profile]);

  const birthdayInfo = useMemo(() => {
    if (!profile) return null;
    const found = findUpcomingBirthdays([profile], new Date(), 366)[0];
    return found ?? null;
  }, [profile]);

  const relatedEntries = useMemo(() => {
    if (!profile) return [];
    const nameKey = profile.name.trim();
    return journal.entries
      .filter(
        (entry) =>
          entry.profileId === profile.id ||
          (nameKey.length >= 2 && `${entry.title} ${entry.summary}`.includes(nameKey)),
      )
      .slice(0, 12);
  }, [journal.entries, profile]);

  const relatedChats = useMemo(() => {
    if (!profile) return [];
    const nameKey = profile.name.trim();
    const sessions = getChatSessions().filter((s) => !s.archived && s.messages.length > 0);
    return sessions
      .filter((s) => {
        if (nameKey.length >= 2 && s.title.includes(nameKey)) return true;
        return nameKey.length >= 2 && s.messages.some((m) => m.content.includes(nameKey));
      })
      .slice(0, 8);
  }, [profile]);

  const handleOpenSaved = async (summary: ArchiveSummary) => {
    if (!onOpenSavedChart || openingId) return;
    setOpeningId(summary.id);
    try {
      const full = await archiveRepository.getLocal(summary.id);
      if (full?.chart) {
        onOpenSavedChart(full.chart, { origin: "local", id: full.id });
        onClose();
      }
    } finally {
      setOpeningId(null);
    }
  };

  const pillars = preview?.baziLine ? preview.baziLine.trim().split(/\s+/).slice(0, 4) : [];

  return (
    <SlideDrawer
      open={Boolean(profile)}
      onClose={onClose}
      placement="right"
      width={460}
      aria-label={profile ? `${profile.name} 的单人关系时间线` : "单人关系详情"}
      title={profile ? profile.name : ""}
      subtitle={
        profile
          ? `${profile.gender === "female" ? "坤造" : "乾造"}${profile.category ? ` · ${profile.category}` : ""}${isActive ? " · 当前主盘" : ""}`
          : undefined
      }
      className="xy-prof-person-sheet"
    >
      {profile ? (
        <div ref={bodyRef} className="xy-prof-person-body" data-testid="profile-person-drawer">
          {/* 1. 身份与四柱速览（Inset Grouped） */}
          <div className="xy-ios-group xy-prof-person-summary">
            <div className="xy-prof-person-identity">
              <span className="xy-aw-avatar xy-prof-person-avatar" data-gender={profile.gender} aria-hidden="true">
                {Array.from(profile.name)[0] || "命"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="xy-telemetry-num text-xs text-xy-text">
                  {profile.date} {profile.time.slice(0, 5)} · {profile.cityName || "未命名地点"}
                </p>
                {preview ? (
                  <p className="mt-1 text-xs text-xy-text-secondary">
                    {preview.lunarText} · 属{preview.shengxiao} · {preview.zodiac} · 真太阳时{" "}
                    <span className="xy-telemetry-num">{preview.trueSolarTime}</span>
                  </p>
                ) : null}
              </div>
            </div>

            {pillars.length === 4 ? (
              <div className="xy-prof-person-pillars">
                {pillars.map((pillar, idx) => (
                  <div key={PILLAR_NAMES[idx]} className="xy-prof-pillar-pill">
                    <span className="xy-prof-pillar-k">{PILLAR_NAMES[idx]}柱</span>
                    <strong className="xy-prof-pillar-v">{pillar}</strong>
                  </div>
                ))}
              </div>
            ) : null}

            {birthdayInfo ? (
              <div className="xy-prof-person-birthday">
                <Cake size={13} className="text-xy-accent shrink-0" aria-hidden="true" />
                <span>
                  {birthdayInfo.daysUntil === 0
                    ? `今日生辰（${birthdayInfo.monthDayLabel}）· 太阳返照开启`
                    : `距下次生辰与太阳返照（${birthdayInfo.monthDayLabel}）还有 ${birthdayInfo.daysUntil} 天`}
                </span>
              </div>
            ) : null}
          </div>

          {/* 2. 主操作 + 快捷多技法直达 */}
          <div className="xy-ios-section">
            <div className="xy-ios-group-header">快捷排盘与研判</div>
            <div className="xy-prof-person-actions">
              <Button
                type="button"
                variant="default"
                size="sm"
                onClick={() => {
                  onUseForChart(profile);
                  onClose();
                }}
              >
                <Compass className="size-3.5" aria-hidden="true" />
                <span>排盘</span>
              </Button>
              {!isActive && onCompareWithActive ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onCompareWithActive(profile);
                    onClose();
                  }}
                >
                  <HeartHandshake className="size-3.5" aria-hidden="true" />
                  <span>与我合盘</span>
                </Button>
              ) : null}
              {onAskProfile ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onAskProfile(profile);
                    onClose();
                  }}
                >
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  <span>问灵枢</span>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onEdit(profile);
                  onClose();
                }}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                <span>编辑资料</span>
              </Button>
            </div>

            <div className="xy-prof-quick-tech-row" role="group" aria-label="直达常用排盘技法">
              {QUICK_TECHNIQUES.map((tech) => (
                <button
                  key={tech.kind}
                  type="button"
                  className="xy-prof-quick-tech-chip"
                  onClick={() => {
                    onUseForChart(profile, tech.kind);
                    onClose();
                  }}
                >
                  <span>直达{tech.label}</span>
                  <ChevronRight size={12} aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>

          {/* 3. 个人备注 */}
          {profile.notes ? (
            <div className="xy-ios-section">
              <div className="xy-ios-group-header">档案备注</div>
              <div className="xy-ios-group">
                <p className="m-0 px-3.5 py-3 text-xs leading-relaxed text-xy-text-secondary">
                  {profile.notes}
                </p>
              </div>
            </div>
          ) : null}

          {/* 4. 关联已存命盘快照 */}
          <section className="xy-ios-section" aria-label="关联已存命盘">
            <div className="xy-ios-group-header">
              <span className="inline-flex items-center gap-1.5">
                <FolderArchive className="size-3.5 text-xy-accent" aria-hidden="true" />
                <span>关联已存命盘</span>
              </span>
              <span className="xy-telemetry-num">{savedCharts.length}</span>
            </div>
            {savedCharts.length === 0 ? (
              <div className="xy-ios-group">
                <p className="m-0 px-3.5 py-3 text-xs text-xy-text-muted">
                  暂无关联的已存命盘；排盘后点击「保存」即可归档于此随时回看。
                </p>
              </div>
            ) : (
              <div className="xy-ios-group">
                {savedCharts.map((item) => {
                  const timeInfo = formatArchiveTime(item.updatedAt);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!onOpenSavedChart || openingId === item.id}
                      className="xy-ios-group-row xy-prof-list-link"
                      onClick={() => void handleOpenSaved(item)}
                    >
                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="xy-prof-meta-chip">{archiveKindLabel(item.kind)}</span>
                          <span className="truncate text-xs font-medium text-xy-text">{item.name}</span>
                        </div>
                        <p className="xy-telemetry-num m-0 mt-1 text-[11px] text-xy-text-muted">
                          {timeInfo.relative}
                          {item.notesPreview ? ` · ${item.notesPreview}` : ""}
                        </p>
                      </div>
                      <ChevronRight size={14} className="text-xy-text-muted shrink-0" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 5. 关联观象手账 */}
          <section className="xy-ios-section" aria-label="关联观象手账">
            <div className="xy-ios-group-header">
              <span className="inline-flex items-center gap-1.5">
                <BookMarked className="size-3.5 text-xy-accent" aria-hidden="true" />
                <span>关联观象手账</span>
              </span>
              <span className="xy-telemetry-num">{relatedEntries.length}</span>
            </div>
            {relatedEntries.length === 0 ? (
              <div className="xy-ios-group">
                <p className="m-0 px-3.5 py-3 text-xs text-xy-text-muted">
                  暂无与「{profile.name}」关联的手账记录；在问策或观象手账中记录后会自动汇聚于此。
                </p>
              </div>
            ) : (
              <div className="xy-ios-group">
                {relatedEntries.map((entry) => (
                  <article key={entry.id} className="xy-ios-group-row flex-col items-stretch gap-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-xy-text-muted">
                      <span className="xy-telemetry-num">{entry.date}</span>
                      {entry.verdict ? (
                        <span className="text-xy-accent">复盘：{VERDICT_META[entry.verdict].label}</span>
                      ) : (
                        <span>待复盘</span>
                      )}
                    </div>
                    <p className="m-0 text-xs font-medium text-xy-text">{entry.title}</p>
                    <p className="m-0 line-clamp-2 text-xs text-xy-text-secondary">{entry.summary}</p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* 6. 关联历史问策 */}
          <section className="xy-ios-section" aria-label="关联历史问策">
            <div className="xy-ios-group-header">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="size-3.5 text-xy-accent" aria-hidden="true" />
                <span>关联问策记录</span>
              </span>
              <span className="xy-telemetry-num">{relatedChats.length}</span>
            </div>
            {relatedChats.length === 0 ? (
              <div className="xy-ios-group">
                <p className="m-0 px-3.5 py-3 text-xs text-xy-text-muted">
                  暂无直接提及「{profile.name}」的历史问策对话。
                </p>
              </div>
            ) : (
              <div className="xy-ios-group">
                {relatedChats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    className="xy-ios-group-row xy-prof-list-link"
                    onClick={() => {
                      requestRestoreOracleChat(chat.id);
                      onClose();
                      navigateAppPath("/home");
                    }}
                  >
                    <span className="truncate text-xs font-medium text-xy-text">
                      {chat.title || "灵枢问策"}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-xy-text-muted shrink-0">
                      <span className="xy-telemetry-num">{chat.messages.length} 条</span>
                      <ChevronRight size={13} aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}
    </SlideDrawer>
  );
}
