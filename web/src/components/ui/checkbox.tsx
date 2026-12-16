import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { cn } from "@/design/cn";
import { controlCoarseHit, controlFocus, controlInvalid } from "./control-classes";
import { listenForFormReset } from "./form-reset";

/** Horological Micro-Bevel checkbox: 4px codex recessed well + crisp vector check & indeterminate support. */
function Checkbox({
  className,
  children,
  unstyled = false,
  checked,
  defaultChecked,
  indeterminate = false,
  inputRef,
  form,
  onCheckedChange,
  ...props
}: CheckboxPrimitive.Root.Props & { unstyled?: boolean }) {
  const [internalChecked, setInternalChecked] = useState(defaultChecked ?? false);
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const setInputRef = useCallback((node: HTMLInputElement | null) => {
    node?.classList.add("star-sr-input");
    setInput(node);
    if (typeof inputRef === "function") inputRef(node);
    else if (inputRef) inputRef.current = node;
  }, [inputRef]);

  useLayoutEffect(() => {
    if (input && (checked !== undefined || defaultChecked !== undefined)) {
      input.defaultChecked = checked ?? defaultChecked ?? false;
    }
  }, [input, checked, defaultChecked]);

  useEffect(() => {
    if (!input?.form || checked !== undefined) return;
    return listenForFormReset(input.form, () => setInternalChecked(defaultChecked ?? false));
  }, [input, checked, defaultChecked, form]);

  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      data-solid-glass={unstyled ? undefined : "choice"}
      checked={checked ?? internalChecked}
      indeterminate={indeterminate}
      inputRef={setInputRef}
      form={form}
      onCheckedChange={(next, details) => {
        onCheckedChange?.(next, details);
        if (checked === undefined && !details.isCanceled) setInternalChecked(next);
      }}
      className={unstyled ? className : cn(
        "relative inline-flex size-[18px] shrink-0 cursor-pointer items-center justify-center align-middle rounded-[var(--xy-radius-codex,4px)] border border-xy-control-border bg-xy-surface-sunken text-xy-accent-contrast shadow-[var(--xy-control-shadow-well)] outline-none",
        "transition-[background-color,border-color,box-shadow,scale,transform] duration-[130ms] ease-(--xy-ease-snap) active:not-data-disabled:scale-[0.92] motion-reduce:transition-none motion-reduce:active:scale-100",
        "hover:not-data-disabled:not-data-checked:not-data-indeterminate:border-xy-accent hover:not-data-disabled:not-data-checked:not-data-indeterminate:bg-xy-surface-raised",
        "data-checked:border-xy-control-primary data-checked:bg-xy-control-primary data-checked:shadow-[var(--xy-control-shadow-primary)] dark:data-checked:text-xy-bg data-checked:hover:not-data-disabled:border-[var(--xy-control-primary-hover)] data-checked:hover:not-data-disabled:bg-[var(--xy-control-primary-hover)]",
        "data-indeterminate:border-xy-control-primary data-indeterminate:bg-xy-control-primary data-indeterminate:shadow-[var(--xy-control-shadow-primary)] dark:data-indeterminate:text-xy-bg data-indeterminate:hover:not-data-disabled:border-[var(--xy-control-primary-hover)] data-indeterminate:hover:not-data-disabled:bg-[var(--xy-control-primary-hover)]",
        "data-disabled:cursor-not-allowed data-disabled:opacity-45 data-disabled:shadow-none",
        controlFocus,
        controlInvalid,
        controlCoarseHit,
        "pointer-coarse:before:content-none",
        className,
      )}
      {...props}
    >
      {unstyled ? children : (
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="grid place-content-center text-current">
          {indeterminate ? (
            <MinusIcon className="size-3 stroke-[2.5]" aria-hidden="true" />
          ) : (
            <CheckIcon className="size-3 stroke-[2.5]" aria-hidden="true" />
          )}
        </CheckboxPrimitive.Indicator>
      )}
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
