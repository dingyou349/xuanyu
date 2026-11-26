import * as React from "react"
import { cn } from "@/design/cn"
import { controlFocus, controlInvalid } from "./control-classes"

type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
  /** Numeric sizes retain the native multi-row select behavior. */
  size?: "sm" | "default" | number
  /** Preserve existing control layout while migrating legacy screens. */
  unstyled?: boolean
}

function NativeSelect({ className, size = "default", unstyled = false, onKeyDown, ...props }: NativeSelectProps) {
  const nativeSize = typeof size === "number" ? size : undefined
  const isListbox = Boolean(props.multiple) || (nativeSize !== undefined && nativeSize > 1)
  const dropdown = isListbox ? undefined : ""
  const handleKeyDown = (event: React.KeyboardEvent<HTMLSelectElement>) => {
    onKeyDown?.(event)
    // Let the browser dismiss its picker before the enclosing dialog handles Escape.
    if (!isListbox && event.key === "Escape" && globalThis.CSS?.supports?.("selector(:open)") && event.currentTarget.matches(":open")) {
      event.stopPropagation()
    }
  }
  if (unstyled) {
    return <select data-slot="native-select" data-native-dropdown={dropdown} className={className} size={nativeSize} onKeyDown={handleKeyDown} {...props} />
  }
  return (
    <div
      data-slot="native-select-wrapper"
      data-size={typeof size === "number" ? undefined : size}
      className={cn("group/native-select relative w-fit has-[select:disabled]:opacity-50", className)}
    >
      <select
        data-slot="native-select"
        data-native-dropdown={dropdown}
        data-solid-glass="field"
        data-size={typeof size === "number" ? undefined : size}
        size={nativeSize}
        onKeyDown={handleKeyDown}
        className={cn(
          "w-full min-w-0 rounded-lg border border-input bg-transparent py-1 pl-2.5 text-base md:text-sm transition-colors outline-none select-none max-md:min-h-(--xy-touch)",
          "selection:bg-primary selection:text-primary-foreground disabled:pointer-events-none disabled:cursor-not-allowed dark:bg-input/30 dark:hover:bg-input/50",
          controlFocus, controlInvalid,
          isListbox ? "h-auto appearance-auto pr-2.5" : "h-(--xy-field-height) data-[size=sm]:h-7",
        )}
        {...props}
      />
    </div>
  )
}

function NativeSelectOption({ className, ...props }: React.ComponentProps<"option">) {
  return <option data-slot="native-select-option" className={cn("bg-[Canvas] text-[CanvasText]", className)} {...props} />
}

function NativeSelectOptGroup({ className, ...props }: React.ComponentProps<"optgroup">) {
  return <optgroup data-slot="native-select-optgroup" className={cn("bg-[Canvas] text-[CanvasText]", className)} {...props} />
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption }
