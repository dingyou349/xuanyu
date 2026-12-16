import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEffect, useState, type FormEvent, type RefObject } from 'react';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { Input } from '../components/ui/input';
import { ToastNotice } from '../components/shared/ToastHost';
import { FieldSelect } from '../components/shared/FieldSelect';
import { SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import { mountTechniqueDisplayName } from './mountTechniqueNames';
import type { Chart } from '../types';
import { buildScheduledSourceContext, loadScheduledSource, type ScheduledSourceList } from './scheduledSource';
import { createAiWorkspaceId } from './aiWorkspaceStore';
import { SCHEDULED_TASK_CHANNEL_SPEC, type ScheduledTask, type ScheduledTaskStore } from './scheduledTaskStore';
import { readDeniedTools, saveDeniedTools, SCHEDULED_TRIGGER_LABELS, TOOL_DENIAL_CHANGED_EVENT, toolDenialKey, type MissedPolicy, type ScheduledTrigger, type TaskSchedule } from './taskSchedule';
import type { RecordType } from '../archive/types';
import type { ScheduledKind } from './scheduledSky';
import { LegacyTaskModelConfirmation } from './LegacyTaskModelConfirmation';
import { isLegacyCustomModelIdentity } from './taskModelIdentity';
import { mountedSourceLabel, TaskSourceTechniquePicker, useTaskPanelControl, useTaskSourceOptions } from './taskPanelShared';

interface Props {
  owner: string;
  store: ScheduledTaskStore;
  loadRuntime: () => Promise<{ mode: 'server' | 'custom'; identity: string; modelLabel: string }>;
  locksAvailable: boolean;
  isCurrent?: () => boolean;
  onSaveResult?: (task: ScheduledTask) => string;
  loadSources?: () => Promise<ScheduledSourceList>;
  readSource?: (key: string) => Promise<Chart>;
  portalContainer?: RefObject<HTMLDivElement | null>;
}
const labels: Record<ScheduledTask['status'], string> = {
  scheduled: '等待执行', running: '运行中', paused: '已暂停', interrupted: '已中断', done: '已完成', failed: '失败', cancelled: '已取消',
};
const taskKinds: Record<ScheduledKind, string> = { 'custom-prompt': '自定义提示词', 'daily-brief': '每日简报',
  'monthly-fortune': '每月流年／月运', 'zeri-reminder': '择日到期提醒' };
function formatTime(value: number): string { return new Date(value).toLocaleString(); }
function techniqueName(key: string): string {
  const technique = SUPPORTED_TECHNIQUES.find(item => item.key === key);
  return technique ? mountTechniqueDisplayName(technique) : key;
}
function describeSchedule(schedule: TaskSchedule): string {
  if (schedule.type === 'event') return `事件触发 · ${SCHEDULED_TRIGGER_LABELS[schedule.event]}${schedule.recordType ? ` · ${schedule.recordType === 'chart' ? '命盘' : '事盘'}` : ''}`;
  if (schedule.type === 'once') return `一次 ${formatTime(schedule.at)}`;
  if (schedule.type === 'daily') return `每天 ${schedule.time}`;
  if (schedule.type === 'weekly') return `每周${['日', '一', '二', '三', '四', '五', '六'][schedule.weekday]} ${schedule.time}`;
  return `每月 ${schedule.day} 日 ${schedule.time}`;
}

/** Results and schedules stay in this browser. Opening the app is required to run them. */
export function ScheduledTasks(props: Props) {
  return <ScheduledTasksForOwner key={props.owner} {...props} />;
}

function ScheduledTasksForOwner({ owner, store, loadRuntime, locksAvailable, isCurrent, onSaveResult, loadSources, readSource = loadScheduledSource, portalContainer }: Props) {
  const [tasks, setTasks] = useState<ScheduledTask[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState(''), [prompt, setPrompt] = useState('');
  const [taskKind, setTaskKind] = useState<ScheduledKind>('custom-prompt');
  const [daysAhead, setDaysAhead] = useState('7');
  const [sourceKey, setSourceKey] = useState(''), [techniqueKeys, setTechniqueKeys] = useState<string[]>([]);
  const [kind, setKind] = useState<TaskSchedule['type']>('once');
  const [trigger, setTrigger] = useState<ScheduledTrigger>('record-saved');
  const [recordType, setRecordType] = useState<RecordType | ''>('');
  const [deniedTools, setDeniedTools] = useState(() => readDeniedTools(owner).join(', '));
  const [once, setOnce] = useState(''), [time, setTime] = useState('09:00');
  const [weekday, setWeekday] = useState('1'), [day, setDay] = useState('1');
  const [policy, setPolicy] = useState<MissedPolicy>('skip'), [notify, setNotify] = useState(true);
  const { resolvedOwner, setResolvedOwner, loading, setLoading, busy, error, setError, notice, setNotice, current, refresh, act } = useTaskPanelControl({
    owner, channelSpec: SCHEDULED_TASK_CHANNEL_SPEC, store, isCurrent,
    load: () => Promise.all([store.list(owner), store.isEnabled(owner)]),
    onLoaded: ([rows, active]) => { setTasks(rows); setEnabled(active); setResolvedOwner(owner); setLoadError(false); },
    onLoadError: () => { setTasks([]); setEnabled(false); setResolvedOwner(null); setLoadError(true); },
  });
  const { sourceOptions, sourceLoading } = useTaskSourceOptions({ loadSources, formOpen, owner, isCurrent, current, setError });
  function schedule(): TaskSchedule {
    if (kind === 'event') return { type: 'event', event: trigger, ...(trigger === 'record-saved' && recordType ? { recordType } : {}) };
    if (kind === 'once') return { type: 'once', at: new Date(once).getTime() };
    if (kind === 'daily') return { type: 'daily', time };
    if (kind === 'weekly') return { type: 'weekly', time, weekday: Number(weekday) };
    return { type: 'monthly', time, day: Number(day) };
  }

  useEffect(() => {
    const updateRules = () => setDeniedTools(readDeniedTools(owner).join(', '));
    const updateFromStorage = (event: StorageEvent) => { if (event.key === null || event.key === toolDenialKey(owner)) updateRules(); };
    window.addEventListener('storage', updateFromStorage); window.addEventListener(TOOL_DENIAL_CHANGED_EVENT, updateRules);
    return () => { window.removeEventListener('storage', updateFromStorage); window.removeEventListener(TOOL_DENIAL_CHANGED_EVENT, updateRules); };
  }, [owner]);
  function submit(event: FormEvent) {
    event.preventDefault();
    void act(async () => {
      if (taskKind === 'custom-prompt' && !prompt.trim()) throw Error('请填写定时问题。');
      const selection = taskKind === 'zeri-reminder' ? { mode: 'local' as const, identity: 'local-zeri-v1' } : await loadRuntime();
      if (!current()) return;
      if (taskKind !== 'zeri-reminder' && sourceKey) {
        if (!sourceOptions.some(item => item.key === sourceKey)) throw Error('所选档案已不在列表中，请重新选择。');
        const source = await readSource(sourceKey);
        if (!current()) return;
        buildScheduledSourceContext(source, techniqueKeys);
      }
      const defaultTitle = taskKind === 'daily-brief' ? '每日简报' : taskKind === 'monthly-fortune' ? '每月流年／月运'
        : taskKind === 'zeri-reminder' ? '择日到期提醒' : '自定义定时问题';
      await store.create({ id: createAiWorkspaceId('scheduled'), owner, title: title.trim() || defaultTitle,
        prompt: taskKind === 'custom-prompt' ? prompt : '', kind: taskKind, ...(taskKind === 'zeri-reminder' ? { daysAhead: Number(daysAhead) } : {}),
        ...(taskKind !== 'zeri-reminder' && sourceKey ? { sourceKey, techniqueKeys } : {}), schedule: schedule(),
        missedPolicy: policy, notify, mode: selection.mode, modelIdentity: selection.identity });
      if (current()) { setTitle(''); setPrompt(''); setSourceKey(''); setTechniqueKeys([]); setFormOpen(false); }
    });
  }

  return <section aria-label="定时任务" className="ai-scheduled-tasks">
    <ToastNotice message={notice} onConsumed={() => setNotice('')} />
    <ToastNotice message={error} tone="danger" onConsumed={() => setError('')} />
    <div className="ai-task-heading"><h3>定时任务</h3>
      <Button unstyled type="button" onClick={() => setFormOpen(value => !value)}>{formOpen ? '收起' : '新建定时任务'}</Button>
    </div>
    <p className="ai-side-hint">仅在本设备打开应用时运行，关闭页面后不会执行。任务与最近结果保存在本机；可将成功结果保存为对话，登录后加入账号同步。仅发送选定的盘面，不附带其他资料、记忆或对话历史。</p>
    <label className="ai-task-toggle"><Checkbox aria-label="开启自动运行" className="ai-task-checkbox" checked={resolvedOwner === owner && enabled} disabled={loading || busy || resolvedOwner !== owner || (!locksAvailable && !enabled)}
      onCheckedChange={checked => { void act(() => store.setEnabled(owner, checked)); }} />开启自动运行</label>
    {!locksAvailable && <p className="ai-side-hint">当前浏览器不支持跨标签锁，无法开启自动运行。</p>}
    <details className="ai-task-techniques"><summary>工具执行前规则</summary>
      <form className="ai-task-form" onSubmit={event => {
        event.preventDefault();
        void act(async () => {
          saveDeniedTools(owner, deniedTools);
          setNotice('工具执行前规则已保存。');
        });
      }}>
        <label>拒绝执行的工具标识<Input value={deniedTools} maxLength={2080} onChange={event => setDeniedTools(event.target.value)} /></label>
        <p className="ai-side-hint">输入工具标识，例如 search_web，多个标识用逗号或空格隔开。留空并保存即可关闭规则。</p>
        <Button type="submit" disabled={busy}>保存工具前置规则</Button>
      </form>
    </details>
    {formOpen && <form className="ai-task-form" onSubmit={submit}>
      <FieldSelect<ScheduledKind> label="任务类型" value={taskKind} onChange={setTaskKind} portalContainer={portalContainer} options={[
        { value: 'custom-prompt', label: '自定义提示词' }, { value: 'daily-brief', label: '每日简报' },
        { value: 'monthly-fortune', label: '每月流年／月运' }, { value: 'zeri-reminder', label: '择日到期提醒' },
      ]} />
      <label>任务名称<Input  maxLength={80} value={title} onChange={event => setTitle(event.target.value)} placeholder="留空使用类型名称" /></label>
      {taskKind === 'custom-prompt' ? <label>定时问题<ShadcnTextarea  required maxLength={2000} value={prompt} onChange={event => setPrompt(event.target.value)} /></label>
        : taskKind === 'zeri-reminder' ? <><label>提前提醒天数<Input  type="number" min={1} max={30} value={daysAhead} onChange={event => setDaysAhead(event.target.value)} /></label>
          <p className="ai-side-hint">读取本机已存择日方案的窗口起始日期，不调用模型。</p></>
        : <p className="ai-side-hint">每次运行时计算当前通用天象；可选择已存盘面。</p>}
      {taskKind !== 'zeri-reminder' && <TaskSourceTechniquePicker sourceLabel="命盘或事盘" searchPlaceholder="搜索命盘或事盘" techniqueSearchLabel="搜索技法"
        sourceKey={sourceKey} onSourceKeyChange={setSourceKey} sourceOptions={sourceOptions} sourceLoading={sourceLoading}
        techniqueKeys={techniqueKeys} onTechniqueKeysChange={setTechniqueKeys} portalContainer={portalContainer}
        hint="每次运行读取所选档案并准备所选技法。手动或随机起课使用档案中已存的结果，缺项会在发送内容中注明。未选技法时发送该盘的原始结果。" />}
      <FieldSelect<TaskSchedule['type']> label="重复方式" value={kind} onChange={setKind} portalContainer={portalContainer} options={[
        { value: 'once', label: '仅一次' }, { value: 'daily', label: '每天' },
        { value: 'weekly', label: '每周' }, { value: 'monthly', label: '每月' }, { value: 'event', label: '事件触发' },
      ]} />
      {kind === 'event' ? <>
        <FieldSelect<ScheduledTrigger> label="触发事件" value={trigger} onChange={value => { setTrigger(value); setRecordType(''); }} portalContainer={portalContainer}
          options={Object.entries(SCHEDULED_TRIGGER_LABELS).map(([value, label]) => ({ value: value as ScheduledTrigger, label }))} />
        {trigger === 'record-saved' && <FieldSelect<RecordType | ''> label="档案类型" value={recordType} onChange={setRecordType}
          portalContainer={portalContainer} options={[{ value: '', label: '全部档案' }, { value: 'chart', label: '命盘' }, { value: 'case', label: '事盘' }]} />}
        <p className="ai-side-hint">开启自动运行后生效。同一规则一分钟内只触发一次。事件只启动任务，发送内容由上方选项决定。</p>
      </> : kind === 'once' ? <label>执行日期和时间<Input  type="datetime-local" required value={once} onChange={event => setOnce(event.target.value)} /></label>
        : <label>执行时间<Input  type="time" required value={time} onChange={event => setTime(event.target.value)} /></label>}
      {kind === 'weekly' && <FieldSelect label="星期" value={weekday} onChange={setWeekday} portalContainer={portalContainer}
        options={['周日', '周一', '周二', '周三', '周四', '周五', '周六'].map((label, index) => ({ value: String(index), label }))} />}
      {kind === 'monthly' && <FieldSelect label="每月日期" value={day} onChange={setDay} portalContainer={portalContainer}
        options={Array.from({ length: 28 }, (_, index) => ({ value: String(index + 1), label: `${index + 1} 日` }))} />}
      {kind !== 'event' && <FieldSelect<MissedPolicy> label="错过时间后" value={policy} onChange={setPolicy} portalContainer={portalContainer} options={[
        { value: 'skip', label: '跳过' }, { value: 'catch-up', label: '打开应用后补跑一次' },
      ]} />}
      <label className="ai-task-toggle"><Checkbox aria-label="完成后显示应用内提示" className="ai-task-checkbox" checked={notify} onCheckedChange={setNotify} />完成后显示应用内提示</label>
      {taskKind !== 'zeri-reminder' && <p className="ai-side-hint">保存时绑定模型和参数；配置变化后需重新创建。服务端任务只能核对模型名称和采样值，同名上游变更无法自动识别。定时请求可能产生模型费用。</p>}
      <Button unstyled type="submit" disabled={busy || (taskKind !== 'zeri-reminder' && Boolean(sourceKey) && sourceLoading)}>保存定时任务</Button>
    </form>}
    {loadError ? <div className="ai-side-hint" role="alert">无法读取定时任务，请检查浏览器存储。
      <div className="ai-side-actions"><Button unstyled type="button" onClick={() => { setLoading(true); setLoadError(false); void refresh(); }}>重试读取定时任务</Button></div>
    </div> : loading || resolvedOwner !== owner ? <p className="ai-side-hint">正在读取定时任务…</p> : !tasks.length ? <p className="ai-side-hint">暂无定时任务。</p>
      : tasks.map(task => <article className="ai-scheduled-card" aria-label={task.title} key={`${owner}:${task.id}`}>
        <strong>{task.title}</strong><small>{taskKinds[task.kind || 'custom-prompt']} · {task.status === 'scheduled' && task.schedule.type === 'event' && !task.nextAt ? '等待事件' : labels[task.status]} · {describeSchedule(task.schedule)}</small>
        {task.sourceKey && <small>已挂载：{mountedSourceLabel(task.sourceKey, sourceOptions, sourceLoading)}{task.techniqueKeys?.length ? '' : ' · 原始盘面'}</small>}
        {task.sourceKey && Boolean(task.techniqueKeys?.length) && <small>所选技法 · {task.techniqueKeys?.map(techniqueName).join('、')}</small>}
        {task.status === 'scheduled' && task.nextAt && <small>下次 {formatTime(task.nextAt)}</small>}
        {task.lastRunAt && <small>上次 {formatTime(task.lastRunAt)}{task.result ? task.result.ok ? ' · 成功' : ' · 失败' : ''}</small>}
        {task.result && <details><summary>查看最近结果</summary><p className="ai-task-result">{task.result.text}</p>
          {task.result.ok && !task.result.skipped && task.result.question && <details><summary>查看发送内容</summary>
            <p className="ai-task-result">{task.result.question}</p>
          </details>}
        </details>}
        {isLegacyCustomModelIdentity(task.mode, task.modelIdentity) && !['done', 'cancelled'].includes(task.status) &&
          <LegacyTaskModelConfirmation title={task.title} disabled={busy || task.status === 'running'} isCurrent={current} loadRuntime={loadRuntime}
            confirm={identity => store.confirmLegacyModel(owner, task.id, task.modelIdentity, identity)} />}
        <div className="ai-side-actions">
          {onSaveResult && task.kind !== 'zeri-reminder' && task.result?.ok && !task.result.skipped && Boolean(task.result.text.trim()) && <Button unstyled type="button" disabled={busy}
            aria-label={`保存 ${task.title} 为对话`} onClick={() => void act(async () => { setNotice(onSaveResult(task)); })}>保存为对话</Button>}
          {task.status === 'scheduled' && <Button unstyled type="button" disabled={busy || !enabled || !locksAvailable || isLegacyCustomModelIdentity(task.mode, task.modelIdentity)} aria-label={`立即运行 ${task.title}`}
            onClick={() => void act(async () => { if (!await store.requestRunNow(owner, task.id)) throw Error('请开启自动运行，并等待其他任务结束。'); })}>立即运行</Button>}
          {task.status === 'scheduled' && <Button unstyled type="button" disabled={busy} aria-label={`暂停 ${task.title}`} onClick={() => void act(() => store.pause(owner, task.id))}>暂停</Button>}
          {task.status === 'paused' && <Button unstyled type="button" disabled={busy || isLegacyCustomModelIdentity(task.mode, task.modelIdentity)} aria-label={`继续 ${task.title}`} onClick={() => void act(() => store.resume(owner, task.id))}>继续</Button>}
          {task.status === 'interrupted' && <Button unstyled type="button" disabled={busy || isLegacyCustomModelIdentity(task.mode, task.modelIdentity)} aria-label={`重试 ${task.title}`} onClick={() => void act(() => store.resume(owner, task.id, true))}>重试</Button>}
          {['scheduled', 'running', 'paused', 'interrupted'].includes(task.status) && <Button unstyled type="button" disabled={busy} aria-label={`取消 ${task.title}`} onClick={() => void act(() => store.cancel(owner, task.id))}>取消任务</Button>}
        </div>
      </article>)}
  </section>;
}
