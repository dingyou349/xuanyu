import { type ReactNode } from "react";
import { Tabs, TabsContent } from "../../components/ui/tabs";
import { TechniqueRail, TechniqueRailLayout, useTechniqueRail } from "../../components/workbench/TechniqueRail";
import { PanelFrame } from "./PanelFrame";
import { TechniqueVisibility } from "./TechniqueVisibility";
import "./technique-page.css";
import "./technique-page-actions.css";

export interface TechniquePageProps {
  kind: string;
  label: string;
  mode: "natal" | "direction";
  step: "input" | "result";
  input: ReactNode;
  result: ReactNode | null;
  directionContent?: ReactNode;
  hidden?: boolean;
  /** Sub-techniques declared in the active menu. */
  subTabs?: { id: string; label: string; subGroup?: string; plainGuide?: string }[];
  subTabsLabel?: string;
  activeSubtab?: string;
  onSelectSubtab?: (id: string) => void;
  /** Optional provenance banner shown at the top of the active workbench when traced from 观象. */
  traceBanner?: ReactNode;
}

export function TechniquePage({
  kind,
  label,
  mode,
  step,
  input,
  result,
  directionContent,
  hidden = false,
  subTabs = [],
  subTabsLabel,
  activeSubtab,
  onSelectSubtab,
  traceBanner,
}: TechniquePageProps) {
  // 占星与星运是两个独立顶层模块（参考端同为并列 TabPane，共享一张本命盘）：
  // 占星页只做本命盘，星运自己的 28 个技法子页在 `directionContent` 里，二者之间
  // 不再有「本命 / 星运」切换开关。
  const hasResult = Boolean(result);
  const rail = useTechniqueRail(subTabs.length);
  const selectedTab = subTabs.find(tab => tab.id === activeSubtab) ?? subTabs[0];
  const selected = selectedTab?.id ?? "__technique";
  const tabLabel = `${subTabsLabel ?? label}子技法`;
  const tabs = subTabs.length > 1 && onSelectSubtab ? <TechniqueRail layout={rail}
    label={tabLabel} value={selected} items={subTabs.map(tab => ({ value: tab.id, label: tab.label, group: tab.subGroup, title: tab.plainGuide }))}
    onSelect={onSelectSubtab} testId="technique-subtabs" /> : null;
  const hasTabList = Boolean(tabs) && !(rail.compact && (rail.picker || subTabs.length >= 5));

  return (
    <TechniqueVisibility.Provider value={!hidden}>
      <Tabs unstyled className="xy-technique" data-technique-kind={kind} data-technique-step={directionContent ? "result" : step} hidden={hidden} style={hidden ? { display: "none" } : undefined}
        value={selected} orientation={rail.orientation}
        onValueChange={value => { if (typeof value === "string") onSelectSubtab?.(value); }}>
        <TechniqueRailLayout className="xy-technique-layout" placement={rail.placement} navigation={tabs}>
          {directionContent ? (
            <div className="xy-technique-body" data-step="result" data-mode={mode}>
              {traceBanner}
              <PanelFrame title={label} showHead={false} legacy={false}>{directionContent}</PanelFrame>
            </div>
          ) : (
            <TabsContent unstyled keepMounted className="xy-technique-body" data-step={step} value={selected}
              role={hasTabList ? "tabpanel" : "region"}
              aria-label={hasTabList ? undefined : selectedTab?.label ?? label}>
              {traceBanner}
              {step === "input" || !hasResult ? input : (
                <>
                  {/* Keep the form mounted so restored records can hydrate the legacy named fields. */}
                  <div hidden>{input}</div>
                  <PanelFrame title={label} showHead={false}>{result}</PanelFrame>
                </>
              )}
            </TabsContent>
          )}
        </TechniqueRailLayout>
      </Tabs>
    </TechniqueVisibility.Provider>
  );
}
