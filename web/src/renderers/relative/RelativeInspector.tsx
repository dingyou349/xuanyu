import { createContext, useContext, useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

type InspectorTarget = { target: HTMLElement | null; onAvailable: (available: boolean) => void };

/** On a phone the same inspector is hosted in the workbench's details sheet. */
export const RelativeInspectorTarget = createContext<InspectorTarget | null>(null);

export function RelativeInspector({ children }: { children: ReactNode }) {
  const context = useContext(RelativeInspectorTarget);
  const available = Boolean(children);
  const onAvailable = context?.onAvailable;
  useEffect(() => {
    onAvailable?.(available);
    return () => onAvailable?.(false);
  }, [available, onAvailable]);
  if (!children) return null;
  return context?.target ? createPortal(children, context.target) : <>{children}</>;
}
