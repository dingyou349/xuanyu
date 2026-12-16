import { Button as ShadcnButton } from "@/components/ui/button";
import { Pencil, Star, Trash2 } from "lucide-react";
import type { RefObject } from "react";
import { ProfileBrowseControls } from "./ProfileBrowseControls";
import { getZodiacSign, type UserProfile } from "./profileManager";

export function ProfileListPane({
  profiles,
  visibleProfiles,
  activeId,
  profileSearch,
  profileCategory,
  categories,
  confirmDeleteId,
  profileBusy,
  profileListRef,
  onSearchChange,
  onCategoryChange,
  onSelect,
  onStartEditing,
  onToggleConfirmDelete,
  onConfirmDelete,
}: {
  profiles: UserProfile[];
  visibleProfiles: UserProfile[];
  activeId: string;
  profileSearch: string;
  profileCategory: string;
  categories: string[];
  confirmDeleteId: string | null;
  profileBusy: boolean;
  profileListRef: RefObject<HTMLDivElement | null>;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onSelect: (profile: UserProfile) => void;
  onStartEditing: (profile: UserProfile) => void;
  onToggleConfirmDelete: (id: string | null) => void;
  onConfirmDelete: (id: string) => void;
}) {
  return (
    <>
      <ProfileBrowseControls
        search={profileSearch}
        category={profileCategory}
        categories={categories}
        onSearchChange={onSearchChange}
        onCategoryChange={onCategoryChange}
        categoryLabel="档案分类筛选"
      />
      {visibleProfiles.length === 0 && (
        <p className="profile-empty-results mx-4 my-5 text-center text-xy-text-secondary" role="status">
          未找到匹配的档案
        </p>
      )}
      <div className="profile-cards-list" role="list" ref={profileListRef}>
        {visibleProfiles.map((p) => {
          const isSelected = p.id === activeId;
          const zodiac = getZodiacSign(p.date);
          const isConfirming = confirmDeleteId === p.id;
          return (
            <div
              key={p.id}
              className={`profile-card-item ${isSelected ? "active" : ""}`}
              role="listitem"
              onClick={() => onSelect(p)}
            >
              <div className="profile-card-main-row">
                <div className="profile-card-left">
                  <div className="profile-avatar" data-gender={p.gender} aria-hidden="true">
                    <span>{Array.from(p.name)[0] || (p.gender === "female" ? "坤" : "乾")}</span>
                  </div>
                  <div className="profile-meta">
                    <div className="profile-title-row">
                      {p.pinned && (
                        <Star size={12} className="text-xy-accent shrink-0" fill="currentColor" aria-hidden="true" />
                      )}
                      <strong className="profile-name">{p.name}</strong>
                      <span className="profile-zodiac-tag">{p.gender === "female" ? "坤造" : "乾造"}</span>
                      {p.category && <span className="profile-cat-badge">{p.category}</span>}
                      <span className="profile-zodiac-tag">{zodiac}</span>
                      {p.cityName && <span className="profile-city-tag">{p.cityName}</span>}
                    </div>
                    <div className="profile-datetime-row xy-telemetry-num">
                      <span>
                        {p.date} {p.time}
                      </span>
                      <span>(UTC {p.zone})</span>
                    </div>
                    {p.notes && <div className="profile-notes">{p.notes}</div>}
                  </div>
                </div>

                <div className="profile-card-right">
                  {isSelected ? (
                    <span className="profile-active-tag">✦ 当前使用</span>
                  ) : (
                    <ShadcnButton
                      variant="outline"
                      size="compact"
                      type="button"
                      className="profile-switch-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect(p);
                      }}
                    >
                      选择
                    </ShadcnButton>
                  )}
                  <div className="profile-item-tools">
                    <ShadcnButton
                      variant="ghost"
                      size="icon-sm"
                      type="button"
                      className="profile-tool-btn edit"
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartEditing(p);
                      }}
                      title="编辑档案"
                      aria-label="编辑档案"
                      data-profile-editor={p.id}
                    >
                      <Pencil aria-hidden="true" size={15} />
                    </ShadcnButton>
                    {profiles.length > 1 && (
                      <ShadcnButton
                        variant="ghost"
                        size="icon-sm"
                        type="button"
                        className="profile-tool-btn delete"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleConfirmDelete(isConfirming ? null : p.id);
                        }}
                        title="删除档案"
                        aria-label="删除档案"
                      >
                        <Trash2 aria-hidden="true" size={15} />
                      </ShadcnButton>
                    )}
                  </div>
                </div>
              </div>

              {isConfirming && (
                <div
                  className="profile-inline-delete-bar"
                  role="group"
                  aria-label={`确认删除 ${p.name}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  <span>确认删除“{p.name}”？</span>
                  <div className="profile-inline-delete-actions">
                    <ShadcnButton
                      variant="destructive"
                      size="compact"
                      type="button"
                      disabled={profileBusy}
                      onClick={() => onConfirmDelete(p.id)}
                    >
                      确认删除
                    </ShadcnButton>
                    <ShadcnButton
                      variant="ghost"
                      size="compact"
                      type="button"
                      onClick={() => onToggleConfirmDelete(null)}
                    >
                      取消
                    </ShadcnButton>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
