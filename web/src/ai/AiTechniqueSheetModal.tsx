import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "../components/ui/dialog";
import { useBodyScrollLock } from "../components/xq-ui/useBodyScrollLock";

export interface AiTechniqueSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  ariaLabel?: string;
}

export const AiTechniqueSheetModal: React.FC<AiTechniqueSheetModalProps> = ({
  isOpen,
  onClose,
  children,
  title = "命盘与技法上下文",
  ariaLabel = "技法与排盘设置",
}) => {
  useBodyScrollLock(isOpen);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <div className="ai-mobile-sheet-backdrop">
          <DialogOverlay unstyled contained className="ai-mobile-sheet-backdrop-layer" />
          <DialogPopup className="ai-mobile-sheet-card" data-xy-motion="sheet" aria-label={ariaLabel}>
        {/* iOS 抓手条 */}
        <div className="ai-sheet-grabber-bar">
          <div className="ai-sheet-grabber-indicator" />
        </div>

        {/* 头部导航条 */}
        <div className="ai-sheet-header-strip">
          <h4 className="ai-sheet-title">{title}</h4>
          <ShadcnButton unstyled
            type="button"
            className="ai-sheet-done-btn"
            onClick={onClose}
          >
            完成
          </ShadcnButton>
        </div>

        {/* 抽屉滚动内容 */}
        <div className="ai-sheet-scroll-body">{children}</div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
};
