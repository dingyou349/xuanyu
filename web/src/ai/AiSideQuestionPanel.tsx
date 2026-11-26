import { OverlayShell } from "@/components/shared/OverlayShell";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState } from 'react';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';
import { AiSendContextPreview } from './AiSendContextPreview';
import type { AiRequestMessage, AiSendContextResult } from './aiSendContext';

interface AiSideQuestionPanelProps {
  initialQuestion: string;
  prepare: (question: string) => AiSendContextResult;
  request: (messages: AiRequestMessage[], signal: AbortSignal, onChunk: (text: string) => void) => Promise<string>;
  onClose: () => void;
  onMainline: (question: string) => void;
}

export function AiSideQuestionPanel({ initialQuestion, prepare, request, onClose, onMainline }: AiSideQuestionPanelProps) {
  const [question, setQuestion] = useState(initialQuestion);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    setBusy(false);
    return () => { active.current?.abort(); active.current = null; };
  }, []);

  let preview: AiSendContextResult | null = null;
  let previewError: string | null = null;
  try { if (question.trim()) preview = prepare(question.trim()); }
  catch (cause) { previewError = cause instanceof Error ? cause.message : '上下文构建失败'; }

  function stop() { active.current?.abort(); active.current = null; setBusy(false); }
  function close() { stop(); onClose(); }
  async function ask() {
    const text = question.trim();
    if (!text || busy) { if (!text) setError('请先填写旁问问题'); return; }
    let context: AiSendContextResult;
    try { context = prepare(text); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '上下文构建失败'); return; }
    const controller = new AbortController(); active.current = controller;
    setAnswer(''); setError(''); setBusy(true);
    let received = '';
    try {
      const result = await request(context.messages, controller.signal, delta => {
        if (controller.signal.aborted || active.current !== controller) return;
        received += delta; setAnswer(received);
      });
      if (!controller.signal.aborted && active.current === controller) {
        setAnswer(result || received || '模型未返回内容');
      }
    } catch (cause) {
      if (!controller.signal.aborted && active.current === controller)
        setError(cause instanceof Error ? cause.message : '旁问失败，请重试');
    } finally {
      if (active.current === controller) { active.current = null; setBusy(false); }
    }
  }

  return <Dialog open onOpenChange={next => { if (!next) close(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-side-panel" aria-label="旁问">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>旁问</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={close} aria-label="关闭旁问">关闭</ShadcnButton>}>
        <p className="ai-side-hint">临时提问会使用当前对话与已启用的上下文；答案不会写入主对话，关闭后不保存。</p>
        <label className="ai-side-label">旁问问题
          <ShadcnTextarea  aria-label="旁问问题" value={question} maxLength={2000} rows={3} onChange={event => {
            if (active.current) stop();
            setQuestion(event.target.value); setAnswer(''); setError('');
          }} />
        </label>
        <AiSendContextPreview context={preview} error={previewError} />
        <div className="ai-side-actions">
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" disabled={busy || !question.trim() || Boolean(previewError)} onClick={() => void ask()}>提问</ShadcnButton>
          {busy && <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={stop}>停止</ShadcnButton>}
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy || !question.trim()} onClick={() => onMainline(question.trim())}>转入主线</ShadcnButton>
        </div>
        {error && <p className="ai-workspace-error" role="alert">{error}</p>}
        <div className="ai-side-answer" aria-live="polite">{answer || (busy ? '正在生成…' : '答案只显示在这里，关闭后不会保存。')}</div>
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
