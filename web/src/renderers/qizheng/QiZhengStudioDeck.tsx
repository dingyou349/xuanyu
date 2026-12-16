import React from 'react';
import { QiZhengKinPanel } from './QiZhengKinPanel';
import { QiZhengMoiraPanel, type QiZhengTab } from './QiZhengMoiraPanel';
import { QiZhengPickReading } from './QiZhengPickReading';
import { QiZhengPickSearch } from './QiZhengPickSearch';
import { QiZhengPlainDeck, type QiZhengPlainTab } from './QiZhengPlainDeck';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import type { useQizhengStudioChartData } from './useQizhengStudioChartData';

export interface QiZhengStudioDeckProps {
  data: ReturnType<typeof useQizhengStudioChartData>;
  effectiveViewMode: 'plain' | 'pro';
  useStageInspector: boolean;
  selectedTarget: QiZhengSelectedTarget | null;
  onSelectTarget: (target: QiZhengSelectedTarget | null) => void;
  plainTab: QiZhengPlainTab;
  onPlainTabChange: (tab: QiZhengPlainTab) => void;
  studyTab: QiZhengTab | null;
  onStudyTabChange: (tab: QiZhengTab) => void;
  onOpenProLimits: () => void;
  onAskAi: (prompt: string) => void;
}

export const QiZhengStudioDeck: React.FC<QiZhengStudioDeckProps> = ({
  data,
  effectiveViewMode,
  useStageInspector,
  selectedTarget,
  onSelectTarget,
  plainTab,
  onPlainTabChange,
  studyTab,
  onStudyTabChange,
  onOpenProLimits,
  onAskAi,
}) => {
  if (data.fullWaiting) return <></>;
  if (!data.usingFull) {
    return (
      <QiZhengKinPanel
        result={data.rootValue}
        display={data.display}
        snapshotSourceSignature={data.snapshotSourceSignature}
        selectedTarget={selectedTarget}
        onSelectTarget={onSelectTarget}
        onAskAi={onAskAi}
        hideInspector={useStageInspector}
      />
    );
  }
  if (effectiveViewMode === 'plain') {
    return (
      <QiZhengPlainDeck
        facts={data.facts}
        natalChart={data.qzChart}
        params={data.displayFields}
        fullSource={data.usingFull}
        snapshotSourceSignature={data.snapshotSourceSignature}
        coordinateNotice={data.coordinateNotice}
        shenshaNames={data.shenshaNames}
        natalPlanets={data.natalPlanets}
        patternResult={data.patternResult}
        aspectsList={data.aspectsList}
        transitYear={data.transitYear}
        transitActive={data.transitActive}
        onAlignToday={data.handleAlignToday}
        onOpenProLimits={onOpenProLimits}
        selectedTarget={selectedTarget}
        onSelectTarget={onSelectTarget}
        activeTab={plainTab}
        onTabChange={onPlainTabChange}
        onAskAi={onAskAi}
        hideInspector={useStageInspector}
      />
    );
  }
  return (
    <QiZhengMoiraPanel
      rootValue={data.rootValue}
      value={data.rootValue}
      params={data.displayFields}
      snapshotSourceSignature={data.snapshotSourceSignature}
      transitParams={data.transitParams}
      display={data.display}
      fields={data.displayFields}
      moiraChart={data.qzChart}
      transitValue={data.usingFull ? data.displayTransit : undefined}
      transitEnabled={data.usingFull ? data.transitActive : undefined}
      transitLoading={data.usingFull ? data.transitPending : undefined}
      transitIssue={data.usingFull ? data.transitError : undefined}
      birthYearStars={data.moiraStudy?.yearStars?.birth}
      transitYearStars={data.displayTransit ? data.moiraStudy?.yearStars?.transit : undefined}
      studyTab={studyTab}
      onStudyTabChange={onStudyTabChange}
      selectedTarget={selectedTarget}
      onSelectTarget={onSelectTarget}
      onAskAi={onAskAi}
      hideInspector={useStageInspector}
      electionReading={
        data.style === 'pick' ? (
          <>
            <QiZhengPickReading
              electionData={data.electionPan.data}
              loading={data.electionPan.loading}
              error={data.electionPan.error}
              transitParams={data.transitParams}
              transitChart={data.displayTransit}
              election={data.fields}
              declination={data.pickDeclination}
              selectedTarget={selectedTarget}
              onSelectTarget={onSelectTarget}
            />
            <QiZhengPickSearch
              transitParams={data.transitParams}
              latitude={data.fields.latitude as string | number | undefined}
              longitude={data.fields.longitude as string | number | undefined}
              onAdopt={(moment) => data.updateTransitTime({ ...moment, zone: data.transitAnchor.zone }, true)}
            />
          </>
        ) : undefined
      }
    />
  );
};
