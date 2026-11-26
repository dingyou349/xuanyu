import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/design/cn"
import { controlFocus, controlInvalid, controlInvalidDark } from "./control-classes"

function Input({ className, type, unstyled = false, ...props }: React.ComponentProps<"input"> & { unstyled?: boolean }) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-solid-glass={unstyled ? undefined : "field"}
      className={unstyled ? className : cn(
        "h-(--xy-field-height) w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none max-md:min-h-(--xy-touch) md:text-sm",
        "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 dark:bg-input/30 dark:disabled:bg-input/80",
        controlFocus, controlInvalid, controlInvalidDark,
        className
      )}
      {...props}
    />
  )
}

export { Input }
