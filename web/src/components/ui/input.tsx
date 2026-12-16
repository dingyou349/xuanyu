import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/design/cn"
import { controlFocus, controlInvalid, controlWell } from "./control-classes"

function Input({ className, type, unstyled = false, ...props }: React.ComponentProps<"input"> & { unstyled?: boolean }) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      data-solid-glass={unstyled ? undefined : "field"}
      className={unstyled ? className : cn(
        "h-(--xy-field-height) w-full min-w-0 rounded-(--xy-r-control,8px) px-3 py-1 text-[13px] tabular-nums outline-none max-md:min-h-(--xy-touch) max-md:text-base",
        controlWell,
        controlFocus,
        controlInvalid,
        "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs file:font-medium file:text-xy-text placeholder:text-xy-text-muted",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
        className,
      )}
      {...props}
    />
  )
}

export { Input }
