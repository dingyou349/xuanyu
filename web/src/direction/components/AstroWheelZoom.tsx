import { Button as ShadcnButton } from "@/components/ui/button";
import { Dialog, DialogPopup, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {cloneElement, useEffect, useId, useRef, useState, type ReactElement, type SVGProps} from 'react';
import './AstroWheelZoom.css';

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
  <div className="astro-wheel-zoom-inline">
    {children}
    <DialogTrigger render={<ShadcnButton unstyled ref={triggerRef} type="button" className="astro-wheel-zoom-trigger" />}>
      放大查看
    </DialogTrigger>
    {open && <DialogPortal>
      <DialogPopup render={<dialog ref={setDialog} onClose={finishClose} />} className="astro-wheel-zoom-dialog" data-glassy-float aria-labelledby={headingId}
        onKeyDown={event => {
          if (event.key === 'Escape' && typeof dialog?.showModal !== 'function') {
            event.preventDefault();
            close();
          }
        }}>
        <div className="astro-wheel-zoom-shell">
          <header className="astro-wheel-zoom-header" data-glassy-float>
            <DialogTitle unstyled render={<h2 id={headingId} />}>{title}</DialogTitle>
            <div className="astro-wheel-zoom-controls" aria-label="盘面缩放">
              <ShadcnButton unstyled type="button" aria-label="缩小" disabled={zoomIndex === 0} onClick={() => setZoomIndex(index => Math.max(0, index - 1))}>−</ShadcnButton>
              <span aria-live="polite">{ZOOM_LEVELS[zoomIndex]}%</span>
              <ShadcnButton unstyled type="button" aria-label="放大" disabled={zoomIndex === ZOOM_LEVELS.length - 1} onClick={() => setZoomIndex(index => Math.min(ZOOM_LEVELS.length - 1, index + 1))}>+</ShadcnButton>
              <ShadcnButton unstyled type="button" onClick={() => setZoomIndex(0)}>重置</ShadcnButton>
              <ShadcnButton unstyled ref={closeRef} type="button" onClick={close}>关闭</ShadcnButton>
            </div>
          </header>
          <div className="astro-wheel-zoom-scroll" tabIndex={0} aria-label="放大星盘，可滚动查看">
            <div className="astro-wheel-zoom-canvas">{enlarged}</div>
          </div>
        </div>
      </DialogPopup>
    </DialogPortal>}
  </div>
  </Dialog>;
}
