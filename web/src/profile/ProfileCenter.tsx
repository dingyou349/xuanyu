import "@/styles/modules/profile/profile-styles";
import { version as appVersion } from "../../package.json";
import type { Session, SavedCalculation, ResultProvenance } from "../types";
import type { UserProfile } from "./profileManager";
import type { ProfileEditorEntry } from "./ProfileModal";
import type { ThemeId } from "../theme";
import { ProfilePage } from "../pages/profile/ProfilePage";

export interface ProfileCenterProps {
  session: Session | null;
  generation: number;
  onLogin: () => void;
  onLogout: () => Promise<void>;
  onOpen: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onAskCase?: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  onSave: (chart: SavedCalculation, provenance: ResultProvenance) => void;
  activeProfile: UserProfile;
  onSwitchProfile?: (profile: UserProfile) => void;
  onOpenProfileModal?: (entry?: ProfileEditorEntry) => void;
  notice?: (msg: string) => void;
  busy?: boolean;
  theme?: ThemeId;
  onThemeChange?: (theme: ThemeId) => void;
  defaultTab?: "charts" | "profiles" | "sages";
  onSelectForChart?: (profile: UserProfile, preferredKind?: string) => void;
  onCompareProfiles?: (primary: UserProfile, secondary: UserProfile) => void;
  onAskProfile?: (profile: UserProfile) => void;
  onOpenMore?: () => void;
  onOpenMember?: () => void;
}

export function ProfileCenter({
  session,
  generation,
  theme = "ink",
  onThemeChange,
  onLogin,
  onLogout,
  onOpen,
  onAskCase,
  onSave,
  activeProfile,
  onSwitchProfile,
  onOpenProfileModal,
  notice,
  busy = false,
  defaultTab = "charts",
  onSelectForChart,
  onCompareProfiles,
  onAskProfile,
  onOpenMore,
  onOpenMember,
}: ProfileCenterProps) {
  const openAbout = (tab: "about" | "legal") => {
    window.dispatchEvent(new CustomEvent("xuanyu:open-about", { detail: tab }));
  };

  return (
    <ProfilePage
      session={session}
      generation={generation}
      activeProfile={activeProfile}
      theme={theme === "paper" ? "paper" : "ink"}
      appVersion={appVersion}
      busy={busy}
      defaultTab={defaultTab === "sages" ? "sages" : defaultTab === "charts" ? "charts" : "profiles"}
      onLogin={onLogin}
      onLogout={onLogout}
      onOpen={onOpen}
      onAskCase={onAskCase}
      onSave={onSave}
      onSwitchProfile={onSwitchProfile}
      onSelectForChart={onSelectForChart}
      onCompareProfiles={onCompareProfiles}
      onAskProfile={onAskProfile}
      onOpenMore={onOpenMore}
      onOpenMember={onOpenMember}
      onOpenProfileModal={onOpenProfileModal ?? (() => {})}
      onThemeChange={(next) => onThemeChange?.(next)}
      onOpenAbout={() => openAbout("about")}
      onOpenLegal={() => openAbout("legal")}
      notice={notice}
    />
  );
}


