import { useCallback, useEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { FieldSelect } from '../components/shared/FieldSelect';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import { mountTechniqueDisplayName } from './mountTechniqueNames';
import type { ScheduledSourceList, ScheduledSourceOption } from './scheduledSource';
import { subscribeTaskChannels, type TaskChannelSpec } from './taskStoreBase';

export function useTaskPanelControl<T>(options: {
  owner: string; channelSpec: TaskChannelSpec; store: unknown; isCurrent?: () => boolean;
  load: () => Promise<T>; onLoaded: (data: T) => void; onLoadError: () => string | void;
}) {
  const { owner, channelSpec, store, isCurrent } = options;
  const [resolvedOwner, setResolvedOwner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const alive = useRef(true), revision = useRef(0), inFlight = useRef<object | null>(null), currentOwner = useRef(owner);
  currentOwner.current = owner;
  const refs = useRef(options); refs.current = options;
  const current = useCallback(() => alive.current && currentOwner.current === owner && (!isCurrent || isCurrent()), [owner, isCurrent]);
  const refresh = useCallback(async () => {
    if (currentOwner.current !== owner) return;
    const version = ++revision.current;
    try {
      const data = await refs.current.load();
      if (!alive.current || currentOwner.current !== owner || (isCurrent && !isCurrent()) || version !== revision.current) return;
      refs.current.onLoaded(data); setLoading(false);
    } catch {
      if (!alive.current || currentOwner.current !== owner || (isCurrent && !isCurrent()) || version !== revision.current) return;
      const message = refs.current.onLoadError(); if (message) setError(message); setLoading(false);
    }
  }, [owner, store, isCurrent]);
  useEffect(() => {
    alive.current = true; inFlight.current = null; setBusy(false); void refresh();
    const unsubscribe = subscribeTaskChannels([channelSpec], () => { void refresh(); });
    return () => { alive.current = false; revision.current++; unsubscribe(); };
  }, [refresh, channelSpec]);
  async function act(work: () => Promise<unknown>) {
    if (inFlight.current || !current()) return;
    const flight = {}; inFlight.current = flight; setBusy(true); setError('');
    try { await work(); if (current()) await refresh(); }
    catch (cause) { if (current()) setError(cause instanceof Error ? cause.message : '操作失败，请重试。'); }
    finally { if (inFlight.current === flight) { inFlight.current = null; if (current()) setBusy(false); } }
  }
  return { resolvedOwner, setResolvedOwner, loading, setLoading, busy, error, setError, notice, setNotice, current, refresh, act };
}

export function useTaskSourceOptions(options: {
  loadSources?: () => Promise<ScheduledSourceList>; formOpen: boolean; owner: string;
  isCurrent?: () => boolean; current: () => boolean; setError: (message: string) => void;
}) {
  const [sourceOptions, setSourceOptions] = useState<ScheduledSourceOption[]>([]), [sourceLoading, setSourceLoading] = useState(false);
  const refs = useRef(options); refs.current = options;
  useEffect(() => {
    if (!refs.current.loadSources) return;
    let active = true; setSourceLoading(true); setSourceOptions([]);
    void refs.current.loadSources().then(result => {
      if (!active || !refs.current.current()) return;
      setSourceOptions(result.options); if (result.warning) refs.current.setError(result.warning);
    }).catch(() => { if (active && refs.current.current()) { setSourceOptions([]); refs.current.setError('无法读取命盘和事盘列表。'); } })
      .finally(() => { if (active && refs.current.current()) setSourceLoading(false); });
    return () => { active = false; };
  }, [options.formOpen, options.owner, options.isCurrent]);
  return { sourceOptions, sourceLoading };
}

export function mountedSourceLabel(sourceKey: string, sourceOptions: ScheduledSourceOption[], sourceLoading: boolean): string {
  return sourceOptions.find(item => item.key === sourceKey)?.label || (sourceLoading ? '正在读取档案名称' : '无法显示档案名称');
}

export function TaskSourceTechniquePicker(props: {
  sourceLabel: string; searchPlaceholder: string; techniqueSearchLabel: string; hint: string;
  sourceKey: string; onSourceKeyChange: (value: string) => void; sourceOptions: ScheduledSourceOption[]; sourceLoading: boolean;
  techniqueKeys: string[]; onTechniqueKeysChange: Dispatch<SetStateAction<string[]>>; portalContainer?: RefObject<HTMLDivElement | null>;
}) {
  const [query, setQuery] = useState(''), needle = query.trim().toLowerCase();
  return <>
    <FieldSelect label={props.sourceLabel} searchable searchPlaceholder={props.searchPlaceholder} value={props.sourceKey}
      disabled={props.sourceLoading} portalContainer={props.portalContainer}
      options={[{ value: '', label: '不挂载盘面' }, ...props.sourceOptions.map(item => ({ value: item.key, label: item.label }))]}
      onChange={value => { props.onSourceKeyChange(value); props.onTechniqueKeysChange([]); setQuery(''); }} />
    {props.sourceKey && <>
      <p className="ai-side-hint">{props.hint}</p>
      <details className="ai-task-techniques"><summary>选择技法（可选，最多 6 项） · {props.techniqueKeys.length}/6</summary>
        <Input aria-label={props.techniqueSearchLabel} placeholder="搜索技法" value={query} onChange={event => setQuery(event.target.value)} />
        <div className="ai-task-technique-list">{SUPPORTED_TECHNIQUES.filter(item => !needle || mountTechniqueDisplayName(item).toLowerCase().includes(needle)).map(item => {
          const name = mountTechniqueDisplayName(item);
          return <label className="ai-task-toggle" key={item.key}><Checkbox className="ai-task-checkbox" aria-label={name}
            checked={props.techniqueKeys.includes(item.key)} disabled={!props.techniqueKeys.includes(item.key) && props.techniqueKeys.length >= 6}
            onCheckedChange={checked => props.onTechniqueKeysChange(current => checked ? [...current, item.key] : current.filter(key => key !== item.key))} />{name}</label>;
        })}</div>
      </details>
    </>}
  </>;
}
