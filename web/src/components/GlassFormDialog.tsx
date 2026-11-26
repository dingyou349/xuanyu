import type { ReactNode } from "react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "./ui/dialog";
import { useBodyScrollLock } from "./xq-ui/useBodyScrollLock";

interface GlassFormDialogProps {
  titleId: string;
  className: string;
  overlayClassName?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared shell for account and archive forms, with a separately scrolling body. */
export function GlassFormDialog({ titleId, className, overlayClassName = "", onClose, children, footer }: GlassFormDialogProps) {
  useBodyScrollLock(true);
  return (
    <Dialog open disablePointerDismissal onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPortal>
        <div className={`modal-backdrop glass-form-overlay ${overlayClassName}`}>
          <DialogOverlay unstyled contained className="glass-form-backdrop" />
          <DialogPopup className={`card glass-form-dialog ${className}`} data-glassy-float aria-labelledby={titleId}>
            <div className="glass-form-scroll">{children}</div>
            {footer}
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
