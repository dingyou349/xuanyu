import React from 'react';
import { TermTooltip } from '../../components/shared/TermTooltip';
import { QiZhengClassicWheel } from './QiZhengClassicWheel';
import { QiZhengMobileCards } from './QiZhengMobileCards';
import { QiZhengMoiraWheel } from './QiZhengMoiraWheel';
import { QiZhengPickReading } from './QiZhengPickReading';
import { QiZhengPickSearch } from './QiZhengPickSearch';
import { QiZhengPickWheel } from './QiZhengPickWheel';
import { QiZhengStageFloatInspector } from './QiZhengStageFloatInspector';
import { QiZhengStageMetaChip } from './QiZhengStageMetaChip';
import { QiZhengTransitStrip } from './QiZhengTransitStrip';
import { QiZhengVerticalWheel } from './QiZhengVerticalWheel';
import type { moiraAspectRows } from './qizhengAspects';
import type { getQizhengMagneticDeclination } from './qizhengMagneticDeclination';
import type { MoiraNatalPlanetItem } from './qizhengMoiraPanelHelpers';
import type {
  FourRoleCard,
  QiZhengRingDensity,
  QiZhengSelectedTarget,
} from './qizhengPlainGuide';
import type { QizhengDisplayConfig, QizhengRecord } from './qizhengTypes';
import type { QizhengElectionPanData } from './useQizhengElectionPan';

export interface QiZhengStudioStageProps {
  boardFrameRef: React.RefObject<HTMLDivElement | null>;
  chartName?: string;
  style: string;
  usingFull: boolean;
  fullStatus: string;
  fullError?: string;
  legacyWaiting: boolean;
  fullWaiting: boolean;
  coordinateNotice: string;
  electionPan: {
    data: QizhengElectionPanData | null;
    loading: boolean;
    error: string | null;
  };
  transitPending: boolean;
  transitError: string;
  phone: boolean;
  mobileBoardView: 'wheel' | 'cards';
  zeriMode: boolean;
  effectiveViewMode: 'plain' | 'pro';
  useStageInspector: boolean;
  rootValue: QizhengRecord;
  qzChart: QizhengRecord;
  fields: QizhengRecord;
  displayFields: QizhengRecord;
  display: QizhengDisplayConfig;
  contractTransit: QizhengRecord | null;
  displayTransit: QizhengRecord | null;
  transitParams: { date: string; time: string; zone: string };
  transitAnchor: { date: string; time: string; zone: string };
  transitDraft: { date: string; time: string; zone: string };
  transitActive: boolean;
  transitYear: number;
  transitYearDraft: string;
  validDraftYear: boolean;
  draftYear: number;
  birthGods: Record<string, string[]>;
  transitGods: Record<string, string[]>;
  mansionSystem: string | null;
  ringDensity: QiZhengRingDensity;
  pickDeclination?: number;
  magneticOffset: ReturnType<typeof getQizhengMagneticDeclination> | null;
  natalPlanets: MoiraNatalPlanetItem[];
  fourRoles: FourRoleCard[];
  aspectsList: ReturnType<typeof moiraAspectRows>;
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget: (target: QiZhengSelectedTarget | null) => void;
  onAskAi: (prompt: string) => void;
  onFieldsChange: (patch: Record<string, unknown>) => void;
  onUpdateTransitTime: (value: { date: string; time: string; zone: string }, commit: boolean) => void;
  onTransitYearDraftChange: (value: string) => void;
  onRequestTransit: (year: number | null) => void;
  onStepTransitYear: (delta: number) => void;
  onAlignToday: () => void;
  zoomLevel: number;
  panOffset: { x: number; y: number };
  canPan: boolean;
  hasPan: boolean;
  isPanning: boolean;
  onWheelZoom: (event: React.WheelEvent<HTMLDivElement>) => void;
  onPanDown: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPanMove: (event: React.PointerEvent<HTMLDivElement>) => void;
  onPanEnd: (event: React.PointerEvent<HTMLDivElement>) => void;
  onZoomDelta: (delta: number) => void;
  onResetZoom: () => void;
  stageMeta: { summary: string; rows: Array<{ label: string; value: string }> };
}

export const QiZhengStudioStage: React.FC<QiZhengStudioStageProps> = ({
  boardFrameRef,
  chartName,
  style,
  usingFull,
  fullStatus,
  fullError,
  legacyWaiting,
  fullWaiting,
  coordinateNotice,
  electionPan,
  transitPending,
  transitError,
  phone,
  mobileBoardView,
  zeriMode,
  effectiveViewMode,
  useStageInspector,
  rootValue,
  qzChart,
  fields,
  displayFields,
  display,
  contractTransit,
  displayTransit,
  transitParams,
  transitAnchor,
  transitDraft,
  transitActive,
  transitYear,
  transitYearDraft,
  validDraftYear,
  draftYear,
  birthGods,
  transitGods,
  mansionSystem,
  ringDensity,
  pickDeclination,
  magneticOffset,
  natalPlanets,
  fourRoles,
  aspectsList,
  selectedTarget,
  onSelectTarget,
  onAskAi,
  onFieldsChange,
  onUpdateTransitTime,
  onTransitYearDraftChange,
  onRequestTransit,
  onStepTransitYear,
  onAlignToday,
  zoomLevel,
  panOffset,
  canPan,
  hasPan,
  isPanning,
  onWheelZoom,
  onPanDown,
  onPanMove,
  onPanEnd,
  onZoomDelta,
  onResetZoom,
  stageMeta,
}) => (
  <>
    {coordinateNotice && style === 'moira' && (
      <div className="qizheng-stage-notice" role="note">
        {coordinateNotice}
      </div>
    )}
    {fullWaiting && (
      <div className="qizheng-stage-notice" role={fullError ? 'alert' : 'status'}>
        {legacyWaiting
          ? '正在计算坚七政…'
          : fullStatus === 'invalid'
            ? fullError
            : fullError
              ? `果老盘计算失败：${fullError}`
              : '正在计算果老盘…'}
      </div>
    )}
    {style === 'pick' && (electionPan.loading || electionPan.error) && (
      <p className="qizheng-stage-notice" role={electionPan.error ? 'alert' : 'status'}>
        {electionPan.error ? `天星动盘计算暂未完成：${electionPan.error}` : '正在计算天星动盘…'}
      </p>
    )}
    {style === 'moira' && (transitPending || transitError) && (
      <p className="qizheng-stage-notice" role={transitError ? 'alert' : 'status'}>
        {transitError ? `流年盘计算失败：${transitError}` : '正在计算流年盘…'}
      </p>
    )}

    {!fullWaiting && (
      <div ref={boardFrameRef} className="qizheng-board-frame" data-capture-chart-only>
        {phone && mobileBoardView === 'cards' ? (
          style === 'pick' ? (
            <div className="qizheng-mobile-pick-stage" data-testid="qizheng-mobile-pick-stage">
              <QiZhengPickReading
                electionData={electionPan.data}
                loading={electionPan.loading}
                error={electionPan.error}
                transitParams={transitParams}
                transitChart={displayTransit}
                election={fields}
                declination={pickDeclination}
                selectedTarget={selectedTarget}
                onSelectTarget={onSelectTarget}
              />
              <QiZhengPickSearch
                transitParams={transitParams}
                latitude={fields.latitude as string | number | undefined}
                longitude={fields.longitude as string | number | undefined}
                onAdopt={(moment) => onUpdateTransitTime({ ...moment, zone: transitAnchor.zone }, true)}
              />
            </div>
          ) : (
            <QiZhengMobileCards
              natalPlanets={natalPlanets}
              fourRoles={fourRoles}
              selectedTarget={selectedTarget}
              onSelectTarget={onSelectTarget}
            />
          )
        ) : (
          <div className="qizheng-wheel-viewport" onWheel={onWheelZoom}>
            <div
              className={`qizheng-wheel-zoom-container${canPan ? ' is-pannable' : ''}${isPanning ? ' is-panning' : ' is-animated'}`}
              style={{ transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoomLevel})` }}
              onPointerDown={onPanDown}
              onPointerMove={onPanMove}
              onPointerUp={onPanEnd}
              onPointerCancel={onPanEnd}
            >
              {style === 'classic' ? (
                <QiZhengClassicWheel
                  rootValue={rootValue}
                  chart={qzChart}
                  params={displayFields}
                  display={display}
                  chartName={chartName}
                  selectedTarget={selectedTarget}
                  onSelectTarget={onSelectTarget}
                />
              ) : style === 'pick' ? (
                <QiZhengPickWheel
                  rootValue={rootValue}
                  chart={qzChart}
                  params={displayFields}
                  election={fields}
                  electionData={electionPan.data}
                  transitParams={transitParams}
                  birthGods={Object.keys(birthGods).length ? birthGods : undefined}
                  declination={pickDeclination}
                  declinationOutOfRange={magneticOffset?.outOfRange}
                  display={display}
                  selectedTarget={selectedTarget}
                  onSelectTarget={onSelectTarget}
                  showCornerCaptions={false}
                />
              ) : style === 'qizhengkin' || style === 'vertical' ? (
                <QiZhengVerticalWheel
                  pan={rootValue}
                  chart={qzChart}
                  params={fields}
                  selectedTarget={selectedTarget}
                  onSelectTarget={onSelectTarget}
                />
              ) : (
                <QiZhengMoiraWheel
                  rootValue={rootValue}
                  chart={qzChart}
                  params={displayFields}
                  transitParams={transitParams}
                  transitValue={contractTransit || displayTransit || undefined}
                  birthGods={birthGods}
                  transitGods={transitGods}
                  mansionSystem={mansionSystem}
                  display={display}
                  electionData={electionPan.data}
                  ringDensity={ringDensity}
                  selectedTarget={selectedTarget}
                  onSelectTarget={onSelectTarget}
                  showCornerCaptions={false}
                  onAgeClick={(yr) => {
                    if (!Number.isInteger(yr) || yr < 1 || yr > 9999) return;
                    onUpdateTransitTime(
                      { ...transitDraft, date: `${String(yr).padStart(4, '0')}-07-01`, time: '12:00:00' },
                      true,
                    );
                  }}
                />
              )}
            </div>
          </div>
        )}
      </div>
    )}

    {!fullWaiting && useStageInspector && selectedTarget && (
      <QiZhengStageFloatInspector
        target={selectedTarget}
        mode={effectiveViewMode}
        fourRoles={fourRoles}
        aspects={aspectsList}
        onClose={() => onSelectTarget(null)}
        onAskAi={onAskAi}
      />
    )}

    {!legacyWaiting && !(phone && mobileBoardView === 'cards') && (
      <QiZhengTransitStrip
        showTransitControls={usingFull && style !== 'classic'}
        isPickStyle={style === 'pick'}
        staticHint={
          style === 'classic'
            ? `经典原盘 · ${(fields.classicShape || 'square') === 'circle' ? '圆形盘' : '方形盘'}`
            : '本命星盘视图'
        }
        kinTransitMode={
          !usingFull
            ? ((fields.qizhengKinTransitMode || 'none') as 'none' | 'same' | 'now' | 'custom')
            : undefined
        }
        onKinTransitModeChange={
          !usingFull ? (mode) => onFieldsChange({ qizhengKinTransitMode: mode }) : undefined
        }
        transitActive={transitActive}
        transitYear={transitYear}
        transitYearDraft={transitYearDraft}
        validDraftYear={validDraftYear}
        onTransitYearDraftChange={onTransitYearDraftChange}
        onApplyTransitYear={() => {
          if (validDraftYear) onRequestTransit(draftYear);
        }}
        onStepTransitYear={onStepTransitYear}
        onToggleTransit={(nextActive) => onRequestTransit(nextActive ? transitYear : null)}
        onAlignToday={onAlignToday}
        zoomLevel={zoomLevel}
        hasPan={hasPan}
        onZoomDelta={onZoomDelta}
        onResetZoom={onResetZoom}
        metaSlot={<QiZhengStageMetaChip summary={stageMeta.summary} rows={stageMeta.rows} />}
      />
    )}
    {effectiveViewMode === 'plain' && !zeriMode ? (
      <div className="xy-studio-term-strip" role="note" aria-label="七政四余核心术语微注">
        <span className="xy-studio-term-strip-label">术语微注：</span>
        <TermTooltip term="政余曜" domain="qizheng" mode={effectiveViewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="廿八宿" domain="qizheng" mode={effectiveViewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="命宫身宫" domain="qizheng" mode={effectiveViewMode} />
        <span aria-hidden="true">·</span>
        <TermTooltip term="大限流年" domain="qizheng" mode={effectiveViewMode} />
      </div>
    ) : null}
  </>
);
