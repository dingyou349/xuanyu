"use client"

import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import { cn } from "@/design/cn"

const ToastProvider = ToastPrimitive.Provider
const useToastManager = ToastPrimitive.useToastManager
const createToastManager = ToastPrimitive.createToastManager

function ToastPortal(props: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />
}

function ToastViewport({ className, unstyled = false, ...props }: ToastPrimitive.Viewport.Props & { unstyled?: boolean }) {
  const base = "pointer-events-none fixed inset-x-4 bottom-4 z-50 mx-auto w-auto max-w-sm outline-none sm:right-4 sm:left-auto sm:mx-0 sm:w-full"
  const classes = unstyled ? className : typeof className === "function"
    ? (state: ToastPrimitive.Viewport.State) => cn(base, className(state))
    : cn(base, className)
  return <ToastPrimitive.Viewport data-slot="toast-viewport" className={classes} {...props} />
}

function Toast({ className, unstyled = false, ...props }: ToastPrimitive.Root.Props & { unstyled?: boolean }) {
  const base = "pointer-events-auto rounded-xl border bg-popover p-4 text-popover-foreground shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
  const classes = unstyled ? className : typeof className === "function"
    ? (state: ToastPrimitive.Root.State) => cn(base, className(state))
    : cn(base, className)
  return <ToastPrimitive.Root data-slot="toast" data-solid-glass={unstyled ? undefined : "pane"} className={classes} {...props} />
}

function ToastClose(props: ToastPrimitive.Close.Props) {
  return <ToastPrimitive.Close data-slot="toast-close" {...props} />
}

function ToastAction(props: ToastPrimitive.Action.Props) {
  return <ToastPrimitive.Action data-slot="toast-action" {...props} />
}

function ToastTitle(props: ToastPrimitive.Title.Props) {
  return <ToastPrimitive.Title data-slot="toast-title" {...props} />
}

function ToastDescription(props: ToastPrimitive.Description.Props) {
  return <ToastPrimitive.Description data-slot="toast-description" {...props} />
}

export { Toast, ToastAction, ToastClose, ToastDescription, ToastPortal, ToastProvider, ToastTitle, ToastViewport, createToastManager, useToastManager }
