import React, { type ReactNode } from "react";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import type { StudioViewMode } from "../../hooks/useStudioPreferences";

export interface TarotNativeLayoutProps {
  phone: boolean;
  viewMode: StudioViewMode;
  workspacePhase: "reading" | "ritual";
  focusAltar: boolean;
  pinnedSidebar: boolean;
  settingsDrawerOpen: boolean;
  onSettingsDrawerClose: () => void;
  settingsTriggerRef: React.RefObject<HTMLElement | null>;
  detailsOpen: boolean;
  onDetailsOpenChange: (open: boolean) => void;
  peekSummary: string;
  commandBar: ReactNode;
  feedback: ReactNode;
  settingsPanel: ReactNode;
  cardsStage: ReactNode;
  lensPanel: ReactNode;
  ritualStageNode: ReactNode;
}

export function TarotNativeLayout({
  phone,
  viewMode,
  workspacePhase,
  focusAltar,
  pinnedSidebar,
  settingsDrawerOpen,
  onSettingsDrawerClose,
  settingsTriggerRef,
  detailsOpen,
  onDetailsOpenChange,
  peekSummary,
  commandBar,
  feedback,
  settingsPanel,
  cardsStage,
  lensPanel,
  ritualStageNode,
}: TarotNativeLayoutProps) {
  if (phone) {
    return (
      <div className="tarot-workbench-shell">
        {commandBar}
        {workspacePhase === "ritual" ? (
          <div key="ritual" className="tarot-mobile-stage tarot-phase-stage" data-phase="ritual">
            {feedback}
            {ritualStageNode}
          </div>
        ) : (
          <ResponsiveWorkbench
            title="塔罗"
            className="tarot-workbench-shell"
            overlayClassName="tarot-mobile-workbench-overlay"
            mobilePresentation="map-sheet"
            peekSummary={peekSummary}
            detailsOpen={detailsOpen}
            onDetailsOpenChange={onDetailsOpenChange}
            desktopContent={null}
            settings={<>{feedback}{settingsPanel}</>}
            stage={
              <div key="reading" className="tarot-mobile-stage tarot-phase-stage" data-phase="reading">
                {feedback}
                {cardsStage}
              </div>
            }
            details={<>{feedback}{lensPanel}</>}
          />
        )}
      </div>
    );
  }

  return (
    <StudioWorkspaceShell
      className={`tarot-studio-shell${workspacePhase === "ritual" ? " is-ritual-active" : ""}`}
      dataMode={viewMode}
      commandBar={commandBar}
      stage={
        <div className="tarot-stage-column">
          {feedback}
          <div key={workspacePhase} className="tarot-phase-stage" data-phase={workspacePhase}>
            {workspacePhase === "ritual" ? ritualStageNode : cardsStage}
          </div>
        </div>
      }
      deck={
        workspacePhase === "ritual" || focusAltar ? undefined : (
          <div className="tarot-deck-column">{lensPanel}</div>
        )
      }
      settings={settingsPanel}
      pinnedSidebar={!phone && workspacePhase === "reading" && viewMode === "pro" && pinnedSidebar}
      settingsDrawerOpen={settingsDrawerOpen}
      onSettingsDrawerClose={onSettingsDrawerClose}
      settingsDrawerTitle="塔罗抽牌与牌阵设置"
      settingsDrawerAriaLabel="塔罗抽牌与牌阵设置抽屉"
      settingsFinalFocus={() => settingsTriggerRef.current}
      pinnedAriaLabel="塔罗固定参数栏"
      stageAriaLabel="塔罗占卜主舞台"
      deckAriaLabel="塔罗判读分析区"
    />
  );
}
