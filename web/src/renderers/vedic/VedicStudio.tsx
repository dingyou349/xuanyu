import "@/styles/modules/vedic/vedic-styles";
import React, { useRef, useState } from 'react';
import { StudioWorkspaceShell } from '../../components/workbench';
import { useStudioPreferences } from '../../hooks/useStudioPreferences';
import { dispatchOracleAsk } from '../../ai/oracleBridge';
import { VedicSettingsSidebar } from './VedicSettingsSidebar';
import { TimePlaceControls } from '../../components/time/TimePlaceControls';
import { useCompactViewport } from '../../hooks/useCompactViewport';
import { usePageMotion } from '../../hooks/usePageMotion';
import type { IndiaChartRequestCache } from '../../platform/india/indiaChartRequests';
import { PLAIN_VARGAS, QUICK_VARGAS } from './vedicStudioHelpers';
import { useVedicStudioAnchorFocus } from './useVedicStudioSnapshots';
import { useVedicStudioController } from './useVedicStudioController';
import { VedicStudioCommandBar } from './VedicStudioCommandBar';
import { VedicStudioDeck, VedicStudioStage } from './VedicStudioStage';
import {
  asString,
  type VedicRecalculateHandler,
  type VedicStudioChartProp,
} from './vedicTypes';

export interface VedicStudioProps {
  chart: VedicStudioChartProp;
  result?: unknown;
  onRecalculate?: VedicRecalculateHandler;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  sidebarExtra?: React.ReactNode;
  zeriMode?: boolean;
  loading?: boolean;
  error?: string;
  indiaChartRequests?: IndiaChartRequestCache;
}

export const VedicStudio: React.FC<VedicStudioProps> = ({
  chart,
  result,
  onRecalculate,
  showMobileDrawer: propShowMobileDrawer,
  setShowMobileDrawer,
  sidebarExtra,
  zeriMode = false,
  loading = false,
  error = '',
  indiaChartRequests,
}) => {
  const phone = useCompactViewport('(max-width: 767px)');
  const [internalShowDrawer, setInternalShowDrawer] = useState(false);
  const showSettingsDrawer = propShowMobileDrawer ?? internalShowDrawer;
  const setShowSettingsDrawer = setShowMobileDrawer ?? setInternalShowDrawer;
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);

  const {
    viewMode,
    setViewMode,
    pinnedSidebar,
    setPinnedSidebar,
    isWideDesktop,
  } = useStudioPreferences('vedic', {
    forcePro: zeriMode,
    forcePinnedSidebar: zeriMode,
  });

  const togglePinnedSidebar = () => {
    const next = !pinnedSidebar;
    setPinnedSidebar(next);
    if (next) setShowSettingsDrawer(false);
  };
  const canPinSidebar = !phone && (viewMode === 'pro' || isWideDesktop);
  const showPinnedDesktopSidebar = !phone && (zeriMode || (canPinSidebar && pinnedSidebar));

  const [mobileStageView, setMobileStageView] = useState<'chart' | 'list'>('chart');
  const [zoomed, setZoomed] = useState(false);

  const ctrl = useVedicStudioController({
    chart,
    result,
    onRecalculate,
    zeriMode,
    loading,
    error,
    indiaChartRequests,
    viewMode,
    setViewMode,
  });

  const handlePlanetClick = (planetId: string) => {
    ctrl.setAspectSourceId((prev) => {
      const next = prev === planetId ? null : planetId;
      ctrl.setSelectedTarget(next ? { kind: 'planet', planetId: next } : null);
      return next;
    });
  };

  const handleHouseClick = (houseNumber: number, signNumber: number) => {
    ctrl.setAspectSourceId(null);
    ctrl.setSelectedTarget((prev) =>
      prev?.kind === 'house' && prev.houseNumber === houseNumber ? null : { kind: 'house', houseNumber, signNumber },
    );
  };

  const handleFocusPlanet = (planetId: string) => {
    ctrl.setAspectSourceId(planetId);
    ctrl.setSelectedTarget({ kind: 'planet', planetId });
  };

  const handleCloseInspector = () => {
    ctrl.setSelectedTarget(null);
    ctrl.setAspectSourceId(null);
  };

  const handleAskAi = (prompt: string) => {
    dispatchOracleAsk({ label: '印度占星 · AI 深解', prompt, technique: 'india', autoSend: true });
  };

  const stageRef = useRef<HTMLDivElement>(null);
  usePageMotion(
    stageRef,
    [
      ctrl.stageMode,
      ctrl.stageMode === 'quad' ? ctrl.vargaSet.join('/') : ctrl.renderedVargaDef.fractal,
      ctrl.chartStyle,
      ctrl.degreeDisplayMode,
      ctrl.notationMode,
      ctrl.fields.indiaLagnaRef,
      ctrl.fields.indiaDirection,
      ctrl.overlayBB,
      ctrl.resultAyanamsa,
      ctrl.resultHouse,
    ].join('|'),
  );

  useVedicStudioAnchorFocus({
    ascSignNumber: ctrl.ascSignNumber,
    stageRef,
    setActiveDeckTab: ctrl.setActiveDeckTab,
    setAspectSourceId: ctrl.setAspectSourceId,
    setSelectedTarget: ctrl.setSelectedTarget,
  });

  const zeriTimePlace = zeriMode ? (
    <TimePlaceControls
      label="印度"
      referenceView
      value={{
        date: asString(ctrl.fields.date) || '',
        time: asString(ctrl.fields.time) || '',
        zone: asString(ctrl.fields.zone) || '',
        latitude: ctrl.fields.latitude as number | string | undefined,
        longitude: ctrl.fields.longitude as number | string | undefined,
        cityName: asString(ctrl.fields.cityName) || '',
      }}
      onChange={(value) => ctrl.handleFieldsChange({ ...value, place: value.cityName })}
    />
  ) : undefined;

  const selectedHouseNumber = ctrl.selectedTarget?.kind === 'house' ? ctrl.selectedTarget.houseNumber : null;
  const quickVargasList = viewMode === 'plain' ? PLAIN_VARGAS : QUICK_VARGAS;

  return (
    <div className={`vedic-studio is-mode-${viewMode}${phone ? ' is-mobile' : ' is-desktop'}`} data-vedic-mode={viewMode}>
      <StudioWorkspaceShell
        className="vedic-workspace-shell"
        bodyClassName={`vedic-pc-workspace${showPinnedDesktopSidebar ? ' has-pinned-left' : ''}`}
        stageClassName={`vedic-column-center${phone ? ' vedic-mobile-stage' : ''}`}
        deckClassName="vedic-column-right"
        dataMode={viewMode}
        commandBar={
          <VedicStudioCommandBar
            phone={phone}
            viewMode={viewMode}
            onChangeViewMode={ctrl.changeViewMode}
            chartStyle={ctrl.chartStyle}
            onChartStyleChange={ctrl.setChartStyle}
            notationMode={ctrl.notationMode}
            onNotationChange={ctrl.handleNotationChange}
            activeStageChoice={ctrl.activeStageChoice}
            onStageViewSelect={ctrl.handleStageViewSelect}
            mobileStageView={mobileStageView}
            onMobileStageViewChange={setMobileStageView}
            canPinSidebar={canPinSidebar}
            zeriMode={zeriMode}
            showPinnedDesktopSidebar={showPinnedDesktopSidebar}
            onTogglePinnedSidebar={togglePinnedSidebar}
            showSettingsDrawer={showSettingsDrawer}
            onOpenSettingsDrawer={(trigger) => {
              settingsTriggerRef.current = (trigger as HTMLButtonElement | undefined) ?? null;
              setShowSettingsDrawer(true);
            }}
          />
        }
        stage={
          <VedicStudioStage
            phone={phone}
            mobileStageView={mobileStageView}
            hasChart={ctrl.hasChart}
            chartFrameMode={ctrl.chartFrameMode}
            stageMode={ctrl.stageMode}
            currentVarga={ctrl.currentVarga}
            quickVargasList={quickVargasList}
            canRecalculate={Boolean(onRecalculate)}
            onVargaChange={ctrl.handleVargaChange}
            chartContext={ctrl.chartContext}
            chartStatus={ctrl.chartStatus}
            error={error}
            loading={loading}
            zeriMode={zeriMode}
            zoomed={zoomed}
            onToggleZoom={() => setZoomed((value) => !value)}
            showRetryTripataki={ctrl.needsTripataki && !ctrl.waitingForTripataki && !loading}
            onRetryTripataki={() => ctrl.handleFieldsChange({ tripataki: 1 })}
            stageRef={stageRef}
            activeChartObj={ctrl.chartObj}
            displayChartObj={ctrl.displayChartObj}
            referenceObjects={ctrl.referenceObjects}
            renderedVargaDef={ctrl.renderedVargaDef}
            vargaCells={ctrl.vargaCharts.cells}
            onRetryVargaCell={(n) => {
              if (n === ctrl.vargaSet[0] && ctrl.primaryMismatch) ctrl.requestVarga(n);
              ctrl.vargaCharts.retry(n);
            }}
            chartStyle={ctrl.chartStyle}
            fields={ctrl.fields}
            display={ctrl.display}
            degreeDisplayMode={ctrl.degreeDisplayMode}
            planetGlyphMode={ctrl.planetGlyphMode}
            notationMode={ctrl.notationMode}
            aspectSourceId={ctrl.aspectSourceId}
            selectedHouseNumber={selectedHouseNumber}
            overlayPoint={ctrl.overlayPoint}
            overlayBB={ctrl.overlayBB}
            ascSignNumber={ctrl.ascSignNumber}
            ayanamsaLabel={ctrl.ayanamsaLabel}
            hsysLabel={ctrl.hsysLabel}
            resultAyanamsaLabel={ctrl.resultAyanamsaLabel}
            resultHouseLabel={ctrl.resultHouseLabel}
            vargaSet={ctrl.vargaSet}
            onVargaSetChange={ctrl.changeVargaSet}
            onPlanetClick={handlePlanetClick}
            onHouseClick={handleHouseClick}
            onFocusPlanet={handleFocusPlanet}
          />
        }
        deck={
          <VedicStudioDeck
            phone={phone}
            viewMode={viewMode}
            chartFrameMode={ctrl.chartFrameMode}
            primaryMismatch={ctrl.primaryMismatch}
            loading={loading}
            hasPendingRequest={ctrl.hasPendingRequest}
            zeriMode={zeriMode}
            hasChart={ctrl.hasChart}
            vargaSet={ctrl.vargaSet}
            activeChartObj={ctrl.chartObj}
            ascSignNumber={ctrl.ascSignNumber}
            fields={ctrl.fields}
            indiaNakshatraCount={ctrl.tableSettings.indiaNakshatraCount}
            aspectSourceId={ctrl.aspectSourceId}
            activeDeckTab={ctrl.activeDeckTab}
            onActiveDeckTabChange={ctrl.setActiveDeckTab}
            activeVargaKey={ctrl.activeVargaDef.key}
            onVargaChange={ctrl.handleVargaChange}
            onRecalculate={ctrl.handleFieldsChange}
            onFocusPlanet={handleFocusPlanet}
            onSwitchToPro={() => ctrl.changeViewMode('pro')}
            onAskAi={handleAskAi}
            inspectorData={ctrl.inspectorData}
            onCloseInspector={handleCloseInspector}
          />
        }
        settings={
          <VedicSettingsSidebar
            fields={{ ...ctrl.fields, indiaNakScheme: String(ctrl.tableSettings.indiaNakshatraCount) }}
            onFieldsChange={ctrl.handleFieldsChange}
            viewMode={viewMode}
            onSwitchToPro={() => ctrl.changeViewMode('pro')}
            currentVarga={ctrl.currentVarga}
            onVargaChange={ctrl.handleVargaChange}
            chartStyle={ctrl.chartStyle}
            onChartStyleChange={ctrl.setChartStyle}
            degreeDisplayMode={ctrl.degreeDisplayMode}
            onDegreeDisplayModeChange={ctrl.setDegreeDisplayMode}
            planetGlyphMode={ctrl.planetGlyphMode}
            onPlanetGlyphModeChange={ctrl.handlePlanetGlyphModeChange}
            planetNotationMode={ctrl.notationMode}
            onPlanetNotationModeChange={ctrl.handleNotationChange}
            overlayBB={ctrl.overlayBB}
            onOverlayBBChange={ctrl.setOverlayBB}
            chartFrameMode={ctrl.chartFrameMode}
            onChartFrameModeChange={ctrl.changeChartFrameMode}
            vargaSet={ctrl.vargaSet}
            onVargaSetChange={ctrl.changeVargaSet}
            centerBadgeType={ctrl.centerBadgeType}
            onCenterBadgeTypeChange={ctrl.setCenterBadgeType}
            isPinned={pinnedSidebar}
            onTogglePin={!phone && !zeriMode ? togglePinnedSidebar : undefined}
            inDrawer={!showPinnedDesktopSidebar}
            timePlace={zeriTimePlace}
            sidebarExtra={sidebarExtra}
          />
        }
        pinnedSidebar={showPinnedDesktopSidebar}
        pinnedAriaLabel="印占固定参数栏"
        stageAriaLabel="印度占星主舞台"
        deckAriaLabel="印占判读"
        settingsDrawerOpen={showSettingsDrawer && !showPinnedDesktopSidebar}
        onSettingsDrawerClose={() => setShowSettingsDrawer(false)}
        settingsDrawerTitle="印占设置"
        settingsFinalFocus={() => settingsTriggerRef.current}
      />
    </div>
  );
};
