import { useCallback, useEffect, useState } from "react";

/** Respect canceled resets, including those canceled by a later event listener. */
export function listenForFormReset(form: HTMLFormElement, onReset: () => void) {
  let active = true;
  const pending = new Set<() => void>();
  const reset = (event: Event) => {
    const ownerWindow = form.ownerDocument.defaultView;
    let handled = false;
    const cleanup = () => {
      ownerWindow?.removeEventListener("reset", onWindowReset);
      pending.delete(cleanup);
    };
    const finish = () => {
      if (handled) return;
      handled = true;
      cleanup();
      if (active && !event.defaultPrevented) onReset();
    };
    const onWindowReset = (bubbled: Event) => {
      if (bubbled === event) finish();
    };
    // Register after existing handlers so they can cancel the reset while
    // preserving synchronous form.reset() when propagation reaches window.
    ownerWindow?.addEventListener("reset", onWindowReset);
    pending.add(cleanup);
    queueMicrotask(() => {
      // A stopped event will never reach window, so finish after propagation.
      finish();
    });
  };
  form.addEventListener("reset", reset);
  return () => {
    active = false;
    form.removeEventListener("reset", reset);
    pending.forEach((cleanup) => cleanup());
  };
}

/** Keep uncontrolled checkbox/switch wrappers in sync with native form reset. */
export function useFormReset(defaultChecked: boolean, controlled: boolean | undefined) {
  const [checked, setChecked] = useState(defaultChecked);
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const inputRef = useCallback((node: HTMLInputElement | null) => {
    // Opt out of legacy native-checkbox resets, including their !important sizes.
    node?.classList.add("star-sr-input");
    setInput(node);
  }, []);

  useEffect(() => {
    if (input) input.defaultChecked = controlled ?? defaultChecked;
  }, [input, controlled, defaultChecked]);

  useEffect(() => {
    const form = input?.form;
    if (!form || controlled !== undefined) return;
    return listenForFormReset(form, () => setChecked(defaultChecked));
  }, [input, defaultChecked, controlled]);

  return { checked: controlled ?? checked, setChecked, inputRef };
}
