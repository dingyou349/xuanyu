// Adapted from ReUI Base UI Number Field, MIT, Copyright (c) 2025 Keenthemes Inc.
// Registry: https://reui.io/r/base-nova/number-field.json
"use client"

import type { ComponentProps, ReactNode } from "react"
import { createContext, useContext, useEffect, useId, useRef, useState } from "react"
import { NumberField as NumberFieldPrimitive } from "@base-ui/react/number-field"
import type { VariantProps } from "class-variance-authority"
import { cva } from "class-variance-authority"

import { cn } from "@/design/cn"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import {MinusIcon,PlusIcon} from "lucide-react"
import "./number-field.css"

type NumberDraftInputProps = Omit<ComponentProps<typeof Input>, "value" | "defaultValue" | "onChange" | "min" | "max" | "type"> & {
  value: number
  min?: number
  max?: number
  onValueChange?: (value: number) => void
  onCommit?: (value: number) => void
  commitOn?: "blur" | "enter"
}

/** String drafts retain signs/decimals. Domain callers own live vs confirmed updates. */
function NumberDraftInput({ value, min = -Infinity, max = Infinity, step = 1, onValueChange, onCommit, commitOn = "blur", onBlur, onKeyDown, ...props }: NumberDraftInputProps) {
  const [text, setText] = useState(String(value))
  const dirty = useRef(false)
  const emitted = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (emitted.current === value) { emitted.current = undefined; return }
    setText(String(value)); dirty.current = false
  }, [value])
  const parse = (draft: string) => /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(draft.trim()) ? Number(draft) : NaN
  const commit = () => {
    if (!dirty.current) return
    dirty.current = false
    const parsed = parse(text)
    if (!Number.isFinite(parsed)) { setText(String(value)); return }
    const next = Math.max(min, Math.min(max, parsed))
    setText(String(next))
    if (onValueChange && next !== value) { emitted.current = next; onValueChange(next) }
    onCommit?.(next)
  }
  return <Input {...props} type="text" inputMode={props.inputMode ?? "decimal"} role="spinbutton"
    aria-valuemin={Number.isFinite(min) ? min : undefined} aria-valuemax={Number.isFinite(max) ? max : undefined}
    aria-valuenow={Number.isFinite(parse(text)) ? parse(text) : undefined} value={text}
    onChange={event => {
      const draft = event.currentTarget.value
      dirty.current = true
      setText(draft)
      const parsed = parse(draft)
      if (Number.isFinite(parsed) && parsed >= min && parsed <= max && onValueChange) { emitted.current = parsed; onValueChange(parsed) }
    }}
    onBlur={event => { if (commitOn === "blur") commit(); onBlur?.(event) }}
    onKeyDown={event => {
      onKeyDown?.(event)
      if (event.defaultPrevented || props.readOnly) return
      if (event.key === "Enter") { event.preventDefault(); commit() }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault()
        const amount = Number(step), parsed = parse(text)
        if (!Number.isFinite(amount) || amount <= 0) return
        const next = Math.max(min, Math.min(max, (Number.isFinite(parsed) ? parsed : value) + (event.key === "ArrowUp" ? amount : -amount)))
        dirty.current = true; setText(String(next))
        if (onValueChange) { emitted.current = next; onValueChange(next) }
      }
    }} />
}

const NumberFieldContext = createContext<{
  fieldId: string
  size: "sm" | "default" | "lg"
} | null>(null)

const numberFieldGroupVariants = cva(
  "relative flex w-full justify-between overflow-hidden border border-xy-control-border bg-xy-surface-sunken text-xy-text shadow-[var(--xy-control-shadow-well)] transition-[background-color,border-color,box-shadow] duration-[130ms] ease-(--xy-ease-snap) hover:not-data-disabled:border-[var(--xy-control-border-hover,var(--xy-border-strong))] focus-within:bg-xy-surface-raised focus-within:border-xy-accent focus-within:shadow-[inset_0_1px_0_var(--xy-specular-top)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--xy-control-focus,var(--xy-focus)) data-disabled:pointer-events-none data-disabled:opacity-45 data-disabled:shadow-none aria-invalid:border-xy-danger focus-within:has-aria-invalid:border-xy-danger focus-within:has-aria-invalid:outline-xy-danger",
  {
    variants: {
      size: {
        sm: "h-8 rounded-sm text-[12.5px]",
        default: "h-9 rounded-md text-[13px]",
        lg: "h-10 rounded-md text-sm",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

const numberFieldButtonVariants = cva(
  "relative flex shrink-0 cursor-pointer items-center justify-center bg-xy-control-surface text-xy-text-secondary transition-[background-color,color] duration-[110ms] ease-(--xy-ease-snap) pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 hover:bg-[var(--xy-control-hover,var(--xy-surface-raised))] hover:text-xy-text active:bg-xy-accent-soft active:text-xy-accent first:border-r first:border-xy-border last:border-l last:border-xy-border",
  {
    variants: {
      size: {
        sm: ["px-2", "[&_svg:not([class*='size-'])]:size-3.5"],
        default: ["px-2.5", "[&_svg:not([class*='size-'])]:size-4"],
        lg: ["px-3", "[&_svg:not([class*='size-'])]:size-4"],
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

const numberFieldInputVariants = cva(
  "w-full min-w-0 flex-1 bg-transparent text-center tabular-nums outline-none",
  {
    variants: {
      size: {
        sm: "px-2 py-0.5",
        default: "px-2.5 py-1",
        lg: "px-2.5 py-1.5",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

function NumberField({
  id,
  className,
  size = "default",
  ...props
}: NumberFieldPrimitive.Root.Props &
  VariantProps<typeof numberFieldGroupVariants>) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  const sizeValue = size ?? "default"

  return (
    <NumberFieldContext.Provider value={{ fieldId, size: sizeValue }}>
      <NumberFieldPrimitive.Root
        className={cn("flex w-full flex-col items-start gap-2", className)}
        data-size={sizeValue}
        data-slot="number-field"
        id={fieldId}
        {...props}
      />
    </NumberFieldContext.Provider>
  )
}

function NumberFieldGroup({
  className,
  size: sizeProp,
  ...props
}: NumberFieldPrimitive.Group.Props &
  Partial<VariantProps<typeof numberFieldGroupVariants>>) {
  const context = useContext(NumberFieldContext)
  if (!context) {
    throw new Error(
      "NumberFieldGroup must be used within a NumberField component."
    )
  }
  const size = sizeProp ?? context.size

  return (
    <NumberFieldPrimitive.Group
      className={cn(numberFieldGroupVariants({ size }), className)}
      data-slot="number-field-group"
      data-solid-glass="field"
      {...props}
    />
  )
}

function NumberFieldDecrement({
  className,
  size: sizeProp,
  children,
  ...props
}: NumberFieldPrimitive.Decrement.Props &
  Partial<VariantProps<typeof numberFieldButtonVariants>> & {
    children?: React.ReactNode
  }) {
  const context = useContext(NumberFieldContext)
  if (!context) {
    throw new Error(
      "NumberFieldDecrement must be used within a NumberField component."
    )
  }
  const size = sizeProp ?? context.size

  return (
    <NumberFieldPrimitive.Decrement
      className={cn(
        numberFieldButtonVariants({ size }),
        "rounded-s-lg border-e-0",
        className
      )}
      data-slot="number-field-decrement"
      {...props}
    >
      {children ?? (
        <MinusIcon aria-hidden="true" />
      )}
    </NumberFieldPrimitive.Decrement>
  )
}

function NumberFieldIncrement({
  className,
  size: sizeProp,
  children,
  ...props
}: NumberFieldPrimitive.Increment.Props &
  Partial<VariantProps<typeof numberFieldButtonVariants>> & {
    children?: ReactNode
  }) {
  const context = useContext(NumberFieldContext)
  if (!context) {
    throw new Error(
      "NumberFieldIncrement must be used within a NumberField component."
    )
  }
  const size = sizeProp ?? context.size

  return (
    <NumberFieldPrimitive.Increment
      className={cn(
        numberFieldButtonVariants({ size }),
        "rounded-e-lg border-s-0",
        className
      )}
      data-slot="number-field-increment"
      {...props}
    >
      {children ?? (
        <PlusIcon aria-hidden="true" />
      )}
    </NumberFieldPrimitive.Increment>
  )
}

function NumberFieldInput({
  className,
  size: sizeProp,
  ...props
}: NumberFieldPrimitive.Input.Props &
  Partial<VariantProps<typeof numberFieldInputVariants>>) {
  const context = useContext(NumberFieldContext)
  if (!context) {
    throw new Error(
      "NumberFieldInput must be used within a NumberField component."
    )
  }
  const size = sizeProp ?? context.size

  return (
    <NumberFieldPrimitive.Input
      className={cn(numberFieldInputVariants({ size }), className)}
      data-slot="number-field-input"
      {...props}
    />
  )
}

function NumberFieldScrubArea({
  className,
  label,
  ...props
}: NumberFieldPrimitive.ScrubArea.Props & {
  label: string
}) {
  const context = useContext(NumberFieldContext)
  if (!context) {
    throw new Error(
      "NumberFieldScrubArea must be used within a NumberField component for accessibility."
    )
  }

  return (
    <NumberFieldPrimitive.ScrubArea
      className={cn("flex cursor-ew-resize", className)}
      data-slot="number-field-scrub-area"
      {...props}
    >
      <Label className="cursor-ew-resize" htmlFor={context.fieldId}>
        {label}
      </Label>
      <NumberFieldPrimitive.ScrubAreaCursor className="drop-shadow-[0_1px_1px_#0008] filter">
        <CursorGrowIcon />
      </NumberFieldPrimitive.ScrubAreaCursor>
    </NumberFieldPrimitive.ScrubArea>
  )
}

function CursorGrowIcon(props: React.ComponentProps<"svg">) {
  return (
    <svg
      fill="currentColor"
      height="14"
      stroke="currentColor"
      viewBox="0 0 24 14"
      width="26"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M19.5 5.5L6.49737 5.51844V2L1 6.9999L6.5 12L6.49737 8.5L19.5 8.5V12L25 6.9999L19.5 2V5.5Z" />
    </svg>
  )
}

export {
  NumberDraftInput,
  NumberField,
  NumberFieldScrubArea,
  NumberFieldDecrement,
  NumberFieldIncrement,
  NumberFieldGroup,
  NumberFieldInput,
}
