import { OverlayShell } from "@/components/shared/OverlayShell";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';
import type { PlanToolData, ReadOnlyPlan } from './actionPlan';

export function AiPlanDialog({ goal, plan, data, model, stale, onApprove, onClose }: {
  goal: string; plan: ReadOnlyPlan; data: PlanToolData[]; model: string; stale: boolean;
  onApprove: () => void; onClose: () => void;
}) {
  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-side-panel ai-plan-panel" aria-label="审核只读计划">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>审核只读计划</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={onClose} aria-label="关闭计划">关闭</ShadcnButton>}>
        <p className="ai-side-hint">目标：{goal}</p>
        <p>{plan.summary}</p>
        <ol>{plan.steps.map((step, index) => <li key={index}>{step.purpose} <small>{step.tool ? `（只读：${step.tool}）` : '（无工具）'}</small></li>)}</ol>
        {plan.questions.length > 0 && <div><strong>待确认的问题</strong><ul>{plan.questions.map((question, index) => <li key={index}>{question}</li>)}</ul></div>}
        {plan.risks.length > 0 && <div><strong>注意事项</strong><ul>{plan.risks.map((risk, index) => <li key={index}>{risk}</li>)}</ul></div>}
        <h3>批准后将发送的数据</h3>
        <p className="ai-side-hint">下列数据、目标和计划将发送给 {model || '当前模型'}。本次不发送对话历史；接口自定义请求参数仍生效。当前只支持读取，不会修改档案或设置。</p>
        {data.length ? data.map(item => <details key={item.tool} className="ai-plan-data">
          <summary>{item.label} · {item.content.length} 字</summary>
          <pre>{item.content}</pre>
        </details>) : <p className="ai-side-hint">计划不读取本机数据，只发送目标和计划。</p>}
        {stale && <p className="ai-workspace-error" role="alert">命盘、资料、模型或会话已变化，请关闭并重新生成计划。</p>}
        <div className="ai-side-actions">
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" disabled={stale} onClick={onApprove}>批准并执行</ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={onClose}>取消</ShadcnButton>
        </div>
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
