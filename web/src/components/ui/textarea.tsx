import * as React from "react"
import { cn } from "@/design/cn"
import { controlFocus, controlInvalid, controlWell } from "./control-classes"

function Textarea({ className, unstyled = false, ...props }: React.ComponentProps<"textarea"> & { unstyled?: boolean }) {
  return (
    <textarea
      data-slot="textarea"
      data-solid-glass={unstyled ? undefined : "field"}
      className={unstyled ? className : cn(
        "flex field-sizing-content min-h-[76px] w-full rounded-(--xy-r-control,8px) px-3 py-2 text-[13px] leading-relaxed outline-none placeholder:text-xy-text-muted max-md:text-base",
        controlWell,
        controlFocus,
        controlInvalid,
        "disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
