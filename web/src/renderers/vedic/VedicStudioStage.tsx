import React, { type RefObject } from 'react';
import { ResultFeedback } from '@/components/ui/feedback';
import { Button as ShadcnButton } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { StudioActionButton } from '../../components/workbench';
import type { IndiaOverlayPoint } from './vedicChartDisplay';
import type { VARGA_LIST, VedicPlanetNotation } from './vedicConstants';
import type { IndiaVargaCell } from './useVedicVargaCharts';
import { VedicDashaDeck, type VedicDeckTabId } from './VedicDashaDeck';
import { VedicEastChart } from './VedicEastChart';
import { VedicInspectorCard } from './VedicInspectorCard';
import { VedicMobilePlanetList } from './VedicMobilePlanetList';
import { VedicNorthChart } from './VedicNorthChart';
import { VedicPlainDeck } from './VedicPlainDeck';
import { VedicSouthChart } from './VedicSouthChart';
import { VedicStageCharts } from './VedicStageCharts';
import { VedicVargaGrid } from './VedicVargaGrid';
import type { VedicInspectorData, VedicViewMode } from './vedicPlainGuide';
import {
  asString,
  type VedicChartObject,
  type VedicChartPoint,
  type VedicFields,
  type VedicRecalculateHandler,
} from './vedicTypes';

type VargaItem = (typeof VARGA_LIST)[number];

export interface VedicStudioStageProps {
  phone: boolean;
  mobileStageView: 'chart' | 'list';
  hasChart: boolean;
  chartFrameMode: 'single' | 'quad';
  stageMode: 'single' | 'quad' | 'sbc' | 'tripataki';
  currentVarga: string;
  quickVargasList: VargaItem[];
  canRecalculate: boolean;
  onVargaChange: (key: string) => void;
  chartContext: string;
  chartStatus: string;
  error: string;
  loading: boolean;
  zeriMode: boolean;
  zoomed: boolean;
  onToggleZoom: () => void;
  showRetryTripataki: boolean;
  onRetryTripataki: () => void;
  stageRef: RefObject<HTMLDivElement | null>;
  activeChartObj: VedicChartObject;
  displayChartObj: VedicChartObject;
  referenceObjects: VedicChartPoint[];
  renderedVargaDef: VargaItem;
  vargaCells: IndiaVargaCell[];
  onRetryVargaCell: (fractal: number) => void;
  chartStyle: string;
  fields: VedicFields;
  display: { planets: Iterable<string>; lots: Iterable<string> };
  degreeDisplayMode: 'degree' | 'full';
  planetGlyphMode: 'text' | 'glyph';
  notationMode: VedicPlanetNotation;
  aspectSourceId: string | null;
  selectedHouseNumber: number | null;
  overlayPoint?: IndiaOverlayPoint;
  overlayBB: boolean;
  ascSignNumber: number;
  ayanamsaLabel: string;
  hsysLabel: string;
  resultAyanamsaLabel: string;
  resultHouseLabel: string;
  vargaSet: number[];
  onVargaSetChange: (fractals: number[]) => void;
  onPlanetClick: (planetId: string) => void;
  onHouseClick: (houseNumber: number, signNumber: number) => void;
  onFocusPlanet: (planetId: string) => void;
}

export const VedicStudioStage: React.FC<VedicStudioStageProps> = ({
  phone,
  mobileStageView,
  hasChart,
  chartFrameMode,
  stageMode,
  currentVarga,
  quickVargasList,
  canRecalculate,
  onVargaChange,
  chartContext,
  chartStatus,
  error,
  loading,
  zeriMode,
  zoomed,
  onToggleZoom,
  showRetryTripataki,
  onRetryTripataki,
  stageRef,
  activeChartObj,
  displayChartObj,
  referenceObjects,
  renderedVargaDef,
  vargaCells,
  onRetryVargaCell,
  chartStyle,
  fields,
  display,
  degreeDisplayMode,
  planetGlyphMode,
  notationMode,
  aspectSourceId,
  selectedHouseNumber,
  overlayPoint,
  overlayBB,
  ascSignNumber,
  ayanamsaLabel,
  hsysLabel,
  resultAyanamsaLabel,
  resultHouseLabel,
  vargaSet,
  onVargaSetChange,
  onPlanetClick,
  onHouseClick,
  onFocusPlanet,
}) => {
  const retryTripataki = showRetryTripataki && (
    <ShadcnButton type="button" size="sm" variant="outline" onClick={onRetryTripataki}>
      重试三旗盘
    </ShadcnButton>
  );

  const renderChartBoard = () => {
    if (stageMode === 'quad') {
      return (
        <VedicVargaGrid
          cells={vargaCells}
          retry={onRetryVargaCell}
          chartStyle={chartStyle}
          fields={fields}
          display={display}
          zeriMode={zeriMode}
          degreeDisplayMode={degreeDisplayMode}
          planetGlyphMode={planetGlyphMode}
          planetNotationMode={notationMode}
          aspectSourceId={aspectSourceId}
          selectedHouseNumber={selectedHouseNumber}
          onPlanetClick={onPlanetClick}
          onHouseClick={onHouseClick}
          overlayBB={overlayBB}
          ayanamsaLabel={ayanamsaLabel}
          hsysLabel={hsysLabel}
          vargaSet={vargaSet}
          onVargaSetChange={onVargaSetChange}
        />
      );
    }
    if (zeriMode && !hasChart) {
      return <p role={error ? 'alert' : 'status'}>{error || (loading ? '正在计算印度盘…' : '请选择有效的时间与地点。')}</p>;
    }
    if (stageMode !== 'single') {
      return <VedicStageCharts mode={stageMode} jyotish={activeChartObj.jyotish} />;
    }
    const singleChartProps = {
      chartObj: displayChartObj,
      referenceObjects,
      chartnum: renderedVargaDef.fractal,
      label: renderedVargaDef.name,
      lagnaRef: asString(fields.indiaLagnaRef),
      degreeDisplayMode,
      planetGlyphMode,
      planetNotationMode: notationMode,
      aspectSourceId,
      selectedHouseNumber,
      aspectParadigm: asString(fields.indiaAspectParadigm),
      overlayPoint,
      onPlanetClick,
      onHouseClick,
      ayanamsaLabel: resultAyanamsaLabel || ayanamsaLabel,
      hsysLabel: resultHouseLabel || hsysLabel,
    };
    const direction = fields.indiaDirection === 'clockwise'
      ? 'clockwise'
      : fields.indiaDirection === 'anticlockwise'
        ? 'anticlockwise'
        : undefined;
    if (chartStyle === 'south') return <VedicSouthChart {...singleChartProps} />;
    if (chartStyle === 'east') return <VedicEastChart {...singleChartProps} direction={direction} />;
    return <VedicNorthChart {...singleChartProps} direction={direction} />;
  };

  const quickVargaStrip = hasChart && chartFrameMode === 'single' && stageMode === 'single' && (
    <RadioGroup<string>
      className="flex flex-row flex-nowrap items-center gap-1.5 vedic-varga-shortcuts"
      aria-label="快捷分盘"
      value={currentVarga}
      onValueChange={onVargaChange}
    >
      {quickVargasList.map((varga) => (
        <RadioGroupItem
          variant="segment"
          nativeButton
          render={<button type="button" />}
          key={varga.key}
          value={varga.key}
          disabled={!canRecalculate}
          aria-label={`D${varga.fractal} ${varga.name}`}
          title={varga.significance}
        >
          <strong>D{varga.fractal}</strong>
          <span>{varga.name}</span>
        </RadioGroupItem>
      ))}
    </RadioGroup>
  );

  return (
    <div className="vedic-stage-region" role="region" aria-label="印度星盘">
      {(!phone || mobileStageView === 'chart') && quickVargaStrip}
      {hasChart ? (
        <div className="vedic-chart-toolbar">
          <p className="vedic-chart-context" aria-label="当前印占盘面" title={chartContext}>
            {chartContext}
          </p>
          <ResultFeedback className="vedic-chart-status" status={chartStatus} />
          {phone && mobileStageView === 'chart' && (
            <StudioActionButton className="vedic-zoom-btn" onClick={onToggleZoom}>
              {zoomed ? '适合屏幕' : '放大盘面'}
            </StudioActionButton>
          )}
          {retryTripataki}
        </div>
      ) : (
        retryTripataki
      )}
      {hasChart && error && <ResultFeedback error={<>{error}；当前显示上次结果。</>} />}

      {phone && mobileStageView === 'list' && hasChart ? (
        <VedicMobilePlanetList
          chartObj={activeChartObj}
          ascSignNumber={ascSignNumber}
          selectedPlanetId={aspectSourceId}
          onSelectPlanet={onFocusPlanet}
        />
      ) : (
        <div
          className={`vedic-chart-viewport${phone && zoomed ? ' is-zoomed' : ''}`}
          data-chart-view={stageMode}
        >
          <div ref={stageRef} className="vedic-chart-stage" aria-busy={hasChart && !!chartStatus}>
            {renderChartBoard()}
          </div>
        </div>
      )}
    </div>
  );
};

export interface VedicStudioDeckProps {
  phone: boolean;
  viewMode: VedicViewMode;
  chartFrameMode: 'single' | 'quad';
  primaryMismatch: boolean;
  loading: boolean;
  hasPendingRequest: boolean;
  zeriMode: boolean;
  hasChart: boolean;
  vargaSet: number[];
  activeChartObj: VedicChartObject;
  ascSignNumber: number;
  fields: VedicFields;
  indiaNakshatraCount: number;
  aspectSourceId: string | null;
  activeDeckTab: VedicDeckTabId;
  onActiveDeckTabChange: (tab: VedicDeckTabId) => void;
  activeVargaKey: string;
  onVargaChange: (key: string) => void;
  onRecalculate: VedicRecalculateHandler;
  onFocusPlanet: (planetId: string) => void;
  onSwitchToPro: () => void;
  onAskAi: (prompt: string) => void;
  inspectorData: VedicInspectorData | null;
  onCloseInspector: () => void;
}

export const VedicStudioDeck: React.FC<VedicStudioDeckProps> = ({
  phone,
  viewMode,
  chartFrameMode,
  primaryMismatch,
  loading,
  hasPendingRequest,
  zeriMode,
  hasChart,
  vargaSet,
  activeChartObj,
  ascSignNumber,
  fields,
  indiaNakshatraCount,
  aspectSourceId,
  activeDeckTab,
  onActiveDeckTabChange,
  activeVargaKey,
  onVargaChange,
  onRecalculate,
  onFocusPlanet,
  onSwitchToPro,
  onAskAi,
  inspectorData,
  onCloseInspector,
}) => {
  const renderReadingDeck = () => {
    if (chartFrameMode === 'quad' && (primaryMismatch || loading || hasPendingRequest)) {
      return <ResultFeedback status={<>D{vargaSet[0]} 判读正在计算…</>} />;
    }
    if (zeriMode && !hasChart) return null;
    if (viewMode === 'plain') {
      return (
        <VedicPlainDeck
          chartObj={activeChartObj}
          ascSignNumber={ascSignNumber}
          birthDate={asString(fields.date)}
          birthTime={asString(fields.time)}
          birthZone={fields.zone}
          selectedPlanetId={aspectSourceId}
          onFocusPlanet={onFocusPlanet}
          onSwitchToPro={onSwitchToPro}
          onAskAi={onAskAi}
        />
      );
    }
    return (
      <VedicDashaDeck
        chartObj={activeChartObj}
        activeTab={activeDeckTab}
        onActiveTabChange={onActiveDeckTabChange}
        currentVarga={activeVargaKey}
        chartParams={{ ...fields, indiaNakScheme: String(indiaNakshatraCount) }}
        onVargaChange={onVargaChange}
        birthDate={asString(fields.date)}
        onRecalculate={onRecalculate}
        birthTime={asString(fields.time)}
        selectedPlanetId={aspectSourceId}
        onFocusPlanet={onFocusPlanet}
      />
    );
  };

  if (phone) {
    return (
      <>
        {inspectorData && (
          <section className="vedic-mobile-inspector-dock" aria-label="点选精判">
            <VedicInspectorCard
              data={inspectorData}
              mode={viewMode}
              onClose={onCloseInspector}
              onSelectPlanet={onFocusPlanet}
              onAskAi={onAskAi}
            />
          </section>
        )}
        <div className="vedic-mobile-deck">{renderReadingDeck()}</div>
      </>
    );
  }

  return (
    <div className="vedic-deck-body-stack">
      <div className="vedic-deck-base-layer">{renderReadingDeck()}</div>
      {inspectorData && (
        <div className="vedic-inspector-overlay">
          <VedicInspectorCard
            data={inspectorData}
            mode={viewMode}
            onClose={onCloseInspector}
            onSelectPlanet={onFocusPlanet}
            onAskAi={onAskAi}
          />
        </div>
      )}
    </div>
  );
};
