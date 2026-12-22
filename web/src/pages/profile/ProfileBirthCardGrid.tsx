import { Button as ShadcnButton } from "@/components/ui/button";
import { IosContextMenuCard, type IosContextMenuAction } from "@/components/motion/IosContextMenuCard";
import { IosSwipeActionRow, type IosSwipeActionItem } from "@/components/motion/IosSwipeActionRow";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Ellipsis,
  HeartHandshake,
  MessageSquare,
  Pencil,
  Star,
  Trash2,
} from "lucide-react";
import { formatArchiveTime } from "../../archive/archiveWorkspacePrefs";
import { armSharedMorphOrigin } from "../../design/sharedElementMorph";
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
      onClick={(e) => {
        e.stopPropagation();
        onToggle(profile);
      }}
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
  selectMode = false,
  selectedIds,
  previewMap,
  onToggleSelect,
  onSelect,
  onEdit,
  onDuplicate,
  onTogglePin,
  onUseForChart,
  onCompareWithActive,
  onAskProfile,
  onInspectPerson,
  onRequestDelete,
}: {
  profiles: UserProfile[];
  totalCount: number;
  activeId: string;
  selectMode?: boolean;
  selectedIds: string[];
  previewMap: Map<string, ProfileAstroPreviewResult>;
  onToggleSelect: (id: string) => void;
  onSelect: (profile: UserProfile) => void;
  onEdit: (profile: UserProfile) => void;
  onDuplicate?: (profile: UserProfile) => void;
  onTogglePin?: (profile: UserProfile) => void;
  onUseForChart: (profile: UserProfile, preferredKind?: string) => void;
  onCompareWithActive?: (profile: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onInspectPerson?: (profile: UserProfile) => void;
  onRequestDelete: (profile: UserProfile) => void;
}) {
  return (
    <div className="xy-prof-card-grid">
      {profiles.map((profile) => {
        const isActive = profile.id === activeId;
        const isSelected = selectedIds.includes(profile.id);
        const preview = previewMap.get(profile.id);
        const genderLabel = profile.gender === "female" ? "坤造" : "乾造";
        const recentInfo = profile.lastUsedAt ? formatArchiveTime(profile.lastUsedAt) : null;

        const handleCardActivate = (event: React.MouseEvent<HTMLButtonElement>) => {
          if (selectMode) {
            onToggleSelect(profile.id);
            return;
          }
          armSharedMorphOrigin(event.currentTarget.closest<HTMLElement>("article") ?? event.currentTarget, ".xy-prof-person-sheet");
          onInspectPerson?.(profile);
        };

        const swipeActions: IosSwipeActionItem[] = [];
        if (onTogglePin) {
          swipeActions.push({
            id: "pin",
            label: profile.pinned ? "取消" : "置顶",
            icon: <Star size={14} fill={profile.pinned ? "currentColor" : "none"} aria-hidden="true" />,
            tone: "amber",
            onAction: () => onTogglePin(profile),
          });
        }
        if (totalCount > 1) {
          swipeActions.push({
            id: "delete",
            label: "删除",
            icon: <Trash2 size={14} aria-hidden="true" />,
            tone: "danger",
            onAction: () => onRequestDelete(profile),
          });
        }

        const contextActions: IosContextMenuAction[] = [
          ...(onInspectPerson ? [{ id: "inspect", label: "查看详情", icon: <Clock size={15} />, onSelect: () => onInspectPerson(profile) }] : []),
          { id: "chart", label: "立即排盘", icon: <Compass size={15} />, onSelect: () => onUseForChart(profile) },
          ...(onTogglePin ? [{ id: "pin", label: profile.pinned ? "取消置顶" : "置顶档案", icon: <Star size={15} fill={profile.pinned ? "currentColor" : "none"} />, onSelect: () => onTogglePin(profile) }] : []),
          { id: "edit", label: "编辑档案", icon: <Pencil size={15} />, dividerBefore: true, onSelect: () => onEdit(profile) },
          ...(totalCount > 1 ? [{ id: "delete", label: "删除档案", icon: <Trash2 size={15} />, danger: true, dividerBefore: true, onSelect: () => onRequestDelete(profile) }] : []),
        ];

        return (
          <IosSwipeActionRow key={profile.id} disabled={selectMode} actions={swipeActions}>
          <IosContextMenuCard
            disabled={selectMode}
            title={profile.name}
            subtitle={`${genderLabel} · ${profile.date} ${profile.time.slice(0, 5)} · ${profile.cityName || "未命名地点"}`}
            actions={contextActions}
          >
          <article
            className={`xy-ios-glass-card xy-prof-contact-card ${isActive ? "is-active" : ""} ${isSelected ? "is-selected" : ""}`}
          >
            {/* 可点击主体：轻点直达 iOS 单人详情抽屉（选择态下直接切换勾选） */}
            <div className="xy-prof-card-body-wrap">
              {selectMode && (
                <div className="xy-aw-check-label" title="勾选用于双人合盘或批量导出">
                  <Checkbox
                    className="xy-aw-checkbox"
                    checked={isSelected}
                    onCheckedChange={() => onToggleSelect(profile.id)}
                    aria-label={`选择档案 ${profile.name}`}
                  />
                </div>
              )}

              <button
                type="button"
                data-slot="card-trigger"
                className="xy-prof-card-main-trigger"
                aria-label={selectMode ? `选择 ${profile.name}` : `查看 ${profile.name} 的单人详情与时间线`}
                onClick={handleCardActivate}
              >
                <div className="xy-aw-card-top">
                  <span className="xy-aw-avatar" data-gender={profile.gender} aria-hidden="true">
                    {Array.from(profile.name)[0] || "命"}
                  </span>

                  <div className="xy-aw-card-identity">
                    <div className="xy-aw-card-title-row">
                      <strong className="xy-aw-card-name">{profile.name}</strong>
                      {isActive && <span className="xy-aw-badge-active">主盘</span>}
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
                </div>

                {preview && (
                  <div className="xy-aw-telemetry-strip xy-prof-telemetry-strip">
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
              </button>

              {onTogglePin && !selectMode && (
                <div className="xy-prof-card-pin-slot">
                  <ProfilePinButton profile={profile} onToggle={onTogglePin} />
                </div>
              )}
            </div>

            {/* 极简 iOS 动作栏：2 个高频主操作 +「···」iOS 上下文菜单 */}
            <div className="xy-prof-card-footer">
              <div className="xy-prof-card-primary-actions">
                <ShadcnButton
                  variant="outline"
                  size="compact"
                  type="button"
                  className="xy-aw-card-primary-btn max-md:h-9 max-md:min-h-9 max-md:px-3"
                  onClick={() => onUseForChart(profile)}
                >
                  <Compass size={13} aria-hidden="true" />
                  <span>排盘</span>
                </ShadcnButton>

                {onAskProfile && (
                  <ShadcnButton
                    variant="outline"
                    size="compact"
                    type="button"
                    className="xy-aw-card-secondary-btn max-md:h-9 max-md:min-h-9 max-md:px-3"
                    onClick={() => onAskProfile(profile)}
                  >
                    <MessageSquare size={13} aria-hidden="true" />
                    <span>问策</span>
                  </ShadcnButton>
                )}
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <ShadcnButton
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      className="xy-prof-more-btn"
                      aria-label={`${profile.name} 的更多操作`}
                      title="更多操作"
                    >
                      <Ellipsis size={16} aria-hidden="true" />
                    </ShadcnButton>
                  }
                />
                <DropdownMenuContent>
                  {onInspectPerson && (
                    <DropdownMenuItem onClick={() => onInspectPerson(profile)}>
                      <Clock size={14} aria-hidden="true" />
                      <span>查看详情与时间线</span>
                    </DropdownMenuItem>
                  )}
                  {!isActive && onCompareWithActive && (
                    <DropdownMenuItem onClick={() => onCompareWithActive(profile)}>
                      <HeartHandshake size={14} aria-hidden="true" />
                      <span>与我合盘</span>
                    </DropdownMenuItem>
                  )}
                  {!isActive && (
                    <DropdownMenuItem onClick={() => onSelect(profile)}>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>设为当前主盘</span>
                    </DropdownMenuItem>
                  )}
                  {onTogglePin && (
                    <DropdownMenuItem onClick={() => onTogglePin(profile)}>
                      <Star size={14} aria-hidden="true" fill={profile.pinned ? "currentColor" : "none"} />
                      <span>{profile.pinned ? "取消置顶" : "置顶档案"}</span>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onEdit(profile)}>
                    <Pencil size={14} aria-hidden="true" />
                    <span>编辑档案</span>
                  </DropdownMenuItem>
                  {onDuplicate && (
                    <DropdownMenuItem onClick={() => onDuplicate(profile)}>
                      <Copy size={14} aria-hidden="true" />
                      <span>复制副本</span>
                    </DropdownMenuItem>
                  )}
                  {totalCount > 1 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-xy-danger focus:text-xy-danger"
                        onClick={() => onRequestDelete(profile)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>删除档案</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </article>
          </IosContextMenuCard>
          </IosSwipeActionRow>
        );
      })}
    </div>
  );
}
