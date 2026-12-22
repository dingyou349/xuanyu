import "@/styles/modules/profile/profile-styles";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { IosLargeTitleHeader } from "../../components/shared/IosLargeTitleHeader";
import { Activity, useEffect, useId, useMemo, useRef, useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import type { Session, SavedCalculation, ResultProvenance } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import type { ProfileEditorEntry } from "../../profile/ProfileModal";
import {
  getActiveProfileId,
  getStoredProfiles,
  setActiveProfileId,
  deleteProfile,
  saveProfile,
  toggleProfilePin,
  duplicateProfile,
  touchProfileLastUsed,
} from "../../profile/profileManager";
import { computeProfileAstroPreview } from "../../profile/profileAstroPreview";
import { sageToUserProfile, type SageCase } from "../../profile/sageCaseData";
import { flushProfilesToBackend, getProfileBackendError } from "../../profile/profileBackend";
import { archiveRepository } from "../../archive/repository";
import { ARCHIVE_CHANGED_EVENT } from "../../archive/archiveRevision";
import { getJournalStats, useObservationJournal } from "../../companion/observationJournalStore";
import { haptic } from "../../mobile/mobileHaptics";
import { ProfileBirthProfiles } from "./ProfileBirthProfiles";
import { ProfileArchive } from "./ProfileArchive";
import { ProfileHeroCard, type ProfileTab } from "./ProfileHeroCard";
import { ProfileObservationJournal } from "./ProfileObservationJournal";
import { ProfileSages } from "./ProfileSages";
import { openUnifiedSettings } from "../../settings/settingsEvents";
import type { ThemeId } from "../../design/tokens";

export type { ProfileTab };

export interface ProfilePageProps {
  session: Session | null;
  generation: number;
  activeProfile: UserProfile;
  theme: ThemeId;
  appVersion: string;
  busy?: boolean;
  defaultTab?: ProfileTab;
  onLogin: () => void;
  onLogout: () => Promise<void>;
  onOpen: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onAskCase?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSwitchProfile?: (profile: UserProfile) => void;
  onSelectForChart?: (profile: UserProfile, preferredKind?: string) => void;
  onCompareProfiles?: (primary: UserProfile, secondary: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onOpenProfileModal: (entry?: ProfileEditorEntry) => void;
  onThemeChange: (theme: ThemeId) => void;
  onOpenAbout: () => void;
  onOpenLegal: () => void;
  notice?: (message: string) => void;
  onOpenMore?: () => void;
  onOpenMember?: () => void;
}

function isProfileTab(raw: string | null | undefined): raw is ProfileTab {
  return raw === "profiles" || raw === "charts" || raw === "journal" || raw === "sages";
}

function consumeRequestedProfileTab(): ProfileTab | null {
  try {
    const raw = sessionStorage.getItem("xuanyu.profile.requestedTab");
    if (raw === "settings") {
      sessionStorage.removeItem("xuanyu.profile.requestedTab");
      openUnifiedSettings({ tab: "account" });
      return "profiles";
    }
    if (isProfileTab(raw)) {
      sessionStorage.removeItem("xuanyu.profile.requestedTab");
      return raw;
    }
  } catch { /* ignore */ }
  return null;
}

export function ProfilePage({
  session,
  generation,
  activeProfile,
  defaultTab = "profiles",
  onLogin,
  onOpen,
  onAskCase,
  onSave,
  onSwitchProfile,
  onSelectForChart,
  onCompareProfiles,
  onAskProfile,
  onOpenProfileModal,
  onOpenMember,
  notice,
}: ProfilePageProps) {
  const page = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<ProfileTab>(() => consumeRequestedProfileTab() ?? (isProfileTab(defaultTab) ? defaultTab : "profiles"));
  const [visited, setVisited] = useState<Set<ProfileTab>>(() => new Set([tab]));
  const showTab = (next: ProfileTab) => {
    haptic("selection");
    setTab(next);
    setVisited((previous) => (previous.has(next) ? previous : new Set([...previous, next])));
  };

  useEffect(() => {
    const onTabRequest = (event: Event) => {
      const next = (event as CustomEvent<string | undefined>).detail;
      if (next === "settings") {
        openUnifiedSettings({ tab: "account" });
        return;
      }
      if (isProfileTab(next)) {
        setTab(next);
        setVisited((previous) => (previous.has(next) ? previous : new Set([...previous, next])));
      }
    };
    window.addEventListener("xuanyu:profile-tab", onTabRequest);
    return () => window.removeEventListener("xuanyu:profile-tab", onTabRequest);
  }, []);

  const tabsId = useId();
  const profileTabs: { value: ProfileTab; label: string; id: string; controlsId: string }[] = [
    { value: "profiles", label: "关系册", id: `${tabsId}-profiles-tab`, controlsId: `${tabsId}-profiles-panel` },
    { value: "charts", label: "命盘库", id: `${tabsId}-charts-tab`, controlsId: `${tabsId}-charts-panel` },
    { value: "journal", label: "观象手账", id: `${tabsId}-journal-tab`, controlsId: `${tabsId}-journal-panel` },
    { value: "sages", label: "先贤案例", id: `${tabsId}-sages-tab`, controlsId: `${tabsId}-sages-panel` },
  ];

  const [profiles, setProfiles] = useState<UserProfile[]>(getStoredProfiles);
  const [activeId, setActiveId] = useState<string>(getActiveProfileId);
  const resolvedActiveId = activeProfile?.id || activeId;
  const [storageWarning, setStorageWarning] = useState<string | null>(getProfileBackendError);
  const [savedChartCount, setSavedChartCount] = useState<number | null>(null);
  const journal = useObservationJournal();
  const journalStats = useMemo(() => getJournalStats(journal), [journal]);

  const activePreview = useMemo(
    () =>
      computeProfileAstroPreview({
        date: activeProfile.date,
        time: activeProfile.time,
        longitude: activeProfile.longitude,
        zone: activeProfile.zone,
        isDst: activeProfile.isDst,
      }),
    [activeProfile.date, activeProfile.time, activeProfile.longitude, activeProfile.zone, activeProfile.isDst],
  );

  useEffect(() => {
    let alive = true;
    const refreshArchiveCount = () => {
      void archiveRepository
        .listLocal("")
        .then((rows) => { if (alive) setSavedChartCount(rows.length); })
        .catch(() => { if (alive) setSavedChartCount((prev) => prev ?? 0); });
    };
    refreshArchiveCount();
    window.addEventListener(ARCHIVE_CHANGED_EVENT, refreshArchiveCount);
    return () => {
      alive = false;
      window.removeEventListener(ARCHIVE_CHANGED_EVENT, refreshArchiveCount);
    };
  }, [generation]);

  useEffect(() => {
    const sync = () => {
      setProfiles(getStoredProfiles());
      setActiveId(getActiveProfileId());
    };
    sync();
    setStorageWarning(getProfileBackendError());
    const storage = (event: Event) => {
      const detail = (event as CustomEvent<{ error?: string; synced?: boolean }>).detail;
      if (detail?.error) {
        setStorageWarning(detail.error);
        notice?.(`生辰档案：${detail.error}`);
      } else if (detail?.synced) setStorageWarning(null);
    };
    window.addEventListener("storage", sync);
    window.addEventListener("xuanyu:active_profile_changed", sync);
    window.addEventListener("xuanyu:profiles_changed", sync);
    window.addEventListener("xuanyu:profile-storage", storage);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("xuanyu:active_profile_changed", sync);
      window.removeEventListener("xuanyu:profiles_changed", sync);
      window.removeEventListener("xuanyu:profile-storage", storage);
    };
  }, [notice]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const container = page.current;
      if (!container || container.offsetParent === null || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      if (event.key === "/") {
        const searchInput = container.querySelector<HTMLInputElement>(
          '[role="tabpanel"]:not([hidden]) input[type="search"], [role="tabpanel"]:not([hidden]) input[aria-label*="搜索"]',
        );
        if (searchInput) {
          event.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      } else if ((event.key === "n" || event.key === "N") && tab === "profiles") {
        event.preventDefault();
        onOpenProfileModal("new");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tab, onOpenProfileModal]);

  const selectProfile = (profile: UserProfile) => {
    setActiveProfileId(profile.id);
    setActiveId(profile.id);
    void touchProfileLastUsed(profile.id);
    onSwitchProfile?.(profile);
    notice?.(`已切换当前档案：${profile.name}`);
  };

  const useForChart = (profile: UserProfile, preferredKind?: string) => {
    selectProfile(profile);
    onSelectForChart?.(profile, preferredKind);
  };

  const runProfileMutation = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      setProfiles(getStoredProfiles());
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message);
      notice?.(message);
    }
  };

  const handleTogglePin = (profile: UserProfile) =>
    void runProfileMutation(async () => {
      const updated = await toggleProfilePin(profile.id);
      if (updated) {
        setProfiles(getStoredProfiles());
        notice?.(updated.pinned ? `已置顶档案：${updated.name}` : `已取消置顶：${updated.name}`);
      }
    });

  const handleDuplicate = (profile: UserProfile) =>
    void runProfileMutation(async () => {
      const cloned = await duplicateProfile(profile);
      setProfiles(getStoredProfiles());
      notice?.(`已复制档案副本：${cloned.name}`);
    });

  const removeProfile = (profile: UserProfile) => {
    if (profiles.length <= 1) {
      notice?.("至少保留一个生辰档案");
      return;
    }
    void runProfileMutation(async () => {
      if (!(await deleteProfile(profile.id, profile))) {
        throw new Error("浏览器存储不可用，此更改仅保留在当前页面");
      }
      setProfiles(getStoredProfiles());
      setActiveId(getActiveProfileId());
      notice?.(`已删除档案：${profile.name}`);
    });
  };

  const selectSageForChart = (sage: SageCase, preferredKind?: string) => {
    const profile = sageToUserProfile(sage);
    selectProfile(profile);
    onSelectForChart?.(profile, preferredKind ?? sage.recommendedTechniques[0]);
    notice?.(`已载入先贤「${sage.nameZh}」档案`);
  };

  const setSageAsActive = (sage: SageCase) => {
    selectProfile(sageToUserProfile(sage));
    notice?.(`已将先贤「${sage.nameZh}」设为当前档案`);
  };

  const importSage = (sage: SageCase) =>
    void runProfileMutation(async () => {
      const profile = sageToUserProfile(sage);
      const expected = getStoredProfiles().find((item) => item.id === profile.id) ?? null;
      if (!(await saveProfile(profile, expected))) {
        throw new Error("浏览器存储不可用，资料仅保留在当前页面");
      }
      setProfiles(getStoredProfiles());
      notice?.(`已将先贤「${sage.nameZh}」导入你的关系册`);
    });

  return (
    <div ref={page} className="xy-profile xy-profile-ledger xy-archive-workbench xy-prof-ios-root">
      <IosLargeTitleHeader title="档案" subtitle={`${profiles.length} 位命主`} />
      <header className="xy-prof-desktop-head" aria-label="档案工作台标题">
        <div className="min-w-0">
          <h1 className="xy-prof-large-title">档案</h1>
          <p className="xy-prof-large-sub">管理你的生辰关系册、已存命盘、观象手账与先贤案例</p>
        </div>
        <ShadcnButton type="button" variant="default" size="sm" className="xy-aw-create-btn" onClick={() => onOpenProfileModal("new")}>
          <Plus size={15} aria-hidden="true" />
          <span>新建档案</span>
        </ShadcnButton>
      </header>

      {storageWarning && (
        <div role="alert" className="xy-profile-storage-warning">
          <span>{storageWarning}</span>
          <ShadcnButton type="button" variant="outline" size="sm" onClick={flushProfilesToBackend}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>重试同步</span>
          </ShadcnButton>
        </div>
      )}

      <ProfileHeroCard
        session={session}
        activeProfile={activeProfile}
        activePreview={activePreview}
        stats={{
          profileCount: profiles.length,
          savedChartCount,
          streakDays: journalStats.streakDays,
          accuratePercent: journalStats.accuratePercent,
          reviewedEntries: journalStats.reviewedEntries,
        }}
        activeTab={tab}
        onSelectTab={showTab}
        onLogin={onLogin}
        onOpenSettings={() => openUnifiedSettings({ tab: "account" })}
        onOpenMember={onOpenMember}
        onCreateProfile={() => onOpenProfileModal("new")}
        onEditActiveProfile={() => onOpenProfileModal(activeProfile)}
        onChartActiveProfile={() => useForChart(activeProfile)}
        onAskActiveProfile={onAskProfile ? () => onAskProfile(activeProfile) : undefined}
      />

      <div className="xy-prof-seg-sticky">
        <TabNavigation
          aria-label="档案板块"
          variant="segmented"
          shape="pill"
          fill
          listClassName="xy-prof-seg-track xy-ios-glass-pill"
          value={tab}
          onValueChange={(value) => showTab(value as ProfileTab)}
          items={profileTabs}
        />
      </div>

      <div className="xy-profile-content xy-aw-body xy-prof-panels" data-profile-tab={tab}>
        {profileTabs.map((item) => (
          <div
            key={item.value}
            role="tabpanel"
            id={item.controlsId}
            aria-labelledby={item.id}
            hidden={tab !== item.value}
            className="xy-aw-panel"
          >
            {visited.has(item.value) && (
              <Activity mode={tab === item.value ? "visible" : "hidden"}>
                {item.value === "profiles" ? (
                  <ProfileBirthProfiles
                    profiles={profiles}
                    activeId={resolvedActiveId}
                    onSelect={selectProfile}
                    onEdit={onOpenProfileModal}
                    onDelete={removeProfile}
                    onTogglePin={handleTogglePin}
                    onDuplicate={handleDuplicate}
                    onUseForChart={useForChart}
                    onCompareProfiles={onCompareProfiles}
                    onAskProfile={onAskProfile}
                    onOpenSavedChart={onOpen}
                    onAdd={() => onOpenProfileModal("new")}
                    onOpenSages={() => showTab("sages")}
                    notice={notice}
                  />
                ) : null}

                {item.value === "charts" ? (
                  <ProfileArchive
                    session={session}
                    generation={generation}
                    onLogin={onLogin}
                    onOpen={onOpen}
                    onAskCase={onAskCase}
                    onSave={onSave}
                  />
                ) : null}

                {item.value === "journal" ? (
                  <ProfileObservationJournal activeProfile={activeProfile} notice={notice} />
                ) : null}

                {item.value === "sages" ? (
                  <ProfileSages
                    activeProfileId={resolvedActiveId}
                    userProfilesCount={profiles.length}
                    onSelectForChart={selectSageForChart}
                    onSetAsActiveProfile={setSageAsActive}
                    onImportToMyProfiles={importSage}
                    onSwitchToMyProfiles={() => showTab("profiles")}
                  />
                ) : null}
              </Activity>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
