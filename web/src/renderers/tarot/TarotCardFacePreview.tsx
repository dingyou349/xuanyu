import { useRef, useState } from "react";
import { ScanIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/design/cn";
import { resolveTarotArtSrc } from "./starqueCardArt";
import type { DrawOrientation } from "./tarotCardFields";
import { useTarotPopupOrigin } from "./useTarotPopupOrigin";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import type { TarotCardRecord } from "./tarotTypes";

interface TarotCardFacePreviewProps {
  name: string;
  artUrl: string | null;
  card?: TarotCardRecord | null;
  deckId?: string;
  symbol?: string;
  orientation?: DrawOrientation;
  triggerClassName?: string;
  triggerVariant?: "outline" | "ghost";
  triggerSize?: "xs" | "sm";
  onOpenChange?: (open: boolean) => void;
}

export function TarotCardFacePreview({
  name,
  artUrl,
  card,
  deckId,
  symbol,
  orientation,
  triggerClassName,
  triggerVariant = "outline",
  triggerSize = "sm",
  onOpenChange,
}: TarotCardFacePreviewProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const popupRef = useTarotPopupOrigin(trigger);
  const resolvedArtUrl = resolveTarotArtSrc(artUrl);
  const crossed = orientation === "横置";
  const reversed = orientation === "逆位";

  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) setImageFailed(false);
        onOpenChange?.(open);
      }}
    >
      <DialogTrigger
        ref={trigger}
        render={
          <Button
            type="button"
            size={triggerSize}
            variant={triggerVariant}
            className={cn("px-2", triggerClassName)}
          />
        }
      >
        <ScanIcon aria-hidden="true" />
        放大牌面
      </DialogTrigger>
      <DialogPortal>
        <div className="fixed inset-0 isolate z-[var(--xy-z-modal-menu)] grid grid-cols-1 grid-rows-[minmax(0,1fr)] place-items-center px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <DialogOverlay contained className="tarot-face-preview-overlay bg-black/75" />
          <DialogPopup
            ref={popupRef}
            finalFocus={trigger}
            data-solid-glass="pane"
            data-glassy-float
            className={cn(
              "tarot-face-preview-popup xy-ios27-dialog-surface relative z-[var(--xy-z-modal)] grid h-full w-full grid-rows-[auto_minmax(0,1fr)] gap-2 rounded-[26px] p-3.5 text-xy-text outline-none sm:p-5",
              crossed ? "max-h-[calc(min(100vw,48rem)*0.65+4.5rem)] max-w-3xl" : "max-h-[56rem] max-w-lg",
            )}
          >
            <header className="flex min-w-0 items-center justify-between gap-3 border-b border-xy-border pb-1.5">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <DialogTitle className="break-words text-lg font-semibold leading-snug [font-family:var(--xy-font-display)]">
                  {name}
                </DialogTitle>
                {orientation && (
                  <span
                    className={cn(
                      "tarot-face-orientation border border-xy-border",
                      crossed && "cross",
                      reversed && "rev",
                    )}
                  >
                    {orientation}
                  </span>
                )}
              </div>
              <DialogClose
                render={
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    className="xy-ios-close-orb size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"
                    aria-label="关闭牌面预览"
                  />
                }
              >
                <XIcon className="size-4" aria-hidden="true" />
              </DialogClose>
            </header>
            <div className="tarot-face-preview-stage grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-lg [container-type:size]">
              {resolvedArtUrl && !imageFailed ? (
                <img
                  alt={name}
                  src={resolvedArtUrl}
                  decoding="async"
                  fetchPriority="high"
                  draggable={false}
                  className={cn(
                    "block object-contain",
                    crossed ? "h-[100cqw] w-[100cqh] max-w-none rotate-90" : "size-full",
                    reversed && "rotate-180",
                  )}
                  onError={() => setImageFailed(true)}
                />
              ) : card && !imageFailed ? (
                <div className="grid size-full min-h-0 grid-rows-[minmax(0,1fr)_auto] place-items-center gap-2 p-3">
                  <div className={cn("aspect-[10/16] h-full max-h-[34rem] max-w-full", crossed && "rotate-90")}>
                    <TarotVectorCardFace card={card} deckId={deckId} isReversed={reversed} />
                  </div>
                  <div className="flex items-center gap-2 text-xs tarot-face-preview-caption">
                    {symbol ? <span className="font-medium">{symbol}</span> : null}
                    <span>此牌以符号呈现</span>
                  </div>
                </div>
              ) : (
                <div className="grid justify-items-center gap-3 p-4 text-center">
                  <span
                    className={cn(
                      "font-medium tarot-face-preview-glyph",
                      symbol ? "text-[clamp(3rem,20vmin,9rem)]" : "text-3xl",
                      symbol && crossed && "rotate-90",
                      symbol && reversed && "rotate-180",
                    )}
                  >
                    {symbol || name}
                  </span>
                  <span className="text-sm tarot-face-preview-caption">
                    {imageFailed ? "牌图加载失败，显示牌面符号" : "此牌以符号呈现"}
                  </span>
                </div>
              )}
            </div>
          </DialogPopup>
        </div>
      </DialogPortal>
    </Dialog>
  );
}
