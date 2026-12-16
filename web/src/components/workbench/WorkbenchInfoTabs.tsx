import { useId, type ReactNode } from "react";
import { cn } from "@/design/cn";
import { InspectorTabStrip, type InspectorTabStripProps } from "./InspectorTabStrip";

// Keep every tab reachable in the narrow information column, including by keyboard.
export function WorkbenchInfoTabs<T extends string>({ children, panelClassName, ...props }: Omit<InspectorTabStripProps<T>, "aria-label" | "onValueChange"> & {
  children: ReactNode;
  panelClassName?: string;
  label?: string;
  onChange: (value: T) => void;
}) {
  const id = useId();
  const items = props.items.map(item => ({ ...item, id: item.id ?? `${id}-tab-${item.value}`,
    controlsId: item.controlsId ?? `${id}-panel-${item.value}` }));

  return <>
    <InspectorTabStrip aria-label={props.label} value={props.value} variant={props.variant} shape={props.shape}
      onValueChange={props.onChange} items={items} />
    {items.map(item => <div key={item.value} id={item.controlsId} role="tabpanel" aria-labelledby={item.id}
      data-slot="tabs-content" className={cn("mt-2 min-w-0", panelClassName)} hidden={item.value !== props.value}>{item.value === props.value ? children : null}</div>)}
  </>;
}
