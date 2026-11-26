import { Button as ShadcnButton } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import React from "react";
import { CelebrityDirectory, type CelebrityProfile } from "../../renderers/CelebrityDirectory";

export interface CelebrityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (celeb: CelebrityProfile) => void;
}

export function CelebrityModal({ isOpen, onClose, onSelect }: CelebrityModalProps) {
  return <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogPortal>
    <div className="xy-overlay xy-overlay-dialog celebrity-drawer-overlay">
      <DialogOverlay unstyled className="xy-overlay-backdrop" />
      <DialogPopup render={<section />} className="xy-dialog celebrity-drawer-wrap celebrity-drawer-modal" aria-label="先贤案例档案库" aria-labelledby={undefined}>
        <div className="celebrity-drawer-header xy-overlay-head">
          <DialogTitle unstyled render={<h4 />}>✦ 先贤名人示例命例 · 1-Tap 极速直测</DialogTitle>
          <ShadcnButton unstyled
            type="button"
            className="quiet close-btn"
            onClick={onClose}
            aria-label="关闭先贤案例库"
          >
            ✕
          </ShadcnButton>
        </div>
        <div className="xy-overlay-body"><CelebrityDirectory onSelect={onSelect} /></div>
      </DialogPopup>
    </div>
    </DialogPortal>
  </Dialog>;
}
