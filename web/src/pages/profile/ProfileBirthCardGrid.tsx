import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Compass, Copy, MessageSquare, Pencil, Star, Trash2 } from "lucide-react";
import { formatArchiveTime } from "../../archive/archiveWorkspacePrefs";
import type { computeProfileAstroPreview } from "../../profile/profileAstroPreview";
import type { UserProfile } from "../../profile/profileManager";

export type ProfileAstroPreviewResult = ReturnType<typeof computeProfileAstroPreview>;

export function ProfilePinButton({
  profile,
  small,
  onToggle,
}: {
  profile: UserProfile;
  small?: boolean;
  onToggle: (p: UserProfile) => void;
}) {
  return (
    <button
      type="button"
      className={`xy-aw-pin-btn ${small ? "is-sm " : ""}${profile.pinned ? "is-pinned" : ""}`}
      aria-label={profile.pinned ? `取消置顶 ${profile.name}` : `置顶 ${profile.name}`}
      aria-pressed={!small ? Boolean(profile.pinned) : undefined}
      title={!small ? (profile.pinned ? "取消置顶" : "置顶档案") : undefined}
      onClick={() => onToggle(profile)}
    >
      <Star size={small ? 12 : 14} aria-hidden="true" fill={profile.pinned ? "currentColor" : "none"} />
    </button>
  );
}

export function ProfileToolButtons({
  profile,
  showDelete,
  className,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  profile: UserProfile;
  showDelete: boolean;
  className: string;
  onEdit: (p: UserProfile) => void;
  onDuplicate?: (p: UserProfile) => void;
  onDelete: (p: UserProfile) => void;
}) {
  return (
    <div className={className}>
      <button
        type="button"
        className="xy-aw-tool-icon"
        aria-label={`编辑 ${profile.name}`}
        title="编辑档案"
        onClick={() => onEdit(profile)}
      >
        <Pencil size={13} aria-hidden="true" />
      </button>
      {onDuplicate && (
        <button
          type="button"
          className="xy-aw-tool-icon"
          aria-label={`复制 ${profile.name}`}
          title="复制副本"
          onClick={() => onDuplicate(profile)}
        >
          <Copy size={13} aria-hidden="true" />
        </button>
      )}
      {showDelete && (
        <button
          type="button"
          className="xy-aw-tool-icon is-danger"
          aria-label={`删除 ${profile.name}`}
          title="删除档案"
          onClick={() => onDelete(profile)}
        >
          <Trash2 size={13} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function ProfileBirthCardGrid({
  profiles,
  totalCount,
  activeId,
  selectedIds,
  confirmId,
  previewMap,
  onToggleSelect,
  onSelect,
  onEdit,
  onDuplicate,
  onTogglePin,
  onUseForChart,
  onAskProfile,
  onRequestDelete,
  onConfirmDelete,
  onCancelDelete,
}: {
  profiles: UserProfile[];
  totalCount: number;
  activeId: string;
  selectedIds: string[];
  confirmId: string | null;
  previewMap: Map<string, ProfileAstroPreviewResult>;
  onToggleSelect: (id: string) => void;
  onSelect: (profile: UserProfile) => void;
  onEdit: (profile: UserProfile) => void;
  onDuplicate?: (profile: UserProfile) => void;
  onTogglePin?: (profile: UserProfile) => void;
  onUseForChart: (profile: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onRequestDelete: (profile: UserProfile) => void;
  onConfirmDelete: (profile: UserProfile) => void;
  onCancelDelete: () => void;
}) {
  return (
    <div className="xy-aw-profile-grid">
      {profiles.map((profile) => {
        const isActive = profile.id === activeId;
        const isSelected = selectedIds.includes(profile.id);
        const preview = previewMap.get(profile.id);
        const genderLabel = profile.gender === "female" ? "坤造" : "乾造";
        const recentInfo = profile.lastUsedAt ? formatArchiveTime(profile.lastUsedAt) : null;

        return (
          <article
            key={profile.id}
            className={`xy-aw-profile-card ${isActive ? "is-active" : ""} ${isSelected ? "is-selected" : ""}`}
          >
            <div className="xy-aw-card-top">
              <div className="xy-aw-check-label" title="勾选用于双人合盘或批量导出">
                <Checkbox
                  className="xy-aw-checkbox"
                  checked={isSelected}
                  onCheckedChange={() => onToggleSelect(profile.id)}
                  aria-label={`选择档案 ${profile.name}`}
                />
              </div>

              <span className="xy-aw-avatar" data-gender={profile.gender} aria-hidden="true">
                {Array.from(profile.name)[0] || "命"}
              </span>

              <div className="xy-aw-card-identity">
                <div className="xy-aw-card-title-row">
                  <strong className="xy-aw-card-name">{profile.name}</strong>
                  {isActive && <span className="xy-aw-badge-active">当前主盘</span>}
                  <span className="xy-aw-badge-muted">{genderLabel}</span>
                  {profile.category && <span className="xy-aw-badge-muted">{profile.category}</span>}
                </div>
                <div className="xy-aw-card-datetime xy-telemetry-num">
                  <span>
                    {profile.date} {profile.time.slice(0, 5)}
                  </span>
                  <span className="xy-aw-sep" aria-hidden="true">
                    ·
                  </span>
                  <span>{profile.cityName || "未命名地点"}</span>
                  {preview && (
                    <>
                      <span className="xy-aw-sep" aria-hidden="true">
                        ·
                      </span>
                      <span>{preview.zodiac}</span>
                    </>
                  )}
                </div>
              </div>

              {onTogglePin && <ProfilePinButton profile={profile} onToggle={onTogglePin} />}
            </div>

            {preview && (
              <div className="xy-aw-telemetry-strip">
                <span className="xy-aw-bazi-pillars" title="公历实时四柱">
                  {preview.baziLine}
                </span>
                <span className="xy-aw-telemetry-sub">
                  {preview.lunarText} · 属{preview.shengxiao} · 真太阳时{" "}
                  <span className="xy-telemetry-num">{preview.trueSolarTime}</span>
                </span>
              </div>
            )}

            {(profile.notes || recentInfo) && (
              <div className="xy-aw-card-note-row">
                {profile.notes ? <p className="xy-aw-card-notes">{profile.notes}</p> : <span />}
                {recentInfo && (
                  <span className="xy-aw-recent-tag" title={`最近使用：${recentInfo.exact}`}>
                    {recentInfo.relative}
                  </span>
                )}
              </div>
            )}

            <div className="xy-aw-card-actions">
              <ShadcnButton
                variant="outline"
                size="compact"
                type="button"
                className="xy-aw-card-primary-btn max-md:h-[40px] max-md:min-h-[40px] max-md:px-3"
                onClick={() => onUseForChart(profile)}
              >
                <Compass size={13} aria-hidden="true" />
                <span>用它排盘</span>
              </ShadcnButton>

              {onAskProfile && (
                <ShadcnButton
                  variant="outline"
                  size="compact"
                  type="button"
                  className="xy-aw-card-secondary-btn max-md:h-[40px] max-md:min-h-[40px] max-md:px-2.5"
                  onClick={() => onAskProfile(profile)}
                >
                  <MessageSquare size={13} aria-hidden="true" />
                  <span>问策</span>
                </ShadcnButton>
              )}

              {!isActive && (
                <ShadcnButton
                  variant="ghost"
                  size="compact"
                  type="button"
                  className="xy-aw-card-set-btn max-md:h-[40px] max-md:min-h-[40px] max-md:px-2"
                  onClick={() => onSelect(profile)}
                >
                  设为当前
                </ShadcnButton>
              )}

              <ProfileToolButtons
                profile={profile}
                showDelete={totalCount > 1}
                className="xy-aw-card-tools"
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onDelete={onRequestDelete}
              />
            </div>

            {confirmId === profile.id && (
              <div className="xy-aw-inline-confirm" role="group" aria-label={`删除${profile.name}的确认`}>
                <span>确认删除“{profile.name}”？</span>
                <div className="xy-aw-inline-confirm-btns">
                  <ShadcnButton
                    variant="destructive"
                    size="compact"
                    type="button"
                    onClick={() => onConfirmDelete(profile)}
                  >
                    确认删除
                  </ShadcnButton>
                  <ShadcnButton variant="ghost" size="compact" type="button" onClick={onCancelDelete}>
                    取消
                  </ShadcnButton>
                </div>
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
