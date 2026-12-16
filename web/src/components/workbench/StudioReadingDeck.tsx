import { useId, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { TabsListShape } from "@/components/ui/tabs";
import { cn } from "../../design/cn";
import { InspectorTabStrip, type InspectorTabStripVariant } from "./InspectorTabStrip";

export interface StudioReadingTabItem<T extends string = string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

export interface StudioReadingDeckProps<T extends string = string> {
  hero?: ReactNode;
  tabs?: readonly StudioReadingTabItem<T>[];
  activeTab?: T;
  onTabChange?: (next: T) => void;
  tabsAriaLabel?: string;
  tabsVariant?: InspectorTabStripVariant;
  tabsShape?: TabsListShape;
  children: ReactNode;
  proSwitchPrompt?: {
    text: string;
    buttonLabel?: string;
    onSwitch: () => void;
  };
  className?: string;
  ariaLabel?: string;
  testId?: string;
}

/** Unified right-column reading deck with optional hero card, adaptive tab strip, and pro-mode CTA. */
export function StudioReadingDeck<T extends string = string>({
  hero,
  tabs,
  activeTab,
  onTabChange,
  tabsAriaLabel = "解读页签",
  tabsVariant = "auto",
  tabsShape = "rounded",
  children,
  proSwitchPrompt,
  className,
  ariaLabel,
  testId,
}: StudioReadingDeckProps<T>) {
  const idPrefix = useId();
  const hasTabs = Boolean(tabs && tabs.length > 0 && activeTab !== undefined && onTabChange);
  const resolvedTabs = hasTabs
    ? tabs!.map((item) => ({
        ...item,
        id: `${idPrefix}-tab-${item.value}`,
        controlsId: `${idPrefix}-panel-${item.value}`,
      }))
    : undefined;

  return (
    <div
      className={cn("xy-reading-deck flex min-w-0 flex-col gap-2.5", className)}
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {hero}
      {resolvedTabs && activeTab !== undefined && onTabChange ? (
        <InspectorTabStrip
          aria-label={tabsAriaLabel}
          variant={tabsVariant}
          shape={tabsShape}
          value={activeTab}
          onValueChange={onTabChange}
          items={resolvedTabs}
        />
      ) : null}
      {hasTabs ? (
        <div
          role="tabpanel"
          id={`${idPrefix}-panel-${activeTab}`}
          aria-labelledby={`${idPrefix}-tab-${activeTab}`}
        >
          {children}
        </div>
      ) : (
        children
      )}
      {proSwitchPrompt ? (
        <div className="xy-reading-pro-cta flex items-center justify-between gap-2.5 border-0 border-t border-xy-hairline bg-transparent px-1 pt-3 pb-1 text-[12.5px] text-xy-text-secondary">
          <span>{proSwitchPrompt.text}</span>
          <Button type="button" size="xs" variant="outline" onClick={proSwitchPrompt.onSwitch}>
            <span>{proSwitchPrompt.buttonLabel ?? "切换专业研盘"}</span>
            <ArrowRight size={13} aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export interface StudioReadingCardProps {
  eyebrow?: ReactNode;
  title?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function StudioReadingCard({ eyebrow, title, extra, children, className }: StudioReadingCardProps) {
  return (
    <section
      className={cn(
        "xy-reading-card flex min-w-0 flex-col gap-2.5 border-0 border-t border-xy-hairline first:border-t-0 first:pt-1.5 rounded-none bg-transparent px-1 py-3.5",
        className,
      )}
    >
      {eyebrow || title || extra ? (
        <header className="xy-reading-card-head flex items-center justify-between gap-2">
          <div className="min-w-0">
            {eyebrow ? (
              <div className="xy-inspector-eyebrow text-[11.5px] font-medium tracking-[0.04em] text-xy-accent">
                {eyebrow}
              </div>
            ) : null}
            {title ? (
              <h4 className="xy-reading-card-title m-0 font-serif text-[15px] font-semibold text-xy-text">
                {title}
              </h4>
            ) : null}
          </div>
          {extra}
        </header>
      ) : null}
      {children}
    </section>
  );
}
