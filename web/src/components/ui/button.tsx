import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { m } from "motion/react"
import { cn } from "@/design/cn"
import {
  IOS_BUTTON_HOVER,
  IOS_BUTTON_TAP,
  IOS_SNAPPY_SPRING,
  toMotionSpring,
} from "@/design/motion"
import { controlCoarseHit, controlFocus, controlInvalid, controlPress } from "./control-classes"

const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center rounded-(--xy-r-control,8px) border border-transparent bg-clip-padding font-medium tracking-[-0.01em] whitespace-nowrap outline-none select-none cursor-pointer",
    controlPress,
    controlFocus,
    controlInvalid,
    "disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default:
          "xy-solid-primary border-[color-mix(in_srgb,var(--xy-control-primary)_82%,black)] bg-xy-control-primary text-xy-accent-contrast font-semibold tracking-[-0.005em] shadow-[var(--xy-control-shadow-primary)] hover:bg-[var(--xy-control-primary-hover,var(--xy-accent))] hover:border-[var(--xy-control-primary-hover,var(--xy-accent))]",
        primary:
          "xy-solid-primary border-[color-mix(in_srgb,var(--xy-control-primary)_82%,black)] bg-xy-control-primary text-xy-accent-contrast font-semibold tracking-[-0.005em] shadow-[var(--xy-control-shadow-primary)] hover:bg-[var(--xy-control-primary-hover,var(--xy-accent))] hover:border-[var(--xy-control-primary-hover,var(--xy-accent))]",
        outline:
          "border-xy-control-border bg-xy-control-surface text-xy-text shadow-[var(--xy-control-shadow-raised)] hover:border-[var(--xy-control-border-hover,var(--xy-border-strong))] hover:bg-[var(--xy-control-hover,var(--xy-surface-raised))] aria-expanded:border-xy-accent aria-expanded:bg-[var(--xy-control-picked,var(--xy-accent-soft))] aria-expanded:text-xy-accent",
        secondary:
          "border-xy-hairline bg-[color-mix(in_oklab,var(--xy-surface-sunken)_64%,var(--xy-surface-raised))] text-xy-text shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.08))] hover:border-[color-mix(in_srgb,var(--xy-accent)_34%,var(--xy-border))] hover:bg-xy-accent-soft hover:text-xy-accent aria-expanded:border-xy-border-strong aria-expanded:bg-xy-accent-soft aria-expanded:text-xy-accent",
        ghost:
          "border-transparent bg-transparent text-xy-text-secondary hover:border-xy-hairline hover:bg-[var(--xy-control-hover,var(--xy-surface-sunken))] hover:text-xy-text aria-expanded:border-xy-border aria-expanded:bg-[var(--xy-control-picked,var(--xy-accent-soft))] aria-expanded:text-xy-accent",
        destructive:
          "border-xy-danger/40 bg-xy-danger/10 text-xy-danger font-semibold shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.08))] hover:border-xy-danger hover:bg-xy-danger hover:text-xy-accent-contrast focus-visible:outline-xy-danger",
        "accent-subtle":
          "border-xy-accent/35 bg-xy-accent-soft text-xy-accent font-semibold shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.08))] hover:border-xy-accent/65 hover:bg-[color-mix(in_oklab,var(--xy-accent)_18%,transparent)]",
        link: "h-auto min-h-6 px-1 text-xy-accent underline-offset-4 hover:underline active:scale-100",
        seal:
          "border-[color-mix(in_srgb,var(--xy-seal)_78%,black)] bg-xy-seal text-xy-accent-contrast font-semibold tracking-[-0.005em] shadow-[var(--xy-control-shadow-primary)] hover:border-[color-mix(in_srgb,var(--xy-seal)_70%,black)] hover:bg-[color-mix(in_srgb,var(--xy-seal)_90%,black)]",
        gold:
          "border-xy-gold/45 bg-xy-gold/12 text-xy-gold font-semibold shadow-[inset_0_1px_0_var(--xy-specular-top,rgba(255,255,255,0.08))] hover:border-xy-gold/70 hover:bg-xy-gold/20",
        /* Non-breaking aliases mapped onto Apple Pro Studio tokens */
        "solid-glass":
          "xy-btn-solid-glass border-xy-control-border bg-xy-control-surface text-xy-text shadow-[var(--xy-control-shadow-raised)] hover:border-[var(--xy-control-border-hover,var(--xy-accent))] hover:bg-[var(--xy-control-hover,var(--xy-surface-raised))]",
        toolbar:
          "border-xy-hairline bg-xy-control-surface text-xy-text-secondary shadow-[var(--xy-control-shadow-raised)] hover:border-[var(--xy-control-border-hover,var(--xy-border-strong))] hover:bg-[var(--xy-control-hover,var(--xy-surface-raised))] hover:text-xy-text aria-pressed:border-xy-accent aria-pressed:bg-xy-accent-soft aria-pressed:text-xy-accent",
        pill:
          "rounded-full border-xy-control-border bg-xy-control-surface text-xy-text-secondary shadow-[var(--xy-control-shadow-raised)] hover:border-xy-accent hover:text-xy-accent aria-pressed:border-xy-accent aria-pressed:bg-xy-accent-soft aria-pressed:text-xy-accent aria-pressed:font-semibold",
        "glass-pill":
          "xy-ios-glass-pill rounded-full border-0 text-xy-text",
        "glass-orb":
          "xy-ios-glass-orb rounded-full border-0 p-0 text-xy-text",
      },
      size: {
        default:
          "h-(--xy-button-height) gap-2 rounded-(--xy-r-control,8px) px-3.5 text-[13px] max-md:min-h-(--xy-touch) has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: [
          "h-7 gap-1 rounded-(--xy-r-chip,7px) px-2.5 text-xs in-data-[slot=button-group]:rounded-(--xy-r-chip,7px) has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
          controlCoarseHit,
        ].join(" "),
        compact: [
          "h-(--xy-control-h-sm,32px) gap-1.5 rounded-(--xy-r-chip,7px) px-2.5 text-[12.5px] [&_svg:not([class*='size-'])]:size-3.5",
          controlCoarseHit,
        ].join(" "),
        sm: [
          "h-(--xy-control-h-sm,32px) gap-1.5 rounded-(--xy-r-chip,7px) px-3 text-[12.5px] in-data-[slot=button-group]:rounded-(--xy-r-chip,7px) has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3.5",
          controlCoarseHit,
        ].join(" "),
        md: "h-(--xy-control-h-md,40px) gap-2 rounded-(--xy-r-control,8px) px-4 text-[13.5px] font-medium max-md:min-h-(--xy-touch) has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        field:
          "min-h-(--xy-field-height) min-w-0 gap-1 rounded-(--xy-r-control,8px) px-2 py-1 text-center text-xs leading-snug whitespace-normal max-md:min-h-(--xy-touch)",
        lg: "h-(--xy-control-h-md,40px) gap-2 rounded-(--xy-r-control,8px) px-4.5 text-sm font-semibold max-md:min-h-(--xy-touch) has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5",
        xl: "h-(--xy-control-h-lg,48px) gap-2.5 rounded-full px-6 text-[15px] font-semibold has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        icon: ["size-9 rounded-(--xy-r-control,8px)", controlCoarseHit].join(" "),
        "icon-xs": [
          "size-7 rounded-(--xy-r-chip,7px) in-data-[slot=button-group]:rounded-(--xy-r-chip,7px) [&_svg:not([class*='size-'])]:size-3.5",
          controlCoarseHit,
        ].join(" "),
        "icon-sm": [
          "size-8 rounded-(--xy-r-chip,7px) in-data-[slot=button-group]:rounded-(--xy-r-chip,7px) [&_svg:not([class*='size-'])]:size-4",
          controlCoarseHit,
        ].join(" "),
        "icon-lg": "size-10 rounded-(--xy-r-control,8px) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)",
      },
    },
    compoundVariants: [
      {
        variant: "outline",
        size: "field",
        className:
          "aria-pressed:border-xy-accent aria-pressed:bg-xy-accent-soft aria-pressed:text-xy-accent aria-checked:border-xy-accent aria-checked:bg-xy-accent-soft aria-checked:text-xy-accent forced-colors:aria-pressed:[border-color:Highlight] forced-colors:aria-checked:[border-color:Highlight]",
      },
      {
        variant: "pill",
        className: "rounded-full",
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
  motionPreset = "anisotropic",
  disabled,
  render,
  children,
  "aria-busy": ariaBusy,
  ...props
}: ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    unstyled?: boolean
    loading?: boolean
    /**
     * "anisotropic" = 零 JS 运行时的 GPU CSS linear() 弹簧悬停+按压；
     * "press" = 仅按压态 CSS 弹簧（适合分段选项与高频网格按钮）；
     * "spring" = 显式启用 motion/react JS 弹簧（仅用于极少数焦点 CTA）；
     * "none" = 静态无缩放。
     */
    motionPreset?: "anisotropic" | "press" | "spring" | "none"
  }) {
  const isDisabled = Boolean(disabled || loading)
  const useJsSpring = !unstyled && variant !== "link" && !render && motionPreset === "spring"
  const cssMotionMode =
    !unstyled && variant !== "link" && motionPreset !== "none" && !useJsSpring
      ? motionPreset
      : undefined
  const motionRender = useJsSpring ? (
    <m.button
      whileHover={!isDisabled ? IOS_BUTTON_HOVER : undefined}
      whileTap={!isDisabled ? IOS_BUTTON_TAP : undefined}
      transition={toMotionSpring(IOS_SNAPPY_SPRING)}
    />
  ) : (
    render
  )

  return (
    <ButtonPrimitive
      data-slot="button"
      data-solid-glass={unstyled ? undefined : "button"}
      data-variant={unstyled ? undefined : variant}
      data-size={unstyled ? undefined : size}
      data-motion-spring={useJsSpring ? "spring" : cssMotionMode}
      render={motionRender}
      className={unstyled ? className : cn(buttonVariants({ variant, size }), className)}
      {...props}
      disabled={isDisabled}
      aria-busy={loading || ariaBusy}
    >
      {loading ? <span className="xy-spinner" aria-hidden="true" /> : null}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
