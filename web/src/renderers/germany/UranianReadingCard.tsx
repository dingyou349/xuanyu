import type { ReactNode } from "react";

/** One independently persistent card in the reference dial's right-hand tabs. */
export function UranianReadingCard({ id, openPanels, onOpen, label, summary, children }: {
  id: string; openPanels: string[]; onOpen: (id: string, open: boolean) => void;
  label?: string; summary: ReactNode; children: ReactNode;
}) {
  const open = openPanels.includes(id);
  return <details aria-label={label} open={open} onToggle={event => {
    if (event.target === event.currentTarget && event.currentTarget.open !== open)
      onOpen(id, event.currentTarget.open);
  }}><summary>{summary}</summary>{children}</details>;
}
