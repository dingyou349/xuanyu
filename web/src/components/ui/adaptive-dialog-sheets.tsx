import type { ComponentProps, ReactNode } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Icon } from "@/design/icons"
import { cn } from "@/design/cn"
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock"
import { useDesktopLayout } from "@/hooks/useDesktopLayout"
import { useOpeningPresentation } from "@/hooks/useOpeningPresentation"
import { OVERLAY_PANEL } from "@/components/shared/surfaces"
import type { SharedBaseProps } from "@/components/shared/types"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "./dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerOverlay,
  DrawerPopup,
  DrawerPortal,
  DrawerSwipeHandle,
  DrawerTitle,
  DrawerViewport,
} from "./drawer"
import { OverlayShell } from "./overlay-chrome"

export type OverlayFinalFocus = () => HTMLElement | SVGElement | false | null

export function normalizeOverlayFinalFocus(finalFocus?: OverlayFinalFocus) {
  if (!finalFocus) return undefined
  return () => {
    const target = finalFocus()
    if (target instanceof SVGElement) {
      queueMicrotask(() => {
        if (target.isConnected) target.focus({ preventScroll: true })
      })
      return false
    }
    return target
  }
}

export interface BottomSheetProps extends SharedBaseProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  hideHeader?: boolean
  initialFocus?: ComponentProps<typeof DrawerPopup>["initialFocus"]
}

export function BottomSheet({
  open,
  title,
  onClose,
  children,
  footer,
  hideHeader = false,
  initialFocus,
  className = "",
  style,
}: BottomSheetProps) {
  useBodyScrollLock(open)
  return (
    <Drawer open={open} swipeDirection="down" disablePointerDismissal onOpenChange={(val) => !val && onClose()}>
      <DrawerPortal>
        <DrawerOverlay
          unstyled
          className="xy-overlay-backdrop"
          data-xy-phone-sheet=""
          data-base-ui-swipe-ignore=""
          data-testid="xy-sheet-backdrop"
          onClick={onClose}
        />
        <DrawerViewport className={cn("xy-overlay xy-overlay-sheet", className)} style={style}>
          <DrawerPopup
            className="xy-sheet"
            data-xy-motion="swipe-sheet"
            aria-label={title}
            aria-modal="true"
            initialFocus={initialFocus}
          >
            <DrawerSwipeHandle className="h-5 w-full touch-none items-center justify-center after:h-1 after:w-9 after:bg-xy-hairline-strong md:hidden" />
            {hideHeader ? <DrawerTitle className="sr-only">{title}</DrawerTitle> : null}
            <OverlayShell
              ignoreDrawerSwipe="body-scroll-handoff"
              hideHeader={hideHeader}
              title={<DrawerTitle render={<h2 />}>{title}</DrawerTitle>}
              close={
                <DrawerClose
                  render={
                    <Button variant="ghost" size="icon" className="min-h-(--xy-touch) min-w-(--xy-touch) rounded-full" aria-label="关闭" title="关闭" type="button">
                      <Icon name="close" size={20} />
                    </Button>
                  }
                />
              }
              footer={footer}
            >
              {children}
            </OverlayShell>
          </DrawerPopup>
        </DrawerViewport>
      </DrawerPortal>
    </Drawer>
  )
}

export interface SlideDrawerProps extends SharedBaseProps {
  open?: boolean
  visible?: boolean
  title?: ReactNode
  subtitle?: ReactNode
  subHeader?: ReactNode
  headerAction?: ReactNode
  closeLabel?: string
  "aria-label"?: string
  placement?: "left" | "right" | "top" | "bottom"
  width?: number | string
  onClose?: () => void
  closable?: boolean
  footer?: ReactNode
  overlayClassName?: string
  initialFocus?: ComponentProps<typeof DialogPopup>["initialFocus"]
  finalFocus?: OverlayFinalFocus
}

const DRAWER_CLOSE_CLASS = "xy-ios-close-orb ml-auto size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"

export function SlideDrawer({
  open,
  visible,
  title,
  subtitle,
  subHeader,
  headerAction,
  closeLabel = "关闭抽屉",
  "aria-label": ariaLabel,
  placement = "right",
  width = 380,
  onClose,
  closable = true,
  footer,
  overlayClassName,
  initialFocus,
  finalFocus,
  children,
  className = "",
}: SlideDrawerProps) {
  const desktop = useDesktopLayout()
  const isOpen = open !== undefined ? open : visible !== undefined ? visible : false
  const isDesktop = useOpeningPresentation(isOpen, desktop)
  const effectiveAriaLabel = ariaLabel || (typeof title === "string" ? title : !title ? "抽屉" : undefined)
  const hiddenTitle = ariaLabel || (!title ? effectiveAriaLabel : undefined)
  const normalizedFinalFocus = normalizeOverlayFinalFocus(finalFocus)

  useBodyScrollLock(isOpen)

  const closeButtonElement = (
    <Button type="button" variant="ghost" size="icon" aria-label={closeLabel} title={closeLabel} className={DRAWER_CLOSE_CLASS}>
      <X className="size-4" aria-hidden="true" />
    </Button>
  )
  const mobileCloseNode = headerAction || closable ? (
    <div className="flex shrink-0 items-center gap-2">
      {headerAction}
      {closable ? <DrawerClose render={closeButtonElement} /> : null}
    </div>
  ) : null
  const desktopCloseNode = headerAction || closable ? (
    <div className="flex shrink-0 items-center gap-2">
      {headerAction}
      {closable ? <DialogClose render={closeButtonElement} /> : null}
    </div>
  ) : null

  if (!isDesktop) {
    return (
      <Drawer open={isOpen} onOpenChange={(val) => !val && onClose?.()} showSwipeHandle>
        <DrawerContent
          aria-label={effectiveAriaLabel}
          initialFocus={initialFocus}
          finalFocus={normalizedFinalFocus}
          overlayClassName={cn("bg-black/60", overlayClassName)}
          className={cn(
            "xy-slide-drawer-popup data-[swipe-axis=y]:[--drawer-content-max-height:85dvh] rounded-t-[34px]",
            OVERLAY_PANEL,
            className,
          )}
        >
          {hiddenTitle ? <DrawerTitle className="sr-only">{hiddenTitle}</DrawerTitle> : null}
          <OverlayShell
            variant="plain"
            title={title ? (hiddenTitle ? <h2 className="text-sm font-semibold text-xy-text">{title}</h2> : <DrawerTitle className="text-sm font-semibold text-xy-text">{title}</DrawerTitle>) : null}
            subtitle={subtitle}
            subHeader={subHeader}
            close={mobileCloseNode}
            footer={footer}
          >
            {children}
          </OverlayShell>
        </DrawerContent>
      </Drawer>
    )
  }

  return (
    <Dialog open={isOpen} onOpenChange={(val) => !val && onClose?.()}>
      <DialogPortal>
        <DialogOverlay className={cn("bg-black/50", overlayClassName)} />
        <DialogPopup
          data-solid-glass="pane"
          initialFocus={initialFocus}
          finalFocus={normalizedFinalFocus}
          data-xy-motion={placement === "left" ? "side-left" : placement === "right" ? "side-right" : undefined}
          aria-label={effectiveAriaLabel}
          style={{ width: typeof width === "number" ? `${width}px` : width }}
          className={cn(
            "xy-ios27-floating-drawer fixed inset-y-3 z-[var(--xy-z-modal)] flex max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[24px] shadow-2xl overscroll-contain outline-none",
            OVERLAY_PANEL,
            placement === "right" && "right-3",
            placement === "left" && "left-3",
            className,
          )}
        >
          {hiddenTitle ? <DialogTitle className="sr-only">{hiddenTitle}</DialogTitle> : null}
          <OverlayShell
            variant="plain"
            headClassName="py-4"
            title={title ? (hiddenTitle ? <h2 className="text-sm font-semibold text-xy-text">{title}</h2> : <DialogTitle className="text-sm font-semibold text-xy-text">{title}</DialogTitle>) : null}
            subtitle={subtitle}
            subHeader={subHeader}
            close={desktopCloseNode}
            footer={footer}
          >
            {children}
          </OverlayShell>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  )
}

export interface OverlayDialogProps {
  open?: boolean
  label: string
  className: string
  backdropClassName: string
  onClose: () => void
  children: ReactNode
  container?: HTMLElement | null
  popupRef?: ComponentProps<typeof DialogPopup>["ref"]
  finalFocus?: ComponentProps<typeof DialogPopup>["finalFocus"]
  onOpenChangeComplete?: (open: boolean) => void
}

export function OverlayDialog({
  open = true,
  label,
  className,
  backdropClassName,
  onClose,
  children,
  container,
  popupRef,
  finalFocus,
  onOpenChangeComplete,
}: OverlayDialogProps) {
  useBodyScrollLock(open)
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }} onOpenChangeComplete={onOpenChangeComplete}>
      <DialogPortal container={container}>
        <DialogOverlay unstyled className="xy-overlay-backdrop technique-glass-backdrop-layer" data-testid="technique-glass-backdrop" />
        <div className={`${backdropClassName} technique-glass-backdrop`}>
          <DialogPopup ref={popupRef} finalFocus={finalFocus} className={`${className} technique-glass-dialog`} data-solid-glass="pane" aria-label={label}>
            <div className="technique-glass-dialog-scroll">{children}</div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  )
}

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "确认",
  cancelLabel = "取消",
  destructive = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onCancel() }}>
      <DialogContent showCloseButton={!busy} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button type="button" variant={destructive ? "destructive" : "default"} disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
