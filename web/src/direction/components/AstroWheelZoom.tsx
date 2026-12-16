import { Button as ShadcnButton } from "@/components/ui/button";
import { Dialog, DialogPopup, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {cloneElement, useEffect, useId, useRef, useState, type ReactElement, type SVGProps} from 'react';

const ZOOM_LEVELS = [100, 125, 150, 200] as const;

/** A larger, scrollable view of the same wheel; the original SVG stays mounted. */
export function AstroWheelZoom({title, children}: {
  title: string;
  children: ReactElement<SVGProps<SVGSVGElement>>;
}) {
  const [open, setOpen] = useState(false);
  const [zoomIndex, setZoomIndex] = useState(0);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const headingId = useId();

  useEffect(() => {
    if (!open || !dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    closeRef.current?.focus();
  }, [open, dialog]);

  const finishClose = () => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  };
  const close = () => {
    if (dialog && typeof dialog.close === 'function') dialog.close();
    else finishClose();
  };
  const viewWidth=Number(String(children.props.viewBox||'0 0 480 480').split(/\s+/)[2])||480;
  const enlarged = cloneElement(children, {
    ref: null,
    className: undefined,
    style: {
      ...children.props.style,
      display: 'block',
      width: `${8 * ZOOM_LEVELS[zoomIndex] * Math.max(1,viewWidth/448)}px`,
      height: 'auto',
      maxWidth: 'none',
      maxHeight: 'none',
      flex: 'none',
    },
  } as SVGProps<SVGSVGElement> & {ref: null});

  return <Dialog open={open} onOpenChange={next => {
    if (next) { setZoomIndex(0); setOpen(true); }
    else finishClose();
  }}>
  <div className="astro-wheel-zoom-inline relative h-full min-h-0 w-full">
    {children}
    <DialogTrigger render={<ShadcnButton unstyled ref={triggerRef} type="button" className="astro-wheel-zoom-trigger absolute right-1.5 bottom-1.5 z-[2] cursor-pointer rounded-full border border-xy-hairline-strong bg-xy-surface-raised/90 px-2.5 py-1 text-xs font-medium text-xy-text backdrop-blur-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-xy-focus max-[767px]:min-h-[44px] max-[767px]:px-3.5" />}>
      放大查看
    </DialogTrigger>
    {open && <DialogPortal>
      <DialogPopup render={<dialog ref={setDialog} onClose={finishClose} />} className="astro-wheel-zoom-dialog m-auto box-border h-[94dvh] max-h-none w-[min(96vw,1500px)] max-w-none overflow-hidden rounded-[9px] border border-xy-border-strong bg-xy-surface-raised p-0 text-xy-text backdrop:bg-black/76 max-[599px]:h-dvh max-[599px]:w-screen max-[599px]:rounded-none" data-glassy-float aria-labelledby={headingId}
        onKeyDown={event => {
          if (event.key === 'Escape' && typeof dialog?.showModal !== 'function') {
            event.preventDefault();
            close();
          }
        }}>
        <div className="astro-wheel-zoom-shell flex h-full min-h-0 flex-col">
          <header className="astro-wheel-zoom-header flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-xy-border px-3.5 py-2.5 max-[599px]:px-2.5 max-[599px]:py-2" data-glassy-float>
            <DialogTitle unstyled className="m-0 text-base leading-[1.4] text-xy-accent" render={<h2 id={headingId} />}>{title}</DialogTitle>
            <div className="astro-wheel-zoom-controls flex flex-wrap items-center gap-1.5 [&_button]:min-h-[34px] [&_button]:min-w-[34px] [&_button]:cursor-pointer [&_button]:rounded-[5px] [&_button]:border [&_button]:border-xy-border-strong [&_button]:bg-transparent [&_button]:px-[9px] [&_button]:py-1 [&_button]:text-inherit [&_button:disabled]:cursor-default [&_button:disabled]:opacity-40 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:-outline-offset-2 [&_button:focus-visible]:outline-xy-focus max-[599px]:[&_button]:min-h-[44px] max-[599px]:[&_button]:min-w-[44px]" aria-label="盘面缩放">
              <ShadcnButton unstyled type="button" aria-label="缩小" disabled={zoomIndex === 0} onClick={() => setZoomIndex(index => Math.max(0, index - 1))}>−</ShadcnButton>
              <span className="min-w-[3.5em] text-center text-[13px] tabular-nums" aria-live="polite">{ZOOM_LEVELS[zoomIndex]}%</span>
              <ShadcnButton unstyled type="button" aria-label="放大" disabled={zoomIndex === ZOOM_LEVELS.length - 1} onClick={() => setZoomIndex(index => Math.min(ZOOM_LEVELS.length - 1, index + 1))}>+</ShadcnButton>
              <ShadcnButton unstyled type="button" onClick={() => setZoomIndex(0)}>重置</ShadcnButton>
              <ShadcnButton unstyled ref={closeRef} type="button" onClick={close}>关闭</ShadcnButton>
            </div>
          </header>
          <div className="astro-wheel-zoom-scroll min-h-0 flex-auto overflow-auto overscroll-contain bg-xy-surface-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-xy-focus" tabIndex={0} aria-label="放大星盘，可滚动查看">
            <div className="astro-wheel-zoom-canvas mx-auto w-max">{enlarged}</div>
          </div>
        </div>
      </DialogPopup>
    </DialogPortal>}
  </div>
  </Dialog>;
}
