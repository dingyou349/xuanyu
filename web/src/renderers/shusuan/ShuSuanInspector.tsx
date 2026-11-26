import { createContext, useContext, type ComponentPropsWithoutRef } from "react";
import { createPortal } from "react-dom";

/** null keeps the inspector in the desktop grid; on phones it lives in the sheet. */
export const ShuSuanInspectorTarget = createContext<HTMLElement | null>(null);

export function ShuSuanInspector(props: ComponentPropsWithoutRef<"aside">) {
  const target = useContext(ShuSuanInspectorTarget);
  const inspector = <aside data-workbench-inspector="pane" {...props} />;
  return target ? createPortal(inspector, target) : inspector;
}
