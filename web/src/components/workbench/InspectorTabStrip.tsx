import { useLayoutEffect, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import { cn } from "@/design/cn";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { TabNavigation, type TabNavigationProps } from "../ui/tab-navigation";
import { revealWorkbenchItem } from "./revealWorkbenchTab";

/** Keep every reading tab reachable in narrow panes and sheets. Panel ownership stays with the caller. */
export function InspectorTabStrip<T extends string>({ className, ...navigation }: TabNavigationProps<T> & { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const { items, value, onValueChange, "aria-label": label } = navigation;

  useLayoutEffect(() => {
    const host = root.current;
    const list = host?.querySelector<HTMLElement>('[role="tablist"]');
    if (!host || !list) return;
    const measure = () => setOverflow(list.scrollWidth > list.clientWidth + 1);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    observer.observe(list);
    return () => observer.disconnect();
  }, [items]);

  useLayoutEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('[role="tablist"]');
    const selected = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (list && selected) revealWorkbenchItem(selected, list);
  }, [value, overflow]);

  return <div className={cn("flex min-w-0 items-center gap-1", className)} ref={root}>
    <div className="min-w-0 flex-1 overflow-hidden"><TabNavigation {...navigation} /></div>
    {overflow && <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="shrink-0 max-[767px]:min-h-(--xy-touch) max-[767px]:min-w-(--xy-touch)"
        aria-label={`${label ?? "信息"} · 更多页签`} title="更多页签" type="button"><Ellipsis aria-hidden="true" /></Button>} />
      <DropdownMenuContent className="w-48 max-w-full" aria-label="更多页签">
        {items.map(item => <DropdownMenuItem key={item.value} disabled={item.disabled}
          className="aria-[current=true]:font-semibold aria-[current=true]:text-xy-accent"
          aria-current={item.value === value ? "true" : undefined} onClick={() => onValueChange(item.value)}>
          {item.label}
        </DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>}
  </div>;
}
