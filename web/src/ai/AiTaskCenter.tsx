import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Icon } from "@/design/icons";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useCallback, useRef } from 'react';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';
import { getSession, isSessionCurrent } from '../api';
import type { ChatMessage, ChatSession } from '../aiModelService';
import type { AiJob } from '../types';
import { isJobActive, STATE_LABELS } from './aiConstants';
import { ScheduledTasks } from './ScheduledTasks';
import { ScheduledNotices } from './ScheduledNotices';
import { GoalTasks } from './GoalTasks';
import { AiExternalConnectionPanel } from './AiExternalConnectionPanel';
import { goalTaskStore, type GoalTask } from './goalTaskStore';
import { listScheduledSources } from './scheduledSource';
import { loadCurrentScheduledRuntime, scheduledOwner } from './scheduledTaskRuntime';
import { scheduledTaskStore } from './scheduledTaskStore';
import type { ScheduledTask } from './scheduledTaskStore';

interface Props {
  sessions: ChatSession[];
  currentId: string | null;
  currentMessages: ChatMessage[];
  streaming: boolean;
  orchestrationRunning: boolean;
  signedIn: boolean;
  accessToken: string;
  owner: string;
  generation: number;
  onSaveScheduledResult: (task: ScheduledTask) => string;
  onSaveGoalResult?: (task: GoalTask) => string;
  initialGoal?: string;
  onGoalCreated?: () => void;
  jobs: AiJob[];
  jobsState: 'loading' | 'ready' | 'error' | 'unavailable';
  onClose: () => void;
  onRefresh: () => void;
  onOpenConversation: (id: string) => void;
  onOpenJob: (id: string) => void;
  onStop: () => void;
}

type Run = { id: string; conversationId: string; question: string; status: string; time: number; live: boolean };
const statusLabels: Record<string, string> = {
  planning: '规划中', running: '运行中', synthesizing: '综合中', done: '已完成', error: '失败', stopped: '已停止', interrupted: '已中断',
};

function conversationRuns(props: Props): Run[] {
  const sessions = Array.isArray(props.sessions) ? props.sessions : [];
  const liveId = props.orchestrationRunning ? props.currentMessages.findLast(message =>
    message.orchestration && ['planning', 'running', 'synthesizing'].includes(message.orchestration.status))?.id : undefined;
  const ids = new Set(sessions.map(item => item.id));
  const all = props.currentId && !ids.has(props.currentId)
    ? [...sessions, { id: props.currentId, title: '', createdAt: 0, updatedAt: 0, messages: [] }]
    : sessions;
  return all.flatMap(session => {
    const messages = session.id === props.currentId ? props.currentMessages : session.messages;
    return (Array.isArray(messages) ? messages : []).flatMap(message => {
      const data = message.orchestration;
      if (!data || typeof data.question !== 'string' || typeof data.status !== 'string') return [];
      const unfinished = ['planning', 'running', 'synthesizing'].includes(data.status);
      const live = unfinished && session.id === props.currentId && message.id === liveId;
      return [{ id: message.id, conversationId: session.id, question: data.question,
        status: unfinished && !live ? 'interrupted' : data.status,
        time: typeof message.createdAt === 'number' ? message.createdAt : 0, live }];
    });
  }).sort((a, b) => b.time - a.time).slice(0, 100);
}

export function AiTaskCenter(props: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const current = useCallback(() => isSessionCurrent(props.generation) && scheduledOwner(getSession()) === props.owner,
    [props.generation, props.owner]);
  const runtime = useCallback(() => loadCurrentScheduledRuntime(props.owner, props.generation), [props.owner, props.generation]);
  const loadSources = useCallback(() => listScheduledSources(props.signedIn), [props.signedIn]);
  const runs = conversationRuns(props);
  const activeRuns = runs.filter(item => item.live);
  const previousRuns = runs.filter(item => !item.live);
  const jobs = Array.isArray(props.jobs) ? props.jobs : [];
  return <Dialog open onOpenChange={open => { if (!open) props.onClose(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup ref={panelRef} className="ai-side-panel ai-task-center" aria-label="任务中心">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>任务中心</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={props.onClose} aria-label="关闭任务中心"><Icon name="close" size={17} /></ShadcnButton>}>
        <p className="ai-side-hint">查看本窗口的分工进度与已保存的分工记录。切换对话会停止当前生成。</p>
        <section aria-label="进行中的任务">
          <h3>进行中 {activeRuns.length ? `(${activeRuns.length})` : ''}</h3>
          {activeRuns.length ? activeRuns.map(run => <article className="ai-task-row" key={`${run.conversationId}:${run.id}`}>
            <div><strong>{run.question}</strong><small>多技法分工 · {statusLabels[run.status] || run.status}</small></div>
            <ShadcnButton unstyled type="button" onClick={props.onStop} aria-label={`停止分工 ${run.question}`}>停止</ShadcnButton>
          </article>) : <p className="ai-side-hint">本窗口没有正在运行的分工。</p>}
        </section>
        <section aria-label="分工历史">
          <h3>分工历史</h3>
          {previousRuns.length ? previousRuns.map(run => <article className="ai-task-row" key={`${run.conversationId}:${run.id}`}>
            <div><strong>{run.question}</strong><small>多技法分工 · {statusLabels[run.status] || run.status}</small></div>
            <ShadcnButton unstyled type="button" disabled={props.streaming && run.conversationId !== props.currentId}
              onClick={() => props.onOpenConversation(run.conversationId)} aria-label={`打开分工 ${run.question}`}>打开对话</ShadcnButton>
          </article>) : <p className="ai-side-hint">暂无分工记录。</p>}
        </section>
        <section aria-label="云端分析任务">
          <div className="ai-task-heading"><h3>云端分析任务</h3>
            {props.signedIn && props.jobsState !== 'unavailable' && <ShadcnButton unstyled type="button" onClick={props.onRefresh} disabled={props.jobsState === 'loading'}>刷新</ShadcnButton>}
          </div>
          {props.jobsState === 'unavailable' ? <p className="ai-side-hint">云端分析任务尚未启用。</p>
            : !props.signedIn ? <p className="ai-side-hint">登录后查看云端分析任务。</p>
            : props.jobsState === 'loading' && !jobs.length ? <p className="ai-side-hint" role="status">正在读取任务…</p>
            : props.jobsState === 'error' && !jobs.length ? <p className="ai-side-hint" role="status">任务读取失败，请重试。</p>
            : !jobs.length ? <p className="ai-side-hint">暂无分析任务。</p>
            : <>{props.jobsState === 'error' && <p className="ai-side-hint" role="status">更新失败，显示上次读取的记录。</p>}
              {jobs.map(job => <article className="ai-task-row" key={job.id}>
                <div><strong>{job.question}</strong><small>{STATE_LABELS[job.status] || job.status}{isJobActive(job) ? ' · 云端运行' : ''}</small></div>
                <ShadcnButton unstyled type="button" onClick={() => props.onOpenJob(job.id)} aria-label={`查看分析 ${job.question}`}>查看</ShadcnButton>
              </article>)}</>}
          {props.signedIn && props.jobsState !== 'unavailable' && <p className="ai-side-hint">临时分析任务在服务重启后不会保留；对话中的分工记录会随对话一并保存。</p>}
        </section>
        <ScheduledTasks owner={props.owner} store={scheduledTaskStore} loadRuntime={runtime} isCurrent={current} onSaveResult={props.onSaveScheduledResult}
          loadSources={loadSources} portalContainer={panelRef}
          locksAvailable={typeof navigator !== 'undefined' && Boolean(navigator.locks?.request)} />
        <ScheduledNotices owner={props.owner} store={scheduledTaskStore} goalStore={goalTaskStore} isCurrent={current} />
        <section aria-label="待办与外部提案">
          <h3>待办与外部提案</h3>
          <p className="ai-side-hint">外部服务的档案变更需逐项审批；操作记录可用于撤销已采纳的修改。</p>
          <details><summary>外部提案与操作记录</summary>
            <AiExternalConnectionPanel initialToken={props.accessToken} />
          </details>
        </section>
        <GoalTasks key={props.owner} owner={props.owner} store={goalTaskStore} loadRuntime={runtime} isCurrent={current} onSaveResult={props.onSaveGoalResult}
          initialGoal={props.initialGoal} onCreated={props.onGoalCreated}
          loadSources={loadSources} portalContainer={panelRef}
          locksAvailable={typeof navigator !== 'undefined' && Boolean(navigator.locks?.request)} />
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
