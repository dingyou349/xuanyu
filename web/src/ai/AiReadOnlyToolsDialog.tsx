import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Icon } from "@/design/icons";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';
import type { AiRequestMessage } from './aiSendContext';
import { buildReadOnlyToolMessages, buildToolResultMessage, buildUserAnswerMessage, parseReadOnlyToolResponse,
  type AskUserCall, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';
import { createCelebrityReader, type CelebrityReader } from './celebrityReadTools';
import { prepareReadOnlyToolPreview, READ_ONLY_TOOL_SOURCE_CHANGED, type ReadOnlyToolDisclosure, type ReadOnlyToolPreviewOptions } from './readOnlyToolExecutor';

interface Props extends Pick<ReadOnlyToolPreviewOptions, 'source' | 'contextBlocked' | 'isCurrent' | 'loadTaskData' | 'loadRecordData' | 'loadMaterialData' | 'materialBudgetChars'> {
  goal: string;
  model: string;
  reviewToolResults?: boolean;
  denyTool?: (name: string) => boolean;
  onToolCompleted?: () => void;
  request: (messages: AiRequestMessage[], signal: AbortSignal, onChunk: (delta: string) => void, beforeDispatch: () => void) => Promise<string>;
  onComplete: (text: string, approvedLabels: string[], partial: boolean) => void;
  onClose: () => void;
}
type Pending = { kind: 'data'; calls: ReadOnlyToolCall[]; data: ReadOnlyToolData[]; recordIds: string[]; taskIds: string[]; raw: string; explanation: string }
  | { kind: 'question'; call: AskUserCall; raw: string; explanation: string };
type Run = { messages: AiRequestMessage[]; rounds: number; calls: number; ids: string[]; approved: ReadOnlyToolDisclosure[]; recordIds: string[]; taskIds: string[] };
type Status = 'ready' | 'loading' | 'waiting' | 'answer' | 'stopped' | 'error';
function nextMessages(previous: Run, pending: Pending, userAnswer: string): AiRequestMessage[] {
  return [...previous.messages, { role: 'assistant', content: pending.raw }, pending.kind === 'data'
    ? buildToolResultMessage(pending.calls, pending.data) : buildUserAnswerMessage(pending.call, userAnswer)];
}

function continueRun(previous: Run, pending: Pending, userAnswer = ''): Run {
  const calls = pending.kind === 'data' ? pending.calls : [pending.call];
  const disclosure = pending.kind === 'data' ? pending.data : [{ tool: 'ask_user', label: '用户补充', content: userAnswer.trim() }];
  return { ...previous, messages: nextMessages(previous, pending, userAnswer), calls: previous.calls + calls.length,
    ids: [...previous.ids, ...calls.map(call => call.id)], approved: [...previous.approved, ...disclosure],
    recordIds: pending.kind === 'data' ? [...new Set([...previous.recordIds, ...pending.recordIds])] : previous.recordIds,
    taskIds: pending.kind === 'data' ? [...new Set([...previous.taskIds, ...pending.taskIds])] : previous.taskIds };
}

export function AiReadOnlyToolsDialog({ goal, source, model, contextBlocked, isCurrent, request, loadTaskData, loadRecordData, loadMaterialData, materialBudgetChars, reviewToolResults = true, denyTool, onToolCompleted, onComplete, onClose }: Props) {
  const [status, setStatus] = useState<Status>('ready');
  const [pending, setPending] = useState<Pending | null>(null);
  const [answer, setAnswer] = useState('');
  const [partial, setPartial] = useState('');
  const [userAnswer, setUserAnswer] = useState('');
  const [error, setError] = useState('');
  const [approved, setApproved] = useState<ReadOnlyToolDisclosure[]>([]);
  const run = useRef<Run>({ messages: [], rounds: 0, calls: 0, ids: [], approved: [], recordIds: [], taskIds: [] });
  const active = useRef<AbortController | null>(null);
  const liveText = useRef('');
  const closed = useRef(false);
  const celebrityReader = useRef<CelebrityReader | null>(null);

  const startAutomatically = useEffectEvent(() => { if (!reviewToolResults) start(); });
  useEffect(() => {
    closed.current = false;
    let disposed = false;
    // Strict Mode disposes the first mount effect before a request can start.
    queueMicrotask(() => { if (!disposed) startAutomatically(); });
    return () => {
      disposed = true;
      closed.current = true;
      active.current?.abort();
      active.current = null;
      celebrityReader.current?.close();
      celebrityReader.current = null;
    };
  }, []);
  const failChanged = () => { setPending(null); setPartial(''); setError(READ_ONLY_TOOL_SOURCE_CHANGED); setStatus('error'); };

  async function send(next: Run) {
    if (closed.current || active.current) return;
    if (!isCurrent()) { failChanged(); return; }
    let completedTools = next.approved.some((item, index) => index >= run.current.approved.length && item.tool !== 'ask_user');
    const controller = new AbortController();
    active.current = controller; liveText.current = '';
    run.current = next;
    setApproved(next.approved);
    setPending(null); setError(''); setStatus('loading');
    let timedOut = false, tooLong = false;
    let automaticNext: Run | undefined;
    const timer = window.setTimeout(() => {
      if (active.current !== controller) return;
      timedOut = true; controller.abort(); active.current = null;
      if (!closed.current) { setPartial(isCurrent() ? liveText.current : ''); setError(isCurrent() ? '模型请求超时，未执行待处理动作。' : READ_ONLY_TOOL_SOURCE_CHANGED); setStatus('error'); }
    }, 60_000);
    try {
      const output = await request(next.messages, controller.signal, delta => {
        if (active.current !== controller || controller.signal.aborted || closed.current) return;
        liveText.current += delta;
        if (liveText.current.length > 60_000) {
          tooLong = true; controller.abort(); active.current = null;
          setPartial(''); setError('模型回复过长，本轮未执行。'); setStatus('error');
        }
      }, () => {
        if (!completedTools || controller.signal.aborted || closed.current || !isCurrent()) return;
        completedTools = false;
        onToolCompleted?.();
      });
      if (closed.current || active.current !== controller || controller.signal.aborted) return;
      if (!isCurrent()) { failChanged(); return; }
      const parsed = parseReadOnlyToolResponse(output || liveText.current, { rounds: next.rounds, calls: next.calls, ids: next.ids });
      run.current = { ...next, rounds: next.rounds + 1 };
      if (parsed.kind === 'answer') { setAnswer(parsed.text); setStatus('answer'); return; }
      if ((parsed.kind === 'question' ? [parsed.call] : parsed.calls).some(call => denyTool?.(call.name))) {
        throw Error('本机规则已拒绝执行此工具。');
      }
      if (parsed.kind === 'question') {
        setUserAnswer(''); setPending({ kind: 'question', call: parsed.call, raw: parsed.raw, explanation: parsed.text });
        setStatus('waiting'); return;
      }
      const preview = await prepareReadOnlyToolPreview(parsed.calls, {
        source, contextBlocked, isCurrent, signal: controller.signal, loadTaskData, loadRecordData, loadMaterialData, materialBudgetChars,
        getCelebrityReader: () => (celebrityReader.current ??= createCelebrityReader()),
        approved: next.approved, recordIds: next.recordIds, taskIds: next.taskIds,
      });
      if (closed.current || active.current !== controller || controller.signal.aborted) return;
      if (!isCurrent()) { failChanged(); return; }
      const prepared: Pending = { kind: 'data', calls: parsed.calls, ...preview, raw: parsed.raw, explanation: parsed.text };
      if (reviewToolResults) {
        setPending(prepared);
        setStatus('waiting');
      } else automaticNext = continueRun(run.current, prepared);
    } catch (reason) {
      if (closed.current || timedOut || tooLong || active.current !== controller || controller.signal.aborted) return;
      if (!isCurrent()) { failChanged(); return; }
      setPartial(liveText.current); setError(reason instanceof Error ? reason.message : '请求失败，本轮未执行。'); setStatus('error');
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) active.current = null;
    }
    if (automaticNext) void send(automaticNext);
  }

  function start() {
    if (status !== 'ready' || active.current) return;
    try { void send({ ...run.current, messages: buildReadOnlyToolMessages(goal, reviewToolResults) }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '目标无效。'); setStatus('error'); }
  }

  function submitPending() {
    if (status !== 'waiting' || !pending || active.current) return;
    if (!isCurrent()) { failChanged(); return; }
    try {
      void send(continueRun(run.current, pending, userAnswer));
    } catch (reason) { setError(reason instanceof Error ? reason.message : '资料校验失败。'); setStatus('error'); }
  }

  function stop() {
    const controller = active.current;
    if (!controller) return;
    active.current = null; controller.abort();
    if (!isCurrent()) { failChanged(); return; }
    setPartial(liveText.current); setStatus('stopped');
  }
  function close() {
    closed.current = true;
    active.current?.abort();
    active.current = null;
    onClose();
  }
  function finish(text: string, incomplete: boolean) {
    if (!isCurrent()) { failChanged(); return; }
    onComplete(text, run.current.approved.map(item => item.label), incomplete);
  }

  return <Dialog open onOpenChange={next => { if (!next) close(); }}>
    <DialogPortal><DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-side-panel ai-plan-panel" aria-label="只读工具对话">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>只读工具对话</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={close} aria-label="关闭"><Icon name="close" size={17} /></ShadcnButton>}>
        <p className="ai-side-hint">目标：{goal}</p>
        {status === 'ready' && (reviewToolResults ? <>
          <p>首次只向 {model || '当前模型'} 发送目标与只读工具目录，不发送命盘、资料或对话历史。之后每轮须审核并批准具体数据。</p>
          <p className="ai-side-hint">最多六次模型请求、十六次工具调用；不支持写入、联网或外部工具。此功能要求关闭 JSON 输出和停止序列，并清空额外请求体。</p>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" onClick={start}>开始只读工具对话</ShadcnButton>
        </> : <p role="status">正在准备只读工具对话。</p>)}
        {status === 'loading' && <><p role="status">正在等待模型回复或读取资料。</p>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={stop}>停止</ShadcnButton></>}
        {!reviewToolResults && approved.length > 0 && <details className="ai-plan-data">
          <summary>已纳入请求的工具结果 · {approved.length}</summary>
          <ul>{approved.map((item, i) => <li key={`${item.tool}-${i}`}>{item.label}</li>)}</ul>
        </details>}
        {status === 'waiting' && pending && <>
          {pending.explanation && <p>{pending.explanation}</p>}
          {reviewToolResults && <p>下列数据、目标、工具请求和此前已批准的数据将发送给 {model || '当前模型'}。每轮均需批准。</p>}
          {reviewToolResults && approved.length > 0 && <><h3>此前已批准，本轮会再次发送</h3>{approved.map((item, i) => <details key={`${item.tool}-${i}`} className="ai-plan-data"><summary>{item.label} · {item.content.length} 字</summary><pre>{item.content}</pre></details>)}</>}
          {pending.kind === 'data' ? <><h3>本轮请求的数据</h3>
            {pending.data.map((item, i) => <details key={pending.calls[i].id} className="ai-plan-data"><summary>{item.label} · {item.content.length} 字</summary><pre>{item.content}</pre></details>)}
          </> : <fieldset className="ai-tool-question"><legend>{pending.call.args.question}</legend>
            {pending.call.args.inputType === 'choice' || pending.call.args.inputType === 'confirm'
              ? <RadioGroup name="ai-tool-answer" aria-label={pending.call.args.question} value={userAnswer} onValueChange={value => setUserAnswer(value)}>
                {(pending.call.args.inputType === 'confirm' ? ['是', '否'] : pending.call.args.options || []).map(option =>
                  <label key={option}><RadioGroupItem value={option} /> {option}</label>)}
              </RadioGroup>
              : <label>你的回答<ShadcnTextarea  className="ai-workspace-input" aria-label="你的回答" maxLength={2000} rows={3}
                  placeholder={pending.call.args.placeholder} value={userAnswer} onChange={event => setUserAnswer(event.target.value)} /></label>}
          </fieldset>}
          {reviewToolResults && (pending.kind === 'data' || userAnswer.trim()) && <details className="ai-plan-data"><summary>查看本轮完整消息</summary>
            <pre aria-label="本轮完整消息">{JSON.stringify(nextMessages(run.current, pending, userAnswer), null, 2)}</pre>
          </details>}
          <div className="ai-side-actions"><ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" disabled={pending.kind === 'question' && !userAnswer.trim()} onClick={submitPending}>{reviewToolResults ? '批准并继续' : '发送回答'}</ShadcnButton>
            <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={close}>取消</ShadcnButton></div>
        </>}
        {error && <p className="ai-workspace-error" role="alert">{error}</p>}
        {status === 'answer' && <><h3>回答</h3><div className="ai-side-answer">{answer}</div><ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" onClick={() => finish(answer, false)}>加入对话</ShadcnButton></>}
        {(status === 'stopped' || status === 'error') && partial && <><p>以下是未完成的模型输出，未经执行或校验：</p><pre className="ai-side-answer">{partial}</pre>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={() => finish(partial, true)}>保存未完成片段</ShadcnButton></>}
        {(status === 'stopped' || status === 'error') && <p className="ai-side-hint">已发送的数据无法撤回；关闭后输入的问题仍保留。</p>}
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
