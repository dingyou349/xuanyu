import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/design/cn"
import { controlFocus, controlInvalid, controlInvalidDark } from "./control-classes"

const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,opacity,scale] duration-(--xy-fast) ease-(--xy-ease) outline-none select-none max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    controlFocus, controlInvalid, controlInvalidDark,
  ],
  {
    variants: {
      variant: {
        default: "xy-solid-primary",
        "solid-glass": "xy-btn-solid-glass",
        gold: "xy-btn-gold",
        outline:
          "border-xy-control-border bg-xy-control-surface text-xy-text hover:border-xy-accent hover:bg-[var(--xy-control-hover,var(--xy-surface))] hover:text-xy-accent aria-expanded:border-xy-accent aria-expanded:bg-[var(--xy-control-picked,var(--xy-surface))] aria-expanded:text-xy-accent",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-[var(--xy-control-hover,var(--muted))] hover:text-foreground aria-expanded:bg-[var(--xy-control-picked,var(--muted))] aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-xy-accent underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-(--xy-button-height) gap-2 px-[18px] text-[15px] font-semibold has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-[min(var(--radius-md),12px)] px-3 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        field: "min-h-(--xy-field-height) min-w-0 gap-1 px-1.5 py-1 text-center text-xs leading-snug whitespace-normal",
        lg: "h-12 gap-2 px-6 text-base has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-10",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12",
      },
    },
    compoundVariants: [
      {
        variant: "outline",
        size: "field",
        className: "aria-pressed:border-xy-accent aria-pressed:bg-xy-accent-soft aria-pressed:text-xy-accent aria-checked:border-xy-accent aria-checked:bg-xy-accent-soft aria-checked:text-xy-accent forced-colors:aria-pressed:[border-color:Highlight] forced-colors:aria-checked:[border-color:Highlight]",
      },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  unstyled = false,
  loading = false,
  disabled,
  children,
  "aria-busy": ariaBusy,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & { unstyled?: boolean; loading?: boolean }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-solid-glass={unstyled ? undefined : "button"}
      data-variant={unstyled ? undefined : variant}
      data-size={unstyled ? undefined : size}
      className={unstyled ? className : cn(buttonVariants({ variant, size }), className)}
      {...props}
      disabled={disabled || loading}
      aria-busy={loading || ariaBusy}
    >
      {loading ? <span className="xy-spinner" aria-hidden="true" /> : null}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
