import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/design/cn"
import { activeState } from "@/components/shared/stateClass"
import { controlCoarseHit, controlFocus, controlPressScale } from "./control-classes"

const badgeVariants = cva(
  "inline-flex shrink-0 items-center gap-1 rounded-full border font-medium tracking-[0.02em] tabular-nums whitespace-nowrap select-none shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.06))] transition-[background-color,border-color,color] duration-(--xy-fast) ease-(--xy-ease) motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-xy-accent/25 bg-xy-accent-soft text-xy-accent",
        accent: "border-xy-accent/25 bg-xy-accent-soft text-xy-accent",
        solid: "border-xy-accent bg-xy-accent text-xy-accent-contrast shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.16))]",
        neutral: "border-xy-hairline bg-xy-surface-sunken text-xy-text-secondary",
        secondary: "border-xy-hairline bg-xy-surface-sunken text-xy-text-secondary",
        outline: "border-xy-border-strong bg-transparent text-xy-text-secondary shadow-none",
        seal: "border-xy-seal/32 bg-xy-seal/12 text-xy-seal font-semibold",
        gold: "border-xy-gold/40 bg-xy-gold/12 text-xy-gold",
        success: "border-xy-success/32 bg-xy-success/12 text-xy-success",
        warning: "border-xy-warning/35 bg-xy-warning/14 text-xy-warning",
        danger: "border-xy-danger/35 bg-xy-danger/14 text-xy-danger",
      },
      size: {
        xs: "min-h-5 px-2 text-[11px] leading-none [&_svg]:size-3",
        sm: "min-h-6 px-2.5 text-xs leading-none [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "xs",
    },
  }
)

export interface BadgeProps
  extends React.ComponentProps<"span">,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, size, ...props }: BadgeProps) {
  return (
    <span
      data-slot="badge"
      data-variant={variant ?? "secondary"}
      data-size={size ?? "xs"}
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  )
}

const filterChipVariants = cva(
  [
    "xy-chip inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border font-medium whitespace-nowrap select-none cursor-pointer outline-none",
    controlPressScale,
    controlFocus,
    controlCoarseHit,
    "disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default:
          "border-xy-border bg-xy-control-surface text-xy-text-secondary hover:border-xy-border-strong hover:text-xy-text data-[active=true]:border-xy-accent data-[active=true]:bg-xy-accent-soft data-[active=true]:text-xy-accent data-[active=true]:font-semibold",
        filter:
          "border-xy-border bg-xy-surface-sunken text-xy-text-secondary hover:border-xy-border-strong hover:text-xy-text data-[active=true]:border-xy-accent data-[active=true]:bg-xy-accent-soft data-[active=true]:text-xy-accent data-[active=true]:font-semibold",
        gold:
          "border-xy-border bg-xy-surface-sunken text-xy-text-secondary hover:border-xy-gold/55 hover:text-xy-gold data-[active=true]:border-xy-gold data-[active=true]:bg-xy-gold/14 data-[active=true]:text-xy-gold data-[active=true]:font-semibold",
        seal:
          "border-xy-border bg-xy-surface-sunken text-xy-text-secondary hover:border-xy-seal/55 hover:text-xy-seal data-[active=true]:border-xy-seal data-[active=true]:bg-xy-seal/14 data-[active=true]:text-xy-seal data-[active=true]:font-semibold",
      },
      size: {
        xs: "min-h-6 px-2.5 text-[11.5px] leading-none [&_svg]:size-3",
        sm: "min-h-7 px-3 text-xs leading-none [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "filter",
      size: "sm",
    },
  }
)

export interface ToggleChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  variant?: VariantProps<typeof filterChipVariants>["variant"]
  size?: VariantProps<typeof filterChipVariants>["size"]
}

function ToggleChip({
  active = false,
  variant = "default",
  size = "sm",
  className = "",
  type = "button",
  ...props
}: ToggleChipProps) {
  return (
    <button
      type={type}
      data-slot="badge"
      data-mode="filter"
      data-active={active ? "true" : undefined}
      aria-pressed={active}
      className={cn(filterChipVariants({ variant, size }), activeState(active), className)}
      {...props}
    />
  )
}

export interface FilterChipProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: React.ReactNode
  icon?: React.ReactNode
  dot?: boolean
  colorTone?: "gold" | "red" | "purple" | "cyan" | "green" | "blue"
  disabled?: boolean
  className?: string
  title?: string
}

function FilterChip({
  checked,
  onChange,
  label,
  icon,
  dot = true,
  colorTone,
  disabled = false,
  className = "",
  title,
}: FilterChipProps) {
  const variant = colorTone === "gold" ? "gold" : colorTone === "red" ? "seal" : "filter"
  const dotColor = checked
    ? colorTone === "gold"
      ? "bg-xy-gold"
      : colorTone === "red"
        ? "bg-xy-seal"
        : "bg-xy-accent"
    : "bg-xy-border-strong"

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      data-slot="badge"
      data-mode="filter"
      data-active={checked ? "true" : undefined}
      disabled={disabled}
      title={title}
      onClick={() => {
        if (!disabled) onChange(!checked)
      }}
      className={cn(filterChipVariants({ variant, size: "sm" }), activeState(checked), className)}
    >
      {icon && (
        <span className="text-[13px] opacity-90" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{label}</span>
      {dot && <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full transition-colors", dotColor)} />}
    </button>
  )
}

const FilterBadge = FilterChip

export { Badge, badgeVariants, FilterBadge, FilterChip, ToggleChip }
