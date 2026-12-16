import * as React from "react"
import { ChevronRight } from "lucide-react"
import { cn } from "@/design/cn"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible"
import "./disclosure.css"

export interface DisclosureProps extends Omit<React.ComponentProps<"details">, "title"> {
  summary: React.ReactNode
  trailing?: React.ReactNode
  chevronPosition?: "left" | "right"
  surface?: "card" | "plain"
  summaryClassName?: string
  bodyClassName?: string
}

/**
 * 原生 `<details>` / `<summary>` 折叠披露原语（Modern Web `::details-content` + `interpolate-size`），
 * 零 JS 即可被浏览器 `Ctrl+F` 页内搜索命中并自动展开。
 */
export function Disclosure({
  summary,
  trailing,
  chevronPosition = "right",
  surface = "card",
  className,
  summaryClassName,
  bodyClassName,
  children,
  ...props
}: DisclosureProps) {
  const chevron = (
    <ChevronRight className="xy-disclosure-chevron size-3.5" aria-hidden="true" />
  )
  return (
    <details
      data-slot="disclosure"
      data-surface={surface}
      className={cn("xy-disclosure", className)}
      {...props}
    >
      <summary className={cn("xy-disclosure-summary", summaryClassName)}>
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {chevronPosition === "left" ? chevron : null}
          <span className="min-w-0 flex-1 truncate">{summary}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {trailing}
          {chevronPosition === "right" ? chevron : null}
        </span>
      </summary>
      <div className={cn("xy-disclosure-body", bodyClassName)}>{children}</div>
    </details>
  )
}

export interface CollapsibleDisclosureProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  heading: React.ReactNode
  trailing?: React.ReactNode
  className?: string
  bodyClassName?: string
  children: React.ReactNode
}

/** 需保留 `<h3>` 等标题语义时使用的可控折叠披露变体（基于 Base UI Collapsible）。 */
export function CollapsibleDisclosure({
  open,
  defaultOpen,
  onOpenChange,
  heading,
  trailing,
  className,
  bodyClassName,
  children,
}: CollapsibleDisclosureProps) {
  return (
    <Collapsible
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={onOpenChange}
      className={cn("xy-disclosure", className)}
    >
      <CollapsibleTrigger className="xy-disclosure-summary">
        <span className="min-w-0 flex-1 text-left">{heading}</span>
        <span className="flex shrink-0 items-center gap-2">
          {trailing}
          <ChevronRight className="xy-disclosure-chevron size-3.5" aria-hidden="true" />
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent className={cn("xy-disclosure-body", bodyClassName)}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}
