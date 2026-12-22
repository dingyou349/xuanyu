import {
  BookMarked,
  Cloud,
  Compass,
  Crown,
  FolderArchive,
  HardDrive,
  MessageSquare,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { AccountAvatar } from "../../auth/AccountAvatar";
import { Button as ShadcnButton } from "@/components/ui/button";
import { cloudArchivesEnabled } from "../../cloudCapabilities";
import { Icon } from "../../design/icons";
import type { UserProfile } from "../../profile/profileManager";
import type { Session } from "../../types";
import type { ProfileAstroPreviewResult } from "./ProfileBirthCardGrid";

export type ProfileTab = "profiles" | "charts" | "journal" | "sages";

export interface ProfileHeroStats {
  profileCount: number;
  savedChartCount: number | null;
  streakDays: number;
  accuratePercent: number | null;
  reviewedEntries: number;
}

export interface ProfileHeroCardProps {
  session: Session | null;
  activeProfile: UserProfile;
  activePreview?: ProfileAstroPreviewResult;
  stats: ProfileHeroStats;
  activeTab: ProfileTab;
  onSelectTab: (tab: ProfileTab) => void;
  onLogin: () => void;
  onOpenSettings: () => void;
  onOpenMember?: () => void;
  onCreateProfile: () => void;
  onEditActiveProfile: () => void;
  onChartActiveProfile: () => void;
  onAskActiveProfile?: () => void;
}

const PILLAR_LABELS = ["年柱", "月柱", "日柱", "时柱"] as const;

export function ProfileHeroCard({
  session,
  activeProfile,
  activePreview,
  stats,
  activeTab,
  onSelectTab,
  onLogin,
  onOpenSettings,
  onOpenMember,
  onCreateProfile,
  onEditActiveProfile,
  onChartActiveProfile,
  onAskActiveProfile,
}: ProfileHeroCardProps) {
  const displayName =
    session?.user.displayName ||
    (session?.user.username ? `@${session.user.username}` : session?.user.email || session?.user.phone) ||
    "本地档案模式";
  const accountSubtitle = session
    ? [session.user.email || session.user.phone || "已开启云端同步"].filter(Boolean).join(" · ")
    : "数据默认留在本机，无需登录即可使用";
  const pillars = activePreview?.baziLine ? activePreview.baziLine.trim().split(/\s+/).slice(0, 4) : [];
  const genderLabel = activeProfile.gender === "female" ? "坤造" : "乾造";
  const accuracyText =
    stats.accuratePercent !== null ? `${stats.accuratePercent}%` : stats.reviewedEntries > 0 ? "已复盘" : "待复盘";

  return (
    <section className="xy-prof-hero" aria-label="我的名片与主盘概览" data-testid="profile-hero-card">
      {/* 左侧 / 顶部：我的身份、云同步与 4 项核心数据速览 */}
      <div className="xy-ios-glass-surface xy-prof-hero-account">
        <div className="xy-prof-hero-id-row">
          <div className="xy-prof-hero-id-main">
            {session ? (
              <AccountAvatar
                className="xy-prof-hero-avatar"
                userId={session.user.id}
                name={displayName}
                fallback={<Icon name="user" size={20} />}
              />
            ) : (
              <span className="xy-prof-hero-avatar-orb" data-gender={activeProfile.gender} aria-hidden="true">
                {Array.from(activeProfile.name)[0] || "命"}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="xy-prof-hero-name-line">
                <h2 className="xy-prof-hero-name">{displayName}</h2>
                <span className={`xy-prof-sync-pill${session ? " is-cloud" : ""}`}>
                  {session ? (
                    <>
                      <Cloud size={11} aria-hidden="true" />
                      <span>云端同步</span>
                    </>
                  ) : (
                    <>
                      <HardDrive size={11} aria-hidden="true" />
                      <span>本机优先</span>
                    </>
                  )}
                </span>
              </div>
              <p className="xy-prof-hero-sub">{accountSubtitle}</p>
            </div>
          </div>

          <div className="xy-prof-hero-id-actions">
            {!session && (
              <ShadcnButton variant="outline" size="xs" type="button" onClick={onLogin}>
                <span>{cloudArchivesEnabled() ? "登录同步" : "登录"}</span>
              </ShadcnButton>
            )}
            {onOpenMember && (
              <ShadcnButton
                variant="ghost"
                size="xs"
                type="button"
                className="hidden sm:inline-flex"
                onClick={onOpenMember}
              >
                <Crown size={13} aria-hidden="true" />
                <span>会员</span>
              </ShadcnButton>
            )}
            <ShadcnButton
              type="button"
              variant="ghost"
              size="icon-sm"
              className="xy-prof-orb-btn"
              aria-label="打开账号与偏好设置"
              title="账号与偏好设置"
              onClick={onOpenSettings}
            >
              <Settings size={16} aria-hidden="true" />
            </ShadcnButton>
            <ShadcnButton
              type="button"
              variant="default"
              size="icon-sm"
              className="xy-prof-orb-btn md:hidden"
              aria-label="新建生辰档案"
              title="新建档案"
              onClick={onCreateProfile}
            >
              <Plus size={16} aria-hidden="true" />
            </ShadcnButton>
          </div>
        </div>

        <div className="xy-prof-kpi-grid" role="group" aria-label="档案数据概览">
          <button
            type="button"
            data-slot="glass-card"
            className={`xy-ios-glass-card xy-prof-kpi-tile${activeTab === "profiles" ? " is-current" : ""}`}
            onClick={() => onSelectTab("profiles")}
          >
            <span className="xy-prof-kpi-val xy-telemetry-num">{stats.profileCount}</span>
            <span className="xy-prof-kpi-label">
              <Users size={11} aria-hidden="true" />
              <span>关系册</span>
            </span>
          </button>

          <button
            type="button"
            data-slot="glass-card"
            className={`xy-ios-glass-card xy-prof-kpi-tile${activeTab === "charts" ? " is-current" : ""}`}
            onClick={() => onSelectTab("charts")}
          >
            <span className="xy-prof-kpi-val xy-telemetry-num">
              {stats.savedChartCount === null ? "—" : stats.savedChartCount}
            </span>
            <span className="xy-prof-kpi-label">
              <FolderArchive size={11} aria-hidden="true" />
              <span>已存命盘</span>
            </span>
          </button>

          <button
            type="button"
            data-slot="glass-card"
            className={`xy-ios-glass-card xy-prof-kpi-tile${activeTab === "journal" ? " is-current" : ""}`}
            onClick={() => onSelectTab("journal")}
          >
            <span className="xy-prof-kpi-val xy-telemetry-num">{stats.streakDays} 天</span>
            <span className="xy-prof-kpi-label">
              <BookMarked size={11} aria-hidden="true" />
              <span>连续观象</span>
            </span>
          </button>

          <button
            type="button"
            data-slot="glass-card"
            className={`xy-ios-glass-card xy-prof-kpi-tile${activeTab === "journal" ? " is-current" : ""}`}
            onClick={() => onSelectTab("journal")}
          >
            <span className="xy-prof-kpi-val xy-telemetry-num">{accuracyText}</span>
            <span className="xy-prof-kpi-label">
              <Sparkles size={11} aria-hidden="true" />
              <span>复盘吻合</span>
            </span>
          </button>
        </div>
      </div>

      {/* 右侧 / 下半：当前主盘实时命盘卡 */}
      <div className="xy-ios-glass-surface xy-prof-hero-chart">
        <div className="xy-prof-hero-chart-head">
          <button
            type="button"
            data-slot="card-trigger"
            className="xy-prof-hero-chart-id"
            aria-label={`当前主档案：${activeProfile.name}`}
            title="点击编辑当前主盘资料"
            onClick={onEditActiveProfile}
          >
            <span className="xy-prof-main-badge">当前主盘</span>
            <strong className="xy-prof-chart-name">{activeProfile.name}</strong>
            <span className="xy-prof-meta-chip">{genderLabel}</span>
            {activePreview && <span className="xy-prof-meta-chip">{activePreview.zodiac}</span>}
          </button>

          <ShadcnButton
            type="button"
            variant="ghost"
            size="xs"
            className="xy-prof-hero-edit-btn"
            aria-label="编辑当前主盘"
            onClick={onEditActiveProfile}
          >
            <Pencil size={12} aria-hidden="true" />
            <span>编辑</span>
          </ShadcnButton>
        </div>

        <p className="xy-prof-hero-birthline xy-telemetry-num">
          <span>
            {activeProfile.date} {activeProfile.time.slice(0, 5)}
          </span>
          <span aria-hidden="true">·</span>
          <span>{activeProfile.cityName || "未命名地点"}</span>
          {activePreview && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {activePreview.lunarText} · 属{activePreview.shengxiao}
              </span>
            </>
          )}
        </p>

        {pillars.length === 4 && (
          <div className="xy-prof-pillars-row" aria-label="当前主盘四柱八字">
            {pillars.map((pillar, idx) => (
              <div key={PILLAR_LABELS[idx]} className="xy-prof-pillar-pill">
                <span className="xy-prof-pillar-k">{PILLAR_LABELS[idx]}</span>
                <strong className="xy-prof-pillar-v">{pillar}</strong>
              </div>
            ))}
          </div>
        )}

        <div className="xy-prof-hero-actions">
          <ShadcnButton variant="default" size="sm" type="button" onClick={onChartActiveProfile}>
            <Compass size={14} aria-hidden="true" />
            <span>主盘排盘</span>
          </ShadcnButton>
          {onAskActiveProfile && (
            <ShadcnButton variant="outline" size="sm" type="button" onClick={onAskActiveProfile}>
              <MessageSquare size={14} aria-hidden="true" />
              <span>问灵枢</span>
            </ShadcnButton>
          )}
        </div>
      </div>
    </section>
  );
}
