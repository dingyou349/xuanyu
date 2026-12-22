import React, { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "../../design/cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import type { SharedBaseProps } from "../shared/types";

export interface SidebarSectionProps extends SharedBaseProps {
  icon?: ReactNode;
  iconName?: string;
  title: ReactNode;
  extra?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  storageKey?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  role?: React.AriaRole;
  "aria-label"?: string;
}

const SIDE_COLLAPSE_STORE_KEY = "horosa.sidebar.collapse.v1";

export function readStoredCollapseState(key?: string): boolean | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SIDE_COLLAPSE_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed[key] === "boolean" ? parsed[key] : null;
  } catch {
    return null;
  }
}

function writeStoredCollapseState(key: string, open: boolean) {
  if (!key || typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(SIDE_COLLAPSE_STORE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    parsed[key] = open;
    localStorage.setItem(SIDE_COLLAPSE_STORE_KEY, JSON.stringify(parsed));
  } catch {
    // quota exceeded fallback
  }
}

/** Collapsible parameter sidebar section built on Base UI Collapsible with localStorage persistence. */
export function SidebarSection({
  icon,
  iconName: _iconName,
  title,
  extra,
  collapsible = true,
  defaultOpen = true,
  storageKey,
  open: controlledOpen,
  onOpenChange,
  children,
  className = "",
  ...rest
}: SidebarSectionProps) {
  const [uncontrolledOpen, setOpen] = useState<boolean>(() => {
    if (!collapsible) return true;
    const stored = readStoredCollapseState(storageKey);
    return stored !== null ? stored : defaultOpen;
  });

  const isExpanded = collapsible ? (controlledOpen ?? uncontrolledOpen) : true;
  const changeOpen = (next: boolean) => {
    if (!collapsible) return;
    if (controlledOpen === undefined) setOpen(next);
    onOpenChange?.(next);
    if (storageKey) {
      writeStoredCollapseState(storageKey, next);
    }
  };

  const titleContent = (
    <>
      {collapsible ? (
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "w-3.5 h-3.5 text-xy-text-muted transition-[rotate,color] duration-(--xy-ios-smooth-dur,400ms) ease-(--xy-ios-ease-smooth) motion-reduce:transition-none shrink-0",
            isExpanded && "rotate-90 text-xy-text",
          )}
        />
      ) : null}
      {icon ? (
        <span className="opacity-80 shrink-0 text-xy-accent" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className="text-xs font-semibold text-xy-text truncate">{title}</span>
    </>
  );

  return (
    <Collapsible
      open={isExpanded}
      onOpenChange={changeOpen}
      className={cn(
        "xy-side-section xy-workbench-section flex flex-col shrink-0 min-h-max border border-xy-hairline rounded-[14px] overflow-hidden mb-0",
        className,
      )}
      {...rest}
    >
      <div
        onClick={(event) => {
          if (!(event.target as Element).closest(".xy-side-section-toggle")) changeOpen(!isExpanded);
        }}
        className={cn(
          "xy-side-section-header flex items-center justify-between px-3 py-2 select-none",
          collapsible &&
            "cursor-pointer transition-colors duration-(--xy-fast) ease-(--xy-ease) hover:bg-xy-surface-raised active:bg-xy-surface-sunken",
        )}
      >
        {collapsible ? (
          <CollapsibleTrigger className="xy-side-section-toggle flex items-center gap-2 min-w-0">
            {titleContent}
          </CollapsibleTrigger>
        ) : (
          <div className="flex items-center gap-2 min-w-0">{titleContent}</div>
        )}

        {extra ? (
          <div className="flex items-center shrink-0 ml-2" onClick={(e) => e.stopPropagation()}>
            {extra}
          </div>
        ) : null}
      </div>

      <CollapsibleContent
        keepMounted
        className={cn("grid", isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}
        aria-hidden={isExpanded ? undefined : true}
        inert={isExpanded ? undefined : true}
      >
        <div className="overflow-hidden">
          <div className="xy-side-section-body px-1 py-2.5 text-xs text-xy-text">
            {children}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
