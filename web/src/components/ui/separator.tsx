"use client"

import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { cn } from "@/design/cn"

function Separator({
  className,
  orientation = "horizontal",
  variant = "default",
  ...props
}: SeparatorPrimitive.Props & { variant?: "default" | "strong" | "vernier" }) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      data-variant={variant === "default" ? undefined : variant}
      orientation={orientation}
      className={cn(
        "shrink-0",
        variant === "vernier"
          ? "xy-vernier-divider"
          : [
              "data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch",
              variant === "strong" ? "bg-xy-border-strong" : "bg-xy-hairline",
            ],
        className
      )}
      {...props}
    />
  )
}

export { Separator }
