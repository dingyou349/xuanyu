import { Button } from "@/components/ui/button";
import { Icon } from "@/design/icons";
/**
 * 承载原语：`ui/dialog`（shadcn Dialog / DialogPopup / DialogOverlay / DialogTitle / DialogClose，
 * 底层 @base-ui/react/dialog）。
 *
 * 视觉走规范类 `.xy-overlay/.xy-dialog`（styles/v2/components.css，移动端由 CSS 变成底部抽屉），
 * 页眉/正文/页脚三段结构复用 `shared/OverlayShell` 的 overlay 档。
 * 焦点、Esc 与遮罩行为由 Base UI 提供；`useBodyScrollLock` 保留（有外部调用点，
 * 且旧页面存在不走 Base UI 的自绘浮层）。
 *
 * footer 语义兼容两种调用：
 * - 传 `footer`（ReactNode）→ 原样渲染；
 * - `footer === null` → 不渲染页脚；
 * - 未传 footer 且给了 `onOk` → 渲染默认「取消 / 确定」；
 * - 未传 footer 且无 `onOk` → 不渲染页脚（与已退役的 design/components/Dialog 一致）。
 */
import { useLayoutEffect, useState, type ReactNode } from "react";
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../ui/dialog";
import { cn } from "../../design/cn";
import { OverlayShell } from "../shared/OverlayShell";

import type { XQBaseProps } from "./types";
import { useBodyScrollLock } from "./useBodyScrollLock";

export interface XQModalProps extends XQBaseProps {
  id?: string;
  open?: boolean;
  visible?: boolean;
  title?: ReactNode;
  footer?: ReactNode;
  width?: number | string;
  onClose?: () => void;
  onCancel?: () => void;
  onOk?: () => void;
  okText?: string;
  cancelText?: string;
  confirmLoading?: boolean;
  closable?: boolean;
  /** Preserve a workbench's draft when the dialog closes. */
  keepMounted?: boolean;
  /** Let Base UI finish an exit before hiding a kept-mounted overlay. */
  animateExit?: boolean;
  /** Explicit return target when the opening control unmounts (for example a select option). */
  finalFocus?: () => HTMLElement | SVGElement | false | null;
  headerAction?: ReactNode;
}

/** 居中对话框。承载原语：`ui/dialog`。 */
export function XQModal({
  id,
  open,
  visible,
  title,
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
  animateExit = false,
  finalFocus,
  headerAction,
  children,
  className = "",
}: XQModalProps) {
  const isOpen = open !== undefined ? open : visible !== undefined ? visible : false;
  const handleClose = onClose || onCancel;
  const [retained, setRetained] = useState(isOpen && animateExit);
  useLayoutEffect(() => {
    if (isOpen && animateExit) setRetained(true);
    else if (!animateExit) setRetained(false);
  }, [isOpen, animateExit]);
  useBodyScrollLock(isOpen);

  const footerNode =
    footer !== undefined
      ? footer
      : onOk
        ? (
            <>
              <Button variant="outline" size="default" onClick={handleClose} type="button">
                {cancelText}
              </Button>
              <Button variant="default" size="default" loading={confirmLoading} onClick={onOk} type="button">
                {okText}
              </Button>
            </>
          )
        : null;
  const closeButton = closable ? <DialogClose render={<Button variant="ghost" size="icon" aria-label="关闭" title="关闭" type="button"><Icon name="close" size={20} /></Button>} /> : null;

  return (
    <Dialog open={isOpen} disablePointerDismissal onOpenChange={(val) => !val && handleClose?.()}
      onOpenChangeComplete={(val) => { if (animateExit && !val && !isOpen) setRetained(false); }}>
      <DialogPortal keepMounted={keepMounted}>
        <div className={cn("xy-overlay xy-overlay-dialog", className)}
          style={!isOpen ? animateExit && retained ? { pointerEvents: "none" } : { display: "none" } : undefined}>
          <DialogOverlay
            unstyled
            className="xy-overlay-backdrop"
            data-testid="xy-sheet-backdrop"
            onClick={handleClose}
          />
          <DialogPopup
            id={id}
            style={{ maxWidth: typeof width === "number" ? `${width}px` : width }}
            className="xy-dialog"
            finalFocus={finalFocus && (() => {
              const target = finalFocus();
              if (target instanceof SVGElement) {
                // Base UI returns focus to HTML controls. Chart sectors are SVG elements.
                queueMicrotask(() => { if (target.isConnected) target.focus({ preventScroll: true }); });
                return false;
              }
              return target;
            })}
            aria-modal="true"
          >
            <OverlayShell
              title={<DialogTitle unstyled render={<h2 />}>{title}</DialogTitle>}
              close={headerAction ? <div className="flex shrink-0 items-center gap-1">{headerAction}{closeButton}</div> : closeButton}
              footer={footerNode}
            >
              {children}
            </OverlayShell>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
