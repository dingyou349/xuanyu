import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { cn } from "@/design/cn";
import { listenForFormReset } from "./form-reset";

/** shadcn Base UI checkbox, tuned to Horosa's compact workbench. */
function Checkbox({ className, children, unstyled = false, checked, defaultChecked, inputRef, form, onCheckedChange, ...props }: CheckboxPrimitive.Root.Props & { unstyled?: boolean }) {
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
      inputRef={setInputRef}
      form={form}
      onCheckedChange={(next, details) => {
        onCheckedChange?.(next, details);
        if (checked === undefined && !details.isCanceled) setInternalChecked(next);
      }}
      className={unstyled ? className : cn(
        "relative inline-flex size-4 shrink-0 items-center justify-center align-middle rounded-[5px] border border-xy-control-border bg-transparent text-xy-accent-contrast outline-none transition-colors",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        "data-checked:border-xy-control-primary data-checked:bg-xy-control-primary dark:data-checked:text-xy-bg aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
        className,
      )}
      {...props}
    >
      {unstyled ? children : (
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="grid place-content-center text-current">
          <CheckIcon className="size-3" aria-hidden="true" />
        </CheckboxPrimitive.Indicator>
      )}
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
