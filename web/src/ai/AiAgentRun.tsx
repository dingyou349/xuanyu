import { useEffect, useId, useRef } from 'react';
import { ChevronDown, ListTree } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { isPageControlApprovalPreview, PageControlApprovalCard } from './v317/PageControlApprovalCard';
import './ai-agent-run.css';

export interface AiAgentStep {
  id: string;
  label: string;
  state: 'preparing' | 'ready' | 'sent' | 'approval' | 'approved' | 'denied' | 'error';
  preview?: string;
  external?: boolean;
  localWrite?: boolean;
  detail?: string;
}

export interface AiAgentActivity {
  steps: AiAgentStep[];
  phase: 'connecting' | 'working' | 'approval' | 'answering' | 'complete' | 'stopped' | 'error';
  steeringPending?: boolean;
  progress?: { summary: string; items: Array<{ text: string; status: "todo" | "doing" | "done" }> };
}

interface AiAgentRunProps {
  activity: AiAgentActivity;
  onDecision?: (id: string, approved: boolean) => void;
}

const phases: Record<AiAgentActivity['phase'], string> = {
  connecting: '连接中',
  working: '处理中',
  approval: '待确认',
  answering: '生成中',
  complete: '已完成',
  stopped: '已停止',
  error: '失败',
};

const states: Record<AiAgentStep['state'], string> = {
  preparing: '准备中',
  ready: '待发送',
  sent: '已完成',
  approval: '待确认',
  approved: '已允许',
  denied: '已拒绝',
  error: '失败',
};

function AiAgentRunStep({ step, onDecision }: { step: AiAgentStep; onDecision: AiAgentRunProps['onDecision'] }) {
  const headingRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const awaitingDecision = step.state === 'approval' && Boolean(onDecision);
  const previewLabel = step.localWrite
    ? '将保存到本机的内容'
    : step.external
      ? '将发送给外部服务的内容'
      : '将发送给模型的内容';

  useEffect(() => {
    if (awaitingDecision || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body) headingRef.current?.focus({ preventScroll: true });
  }, [awaitingDecision]);

  function decide(approved: boolean, button: EventTarget) {
    restoreFocus.current = button === document.activeElement;
    onDecision?.(step.id, approved);
  }

  return (
    <li className="ai-agent-run__step" data-state={step.state}>
      <span className="ai-agent-run__rail" aria-hidden="true" />
      <div className="ai-agent-run__step-body">
        <div ref={headingRef} tabIndex={-1} className="ai-agent-run__step-heading">
          <strong>{step.label}</strong>
          <span className="ai-agent-run__step-status" aria-live="polite">{states[step.state]}</span>
        </div>
        {step.detail && <p className="ai-agent-run__step-detail">{step.detail}</p>}
        {awaitingDecision ? (
          step.localWrite && isPageControlApprovalPreview(step.preview) ? (
            <PageControlApprovalCard
              label={step.label}
              preview={step.preview ?? ''}
              onApprove={(btn) => decide(true, btn)}
              onDeny={(btn) => decide(false, btn)}
            />
          ) : (
            <>
              {step.preview !== undefined && (
                <div className="ai-agent-run__outbound">
                  <p>{previewLabel}</p>
                  <pre className="ai-agent-run__preview" role="region" aria-label={previewLabel} tabIndex={0}>{step.preview}</pre>
                </div>
              )}
              <div className="ai-agent-run__actions" role="group" aria-label={`确认${step.label}`}>
                <Button type="button" size="sm" variant="outline" onClick={event => decide(false, event.currentTarget)}>拒绝</Button>
                <Button type="button" size="sm" onClick={event => decide(true, event.currentTarget)}>{step.localWrite ? '允许写入' : '允许发送'}</Button>
              </div>
            </>
          )
        ) : step.preview !== undefined && step.state !== 'preparing' && (
          <Collapsible>
            <CollapsibleTrigger render={<Button type="button" size="sm" variant="ghost" className="ai-agent-run__disclosure" />}>
              <ChevronDown aria-hidden="true" /> 查看内容
            </CollapsibleTrigger>
            <CollapsibleContent className="ai-agent-run__history">
              <pre className="ai-agent-run__preview" role="region" aria-label="内容预览" tabIndex={0}>{step.preview}</pre>
            </CollapsibleContent>
          </Collapsible>
        )}
      </div>
    </li>
  );
}

export function AiAgentRun({ activity, onDecision }: AiAgentRunProps) {
  const titleId = useId();
  const { phase, steps } = activity;
  const awaitingDecision = phase === 'approval';

  return (
    <section className="ai-agent-run" aria-labelledby={titleId} data-phase={phase}>
      <header className="ai-agent-run__header">
        <h3 id={titleId}><ListTree size={15} aria-hidden="true" /> 步骤</h3>
        <p className="ai-agent-run__status" role="status">{phases[phase]}</p>
      </header>
      {activity.progress && (
        <div aria-label="本轮进度">
          <p className="ai-agent-run__status" role="status">{activity.progress.summary}</p>
          <ol className="ai-agent-run__timeline" aria-label="进度清单">
            {activity.progress.items.map((item, index) => (
              <li key={index}>{item.status === "done" ? "已完成" : item.status === "doing" ? "进行中" : "待处理"} · {item.text}</li>
            ))}
          </ol>
        </div>
      )}
      {steps.length > 0 && (
        <ol className="ai-agent-run__timeline" role="list" aria-label="工具步骤">
          {steps.map(step => <AiAgentRunStep key={step.id} step={step} onDecision={awaitingDecision ? onDecision : undefined} />)}
        </ol>
      )}
    </section>
  );
}
