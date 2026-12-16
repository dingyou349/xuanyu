import type { KeyboardEvent, ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import electionStyles from "../shared/astro-event-workbench.module.css";

export function ElectionTabs({ value, onChange, items, label, noWrap = false, children }: {
  value: string;
  onChange: (next: string) => void;
  items: readonly (readonly [string, string])[];
  label: string;
  noWrap?: boolean;
  children: ReactNode;
}) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const last = buttons.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    onChange(items[next][0]);
    buttons[next].focus();
  };
  const resolvedVariant = noWrap || items.length >= 6 ? "line" : "segmented";
  return (
    <Tabs unstyled style={{ minWidth: 0, display: "grid", gap: 10 }} value={value} onValueChange={next => { if (typeof next === "string") onChange(next); }}>
      <TabsList variant={resolvedVariant} shape="rounded" fill aria-label={label} onKeyDownCapture={handleKeyDown} className={electionStyles.tabList}>
        {items.map(([key, title]) => <TabsTrigger key={key} value={key} className={electionStyles.tabTrigger}>{title}</TabsTrigger>)}
      </TabsList>
      <TabsContent unstyled value={value} style={{ display: "grid", gap: 10, minWidth: 0 }}>{children}</TabsContent>
    </Tabs>
  );
}
