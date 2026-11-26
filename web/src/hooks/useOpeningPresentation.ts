import { useState } from "react";

/** Choose the presentation on open and hold it until the next opening. */
export function useOpeningPresentation(open: boolean, value: boolean): boolean {
  const [presentation, setPresentation] = useState({ open, value });
  if (open !== presentation.open) {
    const next = { open, value: open ? value : presentation.value };
    setPresentation(next);
    return next.value;
  }
  return presentation.value;
}
