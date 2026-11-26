import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { XQSelect } from '../components/xq-ui/XQSelect';
import { XQToastNotice } from '../components/xq-ui/XQToast';
import { SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import { mountTechniqueDisplayName } from './mountTechniqueNames';
import type { Chart } from '../types';
import { createAiWorkspaceId } from './aiWorkspaceStore';
import { hashGoalSource } from './goalTaskExecution';
import { GOAL_TASK_CHANNEL, GOAL_TASK_EVENT, type GoalTask, type GoalTaskStore } from './goalTaskStore';
import { loadScheduledSource, type ScheduledSourceList, type ScheduledSourceOption } from './scheduledSource';
import { LegacyTaskModelConfirmation } from './LegacyTaskModelConfirmation';
import { isLegacyCustomModelIdentity } from './taskModelIdentity';

interface Props {
  owner: string;
  store: GoalTaskStore;
  loadRuntime: () => Promise<{ mode: 'server' | 'custom'; identity: string; modelLabel: string }>;
  locksAvailable: boolean;
  isCurrent?: () => boolean;
  loadSources?: () => Promise<ScheduledSourceList>;
  readSource?: (key: string) => Promise<Chart>;
  onSaveResult?: (task: GoalTask) => string;
  portalContainer?: RefObject<HTMLDivElement | null>;
  initialGoal?: string;
  onCreated?: () => void;
}
const labels: Record<GoalTask['status'], string> = {
  queued: '等待运行', running: '运行中', paused: '已暂停', interrupted: '已中断', done: '模型认为已完成',
  blocked: '等待补充', budget: '预算已用完', failed: '未完成', cancelled: '已取消',
};
const verdictLabels = { done: '模型认为完成', continue: '模型建议继续', blocked: '模型认为需要补充' };
const shortGoal = (goal: string) => goal.length > 40 ? `${goal.slice(0, 40)}…` : goal;

export function GoalTasks(props: Props) {
  return <GoalTasksForOwner key={props.owner} {...props} />;
}

function GoalTasksForOwner({ owner, store, loadRuntime, locksAvailable, isCurrent, loadSources, readSource = loadScheduledSource, onSaveResult, portalContainer, initialGoal, onCreated }: Props) {
  const [tasks, setTasks] = useState<GoalTask[]>([]), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [parallel, setParallel] = useState(1);
  const [resolvedOwner, setResolvedOwner] = useState<string | null>(null);
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [formOpen, setFormOpen] = useState(initialGoal !== undefined);
  const [goal, setGoal] = useState(initialGoal ?? ''), [criteria, setCriteria] = useState('');
  const [maxTurns, setMaxTurns] = useState('3'), [maxCalls, setMaxCalls] = useState('6'), [maxMinutes, setMaxMinutes] = useState('10');
  const [sourceKey, setSourceKey] = useState(''), [techniqueKeys, setTechniqueKeys] = useState<string[]>([]), [query, setQuery] = useState('');
  const [sources, setSources] = useState<ScheduledSourceOption[]>([]), [sourceLoading, setSourceLoading] = useState(false);
  const [steering, setSteering] = useState<Record<string, string>>({});
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, { turns: string; calls: string; minutes: string }>>({});
  const alive = useRef(true), revision = useRef(0), inFlight = useRef<object | null>(null), sourceLoader = useRef(loadSources);
  const currentOwner = useRef(owner); currentOwner.current = owner;
  const goalInputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (initialGoal === undefined) return;
    goalInputRef.current?.focus({ preventScroll: true });
    goalInputRef.current?.scrollIntoView?.({ block: 'center' });
  }, []);
  sourceLoader.current = loadSources;
  const current = useCallback(() => alive.current && currentOwner.current === owner && (!isCurrent || isCurrent()), [owner, isCurrent]);
  const refresh = useCallback(async () => {
    if (currentOwner.current !== owner) return;
    const version = ++revision.current;
    try {
      const [rows, limit] = await Promise.all([store.list(owner), store.getParallelLimit(owner)]);
      if (!alive.current || currentOwner.current !== owner || (isCurrent && !isCurrent()) || version !== revision.current) return;
      setTasks(rows); setParallel(limit); setResolvedOwner(owner); setLoading(false);
    } catch {
      if (!alive.current || currentOwner.current !== owner || (isCurrent && !isCurrent()) || version !== revision.current) return;
      setTasks([]); setParallel(1); setResolvedOwner(owner); setError('无法读取目标任务，请检查浏览器存储。'); setLoading(false);
    }
  }, [owner, store, isCurrent]);
  useEffect(() => {
    alive.current = true; inFlight.current = null; setBusy(false); setParallel(1); setLoading(true); void refresh();
    const changed = () => { void refresh(); };
    window.addEventListener(GOAL_TASK_EVENT, changed);
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(GOAL_TASK_CHANNEL);
    if (channel) channel.onmessage = changed;
    return () => { alive.current = false; revision.current++; window.removeEventListener(GOAL_TASK_EVENT, changed); channel?.close(); };
  }, [refresh]);
  useEffect(() => {
    if (!sourceLoader.current) return;
    let active = true; setSourceLoading(true); setSources([]);
    void sourceLoader.current().then(result => {
      if (!active || !current()) return;
      setSources(result.options); if (result.warning) setError(result.warning);
    }).catch(() => { if (active && current()) { setSources([]); setError('无法读取命盘和事盘列表。'); } })
      .finally(() => { if (active && current()) setSourceLoading(false); });
    return () => { active = false; };
  }, [formOpen, owner, isCurrent]);

  async function act(work: () => Promise<void>) {
    if (inFlight.current || !current()) return;
    const flight = {}; inFlight.current = flight; setBusy(true); setError('');
    try { await work(); if (current()) await refresh(); }
    catch (cause) { if (current()) setError(cause instanceof Error ? cause.message : '操作失败，请重试。'); }
    finally { if (inFlight.current === flight) { inFlight.current = null; if (current()) setBusy(false); } }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void act(async () => {
      if (!locksAvailable) throw Error('当前浏览器不支持跨标签锁，无法启动目标任务。');
      if (!goal.trim()) throw Error('请填写目标。');
      const selection = await loadRuntime();
      if (!current()) return;
      let sourceHash: string | undefined;
      if (sourceKey) {
        if (!sources.some(item => item.key === sourceKey)) throw Error('所选档案已不在列表中，请重新选择。');
        const source = await readSource(sourceKey);
        if (!current()) return;
        sourceHash = await hashGoalSource(source, techniqueKeys);
        if (!current()) return;
      }
      const id = createAiWorkspaceId('goal');
      await store.create({ id, owner, goal, criteria, mode: selection.mode, modelIdentity: selection.identity,
        ...(sourceKey ? { sourceKey, techniqueKeys, sourceHash } : {}),
        maxTurns: Number(maxTurns), maxCalls: Number(maxCalls), maxMinutes: Number(maxMinutes) });
      if (!current()) { await store.pause(owner, id); return; }
      setGoal(''); setCriteria(''); setSourceKey(''); setTechniqueKeys([]); setQuery(''); setFormOpen(false);
      onCreated?.();
    });
  }

  return <section aria-label="目标与待办" className="ai-scheduled-tasks ai-goal-tasks">
    <XQToastNotice message={notice} onConsumed={() => setNotice('')} />
    <XQToastNotice message={error} tone="danger" onConsumed={() => setError('')} />
    <div className="ai-task-heading"><h3>目标与待办</h3>
      <Button unstyled type="button" onClick={() => setFormOpen(value => !value)}>{formOpen ? '收起' : '新建目标任务'}</Button>
    </div>
    <p className="ai-side-hint">目标任务目前只做多轮分析，不能修改档案或执行外部操作；模型自检仅供参考。任务和结果保存在本机，仅在应用打开时运行；运行中的任务被关闭后需手动继续，等待中的任务会在打开应用后排队。</p>
    {!locksAvailable && <p className="ai-side-hint">当前浏览器不支持跨标签锁，无法启动或继续目标任务。</p>}
    <XQSelect label="目标任务并行数" value={resolvedOwner === owner ? parallel : 1} disabled={busy || loading || resolvedOwner !== owner} portalContainer={portalContainer}
      options={[{ value: 1, label: '同时运行 1 条' }, { value: 2, label: '同时运行 2 条' }, { value: 3, label: '同时运行 3 条' },
        { value: 0, label: '不限 · 接口可能限流' }]}
      onChange={value => void act(async () => { await store.setParallelLimit(owner, value); })} />
    <p className="ai-side-hint">超过上限的任务会排队，运行结束后自动接续；调低上限不会中断已运行的任务。选择不限会同时启动所有等待任务，接口可能限流，并行请求可能增加模型费用。</p>
    {formOpen && <form className="ai-task-form" onSubmit={submit}>
      <label>目标<ShadcnTextarea  ref={goalInputRef} required maxLength={2000} value={goal} onChange={event => setGoal(event.target.value)} placeholder="写下可判断是否完成的分析目标" /></label>
      <label>完成判据<Input  maxLength={1000} value={criteria} onChange={event => setCriteria(event.target.value)} placeholder="可选" /></label>
      <label>最多轮数<Input  type="number" required min={1} max={20} value={maxTurns} onChange={event => setMaxTurns(event.target.value)} /></label>
      <label>最多模型调用次数<Input  type="number" required min={1} max={200} value={maxCalls} onChange={event => setMaxCalls(event.target.value)} /></label>
      <label>最长运行分钟数<Input  type="number" required min={1} max={120} value={maxMinutes} onChange={event => setMaxMinutes(event.target.value)} /></label>
      <XQSelect label="目标任务的命盘或事盘" searchable searchPlaceholder="搜索目标任务档案" value={sourceKey}
        disabled={sourceLoading} portalContainer={portalContainer}
        options={[{ value: '', label: '不挂载盘面' }, ...sources.map(item => ({ value: item.key, label: item.label }))]}
        onChange={value => { setSourceKey(value); setTechniqueKeys([]); }} />
      {sourceKey && <>
        <p className="ai-side-hint">启动时校验选定档案；每次调用发送该档案的原始结果或所选技法结果，最多 8000 字符。档案变化后需新建任务。</p>
        <details className="ai-task-techniques"><summary>选择技法（可选，最多 6 项） · {techniqueKeys.length}/6</summary>
          <Input  aria-label="搜索目标任务技法" value={query} onChange={event => setQuery(event.target.value)} placeholder="搜索技法" />
          <div className="ai-task-technique-list">{SUPPORTED_TECHNIQUES.filter(item => !query.trim() || mountTechniqueDisplayName(item).toLowerCase().includes(query.trim().toLowerCase()))
            .map(item => {
              const name = mountTechniqueDisplayName(item);
              return <label className="ai-task-toggle" key={item.key}><Checkbox className="ai-task-checkbox" aria-label={name}
                checked={techniqueKeys.includes(item.key)} disabled={!techniqueKeys.includes(item.key) && techniqueKeys.length >= 6}
                onCheckedChange={checked => setTechniqueKeys(current => checked ? [...current, item.key] : current.filter(key => key !== item.key))} />{name}</label>;
            })}</div>
        </details>
      </>}
      <p className="ai-side-hint">每轮回答与自检各调用一次模型；请求可能产生费用，当前无法按费用自动停止。服务端任务只能核对模型名称和采样值，同名上游变更无法自动识别。长回答和较早轮次在后续请求中可能被截断。</p>
      <Button unstyled type="submit" disabled={busy || !locksAvailable || Boolean(sourceKey && sourceLoading)}>开始目标任务</Button>
    </form>}
    {loading || resolvedOwner !== owner ? <p className="ai-side-hint">正在读取目标任务…</p> : !tasks.length ? <p className="ai-side-hint">暂无目标任务。</p>
      : tasks.map(task => {
        const title = shortGoal(task.goal), resumable = ['paused', 'interrupted', 'blocked', 'failed'].includes(task.status);
        const steerable = ['queued', 'running'].includes(task.status), extendable = task.status === 'budget';
        const legacyModel = isLegacyCustomModelIdentity(task.mode, task.modelIdentity);
        const budget = budgetDrafts[task.id] || { turns: String(task.maxTurns), calls: String(task.maxCalls), minutes: String(task.maxMinutes) };
        const updateBudget = (key: 'turns' | 'calls' | 'minutes', value: string) => setBudgetDrafts(current => ({
          ...current, [task.id]: { ...(current[task.id] || { turns: String(task.maxTurns), calls: String(task.maxCalls), minutes: String(task.maxMinutes) }), [key]: value },
        }));
        return <article className="ai-scheduled-card" aria-label={title} key={`${owner}:${task.id}`}>
          <strong>{title}</strong><small>{labels[task.status]} · {task.rounds.length}/{task.maxTurns} 轮 · {task.calls}/{task.maxCalls} 次调用</small>
          {task.sourceKey && <small>已挂载：{sources.find(item => item.key === task.sourceKey)?.label || (sourceLoading ? '正在读取档案名称' : '无法显示档案名称')}</small>}
          {task.reason && <small>{task.reason}</small>}
          {task.pendingSteer && <small>待处理补充：{task.pendingSteer}</small>}
          {legacyModel && !['done', 'cancelled'].includes(task.status) &&
            <LegacyTaskModelConfirmation title={title} disabled={busy || task.status === 'running'} isCurrent={current} loadRuntime={loadRuntime}
              confirm={identity => store.confirmLegacyModel(owner, task.id, task.modelIdentity, identity)} />}
          {task.rounds.length > 0 && <details><summary>查看每轮结果（{task.rounds.length}）</summary>
            {task.rounds.map((round, index) => <div key={`${round.at}:${index}`}>
              <strong>第 {index + 1} 轮</strong>{round.instruction && <p className="ai-task-result">用户补充：{round.instruction}</p>}
              <p className="ai-task-result">{round.answer}</p>
              {round.verdict && <small>{verdictLabels[round.verdict.status]}：{round.verdict.reason}{round.verdict.nextStep ? `；下一步：${round.verdict.nextStep}` : ''}</small>}
            </div>)}
          </details>}
          {(resumable || steerable || extendable) && <label>补充信息或纠偏<Input  aria-label="补充信息或纠偏" maxLength={1000}
            value={steering[task.id] || ''} onChange={event => setSteering(current => ({ ...current, [task.id]: event.target.value }))} /></label>}
          {extendable && <details className="ai-task-budget"><summary>调整预算</summary>
            <p className="ai-side-hint">上限只能增加；继续后可能产生新的模型调用费用。</p>
            <label>新的轮数上限<Input  type="number" aria-label="新的轮数上限" min={task.maxTurns} max={20}
              disabled={busy} value={budget.turns} onChange={event => updateBudget('turns', event.target.value)} /></label>
            <label>新的模型调用上限<Input  type="number" aria-label="新的模型调用上限" min={task.maxCalls} max={200}
              disabled={busy} value={budget.calls} onChange={event => updateBudget('calls', event.target.value)} /></label>
            <label>新的最长运行分钟数<Input  type="number" aria-label="新的最长运行分钟数" min={task.maxMinutes} max={120}
              disabled={busy} value={budget.minutes} onChange={event => updateBudget('minutes', event.target.value)} /></label>
            <Button unstyled type="button" disabled={busy || !locksAvailable || legacyModel} onClick={() => void act(async () => {
              if (!await store.extendBudgetAndResume(owner, task.id, { maxTurns: Number(budget.turns), maxCalls: Number(budget.calls),
                maxMinutes: Number(budget.minutes) }, steering[task.id] || '')) throw Error('请提高已用尽的预算并检查上限，任务和补充已保留。');
              setSteering(current => ({ ...current, [task.id]: '' }));
              setBudgetDrafts(current => { const next = { ...current }; delete next[task.id]; return next; });
            })}>调整预算并继续</Button>
          </details>}
          <div className="ai-side-actions">
            {steerable && <Button unstyled type="button" disabled={busy || !(steering[task.id] || '').trim()}
              onClick={() => {
                const text = steering[task.id] || '';
                void act(async () => {
                  if (!await store.queueSteer(owner, task.id, text)) throw Error('任务状态已变化或补充内容过长，请检查后重试。');
                  setSteering(current => ({ ...current, [task.id]: current[task.id] === text ? '' : current[task.id] }));
                  setNotice('补充已记录，将在下一轮生效。');
                });
              }}>提交补充</Button>}
            {onSaveResult && task.rounds.length > 0 && <Button unstyled type="button" disabled={busy} aria-label={`保存目标 ${title} 为对话`}
              onClick={() => void act(async () => { setNotice(onSaveResult(task)); })}>保存为对话</Button>}
            {['queued', 'running'].includes(task.status) && <Button unstyled type="button" disabled={busy} aria-label={`暂停目标 ${title}`}
              onClick={() => void act(async () => { if (!await store.pause(owner, task.id)) throw Error('任务状态已变化，请重试。'); })}>暂停</Button>}
            {resumable && <Button unstyled type="button" disabled={busy || !locksAvailable || legacyModel} aria-label={`继续目标 ${title}`}
              onClick={() => void act(async () => {
                if (!await store.resume(owner, task.id, steering[task.id] || '')) throw Error('任务状态或预算已变化，无法继续。');
                setSteering(current => ({ ...current, [task.id]: '' }));
              })}>继续</Button>}
            {!['done', 'cancelled'].includes(task.status) && <Button unstyled type="button" disabled={busy} aria-label={`取消目标 ${title}`}
              onClick={() => void act(async () => { if (!await store.cancel(owner, task.id)) throw Error('任务状态已变化，请重试。'); })}>取消任务</Button>}
          </div>
        </article>;
      })}
  </section>;
}
