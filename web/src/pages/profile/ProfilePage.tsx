import { Button as ShadcnButton } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { Activity, useEffect, useId, useRef, useState } from "react";
import type { Session, SavedCalculation, ResultProvenance } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import type { ProfileEditorEntry } from "../../profile/ProfileModal";
import {
  getActiveProfileId,
  getStoredProfiles,
  setActiveProfileId,
  deleteProfile,
  saveProfile,
} from "../../profile/profileManager";
import { sageToUserProfile, type SageCase } from "../../profile/sageCaseData";
import { flushProfilesToBackend, getProfileBackendError } from "../../profile/profileBackend";
import { XQPageHeader } from "../../components/xq-ui";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { ProfileIdentity } from "./ProfileIdentity";
import { ProfileBirthProfiles } from "./ProfileBirthProfiles";
import { ProfileArchive } from "./ProfileArchive";
import { ProfileSages } from "./ProfileSages";
import { ProfileSettings } from "./ProfileSettings";
import { ProfileAttribution } from "./ProfileAttribution";
import type { ThemeId } from "../../design/tokens";
import "./profile-redesign.css";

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
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSwitchProfile?: (profile: UserProfile) => void;
  onSelectForChart?: (profile: UserProfile, preferredKind?: string) => void;
  onOpenProfileModal: (entry?: ProfileEditorEntry) => void;
  onThemeChange: (theme: ThemeId) => void;
  onOpenAbout: () => void;
  onOpenLegal: () => void;
  notice?: (message: string) => void;
  onOpenMore?: () => void;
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
  onSave,
  onSwitchProfile,
  onSelectForChart,
  onOpenProfileModal,
  onThemeChange,
  onOpenAbout,
  onOpenLegal,
  notice,
  onOpenMore,
}: ProfilePageProps) {
  const page = useRef<HTMLDivElement>(null);
  useHolographicMotion(page);
  const [tab, setTab] = useState<ProfileTab>(defaultTab);
  const [visited, setVisited] = useState<Set<ProfileTab>>(() => new Set([defaultTab]));
  const showTab = (next: ProfileTab) => {
    setTab(next);
    setVisited((previous) => previous.has(next) ? previous : new Set([...previous, next]));
  };
  const tabsId = useId();
  const profileTabs: { value: ProfileTab; label: string; id: string; controlsId: string }[] = [
    { value: "profiles", label: "用户档案", id: `${tabsId}-profiles-tab`, controlsId: `${tabsId}-profiles-panel` },
    { value: "charts", label: "命盘档案库", id: `${tabsId}-charts-tab`, controlsId: `${tabsId}-charts-panel` },
    { value: "sages", label: "先贤案例", id: `${tabsId}-sages-tab`, controlsId: `${tabsId}-sages-panel` },
    { value: "settings", label: "设置", id: `${tabsId}-settings-tab`, controlsId: `${tabsId}-settings-panel` },
  ];
  const [profiles, setProfiles] = useState<UserProfile[]>(getStoredProfiles);
  const [activeId, setActiveId] = useState<string>(getActiveProfileId);
  const [storageWarning, setStorageWarning] = useState<string | null>(getProfileBackendError);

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
    window.addEventListener("horosa:active_profile_changed", sync);
    window.addEventListener("horosa:profiles_changed", sync);
    window.addEventListener("horosa:profile-storage", storage);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("horosa:active_profile_changed", sync);
      window.removeEventListener("horosa:profiles_changed", sync);
      window.removeEventListener("horosa:profile-storage", storage);
    };
  }, [notice]);

  const selectProfile = (profile: UserProfile) => {
    setActiveProfileId(profile.id);
    setActiveId(profile.id);
    onSwitchProfile?.(profile);
    notice?.(`已切换当前档案：${profile.name}`);
  };

  const useForChart = (profile: UserProfile) => {
    selectProfile(profile);
    onSelectForChart?.(profile);
  };

  const removeProfile = async (profile: UserProfile) => {
    if (profiles.length <= 1) { notice?.("至少保留一个生辰档案"); return; }
    try {
      if (!(await deleteProfile(profile.id, profile))) throw new Error("浏览器存储不可用，此更改仅保留在当前页面");
      setProfiles(getStoredProfiles());
      setActiveId(getActiveProfileId());
      notice?.(`已删除档案：${profile.name}`);
    } catch (error) {
      setProfiles(getStoredProfiles());
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message); notice?.(message);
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
      if (!(await saveProfile(profile, expected))) throw new Error("浏览器存储不可用，资料仅保留在当前页面");
      setProfiles(getStoredProfiles());
      notice?.(`已成功将【${sage.nameZh}】先贤档案导入至您的常用档案库`);
    } catch (error) {
      setProfiles(getStoredProfiles());
      const message = error instanceof Error ? error.message : String(error);
      setStorageWarning(message); notice?.(message);
    }
  };

  return (
    <div ref={page} className="xy-profile">
      <XQPageHeader
        eyebrow="玄语 · 本机档案"
        title="我的"
        description="管理生辰档案、命盘存档、先贤案例与外观设置。"
        actions={<ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary xy-btn-sm" onClick={() => onOpenProfileModal()}>管理档案</ShadcnButton>}
      />

      {storageWarning && (
        <div role="alert" className="xy-profile-storage-warning">
          <span>{storageWarning}</span>{" "}
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary xy-btn-sm" onClick={flushProfilesToBackend}>重试同步</ShadcnButton>
        </div>
      )}

      <div className="xy-profile-layout">
        <div className="xy-profile-rail">
          <ProfileIdentity
            session={session}
            activeProfile={activeProfile}
            busy={busy}
            onLogin={onLogin}
            onLogout={() => void onLogout()}
          />

          <div className="xy-profile-tabs">
            <TabNavigation
              aria-label="我的板块"
              holographic
              value={tab}
              onValueChange={(value) => showTab(value as ProfileTab)}
              items={profileTabs}
            />
          </div>
        </div>

        <div className="xy-profile-content" data-profile-tab={tab}>
          {profileTabs.map((item) => (
            <div key={item.value} role="tabpanel" id={item.controlsId} aria-labelledby={item.id} hidden={tab !== item.value}>
              {visited.has(item.value) && <Activity mode={tab === item.value ? "visible" : "hidden"}>
                {item.value === "profiles" ? (
                  <ProfileBirthProfiles
                    profiles={profiles}
                    activeId={activeId}
                    onSelect={selectProfile}
                    onEdit={onOpenProfileModal}
                    onDelete={removeProfile}
                    onUseForChart={useForChart}
                    onAdd={() => onOpenProfileModal("new")}
                    onOpenSages={() => showTab("sages")}
                  />
                ) : null}

                {item.value === "charts" ? (
                  <ProfileArchive session={session} generation={generation} onLogin={onLogin} onOpen={onOpen} onSave={onSave} />
                ) : null}

                {item.value === "sages" ? (
                  <ProfileSages
                    activeProfileId={activeId}
                    userProfilesCount={profiles.length}
                    onSelectForChart={selectSageForChart}
                    onSetAsActiveProfile={setSageAsActive}
                    onImportToMyProfiles={importSage}
                    onSwitchToMyProfiles={() => showTab("profiles")}
                  />
                ) : null}

                {item.value === "settings" ? (
                  <ProfileSettings
                    theme={theme}
                    onThemeChange={onThemeChange}
                    version={appVersion}
                    onOpenAbout={onOpenAbout}
                    onOpenLegal={onOpenLegal}
                  />
                ) : null}
              </Activity>}
            </div>
          ))}
        </div>
      </div>

      {onOpenMore && <section className="xy-profile-more" aria-label="更多资料与服务">
        <h2>更多资料与服务</h2>
        <div className="xy-holographic-slot grid w-fit max-w-full">
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary xy-holographic-card" onClick={onOpenMore}>
            <HolographicLayers />
            数据库、玄学史与会员
          </ShadcnButton>
        </div>
      </section>}
      <ProfileAttribution />
    </div>
  );
}
