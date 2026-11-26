/**
 * 承载原语：`ui/collapsible`；折叠状态继续按 storageKey 记忆到 localStorage。
 * 视觉全部走 --xy-* 令牌类；`.xq-side-section` 类名不可删，
 * styles/v2/glass-hover.css 的玻璃高光选择器依赖它。
 *
 * 点击区域：标题栏整条可点（兼容旧版点击整行的习惯），键盘走内部
 * `xq-side-section-toggle` 按钮的 aria-expanded。
 */
import React, { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "../../design/cn";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import type { XQBaseProps } from "./types";

export interface XQSideSectionProps extends XQBaseProps {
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

export function XQSideSection({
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
}: XQSideSectionProps) {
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

  const titleContent = <>
    {collapsible ? <ChevronRight aria-hidden="true" className={cn("w-3.5 h-3.5 text-xy-text-muted transition-[rotate,color] duration-(--xy-fast) ease-(--xy-ease) shrink-0", isExpanded && "rotate-90 text-xy-text")} /> : null}
    {icon ? <span className="opacity-80 shrink-0 text-xy-accent" aria-hidden="true">{icon}</span> : null}
    <span className="text-xs font-semibold text-xy-text truncate">{title}</span>
  </>;

  return (
    <Collapsible
      open={isExpanded}
      onOpenChange={changeOpen}
      className={cn(
        "xq-side-section xy-workbench-section flex flex-col border border-xy-border/80 rounded-xl overflow-hidden mb-2.5",
        className
      )}
      {...rest}
    >
      {/* Title bar */}
      <div
        onClick={(event) => {
          if (!(event.target as Element).closest(".xq-side-section-toggle")) changeOpen(!isExpanded);
        }}
        className={cn(
          "xq-side-section-header flex items-center justify-between px-3 py-2 select-none",
          collapsible && "cursor-pointer transition-colors duration-(--xy-fast) ease-(--xy-ease) hover:bg-xy-surface-raised active:bg-xy-surface-sunken"
        )}
      >
        {collapsible ? <CollapsibleTrigger className="xq-side-section-toggle flex items-center gap-2 min-w-0">{titleContent}</CollapsibleTrigger>
          : <div className="flex items-center gap-2 min-w-0">{titleContent}</div>}

        {extra ? (
          <div
            className="flex items-center shrink-0 ml-2"
            onClick={(e) => e.stopPropagation()}
          >
            {extra}
          </div>
        ) : null}
      </div>

      {/* Collapsible body: Grid height animation, children always mounted */}
      <CollapsibleContent
        keepMounted
        className={cn(
          "grid",
          isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        )}
        aria-hidden={isExpanded ? undefined : true}
        inert={isExpanded ? undefined : true}
      >
        <div className="overflow-hidden">
          <div className="xq-side-section-body p-3 pt-1 border-t border-xy-border/40 text-xs text-xy-text">
            {children}
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
