import {useEffect, useRef} from 'react';
import {invalidateTechniqueSnapshot, saveTechniqueSnapshot} from '../ai/techniqueSnapshots';
import {sourceSignature} from '../ai/sourceIdentity';
import {buildProgSnapshotText} from '../ai/original/astro/progSnapshot';
import {natalChatObjFrom} from '../ai/original/predictive/panelAdapters';
import {invokeAstroPredictiveNative} from './astroPredictiveNativeRpc';
import {loadDirectionCalculation} from './directionCalculationCache';
import {hasCompleteProgressionResult} from './progressionResult';

type Module = 'prog' | 'vedicprog';
type ProgressionResult = {methods?: unknown[]; target?: {date?: string; time?: string; timeFull?: string}};
type Options = {
  module: Module; chart: any; requestKey: string; ready: boolean;
  data: ProgressionResult | null; requestParams: Record<string, unknown>;
  targetDate: string; targetTime: string; variant: string; method: string;
  targetFromResponse?: boolean;
};

/** Keep the visible calculation and an independently refreshed AI snapshot tied to the same input. */
export function useProgressionSnapshot({module, chart, requestKey, ready, data, requestParams,
  targetDate, targetTime, variant, method, targetFromResponse = false}: Options) {
  const identity = JSON.stringify([module, requestKey, sourceSignature(chart)]);
  const current = useRef({identity, chart, method, data});
  current.current = {identity, chart, method, data};
  const revision = useRef(0);
  const refreshing = useRef(false);
  const blocked = useRef<{identity: string; data: ProgressionResult | null; content?: string} | null>(null);

  const textFor = (response: ProgressionResult, sourceChart: any) => {
    const date = targetFromResponse ? response.target?.date : targetDate;
    const time = targetFromResponse ? response.target?.timeFull || response.target?.time : targetTime;
    // Age-based calculations must use the backend's actual target, not today's date.
    if (!date || !time) return '';
    return buildProgSnapshotText(natalChatObjFrom(sourceChart),
      {targetDate:date, targetTime:time, minorVariant:variant}, module, response);
  };

  useEffect(() => {
    if (refreshing.current) return;
    if (!ready || !data || !hasCompleteProgressionResult(data)) { invalidateTechniqueSnapshot(module,sourceSignature(chart)); return; }
    if (blocked.current?.identity === identity && blocked.current.data === data) {
      if (blocked.current.content) saveTechniqueSnapshot(module, blocked.current.content,
        {tab:module, method, variant, sourceSignature:sourceSignature(chart)});
      return;
    }
    blocked.current = null;
    const saved = saveTechniqueSnapshot(module, textFor(data, chart),
      {tab:module, method, variant, sourceSignature:sourceSignature(chart)});
    if (!saved) invalidateTechniqueSnapshot(module,sourceSignature(chart));
  }, [module, identity, ready, data, chart, targetDate, targetTime, variant, method, targetFromResponse]);

  useEffect(() => {
    let disposed = false;
    let activeToken = 0;
    const refresh = async (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.module !== module || !ready) return;
      const token = ++revision.current;
      activeToken = token;
      refreshing.current = true;
      blocked.current = {identity, data:current.current.data};
      invalidateTechniqueSnapshot(module,sourceSignature(chart));
      try {
        const request = {method:'progressions', params:requestParams};
        const response = await loadDirectionCalculation(chart?.calculationId,'predictive:progressions',request,
          () => invokeAstroPredictiveNative<ProgressionResult>('astro_predictive_native',request),
          {bypass:true,cacheable:hasCompleteProgressionResult});
        if (disposed || current.current.identity !== identity || revision.current !== token) return;
        if (!hasCompleteProgressionResult(response)) return;
        const latest = current.current;
        const text = textFor(response, latest.chart);
        const saved = saveTechniqueSnapshot(module, text,
          {tab:module, method:latest.method, variant, sourceSignature:sourceSignature(latest.chart)});
        // The on-screen data may predate this refresh. Do not save it again on tab changes.
        if (saved) {
          blocked.current = {identity, data:current.current.data, content:text};
          detail.snapshotText = text;
        }
      } catch {
        // Keep the previous snapshot invalid if fresh computation fails.
      } finally {
        if (!disposed && revision.current === token) refreshing.current = false;
      }
    };
    window.addEventListener('horosa:refresh-module-snapshot', refresh);
    return () => {
      disposed = true;
      window.removeEventListener('horosa:refresh-module-snapshot', refresh);
      if (activeToken && revision.current === activeToken) {
        revision.current++;
        refreshing.current = false;
      }
    };
  }, [module, identity, ready, requestParams, targetDate, targetTime, variant, targetFromResponse]);
}
