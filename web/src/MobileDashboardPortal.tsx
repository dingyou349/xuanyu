import { preferredScrollBehavior } from "@/design/motion";
import { useMemo, useState } from "react";
import type { ThemeType } from "./components/TechniqueGlyph";
import { TECHNIQUE_METADATA, getRealmForModule } from "./domainRegistry";
import {
  getRealtimeCosmicSnapshot,
  getZodiacSign,
  readTodayAlmanac,
} from "./mobile-portal/cosmicSnapshot";
import { PortalDualWidgets } from "./mobile-portal/PortalDualWidgets";
import { PortalHeaderAndSteps } from "./mobile-portal/PortalHeaderAndSteps";
import { PortalScenarioGuide } from "./mobile-portal/PortalScenarioGuide";
import { PortalTechniqueRealms } from "./mobile-portal/PortalTechniqueRealms";
import type { ModuleDefinition } from "./types";

export { getRealtimeCosmicSnapshot } from "./mobile-portal/cosmicSnapshot";

export interface MobileDashboardPortalProps {
  modules: ModuleDefinition[];
  kind: string;
  onSelectTechnique: (chosenKind: string) => void;
  chartDate?: string;
  chartName?: string;
  onOpenEditCoordinates?: () => void;
  onOpenMobileSecondary?: () => void;
  onOpenProfileManager?: () => void;
  onNavigateToAi?: () => void;
  activeProfileGender?: "male" | "female";
  theme?: ThemeType | string;
}

export function MobileDashboardPortal({
  modules,
  kind,
  onSelectTechnique,
  chartDate = "2000-03-01",
  chartName = "自己-示例",
  onOpenEditCoordinates,
  onOpenMobileSecondary,
  onOpenProfileManager,
  onNavigateToAi,
  activeProfileGender = "male",
  theme = "ink",
}: MobileDashboardPortalProps) {
  const [activeRealmTab, setActiveRealmTab] = useState<string>("fate");
  const cosmicSnapshot = useMemo(() => getRealtimeCosmicSnapshot(), []);
  const todayAlmanac = useMemo(() => readTodayAlmanac(), []);

  const zodiacText = useMemo(() => {
    try {
      const parts = chartDate.split("-").map(Number);
      if (parts.length >= 3 && !isNaN(parts[1]) && !isNaN(parts[2])) {
        const sign = getZodiacSign(parts[1], parts[2]);
        return `${sign} · ${chartDate}`;
      }
    } catch {
      /* fall back to default display */
    }
    return `双鱼座 · ${chartDate}`;
  }, [chartDate]);

  const realmModulesMap = useMemo(() => {
    const map: Record<string, ModuleDefinition[]> = {
      fate: [],
      shusuan: [],
      oracle: [],
      cosmos: [],
    };
    for (const m of modules) {
      const meta = TECHNIQUE_METADATA[m.kind];
      const r = meta?.realm ?? getRealmForModule(m.kind);
      if (map[r]) {
        map[r].push(m);
      } else {
        map.fate.push(m);
      }
    }
    return map;
  }, [modules]);

  const scrollToRealm = (realmId: string) => {
    setActiveRealmTab(realmId);
    const target = document.getElementById(`mobile-realm-block-${realmId}`);
    if (target) {
      target.scrollIntoView({ behavior: preferredScrollBehavior(), block: "nearest" });
    }
  };

  return (
    <div className="mobile-portal-container" role="region" aria-label="移动端排盘工作台门户">
      <PortalHeaderAndSteps
        chartName={chartName}
        zodiacText={zodiacText}
        activeProfileGender={activeProfileGender}
        onOpenProfileManager={onOpenProfileManager}
        onOpenEditCoordinates={onOpenEditCoordinates}
        onSelectTechnique={onSelectTechnique}
        onNavigateToAi={onNavigateToAi}
      />

      <PortalScenarioGuide
        onSelectTechnique={onSelectTechnique}
        onNavigateToAi={onNavigateToAi}
      />

      <PortalDualWidgets
        todayAlmanac={todayAlmanac}
        cosmicSnapshot={cosmicSnapshot}
        theme={theme}
        onSelectTechnique={onSelectTechnique}
      />

      <PortalTechniqueRealms
        kind={kind}
        theme={theme}
        activeRealmTab={activeRealmTab}
        realmModulesMap={realmModulesMap}
        onScrollToRealm={scrollToRealm}
        onSelectTechnique={onSelectTechnique}
        onOpenMobileSecondary={onOpenMobileSecondary}
      />
    </div>
  );
}
