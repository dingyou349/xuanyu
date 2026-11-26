/**
 * 承载原语：`ui/tabs`（shadcn Tabs / TabsList / TabsTrigger / TabsContent，
 * 底层 @base-ui/react/tabs）。三种外观（line / card / segmented）全部落在
 * `data-active:` 变体上，不额外输出 `.xy-tabs` 类——该类名属于页签导航栏的
 * 样式钩子，两套实现混用会与页面级后代选择器冲突。
 */
import React, { Children, isValidElement, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { cn } from "../../design/cn";
import type { XQBaseProps, XQSize } from "./types";

export interface XQTabItem {
  key: string;
  label: ReactNode;
  children?: ReactNode;
  disabled?: boolean;
}

export interface XQTabPaneProps extends XQBaseProps {
  tab: ReactNode;
  key: string;
  disabled?: boolean;
}

export function XQTabPane({ children }: XQTabPaneProps) {
  return <>{children}</>;
}

export interface XQTabsProps extends XQBaseProps {
  label?: string;
  "aria-label"?: string;
  activeKey?: string;
  defaultActiveKey?: string;
  onChange?: (activeKey: string) => void;
  items?: XQTabItem[];
  size?: XQSize;
  type?: "line" | "card" | "segmented";
  orientation?: "horizontal" | "vertical";
  tabBarExtraContent?: ReactNode;
  animated?: boolean;
}

export function XQTabs({
  label,
  "aria-label": ariaLabel,
  activeKey,
  defaultActiveKey,
  onChange,
  items,
  type = "line",
  orientation = "horizontal",
  size = "default",
  tabBarExtraContent,
  animated = false,
  className = "",
  children,
  ...rest
}: XQTabsProps) {
  // Parse items from either `items` prop or `children` (XQTabs.TabPane)
  const tabItems: XQTabItem[] = [];

  if (items && Array.isArray(items)) {
    tabItems.push(...items);
  } else if (children) {
    Children.forEach(children, (child) => {
      if (isValidElement(child)) {
        const props = child.props as any;
        const key = String(child.key || props.key || "");
        tabItems.push({
          key,
          label: props.tab,
          children: props.children,
          disabled: props.disabled,
        });
      }
    });
  }

  const effectiveDefaultKey = defaultActiveKey || tabItems.find((item) => !item.disabled)?.key;
  const [uncontrolledKey, setUncontrolledKey] = React.useState(effectiveDefaultKey);
  const selectedKey = activeKey === undefined ? uncontrolledKey : activeKey;

  // Preserve the workbench's immediate selection and skip disabled tabs.
  const handleTabNavigation = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const forward = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
    const backward = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    if (![forward, backward, "Home", "End"].includes(event.key)) return;
    const enabled = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
      .filter((tab) => tab.getAttribute("aria-disabled") !== "true");
    if (!enabled.length) return;
    const current = enabled.indexOf(event.target as HTMLButtonElement);
    const next = event.key === "Home" ? 0 : event.key === "End" ? enabled.length - 1
      : event.key === forward ? (current + 1 + enabled.length) % enabled.length
        : (current - 1 + enabled.length) % enabled.length;
    event.preventDefault();
    event.stopPropagation();
    enabled[next].focus();
  };

  const isSegmented = type === "segmented";
  const isCard = type === "card";

  const sizeClasses = {
    small: "text-xs h-7 px-2.5",
    default: "text-xs h-8 px-3",
    large: "text-sm h-9 px-4",
  }[size];

  return (
    <Tabs
      unstyled
      value={activeKey}
      defaultValue={effectiveDefaultKey}
      onValueChange={(value) => {
        if (typeof value !== "string") return;
        if (activeKey === undefined) setUncontrolledKey(value);
        onChange?.(value);
      }}
      orientation={orientation}
      className={cn("w-full min-w-0 flex flex-col", className)}
      {...rest}
    >
      <div className={orientation === "vertical" ? "xy-tabs-vertical-wrap" : "mb-3 flex min-w-0 items-center gap-2 border-b border-xy-border"}>
        <TabsList
          unstyled
          fill
          activateOnFocus
          onKeyDownCapture={handleTabNavigation}
          aria-label={label || ariaLabel}
          className={cn(
            orientation === "vertical" ? "xy-tabs-vertical-list" : "flex flex-1 items-center gap-1",
            isSegmented && "bg-xy-surface-sunken p-0.5 rounded-lg border border-xy-border",
            isCard && "gap-0.5"
          )}
        >
          {tabItems.map((item) => (
              <TabsTrigger
                unstyled
                key={item.key}
                value={item.key}
                disabled={item.disabled}
                className={cn(
                "inline-flex items-center justify-center font-medium whitespace-nowrap transition-all duration-150 select-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-xy-focus",
                "disabled:opacity-40 disabled:pointer-events-none aria-disabled:opacity-40 aria-disabled:pointer-events-none",
                orientation === "vertical" ? "xy-tabs-vertical-trigger" : sizeClasses,
                // Line Style
                type === "line" && orientation === "horizontal" && [
                  "relative text-xy-text-muted hover:text-xy-text pb-2.5 border-b-2 border-transparent -mb-[1px]",
                  "data-active:text-xy-accent data-active:border-xy-accent font-semibold",
                ],
                // Segmented Style
                isSegmented && [
                  "rounded-md text-xy-text-secondary hover:text-xy-text",
                  "data-active:bg-xy-surface-raised data-active:text-xy-text data-active:shadow-sm font-semibold",
                ],
                // Card Style
                isCard && [
                  "rounded-t-lg border-t border-x border-transparent text-xy-text-muted hover:text-xy-text",
                  "data-active:bg-xy-surface data-active:border-xy-border data-active:text-xy-text -mb-[1px]",
                ]
              )}
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {tabBarExtraContent ? (
          <div className="inline-flex items-center shrink-0 ml-auto pb-1">
            {tabBarExtraContent}
          </div>
        ) : null}
      </div>

      {tabItems.map((item) => (
        <TabsContent
          unstyled
          key={item.key}
          value={item.key}
          keepMounted
          className="focus-visible:outline-none flex-1 outline-none"
        >
          {animated || selectedKey === item.key ? item.children : null}
        </TabsContent>
      ))}
    </Tabs>
  );
}

XQTabs.TabPane = XQTabPane;
