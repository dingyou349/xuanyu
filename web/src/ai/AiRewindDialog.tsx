import { OverlayShell } from "@/components/shared/OverlayShell";
import { Button as ShadcnButton } from "@/components/ui/button";
import type { ChatMessage } from '../aiModelService';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';

interface AiRewindDialogProps {
  removed: ChatMessage[];
  clearCompact: boolean;
  error: string;
  onCancel: () => void;
  onBranch: () => void;
  onConfirm: () => void;
}

export function AiRewindDialog({ removed, clearCompact, error, onCancel, onBranch, onConfirm }: AiRewindDialogProps) {
  return <Dialog open onOpenChange={next => { if (!next) onCancel(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-resume-dialog ai-rewind-dialog" aria-label="回退到这一轮">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>回退到这一轮</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={onCancel} aria-label="关闭回退确认">关闭</ShadcnButton>}>
        <p>将从所选提问起移除 {removed.length} 条消息。完整原对话会另存为“回退前备份”。</p>
        <ul className="ai-rewind-list">{removed.map(item => <li key={item.id}>
          <span>{item.role === 'user' ? '提问' : item.role === 'assistant' ? '回答' : '系统'}</span>
          <span>{item.content.trim().slice(0, 120) || '（无正文）'}</span>
        </li>)}</ul>
        {clearCompact && <p>压缩范围包含被移除的消息，摘要也会取消。</p>}
        <p>此操作只回退对话消息，不会撤销已执行的操作或恢复设置。</p>
        {error && <p className="ai-workspace-error" role="alert">{error}</p>}
        <div className="ai-rewind-actions">
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={onCancel}>取消</ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" onClick={onBranch}>改为分支</ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" onClick={onConfirm}>确认回退</ShadcnButton>
        </div>
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
