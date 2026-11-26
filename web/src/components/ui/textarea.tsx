import * as React from "react"
import { cn } from "@/design/cn"
import { controlFocus, controlInvalid, controlInvalidDark } from "./control-classes"

function Textarea({ className, unstyled = false, ...props }: React.ComponentProps<"textarea"> & { unstyled?: boolean }) {
  return (
    <textarea
      data-slot="textarea"
      data-solid-glass={unstyled ? undefined : "field"}
      className={unstyled ? className : cn(
        "flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-base transition-colors outline-none placeholder:text-muted-foreground md:text-sm",
        "disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 dark:bg-input/30 dark:disabled:bg-input/80",
        controlFocus, controlInvalid, controlInvalidDark,
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
