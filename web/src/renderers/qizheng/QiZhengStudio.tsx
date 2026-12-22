import '@/styles/modules/qizheng/qizheng-styles';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { dispatchOracleAsk } from '../../ai/oracleBridge';
import { TimePlaceControls } from '../../components/time/TimePlaceControls';
import { StudioWorkspaceShell } from '../../components/workbench';
import {
  findAnchorElementByText,
  pulseAnchorElement,
  useChartAnchorFocus,
} from '../../components/workbench/useChartAnchorFocus';
import { useIsEmbeddedPreview } from '../../components/workbench/WorkbenchChromeContext';
import { useCompactViewport } from '../../hooks/useCompactViewport';
import { useStudioPreferences } from '../../hooks/useStudioPreferences';
import { TechniqueVisibility } from '../../pages/technique/TechniqueVisibility';
import type { QiZhengTab } from './QiZhengMoiraPanel';
import type { QiZhengPlainTab } from './QiZhengPlainDeck';
import { QiZhengSettingsSidebar } from './QiZhengSettingsSidebar';
import { useQizhengStageMetaRows } from './QiZhengStageFloatInspector';
import { QiZhengStudioCommandBar } from './QiZhengStudioCommandBar';
import { QiZhengStudioDeck } from './QiZhengStudioDeck';
import { QiZhengStudioStage } from './QiZhengStudioStage';
import { QIZHENG_CHART_STYLES } from './qizhengConstants';
import type { QiZhengRingDensity, QiZhengSelectedTarget } from './qizhengPlainGuide';
import { resolveStudioAnchorTarget } from './qizhengStudioModel';
import { apparentSolarText } from './qizhengWheelCaptions';
import { useQizhengStudioChartData } from './useQizhengStudioChartData';
import { useQizhengStudioZoomPan } from './useQizhengStudioZoomPan';

export interface QiZhengStudioProps {
  chart: unknown;
  result?: unknown;
  onRecalculate?: (patch: Record<string, unknown>) => void;
  onRecalculateCancel?: () => void;
  showMobileDrawer?: boolean;
  setShowMobileDrawer?: (show: boolean) => void;
  sidebarExtra?: React.ReactNode;
  zeriMode?: boolean;
  onChartReady?: (result: unknown) => void;
}

export const QiZhengStudio: React.FC<QiZhengStudioProps> = ({
  chart,
  result,
  onRecalculate,
  onRecalculateCancel,
  showMobileDrawer: propShowDrawer,
  setShowMobileDrawer: propSetShowDrawer,
  sidebarExtra,
  zeriMode = false,
  onChartReady,
}) => {
  const [studyTab, setStudyTab] = useState<QiZhengTab | null>(null);
  const [internalDrawerOpen, setInternalDrawerOpen] = useState(false);
  const drawerOpen = propSetShowDrawer ? Boolean(propShowDrawer) : (propShowDrawer ?? internalDrawerOpen);
  const setDrawerOpen = useCallback(
    (next: boolean) => {
      if (propSetShowDrawer) propSetShowDrawer(next);
      else setInternalDrawerOpen(next);
    },
    [propSetShowDrawer],
  );

  const {
    viewMode,
    setViewMode: writeViewMode,
    pinnedSidebar: pinSettings,
    togglePinnedSidebar: togglePinSettings,
    isWideDesktop,
  } = useStudioPreferences('qizheng', { forcePinnedSidebar: zeriMode });
  const [userRingDensity, setUserRingDensity] = useState<QiZhengRingDensity | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<QiZhengSelectedTarget | null>(null);
  const [plainTab, setPlainTab] = useState<QiZhengPlainTab>('portrait');
  const [mobileBoardView, setMobileBoardView] = useState<'wheel' | 'cards'>('wheel');
  const isVisible = useContext(TechniqueVisibility);

  const setViewMode = useCallback(
    (next: 'plain' | 'pro') => {
      writeViewMode(next);
      setUserRingDensity(null);
    },
    [writeViewMode],
  );
  const resetSelection = useCallback(() => setSelectedTarget(null), []);
  const resetStudyTab = useCallback(() => setStudyTab(null), []);

  const skipWesternHouseGrid =
    !zeriMode && (userRingDensity === 'clean' || (userRingDensity === null && viewMode === 'plain'));

  const data = useQizhengStudioChartData({
    chart,
    result,
    zeriMode,
    isVisible,
    skipWesternHouseGrid,
    onRecalculate,
    onRecalculateCancel,
    onChartReady,
    onResetSelection: resetSelection,
    onResetStudyTab: resetStudyTab,
  });

  const canUsePlainMode = data.usingFull && data.style !== 'pick' && !zeriMode;
  const effectiveViewMode: 'plain' | 'pro' = canUsePlainMode ? viewMode : 'pro';
  const ringDensity: QiZhengRingDensity =
    userRingDensity ?? (effectiveViewMode === 'plain' ? 'clean' : 'standard');

  const phone = useCompactViewport('(max-width: 767px)');
  const medium = useCompactViewport('(max-width: 1023px)') && !phone;
  const isEmbeddedPreview = useIsEmbeddedPreview();
  const studioRef = useRef<HTMLDivElement>(null);
  const boardFrameRef = useRef<HTMLDivElement>(null);
  const [narrowStage, setNarrowStage] = useState(false);

  useEffect(() => {
    const el = studioRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const sync = (w: number) => {
      if (w > 0) setNarrowStage(w < 920);
    };
    sync(el.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => sync(entries[0]?.contentRect?.width ?? 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const canPinSidebar = !phone && !medium && (effectiveViewMode === 'pro' || isWideDesktop);
  const isPinnedLeft = canPinSidebar && pinSettings;
  const zoomPan = useQizhengStudioZoomPan();

  const handleAskAi = useCallback(
    (prompt: string) => {
      dispatchOracleAsk({
        label: data.chartName ? `七政 · ${data.chartName}` : '七政四余',
        prompt,
        technique: 'qizheng',
        autoSend: false,
      });
    },
    [data.chartName],
  );

  useChartAnchorFocus(['qizhengkin', 'qizheng', 'guolao'], (anchor) => {
    const resolved = resolveStudioAnchorTarget(anchor, data.natalPlanets, data.qzChart);
    if (resolved.target) setSelectedTarget(resolved.target);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const frame = boardFrameRef.current;
        const target = findAnchorElementByText(frame, anchor.highlightText || resolved.token) || frame;
        pulseAnchorElement(target);
      });
    });
  });

  const birthTimePlace =
    data.birthDraft.date && data.birthDraft.time && data.birthDraft.zone ? (
      <TimePlaceControls
        label="七政"
        referenceView
        className="qizheng-time-place"
        value={data.birthDraft}
        onChange={(value, action) => data.updateBirthTime(value, action !== 'edit')}
        onApply={(value) => data.updateBirthTime(value, true)}
      />
    ) : undefined;

  const transitTime =
    data.usingFull && ['moira', 'pick'].includes(data.style) ? (
      <>
        <TimePlaceControls
          label="七政流年"
          referenceView
          showLocation={false}
          className="qizheng-time-place"
          heading={data.style === 'pick' ? '天星择日动盘' : 'Moira流年'}
          value={{ ...data.transitDraft, cityName: '' }}
          onChange={(value, action) => data.updateTransitTime(value, action !== 'edit')}
          onApply={(value) => data.updateTransitTime(value, true)}
        />
        {data.transitInputIssue && <p role="alert">{data.transitInputIssue}</p>}
      </>
    ) : undefined;

  const chartStyleName =
    QIZHENG_CHART_STYLES.find(
      (option) => option.value === (data.style === 'vertical' ? 'qizhengkin' : data.style),
    )?.label || 'Moira 圆盘';
  const lifeDegree = Number(data.qzChart.mingDuDegree);
  const sunMoment = apparentSolarText(data.rootValue, data.qzChart);
  const lifeDegreeSummary =
    typeof data.qzChart.mingDuMansion === 'string' && data.qzChart.mingDuMansion
      ? `${data.qzChart.mingDuMansion}${data.qzChart.mingDuDegree != null && data.qzChart.mingDuDegree !== '' && Number.isFinite(lifeDegree) ? ` ${lifeDegree.toFixed(2)}°` : ''}`
      : '暂无数据';
  const lifeMasterSummary = data.facts.masters.lifeMasterStar || '暂无数据';
  const sunMomentShort = sunMoment?.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0] || sunMoment || '暂无数据';

  const stageMeta = useQizhengStageMetaRows({
    style: data.style,
    rootValue: data.rootValue,
    qzChart: data.qzChart,
    fields: data.displayFields,
    transitParams: data.transitParams,
    transitYear: data.transitYear,
    transitYearText: data.facts.transitYearText,
    mansionSystem: data.mansionSystem,
    electionData: data.electionPan.data,
    declination: data.pickDeclination,
  });
  const useStageInspector = (phone || narrowStage) && !(phone && mobileBoardView === 'cards');

  return (
    <div
      ref={studioRef}
      className="qizheng-studio"
      data-qizheng-mode={effectiveViewMode}
      data-qizheng-density={ringDensity}
    >
      <StudioWorkspaceShell
        className="qizheng-workspace-shell"
        bodyClassName="qizheng-studio-body"
        stageClassName="qizheng-board-stage"
        deckClassName="qizheng-reading-deck"
        dataMode={effectiveViewMode}
        commandBar={
          <QiZhengStudioCommandBar
            chartName={data.chartName}
            chartStyleName={chartStyleName}
            style={data.style}
            usingFull={data.usingFull}
            isEmbeddedPreview={isEmbeddedPreview}
            phone={phone}
            zeriMode={zeriMode}
            canUsePlainMode={canUsePlainMode}
            effectiveViewMode={effectiveViewMode}
            onViewModeChange={setViewMode}
            ringDensity={ringDensity}
            onRingDensityChange={setUserRingDensity}
            fields={data.fields}
            qzChart={data.qzChart}
            electionLifeDeg={data.electionPan.data?.lifeDeg}
            lifeDegreeSummary={lifeDegreeSummary}
            lifeMasterSummary={lifeMasterSummary}
            sunMomentShort={sunMomentShort}
            mobileBoardView={mobileBoardView}
            onMobileBoardViewChange={setMobileBoardView}
            canPinSidebar={canPinSidebar}
            isPinnedLeft={isPinnedLeft}
            onTogglePin={togglePinSettings}
            drawerOpen={drawerOpen}
            onOpenDrawer={() => setDrawerOpen(true)}
            onFieldsChange={data.handleFieldsChange}
            onClearSelection={resetSelection}
          />
        }
        stage={
          <QiZhengStudioStage
            boardFrameRef={boardFrameRef}
            chartName={data.chartName}
            style={data.style}
            usingFull={data.usingFull}
            fullStatus={data.full.status}
            fullError={data.full.error}
            legacyWaiting={data.legacyWaiting}
            fullWaiting={data.fullWaiting}
            coordinateNotice={data.coordinateNotice}
            electionPan={data.electionPan}
            transitPending={data.transitPending}
            transitError={data.transitError}
            phone={phone}
            mobileBoardView={mobileBoardView}
            zeriMode={zeriMode}
            effectiveViewMode={effectiveViewMode}
            useStageInspector={useStageInspector}
            rootValue={data.rootValue}
            qzChart={data.qzChart}
            fields={data.fields}
            displayFields={data.displayFields}
            display={data.display}
            contractTransit={data.contractTransit}
            displayTransit={data.displayTransit}
            transitParams={data.transitParams}
            transitAnchor={data.transitAnchor}
            transitDraft={data.transitDraft}
            transitActive={data.transitActive}
            transitYear={data.transitYear}
            transitYearDraft={data.transitYearDraft}
            validDraftYear={data.validDraftYear}
            draftYear={data.draftYear}
            birthGods={data.birthGods}
            transitGods={data.transitGods}
            mansionSystem={data.mansionSystem}
            ringDensity={ringDensity}
            pickDeclination={data.pickDeclination}
            magneticOffset={data.magneticOffset}
            natalPlanets={data.natalPlanets}
            fourRoles={data.fourRoles}
            aspectsList={data.aspectsList}
            selectedTarget={selectedTarget}
            onSelectTarget={setSelectedTarget}
            onAskAi={handleAskAi}
            onFieldsChange={data.handleFieldsChange}
            onUpdateTransitTime={data.updateTransitTime}
            onTransitYearDraftChange={data.setTransitYearDraft}
            onRequestTransit={data.requestTransit}
            onStepTransitYear={data.changeTransitYear}
            onAlignToday={data.handleAlignToday}
            zoomLevel={zoomPan.zoomLevel}
            panOffset={zoomPan.panOffset}
            canPan={zoomPan.canPan}
            hasPan={zoomPan.hasPan}
            isPanning={zoomPan.isPanning}
            onWheelZoom={zoomPan.handleWheelZoom}
            onPanDown={zoomPan.handlePanDown}
            onPanMove={zoomPan.handlePanMove}
            onPanEnd={zoomPan.handlePanEnd}
            onZoomDelta={zoomPan.changeZoom}
            onResetZoom={zoomPan.resetView}
            stageMeta={stageMeta}
          />
        }
        deck={
          <QiZhengStudioDeck
            data={data}
            effectiveViewMode={effectiveViewMode}
            useStageInspector={useStageInspector}
            selectedTarget={selectedTarget}
            onSelectTarget={setSelectedTarget}
            plainTab={plainTab}
            onPlainTabChange={setPlainTab}
            studyTab={studyTab}
            onStudyTabChange={setStudyTab}
            onOpenProLimits={() => {
              setViewMode('pro');
              setStudyTab('limits');
            }}
            onAskAi={handleAskAi}
          />
        }
        settings={
          <>
            {sidebarExtra}
            <QiZhengSettingsSidebar
              fields={data.fields}
              display={data.display}
              onFieldsChange={data.handleFieldsChange}
              onDisplayChange={data.handleDisplayChange}
              onKinDisplayChange={data.handleDisplayChange}
              planetaryHourMethod={
                typeof data.full.params.planetaryHourMethod === 'string'
                  ? data.full.params.planetaryHourMethod
                  : undefined
              }
              magneticOffset={data.magneticOffset}
              birthGods={data.birthGods}
              transitGods={data.transitGods}
              timePlace={birthTimePlace}
              transitTime={transitTime}
              viewMode={effectiveViewMode}
              ringDensity={ringDensity}
              onRingDensityChange={setUserRingDensity}
              onSwitchToPro={() => {
                setViewMode('pro');
                setUserRingDensity(null);
              }}
              inDrawer={!isPinnedLeft}
            />
          </>
        }
        pinnedSidebar={isPinnedLeft}
        pinnedAriaLabel="七政固定参数栏"
        stageAriaLabel="七政星盘舞台"
        deckAriaLabel="七政判读舱"
        settingsDrawerOpen={drawerOpen}
        onSettingsDrawerClose={() => setDrawerOpen(false)}
        settingsDrawerTitle="七政参数设置"
        settingsDrawerAriaLabel="七政参数设置抽屉"
        settingsDrawerClassName="xy-workbench-side qizheng-settings-drawer"
      />
    </div>
  );
};
