"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/design/cn"
import { useHorizontalScrub } from "./useHorizontalScrub"
import { useTabScrollFades } from "./useTabScrollFades"

export type TabsListVariant = "line" | "segmented" | "sub-segmented"
export type TabsListShape = "rounded" | "pill"

const TabsContext = React.createContext<{ activeValue?: string; orientation: "horizontal" | "vertical" }>({
  orientation: "horizontal",
})

function SharedTabIndicator() {
  return (
    <TabsPrimitive.Indicator
      data-slot="tab-indicator"
      aria-hidden="true"
      className="xy-tab-indicator"
      style={({ activeTabPosition, activeTabSize }) => {
        if (!activeTabPosition || !activeTabSize || activeTabSize.width <= 0 || activeTabSize.height <= 0) {
          return {}
        }
        const { left, top } = activeTabPosition
        const { width, height } = activeTabSize
        return {
          transform: `translate3d(${left}px, ${top}px, 0)`,
          width: `${width}px`,
          height: `${height}px`,
        }
      }}
    >
      <span className="xy-tab-indicator-surface" />
    </TabsPrimitive.Indicator>
  )
}

function Tabs({
  className,
  orientation = "horizontal",
  unstyled = false,
  ...props
}: TabsPrimitive.Root.Props & { unstyled?: boolean }) {
  const activeValue = props.value != null ? String(props.value) : props.defaultValue != null ? String(props.defaultValue) : undefined
  const ctxValue = React.useMemo(
    () => ({ activeValue, orientation }),
    [activeValue, orientation]
  )
  return (
    <TabsContext.Provider value={ctxValue}>
      <TabsPrimitive.Root
        data-slot="tabs"
        data-orientation={orientation}
        orientation={orientation}
        className={cn(
          !unstyled && "group/tabs flex gap-2 data-[orientation=horizontal]:flex-col",
          className
        )}
        {...props}
      />
    </TabsContext.Provider>
  )
}

const tabsListVariants = cva(
  "group/tabs-list items-center justify-center group-data-vertical/tabs:flex-col",
  {
    variants: {
      variant: {
        default: "",
        line: "",
        segmented: "",
        "sub-segmented": "",
      },
    },
    defaultVariants: {
      variant: "line",
    },
  }
)

function TabsList({
  className,
  variant = "line",
  shape = "rounded",
  unstyled = false,
  fill = !unstyled,
  fadeStart,
  fadeEnd,
  autoFades = true,
  revealActive = true,
  ref,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants> & {
  shape?: TabsListShape
  unstyled?: boolean
  /** Distribute horizontal tabs across the available width. */
  fill?: boolean
  /** Show soft leading fade mask when horizontally scrolled past start. */
  fadeStart?: boolean
  /** Show soft trailing fade mask when horizontally scrollable further right. */
  fadeEnd?: boolean
  /** Automatically measure horizontal overflow and bidirectional edge fades when fade props are omitted. */
  autoFades?: boolean
  /** Automatically scroll the active tab into view inside the horizontal tab list. */
  revealActive?: boolean
}) {
  const resolvedVariant: TabsListVariant =
    variant === "segmented"
      ? "segmented"
      : variant === "sub-segmented"
        ? "sub-segmented"
        : "line"
  const tabsCtx = React.useContext(TabsContext)
  const internalListRef = React.useRef<HTMLDivElement>(null)
  const mergedRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      internalListRef.current = node
      if (typeof ref === "function") ref(node)
      else if (ref && "current" in ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = node
    },
    [ref]
  )
  const hasExplicitFades = fadeStart !== undefined || fadeEnd !== undefined
  const measured = useTabScrollFades({
    listRef: internalListRef,
    activeKey: tabsCtx.activeValue,
    itemSignature: String(React.Children.count(children)),
    enabled: autoFades && !hasExplicitFades && tabsCtx.orientation !== "vertical",
    revealActive,
  })
  const resolvedFadeStart = fadeStart ?? measured.fadeStart
  const resolvedFadeEnd = fadeEnd ?? measured.fadeEnd
  const scrubEnabled = tabsCtx.orientation !== "vertical" && resolvedVariant !== "line"
  const { scrubbing, scrubHandlers } = useHorizontalScrub({
    ref: internalListRef,
    itemSelector: '[role="tab"]:not([disabled]):not([aria-disabled="true"]):not([hidden])',
    activeSelector: '[aria-selected="true"]',
    enabled: scrubEnabled,
  })
  return (
    <TabsPrimitive.List
      ref={mergedRef}
      data-slot="tabs-list"
      data-variant={resolvedVariant}
      data-shape={shape}
      data-tab-fill={fill || undefined}
      data-fade-start={resolvedFadeStart ? "true" : undefined}
      data-fade-end={resolvedFadeEnd ? "true" : undefined}
      data-scrubbing={scrubbing ? "true" : undefined}
      className={cn(
        "xy-shared-tab-list xy-has-tab-indicator",
        scrubEnabled && !resolvedFadeStart && !resolvedFadeEnd && "touch-pan-y select-none",
        !unstyled && tabsListVariants({ variant: resolvedVariant }),
        className
      )}
      onPointerDown={(event) => {
        scrubHandlers.onPointerDown(event)
        onPointerDown?.(event)
      }}
      onPointerMove={(event) => {
        scrubHandlers.onPointerMove(event)
        onPointerMove?.(event)
      }}
      onPointerUp={(event) => {
        scrubHandlers.onPointerUp(event)
        onPointerUp?.(event)
      }}
      onPointerCancel={(event) => {
        scrubHandlers.onPointerCancel(event)
        onPointerCancel?.(event)
      }}
      {...props}
    >
      {children}
      <SharedTabIndicator />
    </TabsPrimitive.List>
  )
}

function TabsTrigger({ className, unstyled = false, ...props }: TabsPrimitive.Tab.Props & { unstyled?: boolean }) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "xy-shared-tab",
        !unstyled && "inline-flex flex-1 items-center justify-center gap-1.5 font-medium tracking-[-0.01em] whitespace-nowrap group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  )
}

function TabsContent({ className, unstyled = false, ...props }: TabsPrimitive.Panel.Props & { unstyled?: boolean }) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn(!unstyled && "flex-1 text-sm outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, SharedTabIndicator }
