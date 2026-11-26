import { useCallback, useEffect, useState } from "react";
import { listenForFormReset } from "../ui/form-reset";
export { listenForFormReset } from "../ui/form-reset";

/** Keep the compatibility wrappers in sync with native form reset for uncontrolled values. */
export function useFormReset(defaultChecked: boolean, controlled: boolean | undefined) {
  const [checked, setChecked] = useState(defaultChecked);
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const inputRef = useCallback((node: HTMLInputElement | null) => {
    // Opt out of the legacy native-checkbox reset, including its !important sizes.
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
