import { useRef } from 'react';
import { saveTechniqueSnapshot } from '../ai/techniqueSnapshots';
import { sourceSignature } from '../ai/sourceIdentity';
import { buildProgSnapshotText } from '../ai/original/astro/progSnapshot';
import { natalChatObjFrom } from '../ai/original/predictive/panelAdapters';
import { invokeAstroPredictiveNative } from './astroPredictiveNativeRpc';
import { loadDirectionCalculation } from './directionCalculationCache';
import { hasCompleteProgressionResult } from './progressionResult';
import { useAsyncDirectionSnapshot } from './useDirectionSnapshot';
import { asRecord, asString, type DirectionChartLike } from './directionTypes';

type Module = 'prog' | 'vedicprog';
type ProgressionResult = {methods?: unknown[]; target?: {date?: string; time?: string; timeFull?: string}};
type Options = {
  module: Module; chart: DirectionChartLike; requestKey: string; ready: boolean;
  data: ProgressionResult | null; requestParams: Record<string, unknown>;
  targetDate: string; targetTime: string; variant: string; method: string;
  targetFromResponse?: boolean;
};

/** Keep the visible calculation and an independently refreshed AI snapshot tied to the same input. */
export function useProgressionSnapshot({module, chart, requestKey, ready, data, requestParams,
  targetDate, targetTime, variant, method, targetFromResponse = false}: Options) {
  const identity = JSON.stringify([module, requestKey, sourceSignature(chart)]);
  const latestMethod = useRef(method);
  latestMethod.current = method;

  const textFor = (response: ProgressionResult, sourceChart: DirectionChartLike) => {
    const date = targetFromResponse ? response.target?.date : targetDate;
    const time = targetFromResponse ? response.target?.timeFull || response.target?.time : targetTime;
    // Age-based calculations must use the backend's actual target, not today's date.
    if (!date || !time) return '';
    return buildProgSnapshotText(natalChatObjFrom(sourceChart),
      {targetDate:date, targetTime:time, minorVariant:variant}, module, response);
  };

  useAsyncDirectionSnapshot<ProgressionResult>({
    module,
    chart,
    identity,
    ready,
    data,
    hasData: Boolean(data && hasCompleteProgressionResult(data)),
    isValid: (value): value is ProgressionResult => hasCompleteProgressionResult(value),
    saveFor: (response, sourceChart, isRefresh) => {
      const text = textFor(response, sourceChart);
      const saved = saveTechniqueSnapshot(module, text, {
        tab: module,
        method: isRefresh ? latestMethod.current : method,
        variant,
        sourceSignature: sourceSignature(sourceChart),
      });
      return { saved: Boolean(saved), text };
    },
    saveCachedText: (text, sourceChart) => {
      saveTechniqueSnapshot(module, text, { tab: module, method, variant, sourceSignature: sourceSignature(sourceChart) });
    },
    fetchFresh: () => {
      const request = { method: 'progressions', params: requestParams };
      return loadDirectionCalculation(
        asString(asRecord(chart).calculationId) || undefined,
        'predictive:progressions',
        request,
        () => invokeAstroPredictiveNative<ProgressionResult>('astro_predictive_native', request),
        { bypass: true, cacheable: hasCompleteProgressionResult },
      );
    },
    syncDeps: [module, identity, ready, data, chart, targetDate, targetTime, variant, method, targetFromResponse],
    refreshDeps: [module, identity, ready, requestParams, targetDate, targetTime, variant, targetFromResponse],
  });
}
