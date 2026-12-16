import { useCallback, useEffect, useRef, type DependencyList } from 'react';
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from '../ai/techniqueSnapshots';
import { sourceSignature } from '../ai/sourceIdentity';
import type { DirectionChartLike, UnknownRecord } from './directionTypes';

export function useRefreshModuleSnapshot(module: string, onRefresh: (detail: UnknownRecord) => void, deps: DependencyList) {
  useEffect(() => {
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.module === module) onRefresh(detail);
    };
    window.addEventListener('xuanyu:refresh-module-snapshot', refresh);
    return () => window.removeEventListener('xuanyu:refresh-module-snapshot', refresh);
  }, deps);
}

export type SyncDirectionSnapshotOptions = {
  module: string; chart: DirectionChartLike; ready: boolean; active?: boolean; meta?: Record<string, unknown>;
  buildText?: () => string; save?: (isRefresh?: boolean) => string;
  invalidateOnUnready?: boolean; invalidateOnEmpty?: boolean; assignEmptyOnRefreshFail?: boolean;
};

/** Synchronize a synchronously computable technique snapshot and handle AI refresh events. */
export function useDirectionSnapshotSync(options: SyncDirectionSnapshotOptions, deps: DependencyList) {
  const { module, chart, ready, active = true, meta, buildText, save,
    invalidateOnUnready = true, invalidateOnEmpty = false, assignEmptyOnRefreshFail = true } = options;
  useEffect(() => {
    if (!active) return;
    const signature = sourceSignature(chart);
    if (!ready) { if (invalidateOnUnready) invalidateTechniqueSnapshot(module, signature); return; }
    const runSave = (isRefresh: boolean) => {
      if (save) return save(isRefresh);
      const text = buildText?.() ?? '';
      return saveTechniqueSnapshot(module, text, { tab: module, sourceSignature: signature, ...meta }) ? text : '';
    };
    const initial = runSave(false);
    if (!initial && invalidateOnEmpty) invalidateTechniqueSnapshot(module, signature);
    const refresh = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.module !== module) return;
      const text = runSave(true);
      if (text || assignEmptyOnRefreshFail) detail.snapshotText = text;
      if (!text && invalidateOnEmpty) invalidateTechniqueSnapshot(module, signature);
    };
    window.addEventListener('xuanyu:refresh-module-snapshot', refresh);
    return () => window.removeEventListener('xuanyu:refresh-module-snapshot', refresh);
  }, deps);
}

export type AsyncDirectionSnapshotOptions<T> = {
  module: string; chart: DirectionChartLike; identity: string; ready: boolean; data: T | null | undefined; hasData: boolean;
  isValid: (value: unknown) => value is T;
  saveFor: (value: T, sourceChart: DirectionChartLike, isRefresh: boolean) => { saved: boolean; text: string };
  saveCachedText?: (text: string, sourceChart: DirectionChartLike) => void;
  fetchFresh: () => Promise<T | null | undefined>;
  clearDetailOnRefresh?: boolean; syncDeps: DependencyList; refreshDeps: DependencyList;
};

/** Keep an async technique snapshot synchronized with visible state and independent AI refresh requests. */
export function useAsyncDirectionSnapshot<T>(options: AsyncDirectionSnapshotOptions<T>) {
  const { module, chart, identity, ready, data, hasData, isValid, saveFor, saveCachedText, fetchFresh,
    clearDetailOnRefresh = false, syncDeps, refreshDeps } = options;
  const current = useRef({ identity, chart, data, saveFor });
  current.current = { identity, chart, data, saveFor };
  const revision = useRef(0), refreshing = useRef(false);
  const blocked = useRef<{ identity: string; data: T | null | undefined; content?: string } | null>(null);
  const resetRefresh = useCallback(() => { revision.current++; refreshing.current = false; blocked.current = null; }, []);

  useEffect(() => {
    if (refreshing.current) return;
    const signature = sourceSignature(chart);
    if (!ready || !hasData || !data) { invalidateTechniqueSnapshot(module, signature); return; }
    if (blocked.current?.identity === identity && blocked.current.data === data) {
      if (blocked.current.content && saveCachedText) saveCachedText(blocked.current.content, chart);
      else if (!blocked.current.content) invalidateTechniqueSnapshot(module, signature);
      return;
    }
    blocked.current = null;
    if (!saveFor(data, chart, false).saved) invalidateTechniqueSnapshot(module, signature);
  }, syncDeps);

  useEffect(() => {
    let disposed = false, activeToken = 0;
    const refresh = async (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.module !== module) return;
      if (clearDetailOnRefresh) detail.snapshotText = '';
      if (!ready) { if (clearDetailOnRefresh) invalidateTechniqueSnapshot(module, sourceSignature(chart)); return; }
      const token = ++revision.current;
      activeToken = token;
      refreshing.current = true;
      blocked.current = { identity, data: current.current.data };
      invalidateTechniqueSnapshot(module, sourceSignature(chart));
      try {
        const response = await fetchFresh();
        if (disposed || current.current.identity !== identity || revision.current !== token || !isValid(response)) return;
        const latest = current.current;
        const { saved, text } = latest.saveFor(response, latest.chart, true);
        if (saved) { blocked.current = { identity, data: latest.data, content: text }; detail.snapshotText = text; }
      } catch { /* Leave the previous snapshot invalidated when fresh calculation fails. */ }
      finally { if (!disposed && revision.current === token) refreshing.current = false; }
    };
    window.addEventListener('xuanyu:refresh-module-snapshot', refresh);
    return () => {
      disposed = true;
      window.removeEventListener('xuanyu:refresh-module-snapshot', refresh);
      if (activeToken && revision.current === activeToken) { revision.current++; refreshing.current = false; }
    };
  }, refreshDeps);

  return { resetRefresh };
}
