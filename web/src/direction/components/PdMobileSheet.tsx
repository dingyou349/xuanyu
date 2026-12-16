import type { ReactNode, RefObject } from "react";
import { X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { usePhoneOverlayViewport } from "@/hooks/usePhoneOverlayViewport";
import { cn } from "@/design/cn";

export interface PdMobileSheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  ariaLabel: string;
  closeLabel: string;
  id?: string;
  panelRef?: RefObject<HTMLDivElement | null>;
  className?: string;
  headerClassName?: string;
  closeDisabled?: boolean;
  closeButton?: ReactNode;
  disableDismiss?: boolean;
  finalFocus?: () => HTMLElement | null;
  children: ReactNode;
}

/** Native iOS swipeable bottom sheet for direction parameters, radix editor, and PD overlays. */
export function PdMobileSheet({
  open,
  onClose,
  title,
  ariaLabel,
  closeLabel,
  id,
  panelRef,
  className,
  headerClassName = "modal-header",
  closeDisabled = false,
  closeButton,
  disableDismiss = false,
  finalFocus,
  children,
}: PdMobileSheetProps) {
  useBodyScrollLock(open);
  const viewportStyle = usePhoneOverlayViewport(open);

  return (
    <Drawer
      open={open}
      modal
      swipeDirection="down"
      showSwipeHandle
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !disableDismiss) onClose();
      }}
    >
      <DrawerContent
        ref={panelRef}
        id={id}
        aria-label={ariaLabel}
        aria-modal="true"
        overlayClassName="xy-overlay-backdrop mobile-pd-dialog-overlay"
        className={cn("direction-mobile-sheet-dialog", className)}
        style={viewportStyle}
        finalFocus={finalFocus}
      >
        <div className={cn("direction-mobile-sheet-head", headerClassName)}>
          <DrawerTitle render={<h4 />}>{title}</DrawerTitle>
          {closeButton ?? (
            <ShadcnButton
              variant="ghost"
              size="icon-sm"
              type="button"
              className="close-btn drawer-close direction-mobile-sheet-close"
              aria-label={closeLabel}
              disabled={closeDisabled}
              onClick={onClose}
            >
              <X size={16} aria-hidden="true" />
            </ShadcnButton>
          )}
        </div>
        {children}
      </DrawerContent>
    </Drawer>
  );
}
