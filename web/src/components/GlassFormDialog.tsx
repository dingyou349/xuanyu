import { createContext, useContext, type ReactNode, type Ref } from "react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "./ui/dialog";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";

export interface GlassFormDialogHostValue {
  open: boolean;
  onOpenChangeComplete?: (open: boolean) => void;
}

/**
 * Optional host context allowing wrappers like `AppModals` to keep form dialogs mounted
 * during Base UI `[data-ending-style]` exit transitions before unmounting form state.
 */
export const GlassFormDialogHostContext = createContext<GlassFormDialogHostValue | null>(null);

interface GlassFormDialogProps {
  open?: boolean;
  titleId: string;
  className: string;
  overlayClassName?: string;
  overlayRef?: Ref<HTMLDivElement>;
  onClose: () => void;
  onOpenChangeComplete?: (open: boolean) => void;
  /** Lock outside-click dismissal explicitly (e.g. dirty-form confirmation). Defaults to `false`. */
  disablePointerDismissal?: boolean;
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

/** Shared shell for account and archive forms, with light-dismiss and a separately scrolling body. */
export function GlassFormDialog({
  open,
  titleId,
  className,
  overlayClassName = "",
  overlayRef,
  onClose,
  onOpenChangeComplete,
  disablePointerDismissal = false,
  header,
  children,
  footer,
}: GlassFormDialogProps) {
  const host = useContext(GlassFormDialogHostContext);
  const effectiveOpen = open ?? host?.open ?? true;

  useBodyScrollLock(effectiveOpen);

  return (
    <Dialog
      open={effectiveOpen}
      disablePointerDismissal
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      onOpenChangeComplete={(nextOpen) => {
        onOpenChangeComplete?.(nextOpen);
        host?.onOpenChangeComplete?.(nextOpen);
      }}
    >
      <DialogPortal>
        <DialogOverlay
          unstyled
          className="xy-overlay-backdrop glass-form-backdrop"
          onClick={() => {
            if (!disablePointerDismissal) onClose();
          }}
        />
        <div ref={overlayRef} className={`modal-backdrop glass-form-overlay ${overlayClassName}`}>
          <DialogPopup className={`card glass-form-dialog ${className}`} aria-labelledby={titleId}>
            {header}
            <div className="glass-form-scroll">{children}</div>
            {footer}
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
