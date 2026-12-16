import "@/styles/modules/profile/profile-styles";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Activity, useEffect, useId, useMemo, useRef, useState } from "react";
import { Plus, RefreshCw, UserCheck } from "lucide-react";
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
import { TabNavigation } from "@/components/ui/tab-navigation";
import { ProfileIdentity } from "./ProfileIdentity";
import { ProfileBirthProfiles } from "./ProfileBirthProfiles";
import { ProfileArchive } from "./ProfileArchive";
import { ProfileSages } from "./ProfileSages";
import { ProfileSettings } from "./ProfileSettings";
import { ProfileAttribution } from "./ProfileAttribution";
import type { ThemeId } from "../../design/tokens";

type ProfileTab = "profiles" | "charts" | "sages" | "settings";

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

function consumeRequestedProfileTab(): ProfileTab | null {
  try {
    const raw = sessionStorage.getItem("xuanyu.profile.requestedTab");
    if (raw === "profiles" || raw === "charts" || raw === "sages" || raw === "settings") {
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
  theme,
  appVersion,
  busy = false,
  defaultTab = "profiles",
  onLogin,
  onLogout,
  onOpen,
  onAskCase,
  onSave,
  onSwitchProfile,
  onSelectForChart,
  onCompareProfiles,
  onAskProfile,
  onOpenProfileModal,
  onThemeChange,
  onOpenAbout,
  onOpenLegal,
  notice,
  onOpenMore,
  onOpenMember,
}: ProfilePageProps) {
  const page = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<ProfileTab>(() => consumeRequestedProfileTab() ?? defaultTab);
  const [visited, setVisited] = useState<Set<ProfileTab>>(() => new Set([tab]));
  const showTab = (next: ProfileTab) => {
    setTab(next);
    setVisited((previous) => (previous.has(next) ? previous : new Set([...previous, next])));
  };
  useEffect(() => {
    const onTabRequest = (event: Event) => {
      const next = (event as CustomEvent<ProfileTab | undefined>).detail;
      if (next === "profiles" || next === "charts" || next === "sages" || next === "settings") {
        setTab(next);
        setVisited((previous) => (previous.has(next) ? previous : new Set([...previous, next])));
      }
    };
    window.addEventListener("xuanyu:profile-tab", onTabRequest);
    return () => window.removeEventListener("xuanyu:profile-tab", onTabRequest);
  }, []);
  const tabsId = useId();
  const profileTabs: { value: ProfileTab; label: string; id: string; controlsId: string }[] = [
    { value: "profiles", label: "用户档案", id: `${tabsId}-profiles-tab`, controlsId: `${tabsId}-profiles-panel` },
    { value: "charts", label: "命盘档案库", id: `${tabsId}-charts-tab`, controlsId: `${tabsId}-charts-panel` },
    { value: "sages", label: "先贤案例", id: `${tabsId}-sages-tab`, controlsId: `${tabsId}-sages-panel` },
    { value: "settings", label: "设置", id: `${tabsId}-settings-tab`, controlsId: `${tabsId}-settings-panel` },
  ];
  const [profiles, setProfiles] = useState<UserProfile[]>(getStoredProfiles);
  const [activeId, setActiveId] = useState<string>(getActiveProfileId);
  const resolvedActiveId = activeProfile?.id || activeId;
  const [storageWarning, setStorageWarning] = useState<string | null>(getProfileBackendError);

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

  // Workbench keyboard shortcuts: `/` focuses visible search, `n` creates profile
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const container = page.current;
      if (!container || container.offsetParent === null) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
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

  const useForChart = (profile: UserProfile) => {
    selectProfile(profile);
    onSelectForChart?.(profile);
  };

  const handleTogglePin = async (profile: UserProfile) => {
    try {
      const updated = await toggleProfilePin(profile.id);
      if (updated) {
        setProfiles(getStoredProfiles());
        notice?.(updated.pinned ? `已置顶档案：${updated.name}` : `已取消置顶：${updated.name}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message);
      notice?.(message);
    }
  };

  const handleDuplicate = async (profile: UserProfile) => {
    try {
      const cloned = await duplicateProfile(profile);
      setProfiles(getStoredProfiles());
      notice?.(`已复制档案副本：${cloned.name}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message);
      notice?.(message);
    }
  };

  const removeProfile = async (profile: UserProfile) => {
    if (profiles.length <= 1) {
      notice?.("至少保留一个生辰档案");
      return;
    }
    try {
      if (!(await deleteProfile(profile.id, profile))) {
        throw new Error("浏览器存储不可用，此更改仅保留在当前页面");
      }
      setProfiles(getStoredProfiles());
      setActiveId(getActiveProfileId());
      notice?.(`已删除档案：${profile.name}`);
    } catch (error) {
      setProfiles(getStoredProfiles());
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message);
      notice?.(message);
    }
  };

  const selectSageForChart = (sage: SageCase) => {
    const profile = sageToUserProfile(sage);
    selectProfile(profile);
    onSelectForChart?.(profile, sage.recommendedTechniques[0]);
    notice?.(`已载入先贤【${sage.nameZh}】档案`);
  };

  const setSageAsActive = (sage: SageCase) => {
    selectProfile(sageToUserProfile(sage));
    notice?.(`已将先贤【${sage.nameZh}】设为当前档案`);
  };

  const importSage = async (sage: SageCase) => {
    try {
      const profile = sageToUserProfile(sage);
      const expected = getStoredProfiles().find((item) => item.id === profile.id) ?? null;
      if (!(await saveProfile(profile, expected))) {
        throw new Error("浏览器存储不可用，资料仅保留在当前页面");
      }
      setProfiles(getStoredProfiles());
      notice?.(`已成功将【${sage.nameZh}】先贤档案导入至你的常用档案库`);
    } catch (error) {
      setProfiles(getStoredProfiles());
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message);
      notice?.(message);
    }
  };

  return (
    <div ref={page} className="xy-profile xy-profile-ledger xy-archive-workbench">
      {/* Compact 48px Linear/Notion-style Codex Command Bar */}
      <header className="xy-aw-topbar" aria-label="档案工作台导航">
        <div className="xy-aw-topbar-left">
          <h1 className="xy-aw-page-title">档案</h1>
          <div className="xy-profile-tabs xy-aw-domain-tabs">
            <TabNavigation
              aria-label="我的板块"
              value={tab}
              onValueChange={(value) => showTab(value as ProfileTab)}
              items={profileTabs}
            />
          </div>
        </div>

        <div className={`xy-aw-topbar-right${tab === "settings" ? " max-md:hidden!" : ""}`}>
          <button
            type="button"
            className="xy-aw-active-pill"
            aria-label={`当前主档案：${activeProfile.name}`}
            title="点击编辑当前主档案"
            onClick={() => onOpenProfileModal(activeProfile)}
          >
            <UserCheck size={13} aria-hidden="true" className="text-xy-accent shrink-0" />
            <span className="xy-aw-active-name">主盘：{activeProfile.name}</span>
            {activePreview ? (
              <span className="xy-aw-active-bazi hidden xl:inline" aria-hidden="true">
                {activePreview.baziLine}
              </span>
            ) : null}
            <span className="xy-aw-active-meta xy-telemetry-num hidden md:inline">
              {activeProfile.date}
              {activeProfile.cityName ? ` · ${activeProfile.cityName}` : ""}
            </span>
          </button>

          <ShadcnButton
            type="button"
            variant="default"
            size="sm"
            className="xy-aw-create-btn max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
            onClick={() => onOpenProfileModal("new")}
          >
            <Plus size={14} aria-hidden="true" />
            <span>新建档案</span>
          </ShadcnButton>
        </div>
      </header>

      {storageWarning && (
        <div role="alert" className="xy-profile-storage-warning">
          <span>{storageWarning}</span>
          <ShadcnButton
            type="button"
            variant="outline"
            size="sm"
            onClick={flushProfilesToBackend}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>重试同步</span>
          </ShadcnButton>
        </div>
      )}

      {/* Full-Width Main Workspace Canvas */}
      <div className="xy-profile-content xy-aw-body" data-profile-tab={tab}>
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

                {item.value === "settings" ? (
                  <div className="xy-aw-settings-grid">
                    <div className="xy-aw-settings-account">
                      <ProfileIdentity
                        session={session}
                        activeProfile={activeProfile}
                        busy={busy}
                        onLogin={onLogin}
                        onLogout={() => void onLogout()}
                        onOpenMember={onOpenMember}
                        onOpenMore={onOpenMore}
                      />
                    </div>
                    <div className="xy-aw-settings-prefs">
                      <ProfileSettings
                        theme={theme}
                        onThemeChange={onThemeChange}
                        version={appVersion}
                        onOpenAbout={onOpenAbout}
                        onOpenLegal={onOpenLegal}
                      />
                      <div className="mt-8">
                        <ProfileAttribution />
                      </div>
                    </div>
                  </div>
                ) : null}
              </Activity>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
