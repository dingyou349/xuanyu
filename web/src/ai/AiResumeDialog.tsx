import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Icon } from "@/design/icons";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { ChatSession } from '../aiModelService';
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from '../components/ui/dialog';

interface AiResumeDialogProps {
  open: boolean;
  sessions: ChatSession[];
  activeId: string | null;
  autoResume: boolean;
  notice: string;
  onAutoResumeChange: (enabled: boolean) => void;
  onClose: () => void;
  onSelect: (session: ChatSession) => void;
}

export function AiResumeDialog({ open, sessions, activeId, autoResume, notice, onAutoResumeChange, onClose, onSelect }: AiResumeDialogProps) {
  if (!open) return null;
  const recent = sessions.filter(item => item.id && !item.archived)
    .toSorted((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0)).slice(0, 5);
  return <Dialog open onOpenChange={next => { if (!next) onClose(); }}>
    <DialogPortal>
      <DialogOverlay unstyled className="ai-history-overlay" />
      <DialogPopup className="ai-resume-dialog" aria-label="继续对话">
        <OverlayShell headClassName="ai-resume-heading" bodyClassName="ai-dialog-body" title={<DialogTitle>继续对话</DialogTitle>} close={<ShadcnButton variant="ghost" size="sm" type="button" className="ai-resume-close" onClick={onClose} aria-label="关闭继续对话"><Icon name="close" size={17} /></ShadcnButton>}>
        <p>选择最近的对话继续。</p>
        <label className="ai-resume-preference">
          <Checkbox checked={autoResume} onCheckedChange={onAutoResumeChange} />
          <span>启动时继续上次选择</span>
        </label>
        <p>仅保存在当前浏览器；关闭时沿用原有默认会话。</p>
        {notice && <p className="ai-workspace-error" role="alert">{notice}</p>}
        {recent.length ? <ul className="ai-resume-list">{recent.map(item => <li key={item.id}>
          <ShadcnButton unstyled type="button" aria-current={activeId === item.id ? 'true' : undefined} onClick={() => onSelect(item)}>
            <span>{item.title || '未命名对话'}</span>
            <small>{Number.isFinite(item.updatedAt) ? new Date(item.updatedAt).toLocaleString('zh-CN') : ''}</small>
          </ShadcnButton>
        </li>)}</ul> : <p>还没有可继续的对话。</p>}
      </OverlayShell>
      </DialogPopup>
    </DialogPortal>
  </Dialog>;
}
