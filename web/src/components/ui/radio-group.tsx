import { useCallback } from "react";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { cn } from "@/design/cn";
import { controlCoarseHit, controlFocus } from "./control-classes";
import { LiquidTabIndicator } from "./liquid-tab-indicator";

function RadioGroup<T>({ className, children, liquidTabs = false, ...props }: RadioGroupPrimitive.Props<T> & { liquidTabs?: boolean }) {
  return (
    <RadioGroupPrimitive data-slot="radio-group" className={cn(liquidTabs && "xy-has-tab-indicator", className)} {...props}>
      {children}
      {liquidTabs && <LiquidTabIndicator />}
    </RadioGroupPrimitive>
  );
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
      className={cn(
        variant === "default" && [
          "relative flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-xy-control-border bg-xy-surface-sunken shadow-[var(--xy-control-shadow-well)] outline-none",
          "transition-[background-color,border-color,box-shadow,scale,transform] duration-[130ms] ease-(--xy-ease-snap) active:not-data-disabled:scale-[0.92] motion-reduce:transition-none motion-reduce:active:scale-100",
          "hover:not-data-disabled:not-data-checked:not-data-indeterminate:border-xy-accent hover:not-data-disabled:not-data-checked:not-data-indeterminate:bg-xy-surface-raised",
          "data-checked:border-xy-control-primary data-checked:bg-xy-control-primary data-checked:text-xy-accent-contrast data-checked:shadow-[var(--xy-control-shadow-primary)] dark:data-checked:text-xy-bg data-checked:hover:not-data-disabled:border-[var(--xy-control-primary-hover)] data-checked:hover:not-data-disabled:bg-[var(--xy-control-primary-hover)]",
          "data-disabled:cursor-not-allowed data-disabled:opacity-45 data-disabled:shadow-none",
          controlFocus,
          controlCoarseHit,
          "pointer-coarse:before:content-none",
        ],
        className,
      )}
      inputRef={setInputRef}
      {...props}
    >
      {variant === "default" ? (
        <RadioPrimitive.Indicator data-slot="radio-group-indicator" className="size-[7px] rounded-full bg-current" />
      ) : children}
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, RadioGroupItem };
