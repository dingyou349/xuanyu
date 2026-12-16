import { OverlayShell } from "@/components/ui/overlay-chrome";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../components/ui/dialog";
import type { Session } from "../types";
import { AiSubscriptionPlansPanel } from "./AiSubscriptionPlansPanel";

export interface AiSubscriptionDialogProps {
  open: boolean;
  session?: Session | null;
  onClose: () => void;
  onLogin?: () => void;
  onSubscriptionChanged?: () => void;
}

export function AiSubscriptionDialog({
  open,
  session,
  onClose,
  onLogin,
  onSubscriptionChanged,
}: AiSubscriptionDialogProps) {
  if (!open) return null;
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPortal>
        <DialogOverlay className="ai-history-overlay" />
        <DialogPopup className="ai-resume-dialog xy-ai-sub-dialog" aria-label="玄语云端 AI 订阅套餐">
          <OverlayShell
            headClassName="ai-resume-heading"
            bodyClassName="ai-dialog-body"
            title={<DialogTitle>玄语云端 AI 订阅与额度</DialogTitle>}
            close={
              <ShadcnButton
                variant="ghost"
                size="sm"
                type="button"
                className="ai-resume-close"
                onClick={onClose}
                aria-label="关闭订阅弹窗"
              >
                <Icon name="close" size={17} />
              </ShadcnButton>
            }
          >
            <AiSubscriptionPlansPanel
              compact
              session={session}
              onLogin={() => {
                onClose();
                onLogin?.();
              }}
              onSubscriptionChanged={onSubscriptionChanged}
            />
          </OverlayShell>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
