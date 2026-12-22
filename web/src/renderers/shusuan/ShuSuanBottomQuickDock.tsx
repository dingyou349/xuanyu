import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";

import { TECHNIQUE_CONFIG, type ShuSuanSchool, type ShuSuanInfoTab } from "./shusuanConstants";

export interface ShuSuanBottomQuickDockProps {
  activeSchool: ShuSuanSchool;
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
  onExecute: () => void;
  tabsOverride?: Array<{key: string; label: string}>;
}

export function ShuSuanBottomQuickDock({
  activeSchool,
  activeTab,
  setActiveTab,
  onExecute,
  tabsOverride,
}: ShuSuanBottomQuickDockProps) {
  const cfg = TECHNIQUE_CONFIG[activeSchool] || TECHNIQUE_CONFIG.shaozi;
  const tabs = tabsOverride ?? cfg.tabs;
  if (!tabs.length) return null;

  return <TechniqueQuickFunctions
    kind={["shusuan", ...Object.keys(TECHNIQUE_CONFIG)]} label={cfg.techniqueLabel} ai={false}
    className="shusuan-mobile-quick-bar"
    actions={[
      { label: "起盘", onClick: onExecute },
      ...tabs.map(tab => ({ label: tab.label, active: activeTab === tab.key, onClick: () => setActiveTab(tab.key) })),
    ]} />;
}
