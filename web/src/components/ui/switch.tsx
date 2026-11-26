import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "@/design/cn";

/** shadcn Base UI switch with the workbench's existing two sizes. */
function Switch({ className, size = "default", unstyled = false, ...props }: SwitchPrimitive.Root.Props & { size?: "sm" | "default"; unstyled?: boolean }) {
  const small = size === "sm";
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-solid-glass={unstyled ? undefined : "choice"}
      data-size={size}
      className={unstyled ? className : cn(
        "relative inline-flex shrink-0 cursor-pointer items-center rounded-full border border-[color:var(--xy-control-border,var(--xy-border))] bg-xy-surface-raised p-0.5 outline-none transition-colors before:absolute before:-inset-y-3 before:-inset-x-1 before:content-['']",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:bg-xy-control-primary data-checked:border-[color:var(--xy-control-primary,var(--xy-border))] data-disabled:cursor-not-allowed data-disabled:opacity-50",
        small ? "h-5 w-9" : "h-6 w-11",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={unstyled ? undefined : cn(
          "pointer-events-none block shrink-0 rounded-full bg-xy-text-muted shadow-sm transition-transform data-checked:bg-xy-accent-contrast dark:data-checked:bg-xy-bg",
          small ? "size-3.5 data-checked:translate-x-4" : "size-[18px] data-checked:translate-x-5",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
