import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/design/cn"

const alertVariants = cva(
  "group/alert relative grid w-full gap-0.5 rounded-(--xy-r-card,14px) border px-3 py-2.5 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "border-xy-hairline bg-xy-surface text-xy-text",
        info: "border-xy-info/32 bg-xy-info/10 text-xy-text",
        warning: "border-xy-warning/35 bg-xy-warning/10 text-xy-warning",
        destructive:
          "border-xy-danger/40 bg-xy-danger/10 text-xy-danger *:data-[slot=alert-description]:text-xy-danger *:[svg]:text-current",
      },
    },
    defaultVariants: { variant: "default" },
  }
)

function Alert({
  className,
  variant,
  unstyled = false,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants> & { unstyled?: boolean }) {
  return (
    <div
      data-slot="alert"
      data-solid-glass={unstyled ? undefined : "alert"}
      role="alert"
      className={unstyled ? className : cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "font-medium text-xy-text group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-xy-accent",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm text-balance text-xy-text-secondary md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-xy-text [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="alert-action" className={cn("absolute top-2 right-2", className)} {...props} />
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
