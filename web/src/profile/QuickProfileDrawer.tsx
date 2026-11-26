import { useMemo, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { OverlayShell } from "@/components/shared/OverlayShell";
import { cn } from "@/design/cn";
import { Icon } from "@/design/icons";
import { type UserProfile, getStoredProfiles, getActiveProfileId } from "./profileManager";
import { SAGE_CASES, sageToUserProfile } from "./sageCaseData";
import { ALL_PROFILES, filterProfiles, profileCategories, ProfileBrowseControls } from "./ProfileBrowseControls";

interface QuickProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProfile: (profile: UserProfile) => void;
  onCreateNew?: () => void;
  onManage?: () => void;
  title?: string;
  /** A temporary chart or comparison slot may have no selected archive. */
  selectedId?: string | null;
  finalFocus?: () => HTMLElement | false | null;
}

const SAGE_PROFILES = SAGE_CASES.map(sageToUserProfile);

export function QuickProfileDrawer({ isOpen, onClose, onSelectProfile, onCreateNew, onManage,
  title = "切换档案", selectedId, finalFocus }: QuickProfileDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  return (
    <ResponsiveDialog open={isOpen} label={title} onClose={onClose} initialFocus={closeRef} finalFocus={finalFocus}
      className="flex w-full max-w-lg flex-col">
      <QuickProfileList title={title} onClose={onClose} onSelectProfile={onSelectProfile}
        onCreateNew={onCreateNew} onManage={onManage} selectedId={selectedId} closeRef={closeRef} />
    </ResponsiveDialog>
  );
}

function QuickProfileList({ title, onClose, onSelectProfile, onCreateNew, onManage, selectedId, closeRef }:
  Omit<QuickProfileDrawerProps, "isOpen" | "finalFocus"> & { closeRef: Ref<HTMLButtonElement> }) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState(ALL_PROFILES);
  const [profiles] = useState(getStoredProfiles);
  const categories = useMemo(() => profileCategories(profiles, ["先贤案例"]), [profiles]);
  const currentId = selectedId === undefined ? getActiveProfileId() : selectedId ?? "";
  const list = useRef<HTMLDivElement>(null);
  const filtered = useMemo(() => {
    const ids = new Set(profiles.map(({ id }) => id));
    const includeCases = category === "先贤案例" || (category === ALL_PROFILES && search.trim());
    const cases = SAGE_PROFILES.filter(({ id }) => !ids.has(id) && (includeCases || id === currentId));
    return filterProfiles([...profiles, ...cases], search, category, currentId);
  }, [profiles, category, search, currentId]);

  return (
    <OverlayShell variant="plain" headClassName="shrink-0 py-1.5"
      title={<h2 aria-hidden="true" className="font-[family-name:var(--xy-font-display)] text-lg font-semibold">{title}</h2>}
      close={<Button ref={closeRef} variant="ghost" size="icon" type="button" onClick={onClose} aria-label="关闭档案选择">
        <Icon name="close" size={18} />
      </Button>}
      bodyClassName="flex min-h-0 flex-col overflow-hidden p-0"
      footerClassName="flex shrink-0 justify-end gap-2 px-4 py-3"
      footer={(onManage || onCreateNew) && <>
        {onManage && <Button variant="outline" type="button" className="flex-1" onClick={() => { onClose(); onManage(); }}>管理档案</Button>}
        {onCreateNew && <Button type="button" className="flex-1" onClick={() => { onClose(); onCreateNew(); }}>
          <Icon name="plus" size={16} />新建档案
        </Button>}
      </>}>
      <div className="shrink-0 border-b border-xy-border">
        <ProfileBrowseControls search={search} category={category} categories={categories}
          onSearchChange={(value) => { if (list.current) list.current.scrollTop = 0; setSearch(value); }}
          onCategoryChange={(value) => { if (list.current) list.current.scrollTop = 0; setCategory(value); }} />
      </div>
      <div ref={list} className="grid min-h-0 content-start gap-1.5 overflow-y-auto overscroll-contain px-4 py-3" role="list" aria-label="匹配档案">
        {filtered.map(profile => {
          const isCurrent = profile.id === currentId;
          return (
            <div key={profile.id} role="listitem" className="min-w-0">
              <Button variant="outline" type="button" aria-current={isCurrent ? "true" : undefined}
                className={cn("quick-profile-card h-auto w-full min-w-0 justify-start gap-3 px-3 py-2.5 text-start whitespace-normal [touch-action:manipulation]",
                  isCurrent && "border-xy-accent bg-xy-accent-soft text-xy-text")}
                onClick={() => { onClose(); onSelectProfile(profile); }}>
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg border border-xy-border bg-xy-accent-soft text-xy-accent">
                  {Array.from(profile.name)[0] || <Icon name="user" size={17} />}
                </span>
                <span className="grid min-w-0 flex-1 gap-1">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <strong className="min-w-0 wrap-anywhere text-base leading-snug">{profile.name}</strong>
                    {profile.category && <span className="wrap-anywhere text-xs text-xy-text-secondary">{profile.category}</span>}
                  </span>
                  <span className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs leading-snug text-xy-text-secondary">
                    <span className="tabular-nums">{profile.date} {profile.time.slice(0, 5)}</span>
                    {profile.cityName && <span className="wrap-anywhere">{profile.cityName}</span>}
                  </span>
                </span>
                {isCurrent ? <span aria-hidden="true" className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-xy-accent">
                  <Icon name="check" size={14} />当前
                </span> : <Icon name="chevron" size={14} className="text-xy-text-secondary" />}
              </Button>
            </div>
          );
        })}
        {!filtered.length && <div role="status" className="px-2 py-7 text-center text-sm text-xy-text-secondary">未找到匹配的档案</div>}
      </div>
    </OverlayShell>
  );
}
