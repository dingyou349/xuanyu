import { Button } from "@/components/ui/button";
import { Icon } from "@/design/icons";
/**
 * 承载原语：`ui/dialog`（shadcn Dialog 系，底层 @base-ui/react/dialog）。
 *
 * 底部抽屉的外形由规范类 `.xy-overlay/.xy-sheet` 提供（styles/v2/components.css
 * 负责移动端贴底、桌面端居中），三段结构复用 `shared/OverlayShell` 的 overlay 档。
 * 抽屉的滑动手势仍在 XQDrawer（那里走 `ui/drawer`），本组件只管「点按钮弹出」的场景。
 */
import type { ComponentProps, ReactNode } from "react";
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../ui/dialog";
import { cn } from "../../design/cn";
import { OverlayShell } from "../shared/OverlayShell";

import type { XQBaseProps } from "./types";
import { useBodyScrollLock } from "./useBodyScrollLock";

export interface XQSheetProps extends XQBaseProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  initialFocus?: ComponentProps<typeof DialogPopup>["initialFocus"];
}

/** 底部抽屉。承载原语：`ui/dialog` + `.xy-sheet` 规范类。 */
export function XQSheet({ open, title, onClose, children, footer, initialFocus, className = "", style }: XQSheetProps) {
  useBodyScrollLock(open);
  return (
    <Dialog open={open} disablePointerDismissal onOpenChange={(val) => !val && onClose()}>
      <DialogPortal>
        <div className={cn("xy-overlay xy-overlay-sheet", className)} style={style}>
          <DialogOverlay
            unstyled
            className="xy-overlay-backdrop"
            data-testid="xy-sheet-backdrop"
            onClick={onClose}
          />
          <DialogPopup className="xy-sheet" data-xy-motion="sheet" aria-label={title} aria-modal="true" initialFocus={initialFocus}>
            <OverlayShell
              title={<DialogTitle unstyled render={<h2 />}>{title}</DialogTitle>}
              close={<DialogClose render={<Button variant="ghost" size="icon" aria-label={"关闭"} title={"关闭"} type="button"><Icon name={"close"} size={20} /></Button>} />}
              footer={footer}
            >
              {children}
            </OverlayShell>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
