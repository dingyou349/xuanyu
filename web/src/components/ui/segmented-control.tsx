import * as React from "react"
import { cn } from "@/design/cn"
import { activeState } from "@/components/shared/stateClass"
import { Button } from "./button"
import { LiquidTabIndicator } from "./liquid-tab-indicator"
import { RadioGroup, RadioGroupItem } from "./radio-group"

export interface SegmentedOption<T extends string = string> {
  value: T
  label: React.ReactNode
  title?: string
  disabled?: boolean
}

export interface SegmentedControlProps<T extends string = string> {
  value: T
  options: readonly SegmentedOption<T>[]
  onValueChange: (value: T) => void
  ariaLabel: string
  disabled?: boolean
  allowReselect?: boolean
  fullWidth?: boolean
  wrap?: boolean
  size?: "xs" | "sm"
  className?: string
  buttonClassName?: string
}

/**
 * 共享分段控制器：统一使用 shadcn Button + Tailwind 令牌 + 主题强调色。
 * 替代各模块零散手写的 segmented pill bar CSS。
 */
function SegmentedControl<T extends string = string>({
  value,
  options,
  onValueChange,
  ariaLabel,
  disabled = false,
  allowReselect = false,
  fullWidth = false,
  wrap = false,
  size = "xs",
  className,
  buttonClassName,
}: SegmentedControlProps<T>) {
  const buttonRefs = React.useRef<Array<HTMLButtonElement | null>>([])
  const railRef = React.useRef<HTMLDivElement | null>(null)
  const scrubRef = React.useRef<{ startX: number; moved: boolean } | null>(null)
  const [scrubbing, setScrubbing] = React.useState(false)

  function focusEnabledOption(fromIndex: number, step: 1 | -1) {
    const count = options.length
    for (let offset = 1; offset <= count; offset++) {
      const nextIndex = (fromIndex + step * offset + count) % count
      const option = options[nextIndex]
      if (option && !disabled && !option.disabled) {
        buttonRefs.current[nextIndex]?.focus()
        return
      }
    }
  }

  function focusBoundaryOption(fromEnd: boolean) {
    const indices = options.map((_, index) => index)
    if (fromEnd) indices.reverse()
    for (const index of indices) {
      const option = options[index]
      if (option && !disabled && !option.disabled) {
        buttonRefs.current[index]?.focus()
        return
      }
    }
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault()
      focusEnabledOption(index, 1)
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault()
      focusEnabledOption(index, -1)
    } else if (event.key === "Home") {
      event.preventDefault()
      focusBoundaryOption(false)
    } else if (event.key === "End") {
      event.preventDefault()
      focusBoundaryOption(true)
    }
  }

  const pickAtClientX = (clientX: number) => {
    for (let i = 0; i < buttonRefs.current.length; i++) {
      const btn = buttonRefs.current[i]
      const opt = options[i]
      if (!btn || !opt || disabled || opt.disabled) continue
      const r = btn.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right) {
        if (opt.value !== value) onValueChange(opt.value)
        return
      }
    }
  }

  return (
    <div
      ref={railRef}
      role="group"
      aria-label={ariaLabel}
      data-slot="segmented-control"
      data-scrubbing={scrubbing ? "true" : undefined}
      onPointerDown={(e) => {
        if (disabled || wrap || e.button > 0) return
        scrubRef.current = { startX: e.clientX, moved: false }
      }}
      onPointerMove={(e) => {
        const s = scrubRef.current
        if (!s || disabled || wrap) return
        if (!s.moved && Math.abs(e.clientX - s.startX) < 8) return
        if (!s.moved) {
          s.moved = true
          setScrubbing(true)
          railRef.current?.setPointerCapture?.(e.pointerId)
        }
        pickAtClientX(e.clientX)
      }}
      onPointerUp={() => {
        scrubRef.current = null
        setScrubbing(false)
      }}
      onPointerCancel={() => {
        scrubRef.current = null
        setScrubbing(false)
      }}
      className={cn(
        "xy-has-tab-indicator relative inline-flex max-w-full items-center gap-0.5 border border-xy-border bg-[var(--xy-control-track,var(--xy-surface-sunken))] p-[3px] shadow-[var(--xy-control-shadow-well)] [&:has(>_.xy-tab-indicator:not([hidden]))_[aria-pressed='true']]:border-transparent [&:has(>_.xy-tab-indicator:not([hidden]))_[aria-pressed='true']]:bg-transparent [&:has(>_.xy-tab-indicator:not([hidden]))_[aria-pressed='true']]:shadow-none",
        wrap
          ? "flex-wrap rounded-(--xy-r-card,14px)"
          : "flex-nowrap overflow-x-auto overscroll-x-contain rounded-full touch-pan-y select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        fullWidth && "flex w-full",
        className
      )}
    >
      {options.map((option, index) => {
        const active = option.value === value
        return (
          <Button
            key={option.value}
            ref={(element) => {
              buttonRefs.current[index] = element
            }}
            type="button"
            variant={active ? "secondary" : "ghost"}
            size={size}
            motionPreset="none"
            disabled={disabled || option.disabled}
            aria-pressed={active}
            title={option.title}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onClick={() => {
              if (!active || allowReselect) onValueChange(option.value)
            }}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full border border-transparent font-medium tracking-[-0.01em] transition-[color,background-color] duration-[160ms] ease-(--xy-ease-press) motion-reduce:transition-none",
              size === "xs"
                ? "h-[26px] min-h-[26px] px-3 text-xs"
                : "h-[30px] min-h-[30px] px-3.5 text-[12.5px]",
              fullWidth && "flex-1 justify-center",
              active
                ? "border-xy-border-strong bg-xy-surface-raised text-xy-accent font-semibold shadow-[var(--xy-tab-thumb-shadow,var(--xy-control-shadow-raised))] hover:border-transparent hover:bg-transparent hover:text-xy-accent"
                : "text-xy-text-secondary shadow-none hover:border-transparent hover:bg-xy-surface/55 hover:text-xy-text",
              buttonClassName
            )}
          >
            {option.label}
          </Button>
        )
      })}
      <LiquidTabIndicator />
    </div>
  )
}

export interface RadioSegmentedOption<T extends string | number> {
  value: T
  label: React.ReactNode
  ariaLabel?: string
  title?: string
  icon?: React.ReactNode
  badge?: React.ReactNode
  disabled?: boolean
}

export interface RadioSegmentedControlProps<T extends string | number> {
  value: T
  options: readonly RadioSegmentedOption<T>[]
  onChange: (value: T) => void
  label?: string
  ariaLabel?: string
  size?: "md" | "sm"
  className?: string
}

/** Shared radio-group segmented selector built on Base UI RadioGroup (`variant="segment"`). */
function RadioSegmentedControl<T extends string | number>({
  value,
  options,
  onChange,
  label,
  ariaLabel,
  size = "md",
  className = "",
}: RadioSegmentedControlProps<T>) {
  return (
    <RadioGroup
      liquidTabs
      className={cn("xy-segmented items-center", className)}
      aria-label={ariaLabel || label}
      value={value}
      onValueChange={(next) => onChange(next as T)}
    >
      {options.map((option) => {
        const isActive = option.value === value
        return (
          <RadioGroupItem
            key={String(option.value)}
            variant="segment"
            value={option.value}
            aria-label={option.ariaLabel}
            title={option.title}
            nativeButton
            render={<button type="button" />}
            disabled={option.disabled}
            className={cn("inline-flex items-center justify-center gap-1.5", size === "sm" && "text-xs", activeState(isActive))}
          >
            {option.icon && (
              <span className="opacity-90" aria-hidden="true">
                {option.icon}
              </span>
            )}
            <span>{option.label}</span>
            {option.badge && <span className="ml-0.5 text-[10px] text-xy-text-muted">{option.badge}</span>}
          </RadioGroupItem>
        )
      })}
    </RadioGroup>
  )
}

export { SegmentedControl, RadioSegmentedControl }
