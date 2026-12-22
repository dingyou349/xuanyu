import { useEffect, type RefObject } from 'react';
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { sourceSignature } from '../../ai/sourceIdentity';
import { buildIndiaSnapshotTextGuarded } from '../../ai/original/eastern';
import { appendAvailableIndiaTransit, indiaSnapshotFields, indiaTablesSnapshotMeta } from '../../ai/indiaTablesMount';
import { scheduleDeferredSideEffect } from '../../platform/deferredIdleWork';
import type { IndiaTablePreferences } from '../../platform/india/indiaTableSettings';
import { pulseAnchorElement, useChartAnchorFocus } from '../../components/workbench/useChartAnchorFocus';
import { buildIndiaSnapshot } from './vedicAiSnapshot';
import type { VedicDeckTabId } from './VedicDashaDeck';
import type { VedicSelectedTarget } from './vedicPlainGuide';
import { resolveVedicAnchorPlanet } from './vedicStudioHelpers';
import {
  asRecord,
  type VedicChartObject,
  type VedicFields,
  type VedicStudioChartProp,
} from './vedicTypes';

export interface UseVedicStudioSnapshotsOptions {
  visible: boolean;
  loading: boolean;
  error: string;
  hasPendingRequest: boolean;
  primaryMismatch: boolean;
  zeriMode: boolean;
  chartObj: VedicChartObject;
  chart: VedicStudioChartProp;
  effectiveParams: VedicFields;
  fields: VedicFields;
  tableSettings: IndiaTablePreferences;
  transitRevision: number;
}

export function useVedicStudioSnapshots({
  visible,
  loading,
  error,
  hasPendingRequest,
  primaryMismatch,
  zeriMode,
  chartObj,
  chart,
  effectiveParams,
  fields,
  tableSettings,
  transitRevision,
}: UseVedicStudioSnapshotsOptions) {
  // AI Snapshot registration (preserved 1:1)
  useEffect(() => {
    if (!visible) return;
    if (loading || error || hasPendingRequest || primaryMismatch) return;
    return registerAiSnapshot(zeriMode ? 'zeri.india.chart' : 'india.chart', () => {
      const snapshot = buildIndiaSnapshot(chartObj);
      return snapshot && chart?.params ? { ...snapshot, sourceSignature: sourceSignature(chart) } : null;
    });
  }, [chartObj, chart, zeriMode, visible, loading, error, fields, hasPendingRequest, primaryMismatch]);

  useEffect(() => {
    if (!visible) return;
    const key = zeriMode ? 'indiazeri' : 'indiachart';
    if (loading || error || hasPendingRequest || primaryMismatch) {
      invalidateTechniqueSnapshot(key);
      if (!zeriMode) invalidateTechniqueSnapshot('indiachart_current');
      return;
    }
    const indiaResult = chartObj && typeof chartObj === 'object' && chartObj.chart ? chartObj : null;
    if (!indiaResult) return;
    return scheduleDeferredSideEffect(() => {
      try {
        const gochara = asRecord(asRecord(indiaResult.jyotish)?.gochara);
        const chartParams = asRecord(chart?.params);
        const fieldsForSnapshot: VedicFields = {
          ...effectiveParams,
          ...fields,
          transitDate: fields.transitDate || gochara?.transitDate,
          indiaNakScheme: String(tableSettings.indiaNakshatraCount),
          indiaTransitPlanet: tableSettings.transitPlanet,
          indiaTransitKind: tableSettings.transitKind,
          indiaTransitDays: tableSettings.transitDays,
        };
        const chartnum = Number(indiaResult.params?.chartnum ?? chartParams?.chartnum ?? 1) || 1;
        const text = appendAvailableIndiaTransit(
          buildIndiaSnapshotTextGuarded(indiaResult, indiaSnapshotFields(fieldsForSnapshot), chartnum),
          fieldsForSnapshot,
        );
        if (!text) return;
        const chartRecord = (asRecord(chart) ?? {}) as Record<string, unknown>;
        const meta = {
          tab: key,
          chartnum,
          source: 'ai/original/eastern/indiaSnapshot',
          ...indiaTablesSnapshotMeta(chartRecord, fieldsForSnapshot),
        };
        saveTechniqueSnapshot(key, text, meta);
        if (!zeriMode) saveTechniqueSnapshot('indiachart_current', text, { ...meta, alias: 'indiachart' });
      } catch (reason) {
        console.warn('印占判读快照未生成', reason);
      }
    });
  }, [chartObj, chart, effectiveParams, fields, zeriMode, tableSettings, transitRevision, visible, loading, error, hasPendingRequest, primaryMismatch]);
}

export function useVedicStudioAnchorFocus({
  ascSignNumber,
  stageRef,
  setActiveDeckTab,
  setAspectSourceId,
  setSelectedTarget,
}: {
  ascSignNumber: number;
  stageRef: RefObject<HTMLDivElement | null>;
  setActiveDeckTab: (tab: VedicDeckTabId) => void;
  setAspectSourceId: (planetId: string | null) => void;
  setSelectedTarget: (target: VedicSelectedTarget | null) => void;
}) {
  useChartAnchorFocus(['india', 'vedic', 'indiachart', 'nakshatra', 'dasha'], (anchor) => {
    const hint = `${anchor.entityKey ?? ''} ${anchor.highlightText ?? ''} ${anchor.label ?? ''}`;
    if (anchor.techniqueKey === 'dasha' || anchor.entityType === 'dasha') {
      setActiveDeckTab('dashas');
    } else if (anchor.techniqueKey === 'nakshatra') {
      setActiveDeckTab('panchanga');
    }

    const planetId = resolveVedicAnchorPlanet(anchor.entityKey || anchor.highlightText || anchor.label);
    if (planetId) {
      setAspectSourceId(planetId);
      setSelectedTarget({ kind: 'planet', planetId });
    } else {
      const houseMatch = hint.match(/(?:house[_:\s]?|第?)(\d{1,2})\s*宫?/i);
      const hNum = houseMatch ? Number(houseMatch[1]) : NaN;
      if (Number.isInteger(hNum) && hNum >= 1 && hNum <= 12) {
        setAspectSourceId(null);
        setSelectedTarget({
          kind: 'house',
          houseNumber: hNum,
          signNumber: ((ascSignNumber - 1 + hNum - 1) % 12) + 1,
        });
      }
    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (anchor.techniqueKey === 'dasha' || anchor.entityType === 'dasha') {
          const dashaPanel = document.querySelector('.xuanyu-india-dasha-panel');
          pulseAnchorElement(dashaPanel || stageRef.current);
          return;
        }
        pulseAnchorElement(stageRef.current);
      });
    });
  });
}
