import type { ComponentProps, ReactNode } from "react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "./ui/dialog";
import { useBodyScrollLock } from "./xq-ui/useBodyScrollLock";

interface TechniqueGlassDialogProps {
  open?: boolean;
  label: string;
  className: string;
  backdropClassName: string;
  onClose: () => void;
  children: ReactNode;
  container?: HTMLElement | null;
  popupRef?: ComponentProps<typeof DialogPopup>["ref"];
  finalFocus?: ComponentProps<typeof DialogPopup>["finalFocus"];
  onOpenChangeComplete?: (open: boolean) => void;
}

export function TechniqueGlassDialog({ open = true, label, className, backdropClassName, onClose, children, container, popupRef, finalFocus, onOpenChangeComplete }: TechniqueGlassDialogProps) {
  useBodyScrollLock(open);
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }} onOpenChangeComplete={onOpenChangeComplete}>
      <DialogPortal container={container}>
        <div className={`${backdropClassName} technique-glass-backdrop`}>
          <DialogOverlay unstyled contained className="technique-glass-backdrop-layer" data-testid="technique-glass-backdrop" />
          <DialogPopup ref={popupRef} finalFocus={finalFocus} className={`${className} technique-glass-dialog`} data-solid-glass="pane" data-glassy-float aria-label={label}>
            <div className="technique-glass-dialog-scroll">{children}</div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
