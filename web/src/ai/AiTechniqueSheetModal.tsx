import { Button as ShadcnButton } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import React from "react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "../components/ui/dialog";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import "./ai-technique-sheet-modal.css";

export interface AiTechniqueSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  ariaLabel?: string;
  /** 手机问策全屏页是独立浅色域，弹层跟着同一套令牌走。 */
  light?: boolean;
}

export const AiTechniqueSheetModal: React.FC<AiTechniqueSheetModalProps> = ({
  isOpen,
  onClose,
  children,
  title = "命盘与技法上下文",
  ariaLabel = "技法与排盘设置",
  light = false,
}) => {
  useBodyScrollLock(isOpen);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <DialogOverlay unstyled className="ai-mobile-sheet-backdrop-layer" />
        <div className="ai-mobile-sheet-backdrop">
          <DialogPopup className={`ai-mobile-sheet-card${light ? " wm-sheet" : ""}`} data-xy-motion="sheet" aria-label={ariaLabel}>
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
            aria-label="完成"
            onClick={onClose}
          >
            <Icon name="close" size={17} aria-hidden="true" />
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
