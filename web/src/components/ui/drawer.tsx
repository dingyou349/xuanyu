import * as React from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "@/design/cn"
import { consumeSharedElementZoom } from "@/design/sharedElementMorph"
import { useOverlayStackRef } from "./overlayStack"
import { useDrawerElasticity } from "./useDrawerElasticity"

type DrawerContextProps = {
  hasSnapPoints: boolean
  isAtTopSnap: boolean
  modal: DrawerPrimitive.Root.Props["modal"]
  showSwipeHandle: boolean
  swipeDirection: NonNullable<DrawerPrimitive.Root.Props["swipeDirection"]>
  requestClose: () => void
  requestTopSnap: () => void
}

const DrawerContext = React.createContext<DrawerContextProps | null>(null)

function useDrawer() {
  const context = React.useContext(DrawerContext)
  if (!context) {
    throw new Error("useDrawer must be used within a Drawer.")
  }
  return context
}

function Drawer({
  modal = true,
  showSwipeHandle = false,
  snapPoints,
  snapPoint,
  onSnapPointChange,
  onOpenChange,
  swipeDirection = "down",
  ...props
}: DrawerPrimitive.Root.Props & {
  showSwipeHandle?: boolean
}) {
  const hasSnapPoints = snapPoints != null && snapPoints.length > 0
  const topSnap = hasSnapPoints ? snapPoints[snapPoints.length - 1] : undefined
  const isAtTopSnap = !hasSnapPoints || snapPoint === undefined || snapPoint === topSnap

  const onOpenChangeRef = React.useRef(onOpenChange)
  const onSnapPointChangeRef = React.useRef(onSnapPointChange)
  const topSnapRef = React.useRef(topSnap)
  onOpenChangeRef.current = onOpenChange
  onSnapPointChangeRef.current = onSnapPointChange
  topSnapRef.current = topSnap

  const requestClose = React.useCallback(() => {
    onOpenChangeRef.current?.(false, {} as never)
  }, [])

  const requestTopSnap = React.useCallback(() => {
    if (topSnapRef.current !== undefined) {
      onSnapPointChangeRef.current?.(topSnapRef.current, {} as never)
    }
  }, [])

  const contextValue = React.useMemo(
    () => ({ hasSnapPoints, isAtTopSnap, modal, showSwipeHandle, swipeDirection, requestClose, requestTopSnap }),
    [hasSnapPoints, isAtTopSnap, modal, showSwipeHandle, swipeDirection, requestClose, requestTopSnap]
  )

  return (
    <DrawerContext.Provider value={contextValue}>
      <DrawerPrimitive.Root
        data-slot="drawer"
        modal={modal}
        snapPoints={snapPoints}
        snapPoint={snapPoint}
        onSnapPointChange={onSnapPointChange}
        onOpenChange={onOpenChange}
        swipeDirection={swipeDirection}
        {...props}
      />
    </DrawerContext.Provider>
  )
}

function DrawerTrigger({ ...props }: DrawerPrimitive.Trigger.Props) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />
}

function DrawerPortal({ container, ...props }: DrawerPrimitive.Portal.Props) {
  return <DrawerPrimitive.Portal container={container} data-slot="drawer-portal" {...props} />
}

function DrawerClose({ ...props }: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />
}

function DrawerOverlay({
  className,
  unstyled = false,
  ...props
}: DrawerPrimitive.Backdrop.Props & { unstyled?: boolean }) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-overlay"
      className={cn(
        !unstyled && "fixed inset-0 z-[var(--xy-z-modal)] min-h-dvh bg-black/45 dark:bg-black/62 opacity-[max(var(--drawer-overlay-min-opacity,0),calc(1-var(--drawer-swipe-progress)))] transition-opacity duration-(--xy-base) ease-[var(--xy-ease-spring,cubic-bezier(0.22,1,0.36,1))] select-none data-ending-style:pointer-events-none data-ending-style:opacity-0 data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*var(--xy-base))] data-snap-points:[--drawer-overlay-min-opacity:0.5] data-starting-style:opacity-0 data-swiping:duration-0 supports-[-webkit-touch-callout:none]:absolute",
        className
      )}
      {...props}
    />
  )
}

function DrawerSwipeHandle({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-swipe-handle"
      aria-hidden="true"
      className={cn(
        "relative z-10 flex shrink-0 cursor-grab transition-opacity duration-200 group-data-nested-drawer-open/drawer-popup:opacity-0 group-data-nested-drawer-swiping/drawer-popup:opacity-100 group-data-[swipe-axis=x]/drawer-popup:h-full group-data-[swipe-axis=x]/drawer-popup:w-3.5 group-data-[swipe-axis=x]/drawer-popup:items-center group-data-[swipe-axis=y]/drawer-popup:h-3.5 group-data-[swipe-axis=y]/drawer-popup:w-full group-data-[swipe-axis=y]/drawer-popup:justify-center group-data-[swipe-direction=down]/drawer-popup:items-end group-data-[swipe-direction=left]/drawer-popup:order-last group-data-[swipe-direction=left]/drawer-popup:justify-start group-data-[swipe-direction=right]/drawer-popup:justify-end group-data-[swipe-direction=up]/drawer-popup:order-last group-data-[swipe-direction=up]/drawer-popup:items-start after:block after:shrink-0 after:rounded-full after:bg-xy-border-strong group-data-[swipe-axis=x]/drawer-popup:after:h-12 group-data-[swipe-axis=x]/drawer-popup:after:w-1 group-data-[swipe-axis=y]/drawer-popup:after:h-1 group-data-[swipe-axis=y]/drawer-popup:after:w-12 active:cursor-grabbing",
        className
      )}
      {...props}
    />
  )
}

/** Low-level parts for shared overlays that already own their positioning. */
function DrawerViewport(props: DrawerPrimitive.Viewport.Props) {
  return <DrawerPrimitive.Viewport data-slot="drawer-viewport" {...props} />
}

function DrawerPopup({ ref, ...props }: DrawerPrimitive.Popup.Props) {
  const mergedRef = useOverlayStackRef(ref as React.Ref<HTMLDivElement> | undefined)
  return <DrawerPrimitive.Popup ref={mergedRef} data-slot="drawer-popup" {...props} />
}

function DrawerContent({
  className,
  children,
  overlayClassName,
  ...props
}: DrawerPrimitive.Popup.Props & { overlayClassName?: string }) {
  const { hasSnapPoints, isAtTopSnap, modal, showSwipeHandle, swipeDirection, requestClose, requestTopSnap } = useDrawer()
  const swipeAxis = swipeDirection === "down" || swipeDirection === "up" ? "y" : "x"
  const popupElRef = React.useRef<HTMLDivElement | null>(null)
  const { onPopupPointerDown } = useDrawerElasticity({
    swipeDirection,
    hasSnapPoints,
    isAtTopSnap,
    popupElRef,
    requestClose,
    requestTopSnap,
  })

  React.useEffect(() => {
    let anim: Animation | null = null
    const rafId = window.requestAnimationFrame(() => {
      anim = consumeSharedElementZoom(popupElRef.current, "[data-slot='drawer-popup']", 280)
    })
    return () => {
      window.cancelAnimationFrame(rafId)
      anim?.cancel()
    }
  }, [])

  return (
    <DrawerPortal data-slot="drawer-portal">
      {modal === true && (
        <DrawerOverlay className={overlayClassName} data-snap-points={hasSnapPoints ? "" : undefined} />
      )}
      <DrawerViewport
        data-modal={modal}
        className="pointer-events-none fixed inset-0 z-[var(--xy-z-modal)] select-none data-[modal=true]:pointer-events-auto"
      >
        <DrawerPopup
          ref={popupElRef}
          data-swipe-axis={swipeAxis}
          data-snap-points={hasSnapPoints ? "" : undefined}
          onPointerDown={(e) => {
            onPopupPointerDown(e)
            props.onPointerDown?.(e)
          }}
          className={cn(
            "group/drawer-popup pointer-events-auto fixed z-[var(--xy-z-modal)] m-(--drawer-inset,0px) flex h-(--drawer-content-height) max-h-(--drawer-content-max-height,none) min-h-0 w-(--drawer-content-width,auto) transform-[translate3d(var(--translate-x,0px),var(--translate-y,0px),0)_scale(var(--stack-scale))] flex-col border-xy-border-strong bg-xy-surface-raised text-sm text-xy-text shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.08)),var(--xy-shadow-floating,var(--xy-shadow-sheet))] transition-[transform,height,opacity] duration-(--xy-base) ease-[var(--xy-ease-spring,cubic-bezier(0.22,1,0.36,1))] outline-none select-none [interpolate-size:allow-keywords] data-[sheet-overpull=true]:duration-0 data-[swipe-direction=down]:rounded-t-[32px] data-[swipe-direction=down]:border-t data-[swipe-direction=left]:rounded-r-[28px] data-[swipe-direction=left]:border-r data-[swipe-direction=right]:rounded-l-[28px] data-[swipe-direction=right]:border-l data-[swipe-direction=up]:rounded-b-[32px] data-[swipe-direction=up]:border-b",
            "data-nested-drawer-open:overflow-hidden data-nested-drawer-open:brightness-95",
            "after:pointer-events-none after:absolute after:bg-(--drawer-bleed-background,var(--xy-surface-raised)) data-[swipe-axis=x]:after:inset-y-0 data-[swipe-axis=x]:after:w-(--bleed) data-[swipe-axis=y]:after:inset-x-0 data-[swipe-axis=y]:after:h-(--bleed) data-[swipe-direction=down]:after:top-full data-[swipe-direction=left]:after:right-full data-[swipe-direction=right]:after:left-full data-[swipe-direction=up]:after:bottom-full",
            "[--drawer-content-height:var(--drawer-height,auto)] data-[swipe-axis=x]:[--drawer-content-width:75%] data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-6rem)] data-[swipe-axis=y]:data-snap-points:[--drawer-content-height:100dvh] data-[swipe-axis=x]:sm:[--drawer-content-width:24rem]",
            "[--bleed:3rem] [--peek:1rem] [--stack-height:var(--drawer-frontmost-height,var(--drawer-height,0px))] [--stack-peek-offset:max(0px,calc((var(--nested-drawers)-var(--stack-progress))*var(--peek)))] [--stack-progress:clamp(0,var(--drawer-swipe-progress),1)] [--stack-scale-base:max(0,calc(1-(var(--nested-drawers)*var(--stack-step))))] [--stack-scale:clamp(0,calc(var(--stack-scale-base)+(var(--stack-step)*var(--stack-progress))),1)] [--stack-shrink:calc(1-var(--stack-scale))] [--stack-step:0.05]",
            "data-ending-style:transform-(--closed-transform) data-ending-style:opacity-[0.9999] data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*var(--xy-base))] data-nested-drawer-swiping:duration-0 data-ending-style:data-nested-drawer-swiping:duration-[calc(var(--drawer-swipe-strength,1)*var(--xy-base))] data-starting-style:transform-(--closed-transform) data-swiping:duration-0 data-ending-style:data-swiping:duration-[calc(var(--drawer-swipe-strength,1)*var(--xy-base))]",
            "data-[swipe-axis=y]:inset-x-0 data-[swipe-axis=y]:data-nested-drawer-open:h-(--stack-height)",
            "data-[swipe-axis=x]:inset-y-0 data-[swipe-axis=x]:flex-row",
            "data-[swipe-direction=down]:bottom-0 data-[swipe-direction=down]:origin-bottom data-[swipe-direction=down]:[--closed-transform:translate3d(0,calc(100%+var(--drawer-inset,0px)+2px),0)] data-[swipe-direction=down]:[--translate-y:calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y)+var(--xy-sheet-overpull,0px)-var(--stack-peek-offset)-(var(--stack-shrink)*var(--stack-height)))]",
            "data-[swipe-direction=up]:top-0 data-[swipe-direction=up]:origin-top data-[swipe-direction=up]:[--closed-transform:translate3d(0,calc(-100%-var(--drawer-inset,0px)-2px),0)] data-[swipe-direction=up]:[--translate-y:calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y)+var(--stack-peek-offset)+(var(--stack-shrink)*var(--stack-height)))]",
            "data-[swipe-direction=left]:left-0 data-[swipe-direction=left]:origin-left data-[swipe-direction=left]:[--closed-transform:translate3d(calc(-100%-var(--drawer-inset,0px)-2px),0,0)] data-[swipe-direction=left]:[--translate-x:calc(var(--drawer-swipe-movement-x)+var(--stack-peek-offset)+(var(--stack-shrink)*100%))]",
            "data-[swipe-direction=right]:right-0 data-[swipe-direction=right]:origin-right data-[swipe-direction=right]:[--closed-transform:translate3d(calc(100%+var(--drawer-inset,0px)+2px),0,0)] data-[swipe-direction=right]:[--translate-x:calc(var(--drawer-swipe-movement-x)-var(--stack-peek-offset)-(var(--stack-shrink)*100%))]",
            className
          )}
          {...props}
        >
          {showSwipeHandle && <DrawerSwipeHandle />}
          <DrawerPrimitive.Content
            data-slot="drawer-content"
            className={cn(
              "flex min-h-0 flex-1 flex-col overflow-hidden overscroll-contain rounded-[inherit] transition-opacity duration-(--xy-base) ease-(--xy-ease) select-text group-data-nested-drawer-open/drawer-popup:opacity-0 group-data-nested-drawer-swiping/drawer-popup:opacity-100 group-data-swiping/drawer-popup:select-none"
            )}
          >
            {children}
          </DrawerPrimitive.Content>
        </DrawerPopup>
      </DrawerViewport>
    </DrawerPortal>
  )
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        "flex shrink-0 flex-col gap-0.5 p-4 pb-0 group-data-[swipe-axis=y]/drawer-popup:text-center md:gap-0.5 md:text-left",
        className
      )}
      {...props}
    />
  )
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4 pt-0", className)}
      {...props}
    />
  )
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn(
        "font-[family-name:var(--xy-font-ui)] text-[17px] leading-snug font-semibold tracking-[-0.02em] text-xy-text",
        className
      )}
      {...props}
    />
  )
}

function DrawerDescription({
  className,
  ...props
}: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-sm leading-relaxed text-balance text-xy-text-secondary", className)}
      {...props}
    />
  )
}

export type DrawerSnapPoint = NonNullable<DrawerPrimitive.Root.Props["snapPoint"]>

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerPopup,
  DrawerViewport,
  DrawerSwipeHandle,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
}
