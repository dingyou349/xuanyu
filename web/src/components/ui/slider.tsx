import * as React from "react"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { m } from "motion/react"
import { cn } from "@/design/cn"
import { SLIDER_LENS_ACTIVE, SLIDER_LENS_REST } from "@/design/motion"
import { controlCoarseHit } from "./control-classes"
import lensStyles from "./slider-lens.module.css"

/**
 * Apple Liquid Magnifying-Lens Slider ("放大成透镜"):
 * Recessed precision guide rail + dial bead that expands into a translucent
 * optical magnifying lens (scaleX 1.42 / scaleY 1.24, anisotropic X/Y springs)
 * while held or dragged, refracting the underlying progress track.
 */
function Slider<Value extends number | readonly number[]>({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  thumbLabel,
  thumbLabels,
  thumbValueText,
  disabled,
  ...props
}: SliderPrimitive.Root.Props<Value> & { thumbLabel?: string; thumbLabels?: string[]; thumbValueText?: string }) {
  const [activeThumb, setActiveThumb] = React.useState<number | null>(null)

  const _values = Array.isArray(value)
    ? value
    : typeof value === "number"
      ? [value]
      : Array.isArray(defaultValue)
        ? defaultValue
        : typeof defaultValue === "number" ? [defaultValue] : [min]

  return (
    <SliderPrimitive.Root
      className={cn("data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full", className)}
      data-slot="slider"
      data-motion-spring="lens"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      thumbAlignment="center"
      {...props}
    >
      <SliderPrimitive.Control
        data-slot="slider-control"
        className="relative flex min-h-8 max-md:min-h-(--xy-touch) w-full touch-none items-center select-none data-disabled:opacity-45 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-40 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col"
      >
        <SliderPrimitive.Track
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
          return (
            <SliderPrimitive.Thumb
              data-slot="slider-thumb"
              data-lens-active={isLens ? "true" : "false"}
              key={index}
              aria-label={thumbLabels?.[index] ?? thumbLabel}
              aria-valuetext={thumbValueText}
              onPointerDown={() => {
                if (!disabled) setActiveThumb(index)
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
