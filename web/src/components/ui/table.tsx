import * as React from "react"
import { cn } from "@/design/cn"

function Table({ className, containerProps, density = "default", stickyHeader = false, stickyFirstColumn = false, wrap = false, fitToPane = false, ...props }: React.ComponentProps<"table"> & {
  containerProps?: React.ComponentProps<"div">
  density?: "default" | "compact" | "dense"
  stickyHeader?: boolean
  stickyFirstColumn?: boolean
  wrap?: boolean
  /** Use the available width for short columns, including in a narrow workbench pane. */
  fitToPane?: boolean
}) {
  const scrollLabel = !fitToPane ? props["aria-label"] : undefined
  const { className: containerClass, ...containerRest } = containerProps ?? {}
  return (
    <div
      data-slot="table-container"
      data-solid-glass="frame"
      data-table-scroll=""
      className={cn("relative w-full overflow-x-auto", containerClass)}
      role={scrollLabel ? "region" : undefined}
      tabIndex={scrollLabel ? 0 : undefined}
      aria-label={scrollLabel ? `${scrollLabel}表格，可滚动` : undefined}
      {...containerRest}
    >
      <table
        data-slot="table"
        data-density={density}
        data-sticky-header={stickyHeader || undefined}
        data-sticky-first-column={stickyFirstColumn || undefined}
        data-wrap={wrap || undefined}
        data-table-fit={fitToPane || undefined}
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
