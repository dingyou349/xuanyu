import { Button as ShadcnButton } from "@/components/ui/button";
import { Sparkles } from "lucide-react";
import type { MutableRefObject, ReactNode } from "react";
import { StudioActionButton, StudioCommandBar, StudioModeSwitch, StudioWorkspaceShell } from "../../components/workbench";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { RELATIVE_MODE_GUIDE } from "./relativePlainCopy";
import type { RelativeStudioRenderSlots } from "./relativePanelCommon";
import { formatRelativeBodyName } from "./relativeCoreAspectLabels";
import type { CrossAspectItem, SynastrySubMode } from "./synastryBoardModel";

export function SynastryCoreAspectsStrip({
  activeMode,
  coreAspectsList,
  personNames,
  askCrossAspect,
}: {
  activeMode: SynastrySubMode;
  coreAspectsList: CrossAspectItem[];
  personNames: [string, string];
  askCrossAspect: (asp: { pA: string; pB: string; aspect: string; orb: number }) => void;
}) {
  if (activeMode !== "synastry" || coreAspectsList.length === 0) return null;
  return (
    <div className="relative-core-aspects-strip" role="region" aria-label="核心跨盘相位追问">
      <span className="relative-core-aspects-label">核心相位</span>
      {coreAspectsList.map((asp, idx) => {
        const nameA = formatRelativeBodyName(asp.pA);
        const nameB = formatRelativeBodyName(asp.pB);
        return (
          <ShadcnButton
            key={`${asp.pA}-${asp.pB}-${idx}`}
            type="button"
            variant="outline"
            size="xs"
            className="relative-core-aspect-pill"
            onClick={() => askCrossAspect(asp)}
            title={`追问 ${personNames[0]} ${nameA} ${asp.aspect} ${personNames[1]} ${nameB}（容许度 ${asp.orb}°）`}
          >
            <span>{nameA}{asp.symbol}{nameB} ({asp.orb}°)</span>
            <span className="ml-1 text-xy-seal">✦ 追问</span>
          </ShadcnButton>
        );
      })}
    </div>
  );
}

export interface SynastryStudioWorkspaceProps {
  slots: RelativeStudioRenderSlots;
  phone: boolean;
  variant?: string;
  activeMode: SynastrySubMode;
  modeTitle: string;
  isWheeledMode: boolean;
  viewMode: "plain" | "pro";
  setViewMode: (mode: "plain" | "pro") => void;
  canPinSidebar: boolean;
  showPinnedSidebar: boolean;
  togglePinnedSidebar: () => void;
  settingsDrawerOpen: boolean;
  setSettingsDrawerOpen: (open: boolean) => void;
  settingsTriggerRef: MutableRefObject<HTMLElement | null>;
  mobileSettingsOpen: boolean;
  setMobileSettingsOpen: (open: boolean) => void;
  mobileDetailsOpen: boolean;
  setMobileDetailsOpen: (open: boolean) => void;
  compactPairSelector?: ReactNode;
  legacyNameInputs: ReactNode;
  partnerReadoutPill: ReactNode;
  desktopSettingsContent: ReactNode;
  mobileSettingsContent: ReactNode;
  coreCrossAspectsStrip: ReactNode;
  comparisonText: string;
  legacyComparisonText: string;
  askRelationPrompt: (customPrompt?: string) => void;
}

export function SynastryStudioWorkspace({
  slots,
  phone,
  variant,
  activeMode,
  modeTitle,
  isWheeledMode,
  viewMode,
  setViewMode,
  canPinSidebar,
  showPinnedSidebar,
  togglePinnedSidebar,
  settingsDrawerOpen,
  setSettingsDrawerOpen,
  settingsTriggerRef,
  mobileSettingsOpen,
  setMobileSettingsOpen,
  mobileDetailsOpen,
  setMobileDetailsOpen,
  compactPairSelector,
  legacyNameInputs,
  partnerReadoutPill,
  desktopSettingsContent,
  mobileSettingsContent,
  coreCrossAspectsStrip,
  comparisonText,
  legacyComparisonText,
  askRelationPrompt,
}: SynastryStudioWorkspaceProps) {
  const showLegacyExport = !variant && !phone && activeMode === "synastry" && Boolean(comparisonText || legacyComparisonText);
  const exportText = comparisonText || legacyComparisonText;

  if (phone) {
    const mobileStage = (
      <div
        className="relative-mobile-studio-stage"
        data-testid="relative-studio-shell"
        data-studio-mode={viewMode}
      >
        <div className="relative-mobile-topbar" role="region" aria-label="合盘视图模式控制">
          <div className="relative-mobile-topbar-row">
            <StudioModeSwitch
              value={viewMode}
              onChange={setViewMode}
              compact
              compactPlainLabel="简明"
              compactProLabel="专业"
              ariaLabel="合盘视图模式"
            />
            {compactPairSelector ? (
              <div className="relative-mobile-pair-slot">{compactPairSelector}</div>
            ) : (
              partnerReadoutPill
            )}
          </div>
        </div>
        {slots.directionBar}
        <div className={isWheeledMode ? "relative-mobile-wheel-wrap" : "relative-mobile-quant-wrap"}>
          {slots.stage}
          {coreCrossAspectsStrip}
        </div>
        {slots.mobileSummary}
      </div>
    );

    const mobileDeckDrawer = (
      <div className="relative-mobile-deck-sheet">
        <div className="relative-mobile-deck-sheet-bar">
          <span className="relative-mobile-deck-sheet-eyebrow">{RELATIVE_MODE_GUIDE[activeMode].eyebrow}</span>
          <StudioModeSwitch
            value={viewMode}
            onChange={setViewMode}
            compact
            compactPlainLabel="简明"
            compactProLabel="专业"
            ariaLabel="抽屉内切换合盘视图模式"
          />
        </div>
        {slots.deck}
      </div>
    );

    return (
      <ResultShell kind="synastry" rootClassName="synastry-suite relative-studio-result-shell" tools={false}>
        <ResponsiveWorkbench
          title={modeTitle}
          className="relative-studio-mobile-workbench"
          overlayClassName="relative-studio-mobile-overlay"
          showSettings
          showDetails={slots.hasResult}
          settingsOpen={mobileSettingsOpen}
          onSettingsOpenChange={setMobileSettingsOpen}
          detailsOpen={mobileDetailsOpen}
          onDetailsOpenChange={setMobileDetailsOpen}
          settings={mobileSettingsContent}
          stage={mobileStage}
          details={mobileDeckDrawer}
          mobileDetails={mobileDeckDrawer}
        />
      </ResultShell>
    );
  }

  const commandBar = (
    <StudioCommandBar
      ariaLabel="合盘工作台顶部控制栏"
      className="relative-studio-command-bar"
      hasStudioAiAction
      left={
        <>
          <StudioModeSwitch
            value={viewMode}
            onChange={setViewMode}
            plainLabel="简明合盘"
            proLabel="专业合盘"
            ariaLabel="合盘视图模式"
          />
          {compactPairSelector ? compactPairSelector : !variant ? legacyNameInputs : partnerReadoutPill}
        </>
      }
      actions={
        <StudioActionButton
          ariaLabel="AI 解读这段关系"
          onClick={() => askRelationPrompt(slots.aiPrompt)}
        >
          <Sparkles size={13} aria-hidden="true" />
          <span>AI 解读</span>
        </StudioActionButton>
      }
      sidebarControl={{
        canPin: canPinSidebar,
        pinned: showPinnedSidebar,
        onTogglePin: togglePinnedSidebar,
        drawerOpen: settingsDrawerOpen,
        onOpenDrawer: (trigger) => {
          settingsTriggerRef.current = trigger ?? null;
          setSettingsDrawerOpen(true);
        },
        settingsLabel: "参数",
        settingsAriaLabel: `${modeTitle}参数`,
      }}
    />
  );

  return (
    <ResultShell
      kind="synastry"
      rootClassName="synastry-suite relative-studio-result-shell"
      tools={showLegacyExport ? { kind: "synastry", conclusionText: exportText } : false}
    >
      <StudioWorkspaceShell
        dataTestId="relative-studio-shell"
        dataMode={viewMode}
        className={`relative-studio-shell xy-workbench${isWheeledMode ? " is-wheeled-mode" : " is-quant-mode"}`}
        bodyClassName="relative-studio-body"
        stageClassName={`relative-studio-stage-col${isWheeledMode ? " is-wheeled-stage" : " is-quant-stage"}`}
        deckClassName="relative-studio-deck-col"
        commandBar={commandBar}
        settings={desktopSettingsContent}
        pinnedSidebar={showPinnedSidebar}
        settingsDrawerOpen={settingsDrawerOpen}
        onSettingsDrawerClose={() => setSettingsDrawerOpen(false)}
        settingsDrawerTitle={`${modeTitle}参数`}
        settingsDrawerAriaLabel={`${modeTitle}参数`}
        settingsDrawerPlacement="left"
        settingsDrawerWidth={312}
        settingsFinalFocus={() => settingsTriggerRef.current}
        pinnedAriaLabel="合盘固定参数栏"
        stageAriaLabel={`${modeTitle}主盘面`}
        deckAriaLabel={`${modeTitle}解读分析舱`}
        stage={
          <div className="relative-studio-stage-inner">
            {slots.directionBar}
            {slots.stage}
            {coreCrossAspectsStrip}
          </div>
        }
        deck={slots.deck}
      />
    </ResultShell>
  );
}
