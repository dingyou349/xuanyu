import { X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";
import {
  Dialog,
  DialogOverlay,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "../../components/ui/dialog";
import { PdMobileSheet } from "./PdMobileSheet";

export interface PdResponsiveDialogProps {
  mobile: boolean;
  onClose: () => void;
  backdropClassName: string;
  panelClassName: string;
  panelRef: React.RefObject<HTMLDivElement | null>;
  id: string;
  title: string;
  closeLabel: string;
  closeButton?: React.ReactNode;
  label: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}

/** Desktop retains its anchored, non-modal panel; phones use a native swipeable bottom sheet. */
export function PdResponsiveDialog({
  mobile,
  onClose,
  backdropClassName,
  panelClassName,
  panelRef,
  id,
  title,
  closeLabel,
  closeButton,
  label,
  style,
  children,
}: PdResponsiveDialogProps) {
  const finalFocus = () =>
    document.querySelector<HTMLElement>(
      mobile
        ? ".mobile-filter-open-btn"
        : id === "pd-column-menu"
          ? ".pd-column-trigger"
          : ".pd-extension-trigger",
    );
  if (mobile) {
    return (
      <PdMobileSheet
        open
        onClose={onClose}
        title={title}
        ariaLabel={label}
        closeLabel={closeLabel}
        closeButton={closeButton}
        id={id}
        panelRef={panelRef}
        className={panelClassName}
        finalFocus={finalFocus}
      >
        {children}
      </PdMobileSheet>
    );
  }
  return (
    <Dialog
      open
      modal={false}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPortal>
        <div className={backdropClassName}>
          {!style && (
            <DialogOverlay className="direction-pd-dialog-overlay bg-transparent dark:bg-transparent" />
          )}
          <DialogPopup
            ref={panelRef}
            id={id}
            className={panelClassName}
            style={style}
            aria-label={label}
            finalFocus={finalFocus}
          >
            <div className="modal-header">
              <DialogTitle render={<h4 />}>{title}</DialogTitle>
              {closeButton ?? (
                <ShadcnButton
                  variant="ghost"
                  size="icon-sm"
                  type="button"
                  className="close-btn"
                  aria-label={closeLabel}
                  onClick={onClose}
                >
                  <X size={16} aria-hidden="true" />
                </ShadcnButton>
              )}
            </div>
            {children}
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
