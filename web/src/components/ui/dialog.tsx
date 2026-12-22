"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { cn } from "@/design/cn"

import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"
import { useOverlayStackRef } from "./overlayStack"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({ container, ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal container={container} data-slot="dialog-portal" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  unstyled = false,
  contained = false,
  ...props
}: DialogPrimitive.Backdrop.Props & { unstyled?: boolean; contained?: boolean }) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        contained ? "absolute inset-0 z-0" : !unstyled && "fixed inset-0 z-[var(--xy-z-modal)]",
        !unstyled && "bg-black/45 dark:bg-black/62",
        !unstyled && !contained && "isolate",
        className
      )}
      {...props}
    />
  )
}

/** Low-level popup for legacy layouts that already provide their own positioning. */
function DialogPopup({ ref, ...props }: DialogPrimitive.Popup.Props) {
  const mergedRef = useOverlayStackRef(ref as React.Ref<HTMLDivElement> | undefined)
  return <DialogPrimitive.Popup ref={mergedRef} data-slot="dialog-popup" {...props} />
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ref,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  const mergedRef = useOverlayStackRef(ref as React.Ref<HTMLDivElement> | undefined)
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        ref={mergedRef}
        data-slot="dialog-content"
        className={cn(
          "xy-ios27-dialog-surface fixed top-1/2 left-1/2 z-[var(--xy-z-modal)] grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-[26px] p-6 text-sm text-xy-text overscroll-contain outline-none sm:max-w-sm",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="xy-ios-close-orb absolute top-3.5 right-3.5 size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"
                size="icon-xs"
              />
            }
          >
            <XIcon
            />
            <span className="sr-only">关闭</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-1.5", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-6 -mb-6 flex flex-col-reverse gap-2 rounded-b-(--xy-r-dialog,16px) border-t border-xy-hairline bg-xy-surface-sunken/70 px-6 py-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<Button variant="outline" />}>
          关闭
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({ className, unstyled = false, ...props }: DialogPrimitive.Title.Props & { unstyled?: boolean }) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        !unstyled && "font-sans text-[17px] leading-snug font-semibold tracking-[-0.02em] text-xy-text",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm leading-relaxed text-xy-text-secondary *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-xy-text",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
}
