import { ArrowUpRight } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog-sheets";
import { Button as ShadcnButton } from "@/components/ui/button";
import { OverlayShell } from "@/components/ui/overlay-chrome";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Icon } from "@/design/icons";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../components/ui/dialog";
import { navigateAppPath } from "../routes/router";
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
  const isPhone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });

  if (!open) return null;

  const openFullMemberCenter = () => {
    onClose();
    navigateAppPath("/member");
  };

  const panel = (
    <AiSubscriptionPlansPanel
      compact
      session={session}
      onLogin={() => {
        onClose();
        onLogin?.();
      }}
      onSubscriptionChanged={onSubscriptionChanged}
    />
  );

  if (isPhone) {
    return (
      <BottomSheet open={open} title="玄语云端 AI 订阅与额度" onClose={onClose}>
        <div className="flex max-h-[82dvh] flex-col gap-3 overflow-y-auto px-3 pb-5">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-xy-hairline bg-xy-surface-sunken px-3 py-2 text-xs text-xy-text-secondary">
            <span>需要加油包、订单记录或用量明细？</span>
            <ShadcnButton type="button" variant="ghost" size="xs" onClick={openFullMemberCenter}>
              <span>完整会员中心</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </ShadcnButton>
          </div>
          {panel}
        </div>
      </BottomSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPortal>
        <DialogOverlay className="ai-history-overlay" />
        <DialogPopup
          className="ai-resume-dialog xy-ai-sub-dialog rounded-[28px]"
          aria-label="玄语云端 AI 订阅套餐"
        >
          <OverlayShell
            headClassName="ai-resume-heading"
            bodyClassName="ai-dialog-body"
            title={<DialogTitle>玄语云端 AI 订阅与额度</DialogTitle>}
            close={
              <div className="flex items-center gap-1.5">
                <ShadcnButton type="button" variant="ghost" size="xs" onClick={openFullMemberCenter}>
                  <span>完整会员中心</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </ShadcnButton>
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
              </div>
            }
          >
            {panel}
          </OverlayShell>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
