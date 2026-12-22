import { useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Icon } from "@/design/icons"
import { cn } from "@/design/cn"
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock"
import { useDesktopLayout } from "@/hooks/useDesktopLayout"
import { useOpeningPresentation } from "@/hooks/useOpeningPresentation"
import { usePhoneOverlayViewport } from "@/hooks/usePhoneOverlayViewport"
import type { SharedBaseProps } from "@/components/shared/types"
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "./dialog"
import {
  Drawer,
  DrawerClose,
  DrawerOverlay,
  DrawerPopup,
  DrawerPortal,
  DrawerSwipeHandle,
  DrawerTitle,
  DrawerViewport,
  type DrawerSnapPoint,
} from "./drawer"
import { OverlayShell } from "./overlay-chrome"
import {
  BottomSheet,
  ConfirmDialog,
  OverlayDialog,
  SlideDrawer,
  normalizeOverlayFinalFocus,
  type BottomSheetProps,
  type ConfirmDialogProps,
  type OverlayDialogProps,
  type OverlayFinalFocus,
  type SlideDrawerProps,
} from "./adaptive-dialog-sheets"

export interface AppModalProps extends SharedBaseProps {
  id?: string
  open?: boolean
  visible?: boolean
  title?: ReactNode
  subtitle?: ReactNode
  subHeader?: ReactNode
  footer?: ReactNode
  width?: number | string
  onClose?: () => void
  onCancel?: () => void
  onOk?: () => void
  okText?: string
  cancelText?: string
  confirmLoading?: boolean
  closable?: boolean
  keepMounted?: boolean
  animateExit?: boolean
  finalFocus?: OverlayFinalFocus
  headerAction?: ReactNode
  phoneSheet?: boolean
  /** 脏表单防误关：为 true 时阻止点击遮罩/ESC 直接关闭，交由 onGuardedDismiss 处理或静默拦住。 */
  guardUnsaved?: boolean
  onGuardedDismiss?: () => void
  snapPoints?: DrawerSnapPoint[]
  snapPoint?: DrawerSnapPoint | null
  defaultSnapPoint?: DrawerSnapPoint | null
  onSnapPointChange?: (snapPoint: DrawerSnapPoint | null, eventDetails?: { cancel?: () => void }) => void
  snapToSequentialPoints?: boolean
  modal?: boolean | "trap-focus"
  popupClassName?: string
  ignoreDrawerSwipe?: boolean | "body-scroll-handoff"
}

const dialogParts = {
  Root: Dialog,
  Portal: DialogPortal,
  Viewport: "div",
  Backdrop: DialogOverlay,
  Popup: DialogPopup,
  Close: DialogClose,
  Title: DialogTitle,
} as const

const sheetParts = {
  Root: Drawer,
  Portal: DrawerPortal,
  Viewport: DrawerViewport,
  Backdrop: DrawerOverlay,
  Popup: DrawerPopup,
  Close: DrawerClose,
  Title: DrawerTitle,
} as const

/** Unified Apple Pro Studio modal & phone bottom-sheet overlay built on Base UI Dialog & Drawer. */
export function AppModal({
  id,
  open,
  visible,
  title,
  subtitle,
  subHeader,
  footer,
  width = 520,
  onClose,
  onCancel,
  onOk,
  okText = "确定",
  cancelText = "取消",
  confirmLoading = false,
  closable = true,
  keepMounted = false,
  animateExit = true,
  finalFocus,
  headerAction,
  phoneSheet = false,
  guardUnsaved = false,
  onGuardedDismiss,
  snapPoints,
  snapPoint,
  defaultSnapPoint,
  onSnapPointChange,
  snapToSequentialPoints,
  modal,
  popupClassName = "",
  ignoreDrawerSwipe,
  children,
  className = "",
}: AppModalProps) {
  const isOpen = open !== undefined ? open : visible !== undefined ? visible : false
  const rawClose = onClose || onCancel
  const requestClose = (viaGuardableGesture = false) => {
    if (viaGuardableGesture && guardUnsaved) {
      onGuardedDismiss?.()
      return
    }
    rawClose?.()
  }
  const hasSnapPoints = phoneSheet && Boolean(snapPoints && snapPoints.length > 0)
  const effectiveModal = phoneSheet ? (modal ?? true) : true
  const showScrim = effectiveModal !== false
  const { Root, Portal, Viewport, Backdrop, Popup, Close, Title } = phoneSheet ? sheetParts : dialogParts
  const viewportStyle = usePhoneOverlayViewport(phoneSheet && isOpen)
  const [retained, setRetained] = useState(isOpen && animateExit)
  const isOpenRef = useRef(isOpen)
  isOpenRef.current = isOpen
  useLayoutEffect(() => {
    if (isOpen && animateExit) setRetained(true)
    else if (!animateExit) setRetained(false)
  }, [isOpen, animateExit])
  useBodyScrollLock(isOpen && showScrim)

  const footerNode =
    footer !== undefined ? (
      footer
    ) : onOk ? (
      <>
        <Button variant="outline" size="default" onClick={() => requestClose(false)} type="button">
          {cancelText}
        </Button>
        <Button variant="default" size="default" loading={confirmLoading} onClick={onOk} type="button">
          {okText}
        </Button>
      </>
    ) : null

  const closeButton = closable ? (
    <Close
      render={
        <Button variant="ghost" size="icon-xs" className="xy-sheet-close-btn xy-ios-close-orb size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text" aria-label="关闭" title="关闭" type="button">
          <Icon name="close" size={16} />
        </Button>
      }
    />
  ) : null

  const hide = !isOpen && !(animateExit && retained)
  const resolvedIgnoreSwipe = ignoreDrawerSwipe ?? (phoneSheet ? (hasSnapPoints ? "body-scroll-handoff" : true) : false)
  const drawerRootProps = phoneSheet
    ? { modal: effectiveModal, snapPoints, snapPoint, defaultSnapPoint, onSnapPointChange, snapToSequentialPoints }
    : {}

  return (
    <Root
      open={isOpen}
      disablePointerDismissal
      onOpenChange={(val) => !val && requestClose(true)}
      onOpenChangeComplete={(val) => {
        if (animateExit && !val && !isOpenRef.current) setRetained(false)
      }}
      {...drawerRootProps}
    >
      <Portal keepMounted={keepMounted}>
        {showScrim ? (
          <Backdrop
            unstyled
            className="xy-overlay-backdrop"
            data-xy-phone-sheet={phoneSheet ? "" : undefined}
            data-snap-points={hasSnapPoints ? "" : undefined}
            data-base-ui-swipe-ignore={phoneSheet ? "" : undefined}
            data-testid="xy-sheet-backdrop"
            style={{ display: hide ? "none" : undefined, pointerEvents: !isOpen && !hide ? "none" : undefined }}
            onClick={() => requestClose(true)}
          />
        ) : null}
        <Viewport
          className={cn("xy-overlay xy-overlay-dialog", className)}
          data-xy-phone-sheet={phoneSheet ? "" : undefined}
          data-modal={phoneSheet ? String(showScrim) : undefined}
          style={{ ...(phoneSheet ? viewportStyle : undefined), display: hide ? "none" : undefined, pointerEvents: !isOpen && !hide ? "none" : undefined }}
        >
          <Popup
            id={id}
            data-xy-motion={phoneSheet ? "swipe-sheet" : undefined}
            data-snap-points={hasSnapPoints ? "" : undefined}
            data-snap-point={hasSnapPoints && snapPoint != null ? String(snapPoint) : undefined}
            style={{ maxWidth: typeof width === "number" ? `${width}px` : width }}
            className={cn("xy-dialog", popupClassName)}
            finalFocus={normalizeOverlayFinalFocus(finalFocus)}
            aria-modal={showScrim ? "true" : undefined}
          >
            {phoneSheet && <DrawerSwipeHandle className="h-5 w-full touch-none items-center justify-center after:h-1 after:w-9 after:bg-xy-hairline-strong" />}
            <OverlayShell
              ignoreDrawerSwipe={resolvedIgnoreSwipe}
              title={<Title {...(!phoneSheet && { unstyled: true })} render={<h2 />}>{title}</Title>}
              subtitle={subtitle}
              subHeader={subHeader}
              close={headerAction || closeButton ? <div className="flex shrink-0 items-center gap-1">{headerAction}{closeButton}</div> : null}
              footer={footerNode}
            >
              {children}
            </OverlayShell>
          </Popup>
        </Viewport>
      </Portal>
    </Root>
  )
}

export interface AdaptiveDialogProps extends AppModalProps {
  /** auto: 桌面居中弹窗、移动端(<768px)自动底部 Sheet；dialog/sheet/drawer 可显式指定。 */
  presentation?: "auto" | "dialog" | "sheet" | "drawer"
  placement?: "left" | "right" | "top" | "bottom"
}

export function AdaptiveDialog({
  presentation = "auto",
  placement = "right",
  phoneSheet,
  ...props
}: AdaptiveDialogProps) {
  const desktop = useDesktopLayout()
  const isOpen = props.open !== undefined ? props.open : props.visible !== undefined ? props.visible : false
  const isDesktop = useOpeningPresentation(isOpen, desktop)

  if (presentation === "drawer") {
    return <SlideDrawer placement={placement} {...props} />
  }
  const useSheet = presentation === "sheet" ? true : presentation === "dialog" ? false : (phoneSheet ?? !isDesktop)
  return <AppModal {...props} phoneSheet={useSheet} />
}

export { BottomSheet, ConfirmDialog, OverlayDialog, SlideDrawer }
export type { BottomSheetProps, ConfirmDialogProps, OverlayDialogProps, OverlayFinalFocus, SlideDrawerProps }
