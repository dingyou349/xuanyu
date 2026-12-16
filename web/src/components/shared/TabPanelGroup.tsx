import React, { Children, isValidElement, useRef, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger, type TabsListShape, type TabsListVariant } from "../ui/tabs";
import { useTabScrollFades } from "../ui/useTabScrollFades";
import { cn } from "../../design/cn";
import type { SharedBaseProps, SharedControlSize } from "./types";

export interface TabPanelItemSpec {
  key: string;
  label: ReactNode;
  children?: ReactNode;
  disabled?: boolean;
}

export interface TabPanelItemProps extends SharedBaseProps {
  tab: ReactNode;
  key: string;
  disabled?: boolean;
}

export function TabPanelItem({ children }: TabPanelItemProps) {
  return <>{children}</>;
}

export interface TabPanelGroupProps extends SharedBaseProps {
  label?: string;
  "aria-label"?: string;
  activeKey?: string;
  defaultActiveKey?: string;
  onChange?: (activeKey: string) => void;
  items?: TabPanelItemSpec[];
  size?: SharedControlSize;
  type?: "line" | "card" | "segmented" | "sub-segmented";
  shape?: TabsListShape;
  orientation?: "horizontal" | "vertical";
  tabBarExtraContent?: ReactNode;
  animated?: boolean;
}

/** Shared tab panel group supporting line / segmented / sub-segmented appearances. */
export function TabPanelGroup({
  label,
  "aria-label": ariaLabel,
  activeKey,
  defaultActiveKey,
  onChange,
  items,
  type = "line",
  shape = "rounded",
  orientation = "horizontal",
  size = "default",
  tabBarExtraContent,
  animated = false,
  className = "",
  children,
  ...rest
}: TabPanelGroupProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const tabItems: TabPanelItemSpec[] = [];

  if (items && Array.isArray(items)) {
    tabItems.push(...items);
  } else if (children) {
    Children.forEach(children, (child) => {
      if (isValidElement<Partial<TabPanelItemProps>>(child)) {
        const props = child.props;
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
  const itemSignature = tabItems.map((item) => item.key).join("|");
  const { fadeStart, fadeEnd } = useTabScrollFades({
    listRef,
    activeKey: selectedKey,
    itemSignature,
    enabled: orientation === "horizontal",
  });

  const handleTabNavigation = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const forward = orientation === "vertical" ? "ArrowDown" : "ArrowRight";
    const backward = orientation === "vertical" ? "ArrowUp" : "ArrowLeft";
    if (![forward, backward, "Home", "End"].includes(event.key)) return;
    const enabled = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
      .filter((tab) => tab.getAttribute("aria-disabled") !== "true");
    if (!enabled.length) return;
    const current = enabled.indexOf(event.target as HTMLButtonElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? enabled.length - 1
          : event.key === forward
            ? (current + 1 + enabled.length) % enabled.length
            : (current - 1 + enabled.length) % enabled.length;
    event.preventDefault();
    event.stopPropagation();
    enabled[next].focus();
  };

  const resolvedVariant: TabsListVariant =
    type === "segmented"
      ? "segmented"
      : type === "sub-segmented"
        ? "sub-segmented"
        : "line";

  const sizeVarClass = {
    small: "[--xy-tab-target:28px] [--xy-tab-font-size:12px] [--xy-tab-padding:4px_10px]",
    default: "",
    large: "[--xy-tab-target:38px] [--xy-tab-font-size:13.5px] [--xy-tab-padding:7px_14px]",
  }[size];

  return (
    <Tabs
      value={activeKey}
      defaultValue={effectiveDefaultKey}
      onValueChange={(value) => {
        if (typeof value !== "string") return;
        if (activeKey === undefined) setUncontrolledKey(value);
        onChange?.(value);
      }}
      orientation={orientation}
      className={cn("w-full min-w-0 flex flex-col gap-0", className)}
      {...rest}
    >
      <div className={orientation === "vertical" ? "xy-tabs-vertical-wrap" : "mb-3 flex min-w-0 items-center gap-2"}>
        <TabsList
          ref={listRef}
          variant={resolvedVariant}
          shape={shape}
          fill
          fadeStart={fadeStart}
          fadeEnd={fadeEnd}
          activateOnFocus
          onKeyDownCapture={handleTabNavigation}
          aria-label={label || ariaLabel}
          className={cn(
            orientation === "vertical" ? "xy-tabs-vertical-list" : "flex flex-1 items-center",
            sizeVarClass,
          )}
        >
          {tabItems.map((item) => (
            <TabsTrigger
              key={item.key}
              value={item.key}
              disabled={item.disabled}
              className={cn(
                "select-none outline-none",
                orientation === "vertical" && "xy-tabs-vertical-trigger",
              )}
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {tabBarExtraContent ? (
          <div className="inline-flex items-center shrink-0 ml-auto pb-1">{tabBarExtraContent}</div>
        ) : null}
      </div>

      {tabItems.map((item) => (
        <TabsContent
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
