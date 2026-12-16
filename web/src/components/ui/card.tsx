import * as React from "react"
import { m, type HTMLMotionProps } from "motion/react"
import { cn } from "@/design/cn"
import { INTERACTIVE_CARD_HOVER, INTERACTIVE_CARD_TAP, PRESS_SPRING, toMotionSpring } from "@/design/motion"
import { SectionHeader } from "@/components/shared/SectionHeader"
import { DIVIDER_B, PANEL_SHELL, SURFACE_TONES } from "@/components/shared/surfaces"
import type { SharedBaseProps, SharedSurfaceTone } from "@/components/shared/types"

const MOTION_CARD_TAGS = {
  div: m.div,
  section: m.section,
  article: m.article,
} as const

export type CardElevation = "base" | "raised" | "sunken"

function Card({
  className,
  as: Tag = "div",
  size = "default",
  frame = "default",
  tone = "default",
  elevation = "base",
  interactive = false,
  unstyled = false,
  variant = unstyled ? "default" : "solid-glass",
  ...props
}: React.ComponentProps<"div"> & {
  as?: "div" | "section" | "article"
  size?: "default" | "sm"
  frame?: "default" | "song"
  tone?: "default" | "accent" | "muted" | "sunken"
  elevation?: CardElevation
  interactive?: boolean
  variant?: "default" | "solid-glass"
  unstyled?: boolean
}) {
  const effectiveElevation: CardElevation =
    tone === "sunken" || tone === "muted" ? "sunken" : elevation

  const cardClassName = unstyled ? className : cn(
    "group/card flex flex-col gap-(--card-spacing) overflow-hidden rounded-(--xy-r-card,14px) border py-(--card-spacing) text-sm shadow-[var(--xy-shadow-instrument)] transition-[border-color,background-color,box-shadow] duration-[180ms] ease-(--xy-ease-press) motion-reduce:transition-none [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-(--xy-r-card,14px) *:[img:last-child]:rounded-b-(--xy-r-card,14px)",
    tone === "default" && effectiveElevation === "base" && "border-xy-hairline bg-xy-surface text-xy-text",
    tone === "default" && effectiveElevation === "raised" && "border-xy-border bg-xy-surface-raised text-xy-text",
    tone === "default" && effectiveElevation === "sunken" && "border-xy-hairline bg-xy-surface-sunken text-xy-text",
    tone === "accent" && "border-xy-accent bg-xy-accent-soft text-xy-text",
    tone === "muted" && "border-xy-hairline bg-xy-surface-sunken text-xy-text-secondary",
    tone === "sunken" && "border-xy-hairline bg-xy-surface-sunken text-xy-text",
    interactive && "hover:border-[color-mix(in_srgb,var(--xy-accent)_36%,var(--xy-border-strong))] hover:bg-xy-surface-raised hover:shadow-[var(--xy-shadow-floating)] cursor-pointer",
    className
  )

  if (interactive && !unstyled) {
    const MotionTag = MOTION_CARD_TAGS[Tag] as React.ComponentType<HTMLMotionProps<"div">>
    return (
      <MotionTag
        data-slot="card"
        data-solid-glass={variant === "solid-glass" ? "card" : undefined}
        data-size={size}
        data-tone={tone !== "default" ? tone : undefined}
        data-elevation={effectiveElevation !== "base" ? effectiveElevation : undefined}
        data-frame={frame === "song" ? "song" : undefined}
        data-motion-spring="press"
        whileHover={INTERACTIVE_CARD_HOVER}
        whileTap={INTERACTIVE_CARD_TAP}
        transition={toMotionSpring(PRESS_SPRING)}
        className={cardClassName}
        {...(props as HTMLMotionProps<"div">)}
      />
    )
  }

  return (
    <Tag
      data-slot="card"
      data-solid-glass={variant === "solid-glass" ? "card" : undefined}
      data-size={size}
      data-tone={tone !== "default" ? tone : undefined}
      data-elevation={effectiveElevation !== "base" ? effectiveElevation : undefined}
      data-frame={frame === "song" ? "song" : undefined}
      className={cardClassName}
      {...props}
    />
  )
}

const Surface = Card

function CardHeader({ className, unstyled = false, ...props }: React.ComponentProps<"div"> & { unstyled?: boolean }) {
  return (
    <div
      data-slot="card-header"
      className={unstyled ? className : cn(
        "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-(--xy-r-card,14px) px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        "font-sans text-base leading-snug font-semibold tracking-[-0.02em] text-xy-text group-data-[size=sm]/card:text-sm",
        className
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm leading-relaxed text-xy-text-secondary", className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props}
    />
  )
}

function CardContent({ className, unstyled = false, ...props }: React.ComponentProps<"div"> & { unstyled?: boolean }) {
  return (
    <div
      data-slot="card-content"
      className={unstyled ? className : cn("px-(--card-spacing)", className)}
      {...props}
    />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-(--xy-r-card,14px) border-t border-xy-hairline bg-xy-surface-sunken/70 p-(--card-spacing)",
        className
      )}
      {...props}
    />
  )
}

export interface SurfaceCardProps extends SharedBaseProps {
  tone?: "default" | "accent" | "muted"
  elevation?: CardElevation
  title?: React.ReactNode
  extra?: React.ReactNode
  compact?: boolean
  hoverable?: boolean
}

function SurfaceCard({
  tone = "default",
  elevation = "base",
  title,
  extra,
  compact = false,
  hoverable = false,
  className = "",
  children,
  ...rest
}: SurfaceCardProps) {
  const hasHeader = Boolean(title || extra)
  return (
    <Card
      variant="solid-glass"
      tone={tone}
      elevation={elevation}
      interactive={hoverable}
      size={compact ? "sm" : "default"}
      className={cn("xy-card gap-0 py-0", `xy-tone-${tone}`, className)}
      {...rest}
    >
      {hasHeader ? (
        <CardHeader className={cn(DIVIDER_B, compact ? "px-3 py-2" : "px-4 py-3")}>
          <SectionHeader title={title} action={extra} truncateTitle className="items-center" />
        </CardHeader>
      ) : null}
      <CardContent className={cn(compact ? "p-3 text-xs" : "p-4 text-xs")}>{children}</CardContent>
    </Card>
  )
}

export interface SurfacePanelProps extends SharedBaseProps {
  tone?: SharedSurfaceTone
}

function SurfacePanel({ tone = "default", className = "", children, ...rest }: SurfacePanelProps) {
  return (
    <Card
      variant="solid-glass"
      data-xy-tone={tone}
      className={cn("xy-panel gap-0 py-0", PANEL_SHELL, SURFACE_TONES[tone], className)}
      {...rest}
    >
      {children}
    </Card>
  )
}

export {
  Card,
  Surface,
  CardHeader,
  CardTitle,
  CardDescription,
  CardAction,
  CardContent,
  CardFooter,
  SurfaceCard,
  SurfacePanel,
}
