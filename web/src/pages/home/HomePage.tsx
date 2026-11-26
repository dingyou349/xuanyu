import type { Ref } from "react";
import { XQSection } from "../../components/xq-ui";
import type { UserProfile } from "../../profile/profileManager";
import type { ModuleDefinition } from "../../types";
import { ObservationProfileCard } from "./ObservationProfileCard";
import { QuickTechniques } from "./QuickTechniques";
import { RecentStudy } from "./RecentStudy";
import "./home-responsive.css";

export interface HomePageProps {
  activeProfile: UserProfile;
  onSelectTechnique: (kind: string, menu?: string, subtab?: string) => void;
  onOpenProfile: () => void;
  onNavigatePage: (page: string) => void;
  modules: ModuleDefinition[];
  customShortcuts: string[];
  onSaveCustomShortcuts: (kinds: string[]) => void;
  theme?: string;
  onNewChart?: () => void;
  recent?: { name: string; label: string; date?: string } | null;
  onContinueRecent?: () => void;
  recentActionRef?: Ref<HTMLButtonElement>;
}

export function HomePage({
  activeProfile,
  onSelectTechnique,
  onOpenProfile,
  onNavigatePage,
  modules,
  customShortcuts,
  onSaveCustomShortcuts,
  theme,
  onNewChart,
  recent,
  onContinueRecent,
  recentActionRef,
}: HomePageProps) {
  const newChart = onNewChart ?? (() => onNavigatePage("chart"));
  return (
    <div className="xy-observation">
      <h1>观象</h1>
      <div className="xy-observation-panels">
        <XQSection title="个人档案" ariaLabel="个人档案">
          <ObservationProfileCard profile={activeProfile} onOpenProfile={onOpenProfile} onNewChart={newChart} />
        </XQSection>
        <RecentStudy recent={recent} actionRef={recentActionRef} onRecent={onContinueRecent ?? newChart}
          onHistory={() => onNavigatePage("history")} />
        <QuickTechniques modules={modules} shortcuts={customShortcuts} theme={theme}
          onSelectTechnique={onSelectTechnique} onNavigatePage={onNavigatePage} onSave={onSaveCustomShortcuts} />
      </div>
    </div>
  );
}
