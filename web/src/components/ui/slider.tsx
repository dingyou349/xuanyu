import * as React from "react"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { m } from "motion/react"
import { cn } from "@/design/cn"
import {
  createInterruptibleScalar,
  type InterruptibleScalarController,
} from "@/design/interruptibleMotion"
import { IOS_SHEET_SPRING, REDUCED_MOTION, SLIDER_LENS_ACTIVE, SLIDER_LENS_REST } from "@/design/motion"
import { controlCoarseHit } from "./control-classes"
import lensStyles from "./slider-lens.module.css"

const SLIDER_MAX_OVERPULL = 9

function sliderRubberBand(excess: number): number {
  if (excess <= 0) return 0
  return SLIDER_MAX_OVERPULL * (1 - 1 / (1 + excess / 28))
}

/**
 * Apple Liquid Magnifying-Lens Slider ("放大成透镜"):
 * Recessed precision guide rail + optical magnifying lens thumb + 0%/100% damped
 * rubber-band overpull + floating Liquid Glass readout capsule while dragging.
 */
function Slider<Value extends number | readonly number[]>({
  className,
  defaultValue,
  value,
  onValueChange,
  min = 0,
  max = 100,
  thumbLabel,
  thumbLabels,
  thumbValueText,
  showValueBubble = true,
  formatValue,
  disabled,
  ...props
}: SliderPrimitive.Root.Props<Value> & {
  thumbLabel?: string
  thumbLabels?: string[]
  thumbValueText?: string
  showValueBubble?: boolean
  formatValue?: (val: number) => string
}) {
  const [activeThumb, setActiveThumb] = React.useState<number | null>(null)
  const [uncontrolledVals, setUncontrolledVals] = React.useState<readonly number[]>(() =>
    Array.isArray(defaultValue)
      ? defaultValue
      : typeof defaultValue === "number"
        ? [defaultValue]
        : [min],
  )

  const controlRef = React.useRef<HTMLDivElement | null>(null)
  const trackRef = React.useRef<HTMLDivElement | null>(null)
  const overpullCtrlRef = React.useRef<InterruptibleScalarController | null>(null)
  if (!overpullCtrlRef.current) overpullCtrlRef.current = createInterruptibleScalar(0)
  const draggingRef = React.useRef(false)

  const _values: readonly number[] = Array.isArray(value)
    ? value
    : typeof value === "number"
      ? [value]
      : uncontrolledVals

  const applyOverpull = React.useCallback((px: number, active: boolean) => {
    const el = controlRef.current
    if (!el) return
    if (Math.abs(px) < 0.08 && !active) {
      delete el.dataset.overpull
      el.style.removeProperty("--xy-slider-overpull-x")
      el.style.removeProperty("--xy-slider-stretch-x")
      el.style.removeProperty("--xy-slider-stretch-y")
      el.style.removeProperty("--xy-slider-origin")
      return
    }
    if (active) el.dataset.overpull = "true"
    else delete el.dataset.overpull
    const abs = Math.abs(px)
    const stretchX = 1 + abs / 240
    const stretchY = Math.max(0.92, 1 - abs / 360)
    el.style.setProperty("--xy-slider-origin", px < 0 ? "left center" : "right center")
    el.style.setProperty("--xy-slider-overpull-x", `${px.toFixed(2)}px`)
    el.style.setProperty("--xy-slider-stretch-x", stretchX.toFixed(4))
    el.style.setProperty("--xy-slider-stretch-y", stretchY.toFixed(4))
  }, [])

  React.useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (!draggingRef.current) return
      const track = trackRef.current
      if (!track) return
      const rect = track.getBoundingClientRect()
      if (rect.width <= 0) return
      let pull = 0
      if (e.clientX < rect.left) {
        pull = -sliderRubberBand(rect.left - e.clientX)
      } else if (e.clientX > rect.right) {
        pull = sliderRubberBand(e.clientX - rect.right)
      }
      if (Math.abs(pull) > 0.05 || Math.abs(overpullCtrlRef.current?.getValue() ?? 0) > 0.05) {
        overpullCtrlRef.current?.drive(pull)
        applyOverpull(pull, Math.abs(pull) > 0.05)
      }
    }

    const settleOverpull = () => {
      if (!draggingRef.current) return
      draggingRef.current = false
      setActiveThumb(null)
      const ctrl = overpullCtrlRef.current
      if (!ctrl) return
      const current = ctrl.getValue()
      const reduced = typeof window !== "undefined" && (window.matchMedia?.(REDUCED_MOTION).matches ?? false)
      if (reduced || Math.abs(current) < 0.2) {
        ctrl.snap(0)
        applyOverpull(0, false)
        return
      }
      ctrl.animateTo(0, {
        spring: IOS_SHEET_SPRING,
        reduced: false,
        onUpdate: (v) => applyOverpull(v, true),
        onComplete: () => applyOverpull(0, false),
      })
    }

    window.addEventListener("pointermove", onWinMove, { passive: true })
    window.addEventListener("pointerup", settleOverpull, { passive: true })
    window.addEventListener("pointercancel", settleOverpull, { passive: true })
    return () => {
      window.removeEventListener("pointermove", onWinMove)
      window.removeEventListener("pointerup", settleOverpull)
      window.removeEventListener("pointercancel", settleOverpull)
    }
  }, [applyOverpull])

  React.useEffect(() => {
    const ctrl = overpullCtrlRef.current
    return () => ctrl?.dispose()
  }, [])

  const formatReadout = (val: number) => {
    if (thumbValueText) return thumbValueText
    if (formatValue) return formatValue(val)
    return Number.isInteger(val) ? String(val) : val.toFixed(1)
  }

  return (
    <SliderPrimitive.Root
      className={cn("data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full", className)}
      data-slot="slider"
      data-motion-spring="lens"
      defaultValue={defaultValue}
      value={value}
      onValueChange={(next, details) => {
        if (value === undefined) {
          setUncontrolledVals(Array.isArray(next) ? next : [next as number])
        }
        onValueChange?.(next, details)
      }}
      min={min}
      max={max}
      disabled={disabled}
      thumbAlignment="center"
      {...props}
    >
      <SliderPrimitive.Control
        ref={controlRef}
        data-slot="slider-control"
        onPointerDown={(e) => {
          if (disabled) return
          if (overpullCtrlRef.current?.isAnimating()) overpullCtrlRef.current.grab()
          draggingRef.current = true
          if (_values.length === 1) {
            setActiveThumb(0)
          } else if (trackRef.current) {
            const rect = trackRef.current.getBoundingClientRect()
            const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) : 0
            const clickedVal = min + ratio * (max - min)
            let nearest = 0
            let bestDist = Infinity
            _values.forEach((v, idx) => {
              const d = Math.abs(v - clickedVal)
              if (d < bestDist) {
                bestDist = d
                nearest = idx
              }
            })
            setActiveThumb(nearest)
          }
        }}
        className={cn(
          lensStyles.elasticControl,
          "relative flex min-h-8 max-md:min-h-(--xy-touch) w-full touch-none items-center select-none data-disabled:opacity-45 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        )}
      >
        <SliderPrimitive.Track
          ref={trackRef}
          data-slot="slider-track"
          className="relative grow overflow-hidden rounded-full border border-xy-border/70 bg-[var(--xy-control-track,var(--xy-surface-sunken))] shadow-[var(--xy-control-shadow-well)] select-none data-[orientation=horizontal]:h-[5px] data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-[5px]"
        >
          <SliderPrimitive.Indicator
            data-slot="slider-range"
            className="bg-xy-control-primary select-none data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          />
        </SliderPrimitive.Track>
        {Array.from({ length: _values.length }, (_, index) => {
          const isLens = !disabled && activeThumb === index
          const currentVal = _values[index] ?? min
          return (
            <SliderPrimitive.Thumb
              data-slot="slider-thumb"
              data-lens-active={isLens ? "true" : "false"}
              key={index}
              aria-label={thumbLabels?.[index] ?? thumbLabel}
              aria-valuetext={thumbValueText}
              onPointerDown={() => {
                if (!disabled) {
                  setActiveThumb(index)
                  draggingRef.current = true
                }
              }}
              onPointerUp={() => setActiveThumb((cur) => (cur === index ? null : cur))}
              onPointerCancel={() => setActiveThumb((cur) => (cur === index ? null : cur))}
              onLostPointerCapture={() => setActiveThumb((cur) => (cur === index ? null : cur))}
              onBlur={() => setActiveThumb((cur) => (cur === index ? null : cur))}
              className={cn(
                lensStyles.thumbHit,
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-(--xy-control-focus,var(--xy-focus)) rounded-full",
                "disabled:pointer-events-none disabled:opacity-45",
                controlCoarseHit,
              )}
            >
              {showValueBubble && isLens && (
                <span className={lensStyles.valueBubble} data-slot="slider-value-bubble" aria-hidden="true">
                  {formatReadout(currentVal)}
                </span>
              )}
              <m.span
                aria-hidden="true"
                data-slot="slider-lens"
                data-lens-active={isLens ? "true" : "false"}
                className={lensStyles.thumbLens}
                initial={false}
                animate={isLens ? SLIDER_LENS_ACTIVE : SLIDER_LENS_REST}
              />
            </SliderPrimitive.Thumb>
          )
        })}
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
