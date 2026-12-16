import { useRef } from "react";
import { Ellipsis } from "lucide-react";
import { cn } from "@/design/cn";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { TabNavigation, type TabNavigationProps } from "../ui/tab-navigation";
import type { TabsListShape, TabsListVariant } from "../ui/tabs";
import { useTabScrollFades } from "../ui/useTabScrollFades";

export type InspectorTabStripVariant = "auto" | TabsListVariant;

export type InspectorTabStripProps<T extends string> = Omit<TabNavigationProps<T>, "variant" | "shape"> & {
  className?: string;
  /**
   * Apple HIG tiered grammar:
   * - `"auto"` (default): `<= 5` items render as precision segmented control (`rounded`), `>= 6` items render as borderless hairline `line` tabs with overflow picker.
   * - Explicit `"line" | "segmented" | "sub-segmented"` overrides auto selection.
   */
  variant?: InspectorTabStripVariant;
  shape?: TabsListShape;
};

/** Keep every reading tab reachable in narrow panes and sheets. Panel ownership stays with the caller. */
export function InspectorTabStrip<T extends string>({
  className,
  variant = "auto",
  shape = "rounded",
  ...navigation
}: InspectorTabStripProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const { items, value, onValueChange, "aria-label": label } = navigation;
  const resolvedVariant: TabsListVariant =
    variant === "auto" ? (items.length <= 5 ? "segmented" : "line") : variant;
  const itemSignature = `${resolvedVariant}:${items.map((item) => item.value).join("|")}`;
  const { overflow } = useTabScrollFades({
    rootRef: root,
    activeKey: value,
    itemSignature,
  });

  return <div className={cn("flex min-w-0 items-center gap-1", className)} data-tab-overflow={overflow ? "true" : undefined} ref={root}>
    <div className="min-w-0 flex-1 overflow-hidden">
      <TabNavigation {...navigation} variant={resolvedVariant} shape={shape} />
    </div>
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
