/**
 * 承载原语：移动端 `ui/drawer`（shadcn Drawer，底层 @base-ui/react/drawer，带滑动手势）；
 * 桌面端 `ui/dialog`（侧贴面板）。
 *
 * 页眉/正文/页脚三段结构复用 `shared/OverlayShell` 的 plain 档——此前这套结构
 * 在本文件里写了两遍（移动 / 桌面各一支），间距 5/3 与 5/4 还漂移了。
 * 关闭按钮用 lucide 的 X，两档都保留 44×44 触控下限与 aria-label。
 *
 * 无可见标题时，把无障碍标题（sr-only）渲染在 OverlayShell 之外，
 * 避免留下一条只有 sr-only 文字的空页眉分隔线。
 */
import { type ReactNode } from "react";
import { Drawer, DrawerClose, DrawerContent, DrawerTitle } from "../ui/drawer";
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../ui/dialog";
import { X } from "lucide-react";
import { cn } from "../../design/cn";
import { useDesktopLayout } from "../../shell/useDesktopLayout";
import { useOpeningPresentation } from "../../hooks/useOpeningPresentation";
import { OverlayShell } from "../shared/OverlayShell";
import { OVERLAY_PANEL } from "../shared/surfaces";
import type { XQBaseProps } from "./types";

export interface XQDrawerProps extends XQBaseProps {
  open?: boolean;
  visible?: boolean;
  title?: ReactNode;
  "aria-label"?: string;
  placement?: "left" | "right" | "top" | "bottom";
  width?: number | string;
  onClose?: () => void;
  closable?: boolean;
  footer?: ReactNode;
  overlayClassName?: string;
  finalFocus?: () => HTMLElement | false | null;
}

const CLOSE_BUTTON_CLASS =
  "inline-flex min-h-[var(--xy-touch)] min-w-[var(--xy-touch)] items-center justify-center rounded-lg text-xy-text-muted hover:text-xy-text transition-colors";

/** 侧滑抽屉。承载原语：移动端 `ui/drawer`，桌面端 `ui/dialog`。 */
export function XQDrawer({
  open,
  visible,
  title,
  "aria-label": ariaLabel,
  placement = "right",
  width = 380,
  onClose,
  closable = true,
  footer,
  overlayClassName,
  finalFocus,
  children,
  className = "",
}: XQDrawerProps) {
  const desktop = useDesktopLayout();
  const isOpen = open !== undefined ? open : visible !== undefined ? visible : false;
  const isDesktop = useOpeningPresentation(isOpen, desktop);
  const effectiveAriaLabel = ariaLabel || (typeof title === "string" ? title : !title ? "抽屉" : undefined);
  // Base UI 使用标题节点命名对话框；显式 aria-label 必须对应同一个标题节点。
  const hiddenTitle = ariaLabel || (!title ? effectiveAriaLabel : undefined);

  // 移动端：可下滑关闭的 Base UI Drawer。
  if (!isDesktop) {
    return (
      <Drawer open={isOpen} onOpenChange={(val) => !val && onClose?.()} showSwipeHandle>
        <DrawerContent
          aria-label={effectiveAriaLabel}
          finalFocus={finalFocus}
          overlayClassName={cn("bg-black/60", overlayClassName)}
          className={cn(
            "data-[swipe-axis=y]:[--drawer-content-max-height:85dvh] rounded-t-[20px]",
            OVERLAY_PANEL,
            className
          )}
        >
          {hiddenTitle ? (
            <DrawerTitle className="sr-only">{hiddenTitle}</DrawerTitle>
          ) : null}
          <OverlayShell
            variant="plain"
            title={title ? (hiddenTitle ? <h2 className="text-sm font-semibold text-xy-text">{title}</h2> : <DrawerTitle className="text-sm font-semibold text-xy-text">{title}</DrawerTitle>) : null}
            close={
              title && closable ? (
                <DrawerClose render={<button type="button" aria-label="关闭抽屉" className={CLOSE_BUTTON_CLASS} />}>
                  <X className="w-4 h-4" aria-hidden="true" />
                </DrawerClose>
              ) : null
            }
            footer={footer}
          >
            {children}
          </OverlayShell>
        </DrawerContent>
      </Drawer>
    );
  }

  // 桌面端：侧贴对话框。
  return (
    <Dialog open={isOpen} onOpenChange={(val) => !val && onClose?.()}>
      <DialogPortal>
        <DialogOverlay className={cn("bg-black/50", overlayClassName)} />
        <DialogPopup
          data-solid-glass="pane"
          finalFocus={finalFocus}
          data-xy-motion={placement === "left" ? "side-left" : placement === "right" ? "side-right" : undefined}
          aria-label={effectiveAriaLabel}
          style={{ width: typeof width === "number" ? `${width}px` : width }}
          className={cn(
            "fixed inset-y-0 z-[var(--xy-z-modal)] flex flex-col shadow-2xl outline-none",
            OVERLAY_PANEL,
            placement === "right" && "right-0 border-l",
            placement === "left" && "left-0 border-r",
            className
          )}
        >
          {hiddenTitle ? (
            <DialogTitle className="sr-only">{hiddenTitle}</DialogTitle>
          ) : null}
          <OverlayShell
            variant="plain"
            headClassName="py-4"
            title={title ? (hiddenTitle ? <h2 className="text-sm font-semibold text-xy-text">{title}</h2> : <DialogTitle className="text-sm font-semibold text-xy-text">{title}</DialogTitle>) : null}
            close={
              title && closable ? (
                <DialogClose render={<button type="button" aria-label="关闭抽屉" className={CLOSE_BUTTON_CLASS} />}>
                  <X className="w-4 h-4" aria-hidden="true" />
                </DialogClose>
              ) : null
            }
            footer={footer}
          >
            {children}
          </OverlayShell>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
