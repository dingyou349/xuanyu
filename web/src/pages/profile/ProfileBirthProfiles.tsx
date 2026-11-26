import { Button as ShadcnButton } from "@/components/ui/button";
import { HolographicLayers } from "@/components/ui/holographic-surface";
import { useId, useMemo, useState } from "react";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import type { UserProfile } from "../../profile/profileManager";
import { getZodiacSign } from "../../profile/profileManager";
import { ALL_PROFILES, filterProfiles, profileCategories, ProfileBrowseControls } from "../../profile/ProfileBrowseControls";

export function ProfileBirthProfiles({
  profiles,
  activeId,
  onSelect,
  onEdit,
  onDelete,
  onUseForChart,
  onAdd,
  onOpenSages,
}: {
  profiles: UserProfile[];
  activeId: string;
  onSelect: (profile: UserProfile) => void;
  onEdit: (profile: UserProfile) => void;
  onDelete: (profile: UserProfile) => void;
  onUseForChart: (profile: UserProfile) => void;
  onAdd: () => void;
  onOpenSages?: () => void;
}) {
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);
  const actionId = useId();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL_PROFILES);
  const categories = useMemo(() => profileCategories(profiles), [profiles]);
  const visible = useMemo(() => filterProfiles(profiles, search, category, activeId), [profiles, search, category, activeId]);

  return (
    <section aria-label="生辰档案">
      <div className="xy-profile-section-title">
        <h2>常用生辰档案</h2>
        <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary xy-btn-sm" onClick={onAdd}>新建档案</ShadcnButton>
      </div>
      {profiles.length > 0 && <ProfileBrowseControls search={search} category={category} categories={categories}
        onSearchChange={setSearch} onCategoryChange={setCategory} />}
      {!profiles.length ? (
        <div className="xy-empty" role="status">
          <strong>还没有生辰档案</strong>
          <p>新建一份出生数据后，就可以用它起盘、保存到本地档案库，或继续追问。</p>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary xy-btn-md xy-empty-action" onClick={onAdd}>
            新建第一个档案
          </ShadcnButton>
        </div>
      ) : null}
      {profiles.length > 0 && !visible.length && <p className="profile-empty-results" role="status">未找到匹配的档案</p>}
      <div className="xy-profile-list">
        {visible.map((profile) => (
          <article key={profile.id} className={`xy-birth-card ${profile.id === activeId ? "is-active" : ""}`}>
            <span className="xy-profile-avatar" aria-hidden="true">{profile.name.slice(0, 1)}</span>
            <div className="xy-birth-copy">
              <strong><span>{profile.name}</span>{profile.id === activeId ? " · 当前" : ""}</strong>
              <small>
                {getZodiacSign(profile.date)} · {profile.date} {profile.time} · {profile.cityName || "未命名地点"}
              </small>
            </div>
            <div className="xy-birth-actions">
              <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary xy-btn-sm xy-birth-chart" onClick={() => onUseForChart(profile)}>用它排盘</ShadcnButton>
              {phone && <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" aria-expanded={expandedId === profile.id}
                aria-controls={`${actionId}-${profile.id}`} onClick={() => {
                  setConfirmId(null);
                  setExpandedId(expandedId === profile.id ? null : profile.id);
                }}>更多操作</ShadcnButton>}
              <div className="xy-birth-secondary" id={`${actionId}-${profile.id}`} hidden={phone && expandedId !== profile.id}>
                <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" onClick={() => { onSelect(profile); setExpandedId(null); }}>设为当前</ShadcnButton>
                <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" onClick={() => onEdit(profile)}>管理档案</ShadcnButton>
                <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" onClick={() => setConfirmId(profile.id)}>删除</ShadcnButton>
              </div>
            </div>
            {confirmId === profile.id && <div className="xy-birth-confirm" role="group" aria-label={`删除${profile.name}的确认`}>
              <p>确认删除“{profile.name}”的生辰档案？</p>
              <ShadcnButton variant="destructive" size="sm" type="button" onClick={() => { onDelete(profile); setConfirmId(null); setExpandedId(null); }}>确认删除</ShadcnButton>
              <ShadcnButton variant="ghost" size="sm" type="button" onClick={() => setConfirmId(null)}>取消</ShadcnButton>
            </div>}
          </article>
        ))}
      </div>
      {onOpenSages ? (
        <div className="xy-holographic-slot mt-(--xy-space-4)">
          <div className="xy-profile-card xy-profile-nudge xy-holographic-card"
            role="complementary" aria-label="先贤案例探索推荐">
            <HolographicLayers />
            <div className="xy-profile-copy">
              <strong>想看看古人的盘？</strong>
              <p>先贤案例库收录帝王、宗师与科学家的出生数据，可一键导入排盘。</p>
            </div>
            <ShadcnButton variant="outline" size="sm" type="button" className="xy-profile-nudge-action" onClick={onOpenSages}>
              浏览先贤案例库
            </ShadcnButton>
          </div>
        </div>
      ) : null}
    </section>
  );
}
