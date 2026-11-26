"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/design/cn"
import { createLiquidTabIndicator } from "./liquid-tab-motion.js"

const SharedTabIndicator = createLiquidTabIndicator(React, TabsPrimitive)

function Tabs({
  className,
  orientation = "horizontal",
  unstyled = false,
  ...props
}: TabsPrimitive.Root.Props & { unstyled?: boolean }) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        !unstyled && "group/tabs flex gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  )
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center group-data-vertical/tabs:flex-col",
  {
    variants: {
      variant: {
        default: "",
        line: "",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function TabsList({
  className,
  variant = "default",
  unstyled = false,
  fill = !unstyled,
  children,
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants> & {
  unstyled?: boolean
  /** Distribute horizontal tabs across the available width. */
  fill?: boolean
}) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      data-tab-fill={fill || undefined}
      className={cn("xy-shared-tab-list xy-has-tab-indicator", !unstyled && tabsListVariants({ variant }), className)}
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
        !unstyled && "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start disabled:pointer-events-none aria-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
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

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }
