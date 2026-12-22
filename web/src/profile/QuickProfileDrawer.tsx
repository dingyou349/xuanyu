import "@/styles/modules/profile/profile-styles";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { Pencil, Star } from "lucide-react";
import { userNameClass } from "../locale/uiEnglish";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { Icon } from "@/design/icons";
import { haptic } from "@/mobile/mobileHaptics";
import { type UserProfile, getStoredProfiles, getActiveProfileId } from "./profileManager";
import { computeProfileAstroPreview } from "./profileAstroPreview";
import { SAGE_CASES, sageToUserProfile } from "./sageCaseData";
import { ALL_PROFILES, filterProfiles, profileCategories, ProfileBrowseControls } from "./ProfileBrowseControls";
import { PROFILE_CATEGORIES_CHANGED_EVENT } from "./profileCategoryStore";
import "./quick-profile-drawer.css";

interface QuickProfileDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectProfile: (profile: UserProfile) => void;
  onEditProfile?: (profile: UserProfile) => void;
  onCreateNew?: () => void;
  onManage?: () => void;
  title?: string;
  /** A temporary chart or comparison slot may have no selected archive. */
  selectedId?: string | null;
  /** Whether the current technique uses Chinese gender/four-pillar cues (false in Western/Vedic studios). */
  showChineseMeta?: boolean;
  finalFocus?: () => HTMLElement | false | null;
}

const SAGE_PROFILES = SAGE_CASES.map(sageToUserProfile);
const SAGE_ID_SET = new Set(SAGE_PROFILES.map((s) => s.id));

export function QuickProfileDrawer({
  isOpen,
  onClose,
  onSelectProfile,
  onEditProfile,
  onCreateNew,
  onManage,
  title = "切换档案",
  selectedId,
  showChineseMeta = true,
  finalFocus,
}: QuickProfileDrawerProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  return (
    <ResponsiveDialog
      open={isOpen}
      label={title}
      onClose={onClose}
      initialFocus={searchRef}
      finalFocus={finalFocus}
      className="xy-qpd-popup"
    >
      <QuickProfileList
        title={title}
        onClose={onClose}
        onSelectProfile={onSelectProfile}
        onEditProfile={onEditProfile}
        onCreateNew={onCreateNew}
        onManage={onManage}
        selectedId={selectedId}
        showChineseMeta={showChineseMeta}
        searchRef={searchRef}
      />
    </ResponsiveDialog>
  );
}

function QuickProfileList({
  title,
  onClose,
  onSelectProfile,
  onEditProfile,
  onCreateNew,
  onManage,
  selectedId,
  showChineseMeta = true,
  searchRef,
}: Omit<QuickProfileDrawerProps, "isOpen" | "finalFocus"> & { searchRef: Ref<HTMLInputElement> }) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [category, setCategory] = useState(ALL_PROFILES);
  const [profiles, setProfiles] = useState(getStoredProfiles);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const categories = useMemo(() => profileCategories(profiles, ["先贤案例"]), [profiles, categoryRevision]);
  const currentId = selectedId === undefined ? getActiveProfileId() : selectedId ?? "";
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      setProfiles(getStoredProfiles());
      setCategoryRevision((v) => v + 1);
    };
    window.addEventListener("xuanyu:profiles_changed", sync);
    window.addEventListener(PROFILE_CATEGORIES_CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("xuanyu:profiles_changed", sync);
      window.removeEventListener(PROFILE_CATEGORIES_CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const filtered = useMemo(() => {
    const ids = new Set(profiles.map(({ id }) => id));
    const includeCases = category === "先贤案例" || (category === ALL_PROFILES && Boolean(deferredSearch.trim()));
    const cases = SAGE_PROFILES.filter(({ id }) => !ids.has(id) && (includeCases || id === currentId));
    const matched = filterProfiles([...profiles, ...cases], deferredSearch, category, currentId);
    // Keep active first, then pinned, then most recently used
    return matched.toSorted((a, b) => {
      if (a.id === currentId && b.id !== currentId) return -1;
      if (b.id === currentId && a.id !== currentId) return 1;
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0);
    });
  }, [profiles, category, deferredSearch, currentId]);

  const previewMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeProfileAstroPreview>>();
    for (const p of filtered) {
      map.set(
        p.id,
        computeProfileAstroPreview({
          date: p.date,
          time: p.time,
          longitude: p.longitude,
          zone: p.zone,
          isDst: p.isDst,
        }),
      );
    }
    return map;
  }, [filtered]);

  const selectAndClose = (profile: UserProfile) => {
    haptic("selection");
    onClose();
    onSelectProfile(profile);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!filtered.length) return;
    const target = event.target as HTMLElement | null;
    // Do not hijack arrows inside the category radio group
    if (target?.getAttribute("role") === "radio") return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightIdx((prev) => {
        const next = prev < filtered.length - 1 ? prev + 1 : 0;
        list.current?.querySelectorAll<HTMLElement>("[data-qpd-item]")[next]?.scrollIntoView({ block: "nearest" });
        return next;
      });
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightIdx((prev) => {
        const next = prev > 0 ? prev - 1 : filtered.length - 1;
        list.current?.querySelectorAll<HTMLElement>("[data-qpd-item]")[next]?.scrollIntoView({ block: "nearest" });
        return next;
      });
    } else if (event.key === "Enter" && highlightIdx >= 0 && highlightIdx < filtered.length) {
      if (target?.tagName === "INPUT" || target?.closest("[data-qpd-list]")) {
        event.preventDefault();
        selectAndClose(filtered[highlightIdx]);
      }
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden" onKeyDown={handleKeyDown}>
      <header className="xy-qpd-header">
        <div className="xy-qpd-title-group">
          <h2 aria-hidden="true" className="xy-qpd-title">{title}</h2>
          <span className="xy-qpd-count xy-telemetry-num">{filtered.length}</span>
        </div>
        <div className="xy-qpd-header-actions">
          {onCreateNew ? (
            <button
              type="button"
              className="xy-qpd-new-btn"
              onClick={() => {
                haptic("selection");
                onClose();
                onCreateNew();
              }}
            >
              <Icon name="plus" size={13} aria-hidden="true" />
              <span>新建档案</span>
            </button>
          ) : null}
          <button
            type="button"
            className="xy-qpd-close-btn"
            aria-label="关闭档案选择"
            onClick={() => {
              haptic("light");
              onClose();
            }}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      </header>

      <div className="xy-qpd-browse-wrap">
        <ProfileBrowseControls
          search={search}
          category={category}
          categories={categories}
          searchInputRef={searchRef}
          onSearchChange={(value) => {
            if (list.current) list.current.scrollTop = 0;
            setHighlightIdx(-1);
            setSearch(value);
          }}
          onCategoryChange={(value) => {
            haptic("selection");
            if (list.current) list.current.scrollTop = 0;
            setHighlightIdx(-1);
            setCategory(value);
          }}
        />
      </div>

      <div ref={list} data-qpd-list className="xy-qpd-list" role="list" aria-label="匹配档案">
        {filtered.map((profile, idx) => {
          const isCurrent = profile.id === currentId;
          const isHighlighted = idx === highlightIdx;
          const isSage = SAGE_ID_SET.has(profile.id);
          const genderLabel = profile.gender === "female" ? "坤造" : "乾造";
          const preview = previewMap.get(profile.id);
          return (
            <div key={profile.id} role="listitem" data-qpd-item className="xy-qpd-row min-w-0">
              <button
                type="button"
                aria-current={isCurrent ? "true" : undefined}
                data-highlighted={isHighlighted ? "true" : undefined}
                className="quick-profile-card"
                onClick={() => selectAndClose(profile)}
              >
                <span aria-hidden="true" className="xy-qpd-avatar xuanyu-en-keep" data-gender={profile.gender}>
                  {Array.from(profile.name)[0] || <Icon name="user" size={17} />}
                </span>
                <span className="xy-qpd-card-copy">
                  <span className="xy-qpd-card-head">
                    {profile.pinned && (
                      <Star size={11} className="text-xy-accent shrink-0" fill="currentColor" aria-hidden="true" />
                    )}
                    <strong className={`xy-qpd-card-name${userNameClass(profile.name) ? ` ${userNameClass(profile.name)}` : ""}`}>{profile.name}</strong>
                    {showChineseMeta ? <span className="xy-qpd-card-tag">{genderLabel}</span> : null}
                    {profile.category ? <span className="xy-qpd-card-tag">{profile.category}</span> : null}
                    {!profile.pinned && profile.lastUsedAt && !isCurrent ? (
                      <span className="xy-qpd-card-tag xy-qpd-recent-pill">最近</span>
                    ) : null}
                  </span>
                  <span className="xy-qpd-card-meta">
                    <span className="xy-qpd-card-time xy-telemetry-num">{profile.date} {profile.time.slice(0, 5)}</span>
                    {profile.cityName ? (
                      <>
                        <span className="xy-qpd-card-dot" aria-hidden="true">·</span>
                        <span>{profile.cityName}</span>
                      </>
                    ) : null}
                    {showChineseMeta && preview ? (
                      <>
                        <span className="xy-qpd-card-dot" aria-hidden="true">·</span>
                        <span className="xy-qpd-bazi-brief">{preview.baziLine}</span>
                      </>
                    ) : null}
                  </span>
                </span>
                {isCurrent ? (
                  <span aria-hidden="true" className="xy-qpd-card-active">
                    <span className="xy-qpd-card-seal" />
                    <span>当前</span>
                  </span>
                ) : (
                  <Icon name="chevron" size={14} className="xy-qpd-card-chevron" />
                )}
              </button>
              {onEditProfile && !isSage ? (
                <button
                  type="button"
                  className="xy-qpd-edit-btn"
                  aria-label={`编辑档案 ${profile.name}`}
                  title="编辑此档案"
                  onClick={(e) => {
                    e.stopPropagation();
                    haptic("selection");
                    onClose();
                    onEditProfile(profile);
                  }}
                >
                  <Pencil size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          );
        })}
        {!filtered.length && (
          <div role="status" className="xy-qpd-empty">
            未找到匹配的档案
          </div>
        )}
      </div>

      {onManage ? (
        <footer className="xy-qpd-footer">
          <button
            type="button"
            className="xy-qpd-manage-btn"
            onClick={() => {
              haptic("selection");
              onClose();
              onManage();
            }}
          >
            <span className="xy-qpd-manage-left">
              <Icon name="settings" size={15} aria-hidden="true" />
              <span>管理档案</span>
            </span>
            <Icon name="chevron" size={14} aria-hidden="true" />
          </button>
        </footer>
      ) : null}
    </div>
  );
}
