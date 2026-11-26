import { useCallback } from "react";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { cn } from "@/design/cn";
import { LiquidTabIndicator } from "./liquid-tab-indicator";

function RadioGroup<T>({ className, children, liquidTabs = false, ...props }: RadioGroupPrimitive.Props<T> & { liquidTabs?: boolean }) {
  return <RadioGroupPrimitive data-slot="radio-group" className={cn("grid gap-2", liquidTabs && "xy-has-tab-indicator", className)} {...props}>
    {children}
    {liquidTabs && <LiquidTabIndicator />}
  </RadioGroupPrimitive>;
}

type RadioGroupItemProps<T> = RadioPrimitive.Root.Props<T> & { variant?: "default" | "segment" };

function RadioGroupItem<T>({ className, variant = "default", inputRef, children, ...props }: RadioGroupItemProps<T>) {
  const setInputRef = useCallback((node: HTMLInputElement | null) => {
    // Legacy form styles must not make Base UI's native radio visible in dialogs.
    node?.classList.add("star-sr-input");
    if (typeof inputRef === "function") inputRef(node);
    else if (inputRef) inputRef.current = node;
  }, [inputRef]);

  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      data-solid-glass={variant === "default" ? "choice" : "segment"}
      className={cn(variant === "default" &&
        "relative flex size-4 shrink-0 items-center justify-center rounded-full border border-xy-control-border outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-checked:border-xy-control-primary data-checked:bg-xy-control-primary data-checked:text-xy-accent-contrast dark:data-checked:text-xy-bg",
        className)}
      inputRef={setInputRef}
      {...props}
    >
      {variant === "default" ? (
        <RadioPrimitive.Indicator data-slot="radio-group-indicator" className="size-1.5 rounded-full bg-current" />
      ) : children}
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, RadioGroupItem };
