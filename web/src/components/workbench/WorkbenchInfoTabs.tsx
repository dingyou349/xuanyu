import { useId, useState, type ReactNode } from "react";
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
  const [tabDir, setTabDir] = useState<"forward" | "backward" | undefined>(undefined);
  const items = props.items.map(item => ({ ...item, id: item.id ?? `${id}-tab-${item.value}`,
    controlsId: item.controlsId ?? `${id}-panel-${item.value}` }));
  const handleChange = (next: T) => {
    const prevIdx = items.findIndex((item) => item.value === props.value);
    const nextIdx = items.findIndex((item) => item.value === next);
    if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx) {
      setTabDir(nextIdx > prevIdx ? "forward" : "backward");
    }
    props.onChange(next);
  };

  return <>
    <InspectorTabStrip aria-label={props.label} value={props.value} variant={props.variant} shape={props.shape}
      onValueChange={handleChange} items={items} />
    {items.map(item => <div key={item.value} id={item.controlsId} role="tabpanel" aria-labelledby={item.id}
      data-slot="tabs-content" data-tab-dir={item.value === props.value ? tabDir : undefined}
      className={cn("mt-2 min-w-0", panelClassName)} hidden={item.value !== props.value}>{item.value === props.value ? children : null}</div>)}
  </>;
}
